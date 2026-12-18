import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { thirdPartyNoticesPlugin } from './notices.ts';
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
  plugins: [react(), contentSecurityPolicy(), thirdPartyNoticesPlugin()],
  build: {
    target: 'es2022',
    license: true,
    // The validator chunks (the worker and the main-thread fallback) carry the compiled OECM
    // schemas and load only when a model is validated; check:bundle guards the first load.
    chunkSizeWarningLimit: 800,
    // What the first view needs stays in the entry file. Modules that the entry shares with
    // several lazily loaded diagrams would otherwise go to a common chunk, which compresses worse.
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'index', tags: ['$initial'] }] } },
    },
  },
  worker: { format: 'es' },
});
