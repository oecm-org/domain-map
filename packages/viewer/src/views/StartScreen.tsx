import { useRef, useState, type DragEvent } from 'react';
import { useDataset } from '../app/dataset.tsx';
import { navigate } from '../app/router.ts';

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
      <p>
        <button type="button" className="secondary" onClick={() => navigate('#/home?dataset=demo')}>
          Explore the demo
        </button>{' '}
        <span className="muted">
          a fictional multi-currency wallet that runs half in the cloud, half on premises
        </span>
      </p>
      <p className="privacy">
        Everything stays on this computer: the viewer makes no network requests and sends nothing
        anywhere.
      </p>
    </main>
  );
}
