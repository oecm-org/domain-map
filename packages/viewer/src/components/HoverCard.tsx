import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

/** How long the pointer rests before the card opens, and lingers away before it closes. */
const OPEN_DELAY = 120;
const CLOSE_DELAY = 150;
/** The room between the element and the card, and the least between the card and the screen. */
const GAP = 6;
const EDGE = 8;

/**
 * Details that open beside a small element, such as a badge, while the pointer rests on it or it
 * has the keyboard focus, at once. On a touch screen a tap opens them, and another tap, there or
 * elsewhere, closes them. With links in them they stay open while the pointer moves onto them, so
 * that the links can be followed; without, they close as soon as the pointer leaves the element.
 * Escape closes them. They move nothing else on the page, keep on the screen, and no scrolling
 * box around the element cuts them.
 */
export function HoverCard({
  trigger,
  children,
  label,
  interactive = false,
  align = 'start',
}: {
  /** What the card is about; it gets the card as its description. */
  trigger: (describedBy: string) => ReactElement;
  children: ReactNode;
  /** A name for the card, for assistive technology. */
  label: string;
  /** Whether the card holds links to follow, and so stays open under the pointer. */
  interactive?: boolean;
  /** Which edge of the element the card lines up with: its start, or its end near a right edge. */
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** While a finger is down: whether the card was open when it came down. */
  const tap = useRef<{ open: boolean }>(undefined);
  const id = useId();

  const later = (next: boolean, delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), delay);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return undefined;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
    };
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node && root.current?.contains(event.target))) setOpen(false);
    };
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', outside, true);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [open]);
  // Below the element, or above it where there is no room below, and never past the screen's edge.
  // The card moves by what it is off, as an element around it can be what it is placed against.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const put = () => {
      const panel = card.current;
      const box = root.current?.getBoundingClientRect();
      if (!panel || !box) return;
      const at = panel.getBoundingClientRect();
      const screen = document.documentElement;
      const left = align === 'end' ? box.right - at.width : box.left;
      const above = box.top - GAP - at.height;
      const below = box.bottom + GAP;
      const top = below + at.height > screen.clientHeight - EDGE && above >= EDGE ? above : below;
      const within = Math.max(EDGE, Math.min(left, screen.clientWidth - EDGE - at.width));
      panel.style.left = `${(parseFloat(panel.style.left) || 0) + within - at.left}px`;
      panel.style.top = `${(parseFloat(panel.style.top) || 0) + top - at.top}px`;
    };
    put();
    window.addEventListener('scroll', put, { capture: true, passive: true });
    window.addEventListener('resize', put);
    return () => {
      window.removeEventListener('scroll', put, { capture: true });
      window.removeEventListener('resize', put);
    };
  }, [open, align]);

  return (
    <span
      ref={root}
      className="hovercard"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') later(true, OPEN_DELAY);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') later(false, CLOSE_DELAY);
      }}
      onPointerDown={(event) => {
        tap.current = event.pointerType === 'touch' ? { open } : undefined;
      }}
      onClick={(event) => {
        // A tap can give the element the focus as well, which has opened the card by now.
        const before = tap.current;
        tap.current = undefined;
        if (before && !card.current?.contains(event.target as Node)) later(!before.open, 0);
      }}
      onFocus={() => later(true, 0)}
      onBlur={() => later(false, CLOSE_DELAY)}
    >
      {trigger(id)}
      <span
        ref={card}
        role="tooltip"
        aria-label={label}
        className={interactive ? 'hovercard-panel' : 'hovercard-panel hovercard-passive'}
        hidden={!open}
      >
        {/* What describes the element is the card's text, not the name of the card. */}
        <span id={id} className="hovercard-content">
          {children}
        </span>
      </span>
    </span>
  );
}
