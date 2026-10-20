import { useStore, useStoreApi } from '@xyflow/react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { nextLevel, type Level } from './views.tsx';

/** The level each map shows, kept per map so that its parts agree on it. */
const shown = new WeakMap<object, { level?: Level }>();

/**
 * The level the zoom of this map calls for. A deeper level appears where the zoom passes its
 * step and gives way only a little further out, so zooming out to see more keeps it.
 */
function useZoomLevel(): Level {
  const store = useStoreApi();
  let memory = shown.get(store);
  if (!memory) {
    memory = {};
    shown.set(store, memory);
  }
  const kept = memory;
  // Working out the next level from the same zoom gives the same level, so the selector may run
  // as often as React likes.
  return useStore((state) => (kept.level = nextLevel(kept.level, state.transform[2])));
}

interface LevelPin {
  /** The level kept whatever the zoom, if the reader chose to keep one. */
  pinned?: Level;
  pin(level: Level | undefined): void;
}

const PinContext = createContext<LevelPin | undefined>(undefined);

/** The level a map draws: the one the reader keeps, otherwise the one its zoom calls for. */
export function useLevel(): Level {
  const zoom = useZoomLevel();
  return useContext(PinContext)?.pinned ?? zoom;
}

/** Keeping a level, where the map offers it. */
export function useLevelPin(): LevelPin | undefined {
  return useContext(PinContext);
}

/**
 * Lets the reader keep a map at one level while zooming, remembered in this tab for each kind of
 * map. Wrap the map and its level control in it, inside the map's ReactFlowProvider. A map can
 * start at a kept level, `initial`, until the reader chooses Auto or another level.
 */
export function LevelPins({
  area,
  initial,
  children,
}: {
  area: string;
  initial?: Level;
  children: ReactNode;
}) {
  const key = `domainmap.map-level.${area}`;
  const [pinned, setPinned] = useState<Level | undefined>(() => {
    try {
      const value = window.sessionStorage.getItem(key);
      if (value === 'auto') return undefined;
      return value === '0' || value === '1' || value === '2' ? (Number(value) as Level) : initial;
    } catch {
      return initial;
    }
  });
  const pin = useCallback(
    (level: Level | undefined) => {
      setPinned(level);
      try {
        // Auto is kept as a choice of its own where the map starts at another level.
        if (level === undefined && initial === undefined) window.sessionStorage.removeItem(key);
        else window.sessionStorage.setItem(key, level === undefined ? 'auto' : String(level));
      } catch {
        // Without storage the choice lasts until the page is left.
      }
    },
    [key, initial],
  );
  const value = useMemo(() => (pinned === undefined ? { pin } : { pinned, pin }), [pinned, pin]);
  return <PinContext.Provider value={value}>{children}</PinContext.Provider>;
}
