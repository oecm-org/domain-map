import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { CONTENT_SECURITY_POLICY } from './security.ts';

/** Adds the Content Security Policy as the first element of <head> in production builds. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'domain-map-content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  // workaround: Vite's license list fails on packages that ship a LICENSES directory.
  build: { target: 'es2022', license: false },
  worker: { format: 'es' },
});
