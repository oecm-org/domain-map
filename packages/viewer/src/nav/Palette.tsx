import { lazy, Suspense, useEffect, useState } from 'react';
import { useRoute } from '../app/router.ts';

// The dialog and the page model it searches load when the palette is first opened.
const PaletteDialog = lazy(() => import('./PaletteDialog.tsx'));

/**
 * The one search, in the top bar and on Ctrl+K (or Cmd+K) on every page: names, codenames and
 * identifiers through the dataset's index, the operations of the contracts, and the titles of the
 * pages the index does not cover. With nothing typed it lists the pages the current one leads to.
 */
export function Palette() {
  const [open, setOpen] = useState(false);
  const route = useRoute();
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const where = route.name + route.params.toString();
  useEffect(() => setOpen(false), [where]);
  return (
    <>
      <button
        type="button"
        className="nav-trigger"
        aria-label="Search or jump to (Ctrl+K)"
        onClick={() => setOpen(true)}
      >
        <svg
          width={15}
          height={15}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="m15 15 5 5" />
        </svg>
        <span className="nav-trigger-label">Search components, flows, operations…</span>
        <kbd>Ctrl K</kbd>
      </button>
      {open && (
        <Suspense fallback={null}>
          <PaletteDialog onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
