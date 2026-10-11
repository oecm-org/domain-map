// Rejects files and commit messages that contain terms from a private denylist.
// The list must live outside the repository: point DOMAINMAP_DENYLIST at a UTF-8 file
// with one term per line ('#' starts a comment). Matching is case-insensitive.
// Usage: node tools/hygiene/denylist-scan.mjs [files...]   (defaults to all tracked files)
import { readText, resolveTargets } from './files.mjs';

const listPath = process.env.DOMAINMAP_DENYLIST;
if (!listPath) {
  console.warn('denylist-scan: DOMAINMAP_DENYLIST is not set, skipping.');
  process.exit(0);
}

const list = readText(listPath);
if (list === null) {
  console.error(`denylist-scan: cannot read DOMAINMAP_DENYLIST file: ${listPath}`);
  process.exit(1);
}

const terms = list
  .split(/\r?\n/)
  .map((line) => line.replace(/#.*/, '').trim().toLowerCase())
  .filter(Boolean);

const findings = [];
for (const path of resolveTargets(process.argv.slice(2))) {
  const lowerPath = path.toLowerCase();
  for (const term of terms) {
    if (lowerPath.includes(term)) findings.push(`${path}: path contains "${term}"`);
  }
  const text = readText(path);
  if (text === null) continue;
  text.split(/\r?\n/).forEach((line, index) => {
    const lowerLine = line.toLowerCase();
    for (const term of terms) {
      if (lowerLine.includes(term)) findings.push(`${path}:${index + 1}: contains "${term}"`);
    }
  });
}

if (findings.length > 0) {
  console.error('denylist-scan: denylisted terms found:');
  for (const finding of findings) console.error(`  ${finding}`);
  process.exit(1);
}
