import { useEffect, useState } from 'react';

/**
 * A button that shows part of the page on the whole screen, and back; Escape leaves too. The
 * part is what `target` returns when the button is pressed. Browsers without full screen get no
 * button.
 */
export function FullscreenButton({ target }: { target: () => Element | null | undefined }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const update = () => setOn(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  if (typeof document === 'undefined' || !document.fullscreenEnabled) return null;
  return (
    <button
      type="button"
      className="secondary fullscreen-toggle"
      aria-pressed={on}
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void target()?.requestFullscreen();
      }}
    >
      {on ? 'Exit full screen' : 'Full screen'}
    </button>
  );
}
