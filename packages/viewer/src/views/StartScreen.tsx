import { useRef, useState, type DragEvent } from 'react';
import { useDataset } from '../app/dataset.tsx';
import { navigate } from '../app/router.ts';
import { DEMOS } from '../loading/load.ts';
import { Hint } from '../components/Hint.tsx';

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
      <p className="lead">The architecture, data and flows of a system, from one file.</p>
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
        <p>Drop a JSON or YAML file here, or</p>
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
        <div className="title-line">
          <h2 id="demos-title">Demos</h2>
          <Hint label="About the demos">Fictional systems, from the simplest to the richest.</Hint>
        </div>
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
        Everything stays on this computer{' '}
        <Hint label="About privacy">
          The viewer makes no network requests and sends nothing anywhere.
        </Hint>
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
