// Conventional Commits with project scopes and a few hygiene rules for a public history.
import { HUNGARIAN_LETTERS } from './tools/hygiene/patterns.mjs';

const SCOPES = [
  'schema',
  'core',
  'cli',
  'viewer',
  'graph',
  'contracts',
  'demo',
  'eval',
  'proto',
  'docs',
  'deps',
  'ci',
  'release',
  'repo',
];

// Issue-tracker keys from other systems (such as "KEY-123") must not reach the public history.
const TRACKER_KEY = /\b[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/g;
// Prefixes of technical identifiers that merely look like tracker keys (UTF-8, RFC-2606, ...).
const ALLOWED_KEY_PREFIXES = new Set([
  'AES',
  'AGPL',
  'BY',
  'CVE',
  'CWE',
  'ECMA',
  'EPL',
  'ES',
  'GPL',
  'ISO',
  'LGPL',
  'MPL',
  'OFL',
  'RFC',
  'SHA',
  'UTF',
  'WCAG',
]);

export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [
    {
      rules: {
        'header-ascii': ({ header }) => [
          /^[\x20-\x7e]*$/.test(header ?? ''),
          'the header must use printable ASCII characters only',
        ],
        'english-only': ({ raw }) => [
          !HUNGARIAN_LETTERS.test(raw ?? ''),
          'commit messages must be written in English',
        ],
        'no-tracker-keys': ({ raw }) => {
          const keys = (raw ?? '').match(TRACKER_KEY) ?? [];
          const offending = keys.filter((key) => !ALLOWED_KEY_PREFIXES.has(key.split('-')[0]));
          return [
            offending.length === 0,
            `remove issue-tracker references: ${offending.join(', ')}`,
          ];
        },
      },
    },
  ],
  rules: {
    'scope-enum': [2, 'always', SCOPES],
    'scope-case': [2, 'always', 'lower-case'],
    'header-ascii': [2, 'always'],
    'english-only': [2, 'always'],
    'no-tracker-keys': [2, 'always'],
  },
};
