import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY } from '../security.ts';

// The policy is a hard gate of the evaluation (docs/evaluation/README.md#hard-gates). Changing
// it needs an architecture decision record; this test makes such a change deliberate.
describe('the viewer Content Security Policy', () => {
  it('stays unchanged', () => {
    expect(CONTENT_SECURITY_POLICY).toBe(
      [
        "default-src 'none'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "worker-src 'self' blob:",
        "manifest-src 'self'",
        "base-uri 'none'",
        "form-action 'none'",
        "object-src 'none'",
      ].join('; '),
    );
  });

  it('allows no inline code, no evaluation and no WebAssembly', () => {
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/unsafe-inline|unsafe-eval|wasm-unsafe-eval/);
  });
});
