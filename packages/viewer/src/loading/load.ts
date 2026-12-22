import { DATASET_META, type ValidationResult } from '@domain-map/core';
import walletUrl from '../../../../examples/demo/wallet.oecm.yaml?url';
import groceryUrl from '../../../../examples/grocery/grocery.oecm.yaml?url';
import libraryUrl from '../../../../examples/library/library.oecm.yaml?url';
import marketplaceUrl from '../../../../examples/marketplace/marketplace.oecm.yaml?url';

/** Datasets larger than this are refused, to keep the browser responsive. */
export const MAX_DATASET_BYTES = 50 * 1024 * 1024;

export interface Demo {
  /** The value of the dataset parameter that opens it. */
  id: string;
  name: string;
  /** How much it shows, from the simplest. */
  level: string;
  summary: string;
  file: string;
  url: string;
}

/**
 * The demos bundled with the viewer, from the simplest to the richest. The wallet keeps the id
 * "demo" it always had, so that existing links open it.
 */
export const DEMOS: readonly Demo[] = [
  {
    id: 'library',
    name: 'Town library',
    level: 'Simple',
    summary: 'Three layers: a web front end, an API and a database, on two servers.',
    file: 'library.oecm.yaml',
    url: libraryUrl,
  },
  {
    id: 'grocery',
    name: 'Online grocery',
    level: 'Medium',
    summary:
      'Thirteen components in three domains, an event bus and card payments, in one cloud account with staging.',
    file: 'grocery.oecm.yaml',
    url: groceryUrl,
  },
  {
    id: 'demo',
    name: 'Multi-currency wallet',
    level: 'Advanced',
    summary:
      'Half in the cloud, half on premises: flows with retries and callbacks, contracts, data snapshots and coverage.',
    file: 'wallet.oecm.yaml',
    url: walletUrl,
  },
  {
    id: 'marketplace',
    name: 'Online marketplace',
    level: 'Large',
    summary:
      'About 230 components in twelve domains, talking over APIs and an event bus: how a large system reads.',
    file: 'marketplace.oecm.yaml',
    url: marketplaceUrl,
  },
];

export function demoById(id: string | null | undefined): Demo | undefined {
  return DEMOS.find((demo) => demo.id === id);
}

/** The name a demo is shown under, like a file's name. */
export function demoLabel(demo: Demo): string {
  return `${demo.file} (demo)`;
}

/**
 * Validates in a worker; falls back to the main thread when workers are unavailable. Either way
 * the validator, which holds the OECM schemas, is loaded only when a model is opened.
 */
export function validate(text: string): Promise<ValidationResult> {
  const here = async () => (await import('./validate-here.ts')).validateText(text);
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(here());
      return;
    }
    worker.onmessage = (event: MessageEvent<ValidationResult>) => {
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(here());
    };
    worker.postMessage({ text });
  });
}

export async function readFile(file: File): Promise<string> {
  if (file.size > MAX_DATASET_BYTES) {
    throw new Error(
      `${file.name} is ${Math.round(file.size / 1048576)} MB; the limit is ${MAX_DATASET_BYTES / 1048576} MB.`,
    );
  }
  return file.text();
}

/** The demo models are bundled with the viewer and loaded from the same origin. */
export async function readDemo(demo: Demo): Promise<string> {
  const response = await fetch(demo.url);
  if (!response.ok) throw new Error(`The demo model could not be loaded (${response.status}).`);
  return response.text();
}

/**
 * The dataset this copy of the viewer opens on its own, as a URL relative to the page, when it
 * was deployed with one (`domain-map site`); such a copy has no start page and no demos.
 */
export function fixedDataset(page: Document = document): string | undefined {
  const url = page.querySelector(`meta[name="${DATASET_META}"]`)?.getAttribute('content')?.trim();
  return url ? url : undefined;
}

/** The name a dataset at a URL is shown under until it is read: its file name. */
export function fileName(url: string): string {
  return url.split(/[?#]/)[0]?.split('/').pop() || url;
}

/**
 * Reads the dataset served next to the viewer. The browser asks the server again each time, so a
 * new revision of the dataset shows on the next load.
 */
export async function readServed(url: string): Promise<string> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`the server answered ${response.status}.`);
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > MAX_DATASET_BYTES) {
    throw new Error(
      `it is ${Math.round(length / 1048576)} MB; the limit is ${MAX_DATASET_BYTES / 1048576} MB.`,
    );
  }
  return response.text();
}
