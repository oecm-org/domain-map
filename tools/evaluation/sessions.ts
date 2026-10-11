import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  isSession,
  susScore,
  type EvaluationSession,
  type TaskResult,
} from '../../packages/viewer/src/evaluation/session.ts';
import { BASELINE_ID, type EvaluationConfig } from './common.ts';

export interface TaskSummary {
  attempts: number;
  done: number;
  medianSeconds: number;
  averageRating?: number;
  averageBackNavigations?: number;
  averageAddresses: number;
  comments: string[];
}

export interface ViewerSummary {
  id: string;
  sessions: number;
  tasks: Map<string, TaskSummary>;
  /** Average System Usability Scale score of the sessions that answered the questionnaire. */
  sus?: number;
}

/** Reads the exported sessions in a folder, skipping files that are not sessions. */
export function readSessions(folder: string): EvaluationSession[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      try {
        const value: unknown = JSON.parse(readFileSync(join(folder, name), 'utf8'));
        return isSession(value) ? [value] : [];
      } catch {
        return [];
      }
    });
}

/** The viewer a session was recorded in, by the port it was served on. */
export function viewerOf(
  session: EvaluationSession,
  config: Pick<EvaluationConfig, 'baselinePort' | 'candidates'>,
): string | undefined {
  const port = Number(new URL(session.viewer.origin).port);
  if (port === config.baselinePort) return BASELINE_ID;
  return config.candidates.find((candidate) => candidate.port === port)?.id;
}

/**
 * Summarizes sessions per viewer and task. Only the first result of a task in a session
 * counts, because a repeated attempt profits from the first one.
 */
export function summarizeSessions(
  sessions: readonly EvaluationSession[],
  viewer: (session: EvaluationSession) => string | undefined,
): Map<string, ViewerSummary> {
  const attempts = new Map<string, Map<string, TaskResult[]>>();
  const scores = new Map<string, number[]>();
  const counts = new Map<string, number>();
  for (const session of sessions) {
    const id = viewer(session);
    if (id === undefined) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
    const tasks = attempts.get(id) ?? new Map<string, TaskResult[]>();
    attempts.set(id, tasks);
    const seen = new Set<string>();
    for (const result of session.results) {
      if (seen.has(result.taskId)) continue;
      seen.add(result.taskId);
      tasks.set(result.taskId, [...(tasks.get(result.taskId) ?? []), result]);
    }
    const score = session.questionnaire ? susScore(session.questionnaire.answers) : undefined;
    if (score !== undefined) scores.set(id, [...(scores.get(id) ?? []), score]);
  }

  const summaries = new Map<string, ViewerSummary>();
  for (const [id, tasks] of attempts) {
    const summary: ViewerSummary = { id, sessions: counts.get(id) ?? 0, tasks: new Map() };
    for (const [taskId, results] of tasks) summary.tasks.set(taskId, summarizeTask(results));
    const sus = average(scores.get(id) ?? []);
    if (sus !== undefined) summary.sus = sus;
    summaries.set(id, summary);
  }
  return summaries;
}

function summarizeTask(results: readonly TaskResult[]): TaskSummary {
  const summary: TaskSummary = {
    attempts: results.length,
    done: results.filter((result) => result.outcome === 'done').length,
    medianSeconds: median(results.map((result) => result.durationMs / 1000)),
    averageAddresses: average(results.map((result) => result.addresses.length - 1)) ?? 0,
    comments: results.flatMap((result) => (result.comment ? [result.comment] : [])),
  };
  const rating = average(results.flatMap((result) => result.rating ?? []));
  if (rating !== undefined) summary.averageRating = rating;
  const back = average(results.flatMap((result) => result.backNavigations ?? []));
  if (back !== undefined) summary.averageBackNavigations = back;
  return summary;
}

function average(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return 0;
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}
