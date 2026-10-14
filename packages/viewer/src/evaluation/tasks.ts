export interface EvaluationTask {
  id: string;
  title: string;
  /** The renderer area the task exercises. */
  area: 'graph' | 'contracts' | 'flows';
  /** The address the task starts on. */
  start: string;
  description: string;
}

const DEFAULT_START = '#/?dataset=demo';

/**
 * Reads a task list from docs/evaluation. Each task is a level-three heading such as
 * "### T1. Title", followed by "Area: graph", "Area: contracts" or "Area: flows", an optional
 * "Start: #/..." line and the task text.
 */
export function parseTasks(markdown: string): EvaluationTask[] {
  const tasks: EvaluationTask[] = [];
  let current: EvaluationTask | undefined;
  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^###\s+(T\d+)\.\s+(.+)$/.exec(line);
    if (heading) {
      current = {
        id: heading[1] ?? '',
        title: (heading[2] ?? '').trim(),
        area: 'graph',
        start: DEFAULT_START,
        description: '',
      };
      tasks.push(current);
      continue;
    }
    if (/^#{1,3}\s/.test(line)) {
      current = undefined;
      continue;
    }
    if (!current || line.trim() === '') continue;
    const area = /^Area:\s*(graph|contracts|flows)\s*$/.exec(line);
    const start = /^Start:\s*`?(#\/\S*?)`?\s*$/.exec(line);
    if (area) current.area = area[1] as EvaluationTask['area'];
    else if (start) current.start = start[1] ?? DEFAULT_START;
    else current.description = `${current.description} ${plain(line)}`.trim();
  }
  return tasks;
}

/** The task list of the latest iteration, given task files keyed by their path. */
export function latestTasks(files: Record<string, string>): {
  iteration: number;
  tasks: EvaluationTask[];
} {
  let iteration = 0;
  let text = '';
  for (const [path, content] of Object.entries(files)) {
    const number = Number(/tasks-(\d+)\.md$/.exec(path)?.[1] ?? 0);
    if (number > iteration) {
      iteration = number;
      text = content;
    }
  }
  return { iteration, tasks: parseTasks(text) };
}

function plain(line: string): string {
  return line.trim().replaceAll('**', '').replaceAll('`', '');
}
