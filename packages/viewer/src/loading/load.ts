import { validateText, type ValidationResult } from '@domain-map/core';
import demoUrl from '../../../../examples/demo/wallet.dataset.yaml?url';

/** Datasets larger than this are refused, to keep the browser responsive. */
export const MAX_DATASET_BYTES = 50 * 1024 * 1024;

export const DEMO_DATASET_NAME = 'wallet.dataset.yaml (demo)';

/** Validates in a worker; falls back to the main thread when workers are unavailable. */
export function validate(text: string): Promise<ValidationResult> {
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(validateText(text));
      return;
    }
    worker.onmessage = (event: MessageEvent<ValidationResult>) => {
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(validateText(text));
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

/** The demo dataset is bundled with the viewer and loaded from the same origin. */
export async function readDemo(): Promise<string> {
  const response = await fetch(demoUrl);
  if (!response.ok) throw new Error(`The demo dataset could not be loaded (${response.status}).`);
  return response.text();
}
