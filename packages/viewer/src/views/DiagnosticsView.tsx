import type { Diagnostic, ValidationResult } from '@domain-map/core';

/** The validation report: every problem with its code, location and severity. */
export function DiagnosticsView({ name, result }: { name: string; result: ValidationResult }) {
  const { errors, warnings, infos } = result.summary;
  return (
    <section aria-labelledby="diagnostics-title">
      <header className="view-header">
        <h1 id="diagnostics-title">Validation report</h1>
        <p className="lead">
          {name}: {errors} error{errors === 1 ? '' : 's'}, {warnings} warning
          {warnings === 1 ? '' : 's'}, {infos} note{infos === 1 ? '' : 's'}.
        </p>
      </header>
      {result.diagnostics.length === 0 ? (
        <p>No problems found.</p>
      ) : (
        <table className="diagnostics">
          <thead>
            <tr>
              <th scope="col">Severity</th>
              <th scope="col">Location</th>
              <th scope="col">Problem</th>
              <th scope="col">Code</th>
            </tr>
          </thead>
          <tbody>
            {result.diagnostics.map((diagnostic, index) => (
              <tr key={index} className={`severity-${diagnostic.severity}`}>
                <td>{diagnostic.severity}</td>
                <td>{location(diagnostic)}</td>
                <td>
                  {diagnostic.message}
                  {diagnostic.path && (
                    <div className="muted">
                      <code>{diagnostic.path}</code>
                    </div>
                  )}
                </td>
                <td>
                  <code>{diagnostic.code}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function location(diagnostic: Diagnostic): string {
  return diagnostic.line === undefined
    ? ''
    : `line ${diagnostic.line}, column ${diagnostic.column}`;
}
