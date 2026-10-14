import type { ReactNode } from 'react';

/** How a diagram draws a component of a kind. */
export type Shape = 'box' | 'cylinder' | 'queue' | 'browser' | 'external' | 'unknown';

export interface KindInfo {
  label: string;
  shape: Shape;
  /** The fill of C4-style boxes, a color token from styles.css. */
  fill: string;
}

const KINDS: Record<string, KindInfo> = {
  'web-client': { label: 'Web client', shape: 'browser', fill: 'var(--box-client)' },
  'mobile-client': { label: 'Mobile client', shape: 'browser', fill: 'var(--box-client)' },
  gateway: { label: 'Gateway', shape: 'box', fill: 'var(--box-container)' },
  service: { label: 'Service', shape: 'box', fill: 'var(--box-container)' },
  function: { label: 'Function', shape: 'box', fill: 'var(--box-container)' },
  job: { label: 'Scheduled job', shape: 'box', fill: 'var(--box-container)' },
  library: { label: 'Library', shape: 'box', fill: 'var(--box-container)' },
  'data-store': { label: 'Data store', shape: 'cylinder', fill: 'var(--box-store)' },
  cache: { label: 'Cache', shape: 'cylinder', fill: 'var(--box-store)' },
  channel: { label: 'Channel', shape: 'queue', fill: 'var(--box-queue)' },
  broker: { label: 'Message broker', shape: 'queue', fill: 'var(--box-queue)' },
  'external-system': { label: 'External system', shape: 'external', fill: 'var(--box-external)' },
  unknown: { label: 'Not identified', shape: 'unknown', fill: 'transparent' },
};

/** What a component kind is called and how it is drawn; unknown kinds are shown as given. */
export function kindInfo(kind: string): KindInfo {
  return KINDS[kind] ?? { label: kind, shape: 'box', fill: 'var(--box-container)' };
}

const ICONS: Record<string, ReactNode> = {
  'web-client': (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M3 8.5h18" />
      <path d="M6 6.5h.01M8.5 6.5h.01" />
    </>
  ),
  'mobile-client': (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  gateway: (
    <>
      <path d="M4.5 20V11a7.5 7.5 0 0 1 15 0v9" />
      <path d="M9.5 20v-5.5h5V20" />
    </>
  ),
  service: (
    <>
      <path d="M12 3.2 19.6 7.6v8.8L12 20.8l-7.6-4.4V7.6z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  function: (
    <>
      <path d="M7.5 4h2.4L18 20" />
      <path d="M6 20l5.6-9.8" />
    </>
  ),
  job: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.6V12l3 2" />
    </>
  ),
  library: (
    <>
      <path d="M5 4.5h4v15H5zM10 4.5h4v15h-4z" />
      <path d="m15 5.2 3.8-1 3 14.6-3.8 1z" />
    </>
  ),
  'data-store': (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.6" />
      <path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6" />
      <path d="M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6" />
    </>
  ),
  cache: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.6" />
      <path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6" />
      <path d="m13 9-3 4.5h4L11 18" />
    </>
  ),
  channel: (
    <>
      <path d="M6.5 7H17a2.6 5 0 0 1 0 10H6.5" />
      <ellipse cx="6.5" cy="12" rx="2.6" ry="5" />
      <path d="M11 12h5" />
    </>
  ),
  broker: (
    <>
      <circle cx="12" cy="12" r="3" />
      <circle cx="5" cy="5.5" r="1.8" />
      <circle cx="19" cy="5.5" r="1.8" />
      <circle cx="5" cy="18.5" r="1.8" />
      <circle cx="19" cy="18.5" r="1.8" />
      <path d="M6.4 6.9 9.8 10M17.6 6.9 14.2 10M6.4 17.1 9.8 14M17.6 17.1 14.2 14" />
    </>
  ),
  'external-system': (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M3.6 12h16.8" />
      <path d="M12 3.6c2.6 2.8 2.6 14 0 16.8M12 3.6c-2.6 2.8-2.6 14 0 16.8" />
    </>
  ),
  unknown: (
    <>
      <circle cx="12" cy="12" r="8.4" strokeDasharray="3 2.4" />
      <path d="M9.7 9.6a2.4 2.4 0 1 1 3.4 2.2c-.8.4-1.1.9-1.1 1.7" />
      <path d="M12 16.6h.01" />
    </>
  ),
};

/** A line icon for a component kind, drawn in the current text color. */
export function KindIcon({ kind, size = 18 }: { kind: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="dm-kind-icon"
    >
      {ICONS[kind] ?? ICONS['service']}
    </svg>
  );
}
