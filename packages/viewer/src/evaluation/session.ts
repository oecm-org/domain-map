/**
 * What the evaluation panel records in evaluation builds. Sessions are exported as JSON and
 * summarized by "npm run eval:report"; nothing is sent anywhere.
 */
export const SESSION_VERSION = 1;

export type TaskOutcome = 'done' | 'gave-up';

export interface TaskResult {
  taskId: string;
  startedAt: string;
  durationMs: number;
  outcome: TaskOutcome;
  /** How easy the task was, from 1 (very hard) to 5 (very easy). */
  rating?: number;
  comment?: string;
  /** Addresses visited during the task, in order, starting with the one it began on. */
  addresses: string[];
  /** Back navigations; only counted in browsers with the Navigation API. */
  backNavigations?: number;
  /** Mouse, touch or pen presses. */
  clicks: number;
  keyPresses: number;
  /**
   * The views the task was done in, from its addresses, in the order they were first used:
   * "graph:c4", "flows:route" or "contracts:raw".
   */
  views?: string[];
}

export interface EvaluationSession {
  sessionVersion: typeof SESSION_VERSION;
  viewer: {
    origin: string;
    /** The default views of the build. */
    graphRenderer: string;
    contractRenderer: string;
    flowRenderer?: string;
    userAgent: string;
  };
  startedAt: string;
  results: TaskResult[];
  /** System Usability Scale answers from 1 (strongly disagree) to 5 (strongly agree). */
  questionnaire?: { answers: number[]; answeredAt: string };
}

/** The ten statements of the System Usability Scale (Brooke, 1996), in their usual order. */
export const SUS_STATEMENTS: readonly string[] = [
  'I think that I would like to use this system frequently.',
  'I found the system unnecessarily complex.',
  'I thought the system was easy to use.',
  'I think that I would need the support of a technical person to be able to use this system.',
  'I found the various functions in this system were well integrated.',
  'I thought there was too much inconsistency in this system.',
  'I would imagine that most people would learn to use this system very quickly.',
  'I found the system very cumbersome to use.',
  'I felt very confident using the system.',
  'I needed to learn a lot of things before I could get going with this system.',
];

/** The System Usability Scale score from 0 to 100, or undefined for incomplete answers. */
export function susScore(answers: readonly number[]): number | undefined {
  if (answers.length !== SUS_STATEMENTS.length) return undefined;
  if (answers.some((answer) => !Number.isInteger(answer) || answer < 1 || answer > 5)) {
    return undefined;
  }
  // Odd statements are positive, even ones negative.
  const sum = answers.reduce(
    (total, answer, index) => total + (index % 2 === 0 ? answer - 1 : 5 - answer),
    0,
  );
  return sum * 2.5;
}

export function isSession(value: unknown): value is EvaluationSession {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Partial<EvaluationSession>;
  return (
    session.sessionVersion === SESSION_VERSION &&
    typeof session.viewer?.origin === 'string' &&
    Array.isArray(session.results)
  );
}
