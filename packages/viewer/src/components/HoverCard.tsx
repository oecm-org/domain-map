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
 * has the keyboard focus: at once, and staying open while the pointer moves onto them, so that
 * they can be read and their links followed. Escape closes them. They move nothing else on the
 * page and keep on the screen.
 */
export function HoverCard({
  trigger,
  children,
  label,
}: {
  /** What the card is about; it gets the card as its description. */
  trigger: (describedBy: string) => ReactElement;
  children: ReactNode;
  /** A name for the card, for assistive technology. */
  label: string;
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
    if (!open) return;
    const left = root.current?.getBoundingClientRect().left ?? 0;
    const width = card.current?.offsetWidth ?? 0;
    setShift(Math.min(0, window.innerWidth - 8 - (left + width)));
  }, [open]);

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
        className="hovercard-panel"
        hidden={!open}
        style={shift ? { transform: `translateX(${shift}px)` } : undefined}
      >
        {children}
      </span>
    </span>
  );
}
