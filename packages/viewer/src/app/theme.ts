/** The reader's choice of colors: the system's, or always light or dark. */
export type ThemeChoice = 'auto' | 'light' | 'dark';

const KEY = 'domainmap.theme';
const CHOICES: readonly ThemeChoice[] = ['auto', 'light', 'dark'];

/** The choice this browser remembers, or the system's when there is none or no storage. */
export function readTheme(): ThemeChoice {
  try {
    const kept = window.localStorage.getItem(KEY);
    return CHOICES.includes(kept as ThemeChoice) ? (kept as ThemeChoice) : 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * Sets the theme on the document: the style sheet follows the system unless `data-theme` names
 * a choice (styles.css). It runs before the first render, so the page never shows the other one.
 */
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'auto') delete root.dataset['theme'];
  else root.dataset['theme'] = choice;
}

export function saveTheme(choice: ThemeChoice): void {
  applyTheme(choice);
  try {
    if (choice === 'auto') window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, choice);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

/** The choice after this one: auto, light, dark and round again. */
export function nextTheme(choice: ThemeChoice): ThemeChoice {
  return CHOICES[(CHOICES.indexOf(choice) + 1) % CHOICES.length] ?? 'auto';
}
