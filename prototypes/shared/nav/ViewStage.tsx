import { useEffect, useRef, useState } from 'react';
import { keyForName, loadView, VIEW_LABELS, type Drive, type ViewName } from './views.ts';

/**
 * The embedded views of earlier rounds, one frame each. A frame stays once opened, so a view
 * keeps its zoom and choices while the reader moves around; the frame then drives the view to
 * the page, through the same search and pickers a reader would use.
 */
export function ViewStage({
  view,
  drive,
  hideDetails,
  onSelect,
  className,
}: {
  view: ViewName | undefined;
  drive: Drive | undefined;
  /** Hides the view's own details panel, for frames that show the details themselves. */
  hideDetails?: (view: ViewName) => boolean;
  /** What the reader selected inside the view, as a page key. */
  onSelect?(key: string): void;
  className?: string;
}) {
  const [opened, setOpened] = useState<ViewName[]>([]);
  const [html, setHtml] = useState<Partial<Record<ViewName, string>>>({});
  const frames = useRef(new Map<ViewName, HTMLIFrameElement>());
  const ready = useRef(new Map<ViewName, Promise<Document>>());
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    if (!view || opened.includes(view)) return;
    setOpened((list) => [...list, view]);
    void loadView(view).then((text) => {
      if (text) setHtml((all) => ({ ...all, [view]: prepare(text, hideDetails?.(view) ?? false) }));
    });
  }, [view, opened, hideDetails]);

  // Drive the view to the page once its frame is ready.
  const driveKey = JSON.stringify(drive);
  const loaded = view ? html[view] !== undefined : false;
  useEffect(() => {
    if (!view || !drive || !loaded) return;
    let current = true;
    const frame = frames.current.get(view);
    if (!frame) return;
    let waiting = ready.current.get(view);
    if (!waiting) {
      waiting = whenLoaded(frame);
      ready.current.set(view, waiting);
    }
    void waiting.then(async (document) => {
      if (current) await steer(document, view, drive);
    });
    return () => {
      current = false;
    };
    // The drive is compared by value: a new object for the same page does not steer again.
  }, [view, driveKey, loaded]);

  // Report what the reader selects in the view: the title of its details panel.
  useEffect(() => {
    if (!view || !loaded) return;
    const frame = frames.current.get(view);
    const waiting = ready.current.get(view) ?? (frame ? whenLoaded(frame) : undefined);
    if (!waiting) return;
    let observer: MutationObserver | undefined;
    let last = '';
    void waiting.then((document) => {
      const report = () => {
        const title = document.querySelector('.details h2')?.textContent?.trim() ?? '';
        if (title === last) return;
        last = title;
        const key = keyForName(title);
        if (key) select.current?.(key);
      };
      observer = new MutationObserver(report);
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    return () => observer?.disconnect();
  }, [view, loaded]);

  return (
    <div className={`view-stage${className ? ` ${className}` : ''}`}>
      {opened.map((name) =>
        html[name] ? (
          <iframe
            key={name}
            ref={(element) => {
              if (element) frames.current.set(name, element);
            }}
            title={VIEW_LABELS[name]}
            srcDoc={html[name]}
            hidden={name !== view}
          />
        ) : (
          name === view && (
            <p key={name} className="view-loading">
              Opening the {VIEW_LABELS[name].toLowerCase()}…
            </p>
          )
        ),
      )}
    </div>
  );
}

/** The built page, with its own title bar line hidden: the frame shows where you are. */
function prepare(html: string, hideDetails: boolean): string {
  const style = `<style>.topbar h1{display:none}${
    hideDetails ? '.workspace>.details{display:none}.workspace{grid-template-columns:1fr}' : ''
  }</style>`;
  return html.replace('</head>', `${style}</head>`);
}

function whenLoaded(frame: HTMLIFrameElement): Promise<Document> {
  return new Promise((resolve) => {
    const check = () => {
      const document = frame.contentDocument;
      if (document && document.readyState === 'complete' && document.querySelector('#root > *')) {
        forwardShortcuts(document);
        resolve(document);
      } else setTimeout(check, 80);
    };
    check();
  });
}

const forwarded = new WeakSet<Document>();

/** Ctrl+K and Ctrl+P reach the frame's own search even while a view has the focus. */
function forwardShortcuts(document: Document) {
  if (forwarded.has(document)) return;
  forwarded.add(document);
  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || (key !== 'k' && key !== 'p')) return;
    event.preventDefault();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key, ctrlKey: event.ctrlKey, metaKey: event.metaKey }),
    );
  });
}

async function waitFor<T>(
  find: () => T | null | undefined,
  timeout = 6000,
): Promise<T | undefined> {
  const start = Date.now();
  for (;;) {
    const found = find();
    if (found) return found;
    if (Date.now() - start > timeout) return undefined;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

/** Sets a form control's value the way typing would, so React inside the frame sees it. */
function setValue(element: HTMLInputElement | HTMLSelectElement, value: string, event: string) {
  const window = element.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  if (!window) return;
  const prototype =
    element.tagName === 'SELECT'
      ? window.HTMLSelectElement.prototype
      : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
  element.dispatchEvent(new window.Event(event, { bubbles: true }));
}

function button(document: Document, selector: string, text: string) {
  return [...document.querySelectorAll<HTMLButtonElement>(selector)].find(
    (item) => item.textContent?.trim() === text,
  );
}

async function steer(document: Document, view: ViewName, drive: Drive) {
  const window = document.defaultView;
  if (!window) return;
  if (drive.type === 'flow') {
    const picker = await waitFor(() => document.querySelector<HTMLSelectElement>('#flow-pick'));
    if (picker && picker.value !== drive.id) setValue(picker, drive.id, 'change');
    return;
  }
  if (drive.type === 'component') {
    const search = await waitFor(() =>
      document.querySelector<HTMLInputElement>('input[aria-label="Find a component"]'),
    );
    if (!search) return;
    setValue(search, drive.name, 'input');
    (await waitFor(() => button(document, '.search-results button', drive.name)))?.click();
    return;
  }
  // The overview and a domain start from the landscape of the C4 diagram.
  if (view !== 'c4') return;
  (await waitFor(() => button(document, '.segmented button', 'Landscape')))?.click();
  if (drive.type === 'domain') {
    // Let the landscape replace the view that was there.
    await new Promise((resolve) => setTimeout(resolve, 400));
    const node = await waitFor(() =>
      [...document.querySelectorAll<HTMLElement>('.react-flow__node')].find((item) =>
        item.textContent?.includes(drive.name),
      ),
    );
    node?.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }));
  }
}
