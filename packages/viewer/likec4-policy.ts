/**
 * The header policy for the LikeC4 page that the viewer's server serves under /likec4/ (ADR
 * 0005). It is a ceiling: the page carries its own policy, which allows its inline scripts only
 * by hash, and a browser enforces both. Every other path keeps the viewer's policy.
 */
export const LIKEC4_PAGE_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  "connect-src 'none'",
  'worker-src blob:',
  "manifest-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');
