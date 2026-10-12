import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The single-React gate of the evaluation runs only with `npm run eval`; this check of the
// lockfile runs with every `npm test`, so that a dependency cannot bring in a second copy.
const lock = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', '..', '..', 'package-lock.json'), 'utf8'),
) as { packages: Record<string, unknown> };
const paths = Object.keys(lock.packages);

describe('the installed packages', () => {
  it('install react and react-dom once', () => {
    for (const name of ['react', 'react-dom']) {
      const copies = paths.filter((path) => path.endsWith(`node_modules/${name}`));
      expect(copies, name).toEqual([`node_modules/${name}`]);
    }
  });

  it('keep LikeC4 out of the workspace, which would bring its own React', () => {
    expect(paths.filter((path) => /node_modules\/(likec4|@likec4\/)/.test(path))).toEqual([]);
  });
});
