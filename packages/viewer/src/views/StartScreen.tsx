import { useRef, useState, type DragEvent } from 'react';
import { useDataset } from '../app/dataset.tsx';
import { navigate } from '../app/router.ts';
import { DEMOS } from '../loading/load.ts';

export function StartScreen({ message }: { message?: string }) {
  const { openFile } = useDataset();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) openFile(file);
  };

  return (
    <main className="start">
      <h1>DomainMap</h1>
      <p className="lead">
        Explore the architecture, data and business flows of a system from one dataset file.
      </p>
      {message && (
        <p className="notice" role="alert">
          {message}
        </p>
      )}
      <div
        className={dragging ? 'drop-zone dragging' : 'drop-zone'}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <p>Drop a dataset file (JSON or YAML) here, or</p>
        <button type="button" className="primary" onClick={() => input.current?.click()}>
          Open a dataset
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) openFile(file);
          }}
        />
      </div>
      <section className="demos" aria-labelledby="demos-title">
        <h2 id="demos-title">Or explore a demo</h2>
        <p className="muted">Fictional systems, from the simplest to the richest.</p>
        <ul>
          {DEMOS.map((demo) => (
            <li key={demo.id}>
              <button
                type="button"
                className="secondary"
                onClick={() => navigate(`#/home?dataset=${demo.id}`)}
              >
                {demo.name}
              </button>{' '}
              <span className="demo-level">{demo.level}</span>
              <span className="muted"> · {demo.summary}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="privacy">
        Everything stays on this computer: the viewer makes no network requests and sends nothing
        anywhere.
      </p>
    </main>
  );
}

/** What a deployed viewer shows when its dataset could not be read: no files, no demos. */
export function Unavailable({ message, retry }: { message: string; retry: () => void }) {
  return (
    <main className="start">
      <h1>DomainMap</h1>
      <p className="notice" role="alert">
        {message}
      </p>
      <p>
        <button type="button" className="primary" onClick={retry}>
          Try again
        </button>
      </p>
    </main>
  );
}
