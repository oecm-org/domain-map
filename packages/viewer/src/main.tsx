import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { applyTheme, readTheme } from './app/theme.ts';
import './styles.css';

// After a new version is published, the files of the old build are gone, and a tab opened before
// fails to load the parts it has not loaded yet. It then reloads once to get the new version; the
// address keeps the reader's place. Should the reload not help, the page says what went wrong.
const RELOADED_KEY = 'domainmap.reloaded-for-missing-part';
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_KEY) ?? 0);
    if (Date.now() - last < 30_000) return;
    window.sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

// The reader's theme applies before anything is drawn.
applyTheme(readTheme());

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
