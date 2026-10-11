import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { EvaluationPanel } from './EvaluationPanel.tsx';
import './evaluation.css';

/** Adds the evaluation panel beside the viewer. Only evaluation builds call this. */
export function mountEvaluation(): void {
  const container = document.createElement('div');
  container.id = 'evaluation-root';
  document.body.append(container);
  createRoot(container).render(
    <StrictMode>
      <EvaluationPanel />
    </StrictMode>,
  );
}
