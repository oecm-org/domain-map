import { lazy, Suspense } from 'react';
import './frame.css';

// The tree of pages and the breadcrumbs load with the page model when they are first shown,
// which keeps them out of the first load.
const LazySidebar = lazy(() =>
  import('./Sidebar.tsx').then((module) => ({ default: module.Sidebar })),
);
const LazyBreadcrumbs = lazy(() =>
  import('./Sidebar.tsx').then((module) => ({ default: module.Breadcrumbs })),
);

export function Sidebar({ onHide }: { onHide(): void }) {
  return (
    <Suspense fallback={<nav className="nav-side" aria-label="All pages" />}>
      <LazySidebar onHide={onHide} />
    </Suspense>
  );
}

export function Breadcrumbs() {
  return (
    <Suspense fallback={<nav className="breadcrumbs" aria-label="Breadcrumbs" />}>
      <LazyBreadcrumbs />
    </Suspense>
  );
}
