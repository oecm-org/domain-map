// Reads a benchmark system: its repositories, the model written from them and the questions.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

export const repoRoot = resolve(import.meta.dirname, '..', '..');
export const systemsRoot = join(import.meta.dirname, 'systems');

export interface Expectation {
  /** Every group must match: one of its terms appears in the answer. */
  all: string[][];
  /** None of these terms may appear in the answer. */
  none: string[];
}

export interface Task {
  id: string;
  kind: string;
  question: string;
  /** What the answer line should give, as told to the agent. */
  answer: string;
  /** A correct answer line, which must pass the task's own check. */
  reference: string;
  expect: Expectation;
}

export interface System {
  id: string;
  name: string;
  /** What the repositories are of, as the prompt tells the agent. */
  subject: string;
  /** The folder of the system, holding repos/, system.yaml and tasks.yaml. */
  root: string;
  /** The model, as an absolute path. */
  dataset: string;
  /** Documents embedded in the model, written into the repositories by their IDs. */
  documents: { document: string; to: string }[];
  tasks: Task[];
}

export function loadSystem(id: string, root = systemsRoot): System {
  const folder = join(root, id);
  const manifest = parse(readFileSync(join(folder, 'system.yaml'), 'utf8')) as {
    id: string;
    name: string;
    subject: string;
    dataset: string;
    documents?: { document: string; to: string }[];
  };
  const { tasks } = parse(readFileSync(join(folder, 'tasks.yaml'), 'utf8')) as { tasks: Task[] };
  const system: System = {
    id: manifest.id,
    name: manifest.name,
    subject: manifest.subject,
    root: folder,
    dataset: resolve(repoRoot, manifest.dataset),
    documents: manifest.documents ?? [],
    tasks: tasks.map((task) => ({
      ...task,
      reference: String(task.reference ?? ''),
      expect: {
        all: task.expect.all.map((group) => group.map(String)),
        none: (task.expect.none ?? []).map(String),
      },
    })),
  };
  const problems = systemProblems(system);
  if (problems.length > 0) throw new Error(`system ${id}:\n  ${problems.join('\n  ')}`);
  return system;
}

/** What is wrong with a system: missing files, repeated task IDs, empty expectations. */
export function systemProblems(system: System): string[] {
  const problems: string[] = [];
  if (!system.subject) problems.push('the system needs a subject');
  if (!existsSync(system.dataset)) problems.push(`the dataset ${system.dataset} does not exist`);
  if (!existsSync(join(system.root, 'repos'))) problems.push('there is no repos/ folder');
  const embedded = existsSync(system.dataset) ? documentsOf(system.dataset) : new Map();
  for (const { document } of system.documents) {
    if (!embedded.has(document)) problems.push(`the model has no document ${document}`);
  }
  const seen = new Set<string>();
  for (const task of system.tasks) {
    if (seen.has(task.id)) problems.push(`the task ID ${task.id} is used twice`);
    seen.add(task.id);
    if (!task.question || !task.answer || !task.reference) {
      problems.push(`task ${task.id} needs a question, an answer and a reference`);
    }
    if (task.expect.all.length === 0 || task.expect.all.some((group) => group.length === 0)) {
      problems.push(`task ${task.id} needs at least one expected term in every group`);
    }
  }
  return problems;
}

/** The content of each document embedded in a model, by its ID. */
export function documentsOf(model: string): Map<string, string> {
  const { documents } = parse(readFileSync(model, 'utf8')) as {
    documents?: Record<string, { content?: string }>;
  };
  return new Map(
    Object.entries(documents ?? {}).flatMap(([id, document]) =>
      document.content === undefined ? [] : [[id, document.content] as const],
    ),
  );
}
