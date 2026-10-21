import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './diagram.css';

/**
 * A button that opens a small panel over the drawing, such as its legend. The panel moves nothing
 * else on the page, keeps on the screen, and closes with a click elsewhere, Escape or the button.
 */
export function Bubble({
  label,
  className,
  above = false,
  children,
}: {
  label: string;
  /** Places the bubble, such as in a corner of the drawing. */
  className?: string;
  /** Opens upward, for a button at the bottom of the drawing. */
  above?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node && root.current?.contains(event.target))) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Escape closes the bubble only, not the selection on the page as well.
      event.preventDefault();
      setOpen(false);
      root.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  // Near the right edge of the screen, the panel moves left to stay on it.
  useLayoutEffect(() => {
    const box = panel.current?.getBoundingClientRect();
    setShift(box ? Math.min(0, window.innerWidth - 8 - box.right) : 0);
  }, [open]);

  return (
    <div
      ref={root}
      className={['dm-bubble', above ? 'dm-bubble-above' : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        className="secondary dm-bubble-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role="group"
          aria-label={label}
          className="dm-bubble-panel"
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
        >
          {children}
        </div>
      )}
    </div>
  );
}
