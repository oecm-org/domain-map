import {
  buildModel,
  createSearchIndex,
  type DatasetModel,
  type SearchIndex,
  type ValidationResult,
} from '@domain-map/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  demoById,
  demoLabel,
  fileName,
  fixedDataset,
  readDemo,
  readFile,
  readServed,
  validate,
} from '../loading/load.ts';

export interface OpenDataset {
  /** File name, or the demo label. */
  name: string;
  result: ValidationResult;
  /** Present once the dataset can be shown. */
  model?: DatasetModel;
  search?: SearchIndex;
  /** True when the user chose to open a dataset despite semantic errors. */
  degraded: boolean;
  /** The id of the demo it is, if it is one. */
  demo?: string;
}

export type DatasetState =
  | { status: 'empty' }
  | { status: 'loading'; name: string; demo?: string }
  | { status: 'failed'; name: string; message: string }
  /** Validation found errors; the diagnostics are shown first. */
  | { status: 'invalid'; dataset: OpenDataset }
  | { status: 'ready'; dataset: OpenDataset };

interface DatasetActions {
  state: DatasetState;
  /**
   * True when this copy of the viewer was deployed with its dataset: it opens that one on its own
   * and offers no other, neither files nor demos.
   */
  fixed: boolean;
  /** Reads the deployed dataset again, after it could not be opened. */
  openFixed(): void;
  openFile(file: File): void;
  /** Opens one of the bundled demos by its id. */
  openDemo(id: string): void;
  openAnyway(): void;
  close(): void;
}

const DatasetContext = createContext<DatasetActions | undefined>(undefined);

/** The deployed dataset's URL, read once from the page. */
const FIXED = typeof document === 'undefined' ? undefined : fixedDataset();

export function DatasetProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DatasetState>(
    FIXED ? { status: 'loading', name: fileName(FIXED) } : { status: 'empty' },
  );

  const load = useCallback((name: string, read: () => Promise<string>, demo?: string) => {
    setState({ status: 'loading', name, ...(demo ? { demo } : {}) });
    read()
      .then(validate)
      .then((result) => {
        const dataset: OpenDataset = { name, result, degraded: false, ...(demo ? { demo } : {}) };
        if (result.summary.errors > 0) {
          setState({ status: 'invalid', dataset });
          return;
        }
        setState({ status: 'ready', dataset: withModel(dataset) });
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        setState({ status: 'failed', name, message });
      });
  }, []);

  const openFixed = useCallback(() => {
    if (FIXED) load(fileName(FIXED), () => readServed(FIXED));
  }, [load]);
  // The deployed dataset opens at once, and only once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    openFixed();
  }, [openFixed]);

  const actions = useMemo<DatasetActions>(
    () => ({
      state,
      fixed: FIXED !== undefined,
      openFixed,
      openFile: (file) => load(file.name, () => readFile(file)),
      openDemo: (id) => {
        const demo = demoById(id);
        if (demo) load(demoLabel(demo), () => readDemo(demo), demo.id);
      },
      openAnyway: () => {
        if (state.status !== 'invalid' || !state.dataset.result.dataset) return;
        setState({ status: 'ready', dataset: withModel({ ...state.dataset, degraded: true }) });
      },
      close: () => setState({ status: 'empty' }),
    }),
    [state, load, openFixed],
  );

  return <DatasetContext.Provider value={actions}>{children}</DatasetContext.Provider>;
}

export function useDataset(): DatasetActions {
  const context = useContext(DatasetContext);
  if (!context) throw new Error('useDataset must be used inside DatasetProvider');
  return context;
}

/** The model of the open dataset; only valid inside views that render in the ready state. */
export function useModel(): { dataset: OpenDataset; model: DatasetModel; search: SearchIndex } {
  const { state } = useDataset();
  if (state.status !== 'ready' || !state.dataset.model || !state.dataset.search) {
    throw new Error('useModel needs an open dataset');
  }
  return { dataset: state.dataset, model: state.dataset.model, search: state.dataset.search };
}

function withModel(dataset: OpenDataset): OpenDataset {
  if (!dataset.result.dataset) return dataset;
  const model = buildModel(dataset.result.dataset);
  return { ...dataset, model, search: createSearchIndex(model) };
}
