import { CONTRACT_RENDERERS } from '../contracts/active.ts';
import { GRAPH_RENDERERS } from '../graph/active.ts';
import { isSession, SESSION_VERSION, type EvaluationSession, type TaskResult } from './session.ts';

const STORAGE_KEY = 'domain-map:evaluation-session';
const MAX_ADDRESSES = 200;

export function newSession(): EvaluationSession {
  return {
    sessionVersion: SESSION_VERSION,
    viewer: {
      origin: window.location.origin,
      graphRenderer: GRAPH_RENDERERS[0]?.id ?? 'none',
      contractRenderer: CONTRACT_RENDERERS[0]?.id ?? 'none',
      userAgent: navigator.userAgent,
    },
    startedAt: new Date().toISOString(),
    results: [],
  };
}

/**
 * The browser keeps the session, so a reload does not lose finished tasks. Without storage,
 * the fallback (the session in memory) is used.
 */
export function loadSession(fallback?: EvaluationSession): EvaluationSession {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : undefined;
    if (isSession(parsed)) return parsed;
  } catch {
    // Storage can be unavailable; the session then lives in memory only.
  }
  return fallback ?? newSession();
}

export function storeSession(session: EvaluationSession): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // See loadSession.
  }
}

export type Observation = Omit<TaskResult, 'outcome' | 'rating' | 'comment'>;

export interface Recording {
  taskId: string;
  startedAt: number;
  /** Stops listening and returns what was observed. */
  stop(): Observation;
}

interface NavigationLike extends EventTarget {
  currentEntry: { index: number } | null;
}

interface NavigateEventLike extends Event {
  navigationType: string;
  destination: { index: number };
}

/**
 * Counts route changes, pointer presses, key presses and back navigations in the viewer while a task
 * runs. Events inside the evaluation panel itself are ignored; key values are not kept.
 */
export function startRecording(taskId: string, panel: () => Element | null): Recording {
  const startedAt = Date.now();
  const addresses = [window.location.hash || '#/'];
  let clicks = 0;
  let keyPresses = 0;
  let backNavigations = 0;

  const inViewer = (event: Event) => {
    const element = panel();
    return !(element && event.target instanceof Node && element.contains(event.target));
  };
  const onHashChange = () => {
    if (addresses.length < MAX_ADDRESSES) addresses.push(window.location.hash || '#/');
  };
  const onPointerDown = (event: PointerEvent) => {
    if (inViewer(event)) clicks++;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (inViewer(event) && !event.repeat) keyPresses++;
  };
  const navigation = (window as unknown as { navigation?: NavigationLike }).navigation;
  const onNavigate = (event: Event) => {
    const { navigationType, destination } = event as NavigateEventLike;
    const current = navigation?.currentEntry?.index ?? 0;
    if (navigationType === 'traverse' && destination.index < current) backNavigations++;
  };

  window.addEventListener('hashchange', onHashChange);
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  navigation?.addEventListener('navigate', onNavigate);

  return {
    taskId,
    startedAt,
    stop: () => {
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      navigation?.removeEventListener('navigate', onNavigate);
      const observation: Observation = {
        taskId,
        startedAt: new Date(startedAt).toISOString(),
        durationMs: Date.now() - startedAt,
        addresses,
        clicks,
        keyPresses,
      };
      if (navigation) observation.backNavigations = backNavigations;
      return observation;
    },
  };
}

export function downloadSession(session: EvaluationSession): void {
  const blob = new Blob([`${JSON.stringify(session, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const date = new Date().toISOString().slice(0, 10);
  link.download = `domain-map-session-${window.location.port || 'viewer'}-${date}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
