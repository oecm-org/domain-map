import type { ReactNode } from 'react';
import { HoverCard } from './HoverCard.tsx';

/**
 * A small "i" beside a heading, a count or a control, with the explanation that would otherwise
 * stand on the page: who knows the viewer reads only the label, who does not rests on the "i",
 * moves the focus to it or taps it.
 */
export function Hint({
  label = 'What this means',
  align = 'start',
  children,
}: {
  /** What the explanation is about, for assistive technology. */
  label?: string;
  align?: 'start' | 'end';
  children: ReactNode;
}) {
  return (
    <HoverCard
      label={label}
      align={align}
      trigger={(describedBy) => (
        <button
          type="button"
          className="info-hint"
          aria-label={label}
          aria-describedby={describedBy}
        >
          <span aria-hidden="true">i</span>
        </button>
      )}
    >
      <span>{children}</span>
    </HoverCard>
  );
}

/** The title of a page, with what the page shows behind its hint. */
export function PageTitle({
  id,
  hint,
  children,
}: {
  id: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="title-line">
      <h1 id={id}>{children}</h1>
      {hint && <Hint label="About this page">{hint}</Hint>}
    </div>
  );
}

/** In a details panel while nothing is selected; the hint says what selecting something shows. */
export function NothingSelected({ children }: { children: ReactNode }) {
  return (
    <>
      Nothing selected <Hint label="What to select">{children}</Hint>
    </>
  );
}

/** How to zoom a drawing on a page that scrolls. */
export function ZoomHint() {
  return <Hint label="How to zoom">Hold Ctrl and scroll, or pinch.</Hint>;
}

/** Above a drawing with more lines than anyone can follow: that it draws them on demand. */
export function LinesNote({ children }: { children: ReactNode }) {
  return (
    <p className="dm-note">
      Lines on selection <Hint label="Why no lines">{children}</Hint>
    </p>
  );
}

/** How many of something the filters leave; the hint says what else they narrow. */
export function FilteredNote({
  shown,
  total,
  noun,
  children,
}: {
  shown: number;
  total: number;
  /** In the plural, as in "Filtered: 1 of 5 flows". */
  noun: string;
  children: ReactNode;
}) {
  return (
    <p className="muted" role="status">
      Filtered: {shown} of {total} {noun} <Hint label="What is filtered">{children}</Hint>
    </p>
  );
}
