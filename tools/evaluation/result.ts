import type { Area } from './common.ts';
import type { LicenseVerdict } from './licenses.ts';

export const RESULT_VERSION = 1;

export interface Gate {
  passed: boolean;
  detail: string;
}

export interface Measurement {
  value: number;
  unit: string;
}

/** What npm run eval measures for one checkout; npm run eval:report combines these files. */
export interface EvaluationResult {
  resultVersion: typeof RESULT_VERSION;
  id: string;
  area?: Area;
  branch: string;
  commit: string;
  measuredAt: string;
  environment: {
    node: string;
    os: string;
    cpu: string;
    memoryGb: number;
    playwright: string;
    browser: string;
  };
  gates: {
    offline: Gate;
    noUnsafeEval: Gate;
    licenses: Gate;
    singleReact: Gate;
    journeys: Gate;
  };
  bundle?: {
    files: number;
    totalKb: number;
    totalGzipKb: number;
    initialKb: number;
    initialGzipKb: number;
    /** Occurrences of eval( and new Function( in the built code, for information. */
    evalLikeConstructs: number;
    /**
     * Scripts and style sheets loaded until the default views drew the demo's overview, and
     * then a flow too, gzip-compressed.
     */
    untilDrawn?: { overviewGzipKb: number; flowGzipKb: number; files: number };
  };
  contentSecurityPolicy?: string;
  licenses?: (BundledLicense & { verdict: LicenseVerdict })[];
  react?: {
    /** Versions per package, as bundled. */
    bundled: Record<string, string[]>;
    /** Install locations per package; more than one means more than one React. */
    installed: Record<string, string[]>;
  };
  journeys?: {
    passed: number;
    failed: number;
    flaky: number;
    skipped: number;
    byFile: Record<string, { passed: number; failed: number; skipped: number }>;
    /**
     * Journeys per renderer ("graph:c4", "flow:list", "data:er", "contract:raw", "deployment:matrix"), from the "[<renderer>]" in
     * their titles.
     */
    byRenderer?: Record<string, { passed: number; failed: number; skipped: number }>;
    failures: { title: string; message: string }[];
  };
  scale?: {
    status: 'passed' | 'failed' | 'skipped' | 'not-run';
    measurements: Record<string, Measurement>;
  };
  integration: {
    adapterPaths: string[];
    adapterLines: number;
    /** Comments marked "workaround:" in the adapter code. */
    workarounds: number;
    /**
     * Lines added and removed outside the adapter, compared to main (lockfile, docs and unit
     * tests excluded).
     */
    changedLinesOutsideAdapter: number;
    addedDependencies: Record<string, string>;
    overrides: number;
    patches: number;
  };
  maintenance?: {
    name: string;
    latest?: string;
    released?: string;
    license?: string;
    maintainers?: number;
    deprecated?: string;
    error?: string;
  }[];
}

interface BundledLicense {
  name: string;
  version: string;
  license: string;
}
