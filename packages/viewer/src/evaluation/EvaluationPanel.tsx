import { useEffect, useRef, useState } from 'react';
import {
  downloadSession,
  loadSession,
  newSession,
  startRecording,
  storeSession,
  type Observation,
  type Recording,
} from './recorder.ts';
import { SUS_STATEMENTS, type EvaluationSession, type TaskOutcome } from './session.ts';
import { latestTasks } from './tasks.ts';

const { iteration, tasks } = latestTasks(
  import.meta.glob<string>(
    ['../../../../docs/evaluation/tasks-*.md', '!../../../../docs/evaluation/*-answers.md'],
    { query: '?raw', import: 'default', eager: true },
  ),
);

const SCALE = [1, 2, 3, 4, 5];

type Stage =
  | { name: 'idle' }
  | { name: 'running'; recording: Recording }
  | { name: 'rating'; observation: Observation; outcome: TaskOutcome }
  | { name: 'questionnaire' };

/** Lets a tester time the tasks of an iteration, rate them and export the session. */
export function EvaluationPanel() {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<EvaluationSession>(loadSession);
  const [stage, setStage] = useState<Stage>({ name: 'idle' });
  const [taskId, setTaskId] = useState(() => nextTask(session) ?? tasks[0]?.id ?? '');
  const panel = useRef<HTMLElement>(null);
  const now = useNow(stage.name === 'running');
  const task = tasks.find((item) => item.id === taskId);

  // Several tabs of the same viewer share one stored session: changes apply to the latest
  // stored state, and other tabs pick them up.
  useEffect(() => {
    const refresh = () => setSession(loadSession());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const update = (change: (latest: EvaluationSession) => EvaluationSession) => {
    const next = change(loadSession(session));
    storeSession(next);
    setSession(next);
    return next;
  };

  const start = () => {
    if (!task) return;
    const begin = () =>
      setStage({ name: 'running', recording: startRecording(task.id, () => panel.current) });
    // Every attempt starts from the same place, which the start itself does not count.
    if (window.location.hash === task.start) {
      begin();
    } else {
      window.addEventListener('hashchange', begin, { once: true });
      window.location.hash = task.start;
    }
  };

  const finish = (outcome: TaskOutcome) => {
    if (stage.name !== 'running') return;
    setStage({ name: 'rating', observation: stage.recording.stop(), outcome });
    setOpen(true);
  };

  const saveResult = (rating: number | undefined, comment: string) => {
    if (stage.name !== 'rating') return;
    const result = {
      ...stage.observation,
      outcome: stage.outcome,
      ...(rating === undefined ? {} : { rating }),
      ...(comment.trim() ? { comment: comment.trim() } : {}),
    };
    const next = update((latest) => ({ ...latest, results: [...latest.results, result] }));
    setTaskId(nextTask(next) ?? taskId);
    setStage({ name: 'idle' });
  };

  if (stage.name === 'running') {
    return (
      <aside ref={panel} className="evaluation running" aria-label="Evaluation task">
        <details>
          <summary>
            {task?.id}. {task?.title}
          </summary>
          <p>{task?.description}</p>
        </details>
        <span className="evaluation-timer" role="timer" aria-label="Time on this task">
          {clock(now - stage.recording.startedAt)}
        </span>
        <button type="button" onClick={() => finish('done')}>
          Done
        </button>
        <button type="button" className="secondary" onClick={() => finish('gave-up')}>
          Give up
        </button>
      </aside>
    );
  }

  if (!open) {
    return (
      <aside ref={panel} className="evaluation closed" aria-label="Evaluation">
        <button type="button" className="secondary" onClick={() => setOpen(true)}>
          Evaluation ({finishedTasks(session).size}/{tasks.length})
        </button>
      </aside>
    );
  }

  return (
    <aside ref={panel} className="evaluation" aria-label="Evaluation">
      <header>
        <h2>Evaluation, iteration {iteration}</h2>
        <button
          type="button"
          className="link-button"
          aria-label="Close the evaluation panel"
          onClick={() => setOpen(false)}
        >
          ×
        </button>
      </header>
      {stage.name === 'rating' ? (
        <RatingForm
          outcome={stage.outcome}
          durationMs={stage.observation.durationMs}
          onSave={saveResult}
        />
      ) : stage.name === 'questionnaire' ? (
        <Questionnaire
          initial={session.questionnaire?.answers}
          onSave={(answers) => {
            update((latest) => ({
              ...latest,
              questionnaire: { answers, answeredAt: new Date().toISOString() },
            }));
            setStage({ name: 'idle' });
          }}
          onCancel={() => setStage({ name: 'idle' })}
        />
      ) : (
        <>
          <label>
            Task
            <select value={taskId} onChange={(event) => setTaskId(event.target.value)}>
              {tasks.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id}. {item.title}
                  {finishedTasks(session).has(item.id) ? ' (finished)' : ''}
                </option>
              ))}
            </select>
          </label>
          {task && <p className="evaluation-description">{task.description}</p>}
          <p className="actions">
            <button type="button" onClick={start} disabled={!task}>
              Start task
            </button>
          </p>
          <h3>Finished tasks</h3>
          {session.results.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            <ol className="evaluation-results">
              {session.results.map((result, index) => (
                <li key={index}>
                  {result.taskId}: {result.outcome === 'done' ? 'done' : 'gave up'} after{' '}
                  {clock(result.durationMs)}
                  {result.rating === undefined ? '' : `, rated ${result.rating}`}
                </li>
              ))}
            </ol>
          )}
          <p className="actions">
            <button
              type="button"
              className="secondary"
              onClick={() => setStage({ name: 'questionnaire' })}
            >
              {session.questionnaire ? 'Change the questionnaire' : 'Questionnaire'}
            </button>{' '}
            <button type="button" className="secondary" onClick={() => downloadSession(session)}>
              Export session
            </button>{' '}
            <button
              type="button"
              className="secondary"
              onClick={() => {
                if (window.confirm('Delete every result of this session?')) update(newSession);
              }}
            >
              Clear
            </button>
          </p>
          <p className="muted">
            Results stay in this browser until you export them. Reloading the page cancels a running
            task.
          </p>
        </>
      )}
    </aside>
  );
}

function RatingForm({
  outcome,
  durationMs,
  onSave,
}: {
  outcome: TaskOutcome;
  durationMs: number;
  onSave(rating: number | undefined, comment: string): void;
}) {
  const [rating, setRating] = useState<number>();
  const [comment, setComment] = useState('');
  return (
    <div>
      <p>
        {outcome === 'done' ? 'Done' : 'Given up'} after {clock(durationMs)}.
      </p>
      <fieldset>
        <legend>How easy was this task?</legend>
        {SCALE.map((value) => (
          <label key={value} className="evaluation-choice">
            <input
              type="radio"
              name="rating"
              checked={rating === value}
              onChange={() => setRating(value)}
            />{' '}
            {value}
            {value === 1 ? ' (very hard)' : value === 5 ? ' (very easy)' : ''}
          </label>
        ))}
      </fieldset>
      <label>
        Comment (optional)
        <textarea rows={3} value={comment} onChange={(event) => setComment(event.target.value)} />
      </label>
      <p className="actions">
        <button type="button" onClick={() => onSave(rating, comment)}>
          Save result
        </button>
      </p>
    </div>
  );
}

function Questionnaire({
  initial,
  onSave,
  onCancel,
}: {
  initial: readonly number[] | undefined;
  onSave(answers: number[]): void;
  onCancel(): void;
}) {
  const [answers, setAnswers] = useState<(number | undefined)[]>(
    () => initial?.slice() ?? SUS_STATEMENTS.map(() => undefined),
  );
  const complete = answers.every((answer) => answer !== undefined);
  return (
    <div>
      <p>Rate each statement for this viewer, from 1 (strongly disagree) to 5 (strongly agree).</p>
      <ol className="evaluation-questionnaire">
        {SUS_STATEMENTS.map((statement, index) => (
          <li key={statement}>
            <fieldset>
              <legend>{statement}</legend>
              {SCALE.map((value) => (
                <label key={value} className="evaluation-choice">
                  <input
                    type="radio"
                    name={`statement-${index}`}
                    checked={answers[index] === value}
                    onChange={() =>
                      setAnswers(answers.map((answer, at) => (at === index ? value : answer)))
                    }
                  />{' '}
                  {value}
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ol>
      <p className="actions">
        <button
          type="button"
          disabled={!complete}
          onClick={() => onSave(answers.filter((answer) => answer !== undefined))}
        >
          Save answers
        </button>{' '}
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </p>
    </div>
  );
}

function finishedTasks(session: EvaluationSession): ReadonlySet<string> {
  return new Set(session.results.map((result) => result.taskId));
}

/** The first task without a result, in task list order. */
function nextTask(session: EvaluationSession): string | undefined {
  const finished = finishedTasks(session);
  return tasks.find((item) => !finished.has(item.id))?.id;
}

/** The current time, updated every second while active. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function clock(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
