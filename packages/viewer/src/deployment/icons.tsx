import { DEPLOYMENT_SITE_LABEL, type DeploymentSite } from '@domain-map/core';
import type { ReactNode } from 'react';

const RESOURCE_ICONS: Record<string, ReactNode> = {
  'cloud-account': <path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18Z" />,
  region: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M4 12h16M12 4c2.5 2.6 2.5 13.4 0 16M12 4c-2.5 2.6-2.5 13.4 0 16" />
    </>
  ),
  network: (
    <>
      <circle cx="12" cy="5.5" r="2" />
      <circle cx="5.5" cy="18" r="2" />
      <circle cx="18.5" cy="18" r="2" />
      <path d="M12 7.5v4M12 11.5l-5 4.8M12 11.5l5 4.8" />
    </>
  ),
  cluster: (
    <>
      <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  namespace: <rect x="4" y="5" width="16" height="14" rx="2" strokeDasharray="3 2.5" />,
  workload: (
    <>
      <rect x="5" y="5" width="14" height="14" rx="2" />
      <path d="M9 9h6v6H9Z" />
    </>
  ),
  bucket: (
    <path d="M5 7h14l-1.6 11.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8ZM4.5 7c0-1.4 3.4-2.5 7.5-2.5s7.5 1.1 7.5 2.5" />
  ),
  'managed-gateway': <path d="M4.5 20V11a7.5 7.5 0 0 1 15 0v9M9.5 20v-5.5h5V20" />,
  function: <path d="M8 20l4.2-9M7 5h2.5l6.5 15" />,
  'managed-database': (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
    </>
  ),
  'managed-queue': <path d="M4 8h16M4 12h16M4 16h10" />,
  datacenter: <path d="M4 20V8l8-4 8 4v12M9 20v-5h6v5M8 10h.01M12 10h.01M16 10h.01" />,
  vm: (
    <>
      <rect x="4" y="5" width="16" height="11" rx="1.5" />
      <path d="M9 20h6M12 16v4" />
    </>
  ),
  host: (
    <>
      <rect x="4" y="4.5" width="16" height="6" rx="1.5" />
      <rect x="4" y="13.5" width="16" height="6" rx="1.5" />
      <path d="M8 7.5h.01M8 16.5h.01" />
    </>
  ),
};

/** The icon of a kind of deployment resource; a host for kinds without one. */
export function ResourceIcon({ kind, size = 18 }: { kind: string; size?: number }) {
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
      className="dp-resource-icon"
    >
      {RESOURCE_ICONS[kind] ?? RESOURCE_ICONS['host']}
    </svg>
  );
}

export function SiteBadge({ site }: { site: DeploymentSite }) {
  return <span className={`dp-site-badge dp-site-${site}`}>{DEPLOYMENT_SITE_LABEL[site]}</span>;
}
