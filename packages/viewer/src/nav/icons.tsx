import type { SitePage } from '@domain-map/core';
import type { ReactNode } from 'react';
import { KindIcon } from '../diagram/kinds.tsx';

const PAGE_ICONS: Record<string, ReactNode> = {
  home: <path d="M4 11.5 12 4.5l8 7M6.5 9.5V20h11V9.5" />,
  architecture: (
    <>
      <rect x="3.5" y="4" width="7" height="6" rx="1.5" />
      <rect x="13.5" y="14" width="7" height="6" rx="1.5" />
      <path d="M7 10v4.5a1.5 1.5 0 0 0 1.5 1.5h5M17 14V8.5A1.5 1.5 0 0 0 15.5 7h-5" />
    </>
  ),
  flows: (
    <>
      <circle cx="5.5" cy="6" r="2" />
      <circle cx="18.5" cy="18" r="2" />
      <path d="M7.5 6h7a3 3 0 0 1 0 6h-5a3 3 0 0 0 0 6h7" />
    </>
  ),
  flow: (
    <>
      <circle cx="5.5" cy="6" r="2" />
      <circle cx="18.5" cy="18" r="2" />
      <path d="M7.5 6h7a3 3 0 0 1 0 6h-5a3 3 0 0 0 0 6h7" />
    </>
  ),
  data: (
    <>
      <rect x="4" y="4.5" width="16" height="15" rx="2" />
      <path d="M4 9.5h16M4 14.5h16M10 9.5v10" />
    </>
  ),
  entity: (
    <>
      <rect x="4" y="4.5" width="16" height="15" rx="2" />
      <path d="M4 9.5h16M4 14.5h16M10 9.5v10" />
    </>
  ),
  contracts: (
    <>
      <path d="M7 3.5h7.5L19 8v12.5H7z" />
      <path d="M14.5 3.5V8H19M10 12h6M10 16h6" />
    </>
  ),
  contract: (
    <>
      <path d="M7 3.5h7.5L19 8v12.5H7z" />
      <path d="M14.5 3.5V8H19M10 12h6M10 16h6" />
    </>
  ),
  deployment: (
    <>
      <rect x="3.5" y="4" width="17" height="6.5" rx="1.5" />
      <rect x="3.5" y="13.5" width="17" height="6.5" rx="1.5" />
      <path d="M7 7.25h.01M7 16.75h.01" />
    </>
  ),
  resource: (
    <>
      <rect x="3.5" y="4" width="17" height="6.5" rx="1.5" />
      <rect x="3.5" y="13.5" width="17" height="6.5" rx="1.5" />
      <path d="M7 7.25h.01M7 16.75h.01" />
    </>
  ),
  domain: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" strokeDasharray="3 2.2" />
      <rect x="7.5" y="8" width="9" height="8" rx="1.5" />
    </>
  ),
  system: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" strokeDasharray="3 2.4" />
      <rect x="7" y="7" width="4" height="4" rx="1" />
      <rect x="13" y="7" width="4" height="4" rx="1" />
      <rect x="7" y="13" width="10" height="4" rx="1" />
    </>
  ),
  inventory: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9 4.5v15" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5 5" />
    </>
  ),
};

/** The icon of a page: the kind of its component, or what kind of page it is. */
export function PageIcon({ page, size = 16 }: { page: SitePage; size?: number }) {
  if (page.kind === 'component')
    return <KindIcon kind={page.componentKind ?? 'unknown'} size={size} />;
  if (page.kind === 'store') return <KindIcon kind="data-store" size={size} />;
  return <LineIcon name={page.kind === 'section' ? page.id : page.kind} size={size} />;
}

export function LineIcon({ name, size = 16 }: { name: string; size?: number }) {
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
      className="nav-icon"
    >
      {PAGE_ICONS[name] ?? PAGE_ICONS['domain']}
    </svg>
  );
}
