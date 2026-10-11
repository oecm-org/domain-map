import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import './styles.css';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// Evaluation builds (npm run eval:build) add a panel for timing usability tasks. Release
// builds leave it out completely.
if (import.meta.env.MODE === 'evaluation') {
  void import('./evaluation/mount.tsx').then((module) => module.mountEvaluation());
}
