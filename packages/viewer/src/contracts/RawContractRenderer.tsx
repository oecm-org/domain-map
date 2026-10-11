import { stringify } from 'yaml';
import {
  CONTRACT_RENDERER_API_VERSION,
  type ContractRenderer,
  type ContractRendererProps,
} from './renderer.ts';

/**
 * Shows the exact fragment a target names and every definition it needs, as YAML text. It
 * is the fallback when no contract renderer is selected.
 */
function RawContract({ document, inspected, located, references }: ContractRendererProps) {
  if (inspected.value === undefined) {
    return (
      <section className="card" aria-label="Document">
        <pre className="source">{document.content}</pre>
      </section>
    );
  }
  return (
    <>
      {located && located.pointer !== '' && (
        <section className="card" aria-labelledby="target-title">
          <h2 id="target-title">{located.label}</h2>
          <p className="muted">
            <code>{located.pointer}</code>
          </p>
          <pre className="source">{toYaml(located.value)}</pre>
        </section>
      )}
      {references.length > 0 && (
        <section className="card" aria-labelledby="references-title">
          <h2 id="references-title">Referenced definitions ({references.length})</h2>
          {references.map((reference) => (
            <div key={reference.pointer} className="reference">
              <h3>
                <code>{reference.pointer}</code>
              </h3>
              <pre className="source">{toYaml(reference.value)}</pre>
            </div>
          ))}
        </section>
      )}
      <details className="card" open={!located || located.pointer === ''}>
        <summary>Whole document</summary>
        <pre className="source">{document.content}</pre>
      </details>
    </>
  );
}

function toYaml(value: unknown): string {
  return stringify(value, { lineWidth: 0, aliasDuplicateObjects: false });
}

export const rawContractRenderer: ContractRenderer = {
  id: 'raw',
  label: 'Plain text',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: RawContract,
};
