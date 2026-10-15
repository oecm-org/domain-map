import { lazy, Suspense } from 'react';
import './frame.css';

// The home page, the tree of pages and the breadcrumbs load with the page model when they are
// first shown, which keeps them out of the first load.
const LazyHub = lazy(() => import('./Hub.tsx').then((module) => ({ default: module.Hub })));
const LazySidebar = lazy(() =>
  import('./Sidebar.tsx').then((module) => ({ default: module.Sidebar })),
);
const LazyBreadcrumbs = lazy(() =>
  import('./Sidebar.tsx').then((module) => ({ default: module.Breadcrumbs })),
);

export function Hub() {
  return (
    <Suspense fallback={<p className="empty">Loading the home page...</p>}>
      <LazyHub />
    </Suspense>
  );
}

export function Sidebar() {
  return (
    <Suspense fallback={<nav className="nav-side" aria-label="All pages" />}>
      <LazySidebar />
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
