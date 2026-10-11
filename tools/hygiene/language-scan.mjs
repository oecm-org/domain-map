// Flags Hungarian-specific letters so that only English text is committed.
// Usage: node tools/hygiene/language-scan.mjs [files...]   (defaults to all tracked files)
// A line can opt out with the marker "language-scan:allow".
import { readText, resolveTargets } from './files.mjs';
import { HUNGARIAN_LETTERS } from './patterns.mjs';

const ALLOW_MARKER = 'language-scan:allow';

const findings = [];
for (const path of resolveTargets(process.argv.slice(2))) {
  const text = readText(path);
  if (text === null) continue;
  text.split(/\r?\n/).forEach((line, index) => {
    if (HUNGARIAN_LETTERS.test(line) && !line.includes(ALLOW_MARKER)) {
      findings.push(`${path}:${index + 1}: ${line.trim()}`);
    }
  });
}

if (findings.length > 0) {
  console.error('language-scan: non-English text found (this repository is English-only):');
  for (const finding of findings) console.error(`  ${finding}`);
  process.exit(1);
}
