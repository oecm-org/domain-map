#!/usr/bin/env node
// Stands in for a Claude Code that is not signed in.
if (process.argv.includes('--version')) {
  process.stdout.write('0.0.0 (failing)\n');
  process.exit(0);
}
process.stderr.write('Not logged in. Run claude to sign in.\n');
process.exit(1);
