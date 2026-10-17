import { describe, expect, it } from 'vitest';
import { isMissingPart } from '../src/app/PageBoundary.tsx';

describe('a page that failed', () => {
  it('tells a part that could not be loaded from other errors', () => {
    expect(
      isMissingPart(
        new TypeError('Failed to fetch dynamically imported module: https://example.com/a.js'),
      ),
    ).toBe(true);
    expect(isMissingPart(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isMissingPart(new Error('Unable to preload CSS for /assets/a.css'))).toBe(true);
    expect(isMissingPart(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(
      false,
    );
  });
});
