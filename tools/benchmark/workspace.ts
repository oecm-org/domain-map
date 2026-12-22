// Prepares the folder an agent works in: the system's repositories and, depending on the arm,
// the dataset. The folder lies outside this repository, so the agent cannot find the dataset
// or the expected answers by looking around.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { documentsOf, type System, type Task } from './system.ts';

export interface Arm {
  id: string;
  /** What the arm adds to the workspace, as paths relative to it. */
  files: (system: System) => { from: string; to: string }[];
  /** A sentence that tells the agent what the arm added, or nothing. */
  preface: (system: System) => string;
}

export const ARMS: Arm[] = [
  { id: 'code', files: () => [], preface: () => '' },
  {
    id: 'dataset',
    files: (system) => [{ from: system.dataset, to: datasetPath(system) }],
    preface: (system) =>
      `The file ${datasetPath(system)} is a DomainMap dataset of the system: a map of its ` +
      'components, how they call each other, its flows, contracts, data stores, deployments and ' +
      'log sources, connected by IDs.',
  },
];

export const datasetPath = (system: System) => `domain-map/${basename(system.dataset)}`;

export function armById(id: string): Arm {
  const arm = ARMS.find((candidate) => candidate.id === id);
  if (!arm)
    throw new Error(`unknown arm ${id}; known: ${ARMS.map((known) => known.id).join(', ')}`);
  return arm;
}

/** Creates a workspace for one run and returns its path; remove it with removeWorkspace. */
export function prepareWorkspace(system: System, arm: Arm, parent = tmpdir()): string {
  const workspace = mkdtempSync(join(parent, `domain-map-benchmark-${system.id}-`));
  const repos = join(workspace, 'repos');
  cpSync(join(system.root, 'repos'), repos, { recursive: true });
  const embedded = documentsOf(system.dataset);
  for (const { document, to } of system.documents) {
    mkdirSync(dirname(join(repos, to)), { recursive: true });
    writeFileSync(join(repos, to), embedded.get(document) ?? '');
  }
  for (const { from, to } of arm.files(system)) copy(from, join(workspace, to));
  return workspace;
}

export function removeWorkspace(workspace: string): void {
  rmSync(workspace, { recursive: true, force: true });
}

function copy(from: string, to: string) {
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
}

/** The prompt of one run: the same for every arm except the arm's own sentence. */
export function promptFor(system: System, task: Task, arm: Arm): string {
  const preface = arm.preface(system);
  return [
    `You are in a folder with the checked-out repositories of ${system.subject}, in repos/.` +
      (preface ? ` ${preface}` : ''),
    'Answer the question from the files in this folder only. Do not change any file.',
    '',
    `Question: ${task.question.trim()}`,
    '',
    `End your reply with one line that starts with "ANSWER: " and gives ${task.answer}, nothing else.`,
  ].join('\n');
}
