/**
 * The viewer's Content Security Policy: everything comes from the viewer itself, nothing is
 * fetched from elsewhere, and no code is evaluated at run time.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  // workaround: LikeC4 writes its theme colors into style elements at run time.
  "style-src 'self' 'nonce-likec4-theme'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');
