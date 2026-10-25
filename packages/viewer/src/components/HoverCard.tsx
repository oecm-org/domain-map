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

/**
 * Details that open beside a small element, such as a badge, while the pointer rests on it or it
 * has the keyboard focus, at once. With links in them they stay open while the pointer moves onto
 * them, so that the links can be followed; without, they close as soon as the pointer leaves the
 * element. Escape closes them. They move nothing else on the page and keep on the screen.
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
  const [shift, setShift] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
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
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  // Near the right edge of the screen, the card moves left to stay on it.
  useLayoutEffect(() => {
    if (!open || align === 'end') return;
    const left = root.current?.getBoundingClientRect().left ?? 0;
    const width = card.current?.offsetWidth ?? 0;
    setShift(Math.min(0, window.innerWidth - 8 - (left + width)));
  }, [open, align]);

  return (
    <span
      ref={root}
      className="hovercard"
      onPointerEnter={() => later(true, OPEN_DELAY)}
      onPointerLeave={() => later(false, CLOSE_DELAY)}
      onFocus={() => later(true, 0)}
      onBlur={() => later(false, CLOSE_DELAY)}
    >
      {trigger(id)}
      <span
        ref={card}
        id={id}
        role="tooltip"
        aria-label={label}
        className={[
          'hovercard-panel',
          interactive ? '' : 'hovercard-passive',
          align === 'end' ? 'hovercard-end' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        hidden={!open}
        style={shift ? { transform: `translateX(${shift}px)` } : undefined}
      >
        {children}
      </span>
    </span>
  );
}
