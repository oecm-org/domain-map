import { useEffect, useId, useRef, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { navigate } from '../app/router.ts';
import {
  downloadOverlay,
  loadOverlay,
  mergeOverlays,
  missingReferences,
  parseOverlay,
  storeOverlay,
  type ViewOverlay,
} from './overlay.ts';

/** Save, open, export and import named views of the open dataset. */
export function SavedViews() {
  const { model } = useModel();
  const datasetId = model.dataset.dataset.id;
  const [overlay, setOverlay] = useState<ViewOverlay>(() => loadOverlay(datasetId));
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const panelId = useId();

  useEffect(() => setOverlay(loadOverlay(datasetId)), [datasetId]);

  const update = (next: ViewOverlay) => {
    setOverlay(next);
    if (!storeOverlay(next))
      setMessage('This browser does not keep saved views; export them to keep them.');
  };

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const view = {
      id: `view-${Date.now().toString(36)}`,
      name: trimmed,
      hash: window.location.hash || '#/',
      createdAt: new Date().toISOString(),
    };
    update({ ...overlay, views: [...overlay.views, view] });
    setName('');
    setMessage(`Saved "${trimmed}".`);
  };

  const importFile = async (file: File) => {
    const parsed = parseOverlay(await file.text(), datasetId);
    if (!parsed.overlay) {
      setMessage(parsed.error);
      return;
    }
    update(mergeOverlays(overlay, parsed.overlay));
    setMessage(
      [`Imported ${parsed.overlay.views.length} views.`, parsed.warning].filter(Boolean).join(' '),
    );
  };

  return (
    <div className="saved-views">
      <button
        type="button"
        className="link-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        Saved views ({overlay.views.length})
      </button>
      {open && (
        <section id={panelId} className="saved-panel card" aria-label="Saved views">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <label>
              Name for this view{' '}
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </label>{' '}
            <button type="submit" className="secondary" disabled={!name.trim()}>
              Save
            </button>
          </form>
          {message && (
            <p className="muted" role="status">
              {message}
            </p>
          )}
          {overlay.views.length === 0 ? (
            <p className="empty">No saved views for this dataset yet.</p>
          ) : (
            <ul className="saved-list">
              {overlay.views.map((view) => {
                const missing = missingReferences(view, model);
                return (
                  <li key={view.id}>
                    <a
                      href={view.hash}
                      onClick={(event) => {
                        event.preventDefault();
                        navigate(view.hash);
                        setOpen(false);
                      }}
                    >
                      {view.name}
                    </a>
                    {missing.length > 0 && (
                      <span
                        className="badge badge-warning"
                        title="The dataset no longer contains these"
                      >
                        refers to missing {missing.join(', ')}
                      </span>
                    )}
                    <button
                      type="button"
                      className="link-button small"
                      aria-label={`Delete ${view.name}`}
                      onClick={() =>
                        update({ ...overlay, views: overlay.views.filter((item) => item !== view) })
                      }
                    >
                      delete
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="toolbar">
            <button type="button" className="link-button" onClick={() => downloadOverlay(overlay)}>
              Export to a file
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => fileInput.current?.click()}
            >
              Import from a file
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              hidden
              aria-label="Saved views file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importFile(file);
                event.target.value = '';
              }}
            />
          </p>
        </section>
      )}
    </div>
  );
}
