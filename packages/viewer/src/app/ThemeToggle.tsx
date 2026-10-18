import { useState } from 'react';
import { nextTheme, readTheme, saveTheme, type ThemeChoice } from './theme.ts';

const LABELS: Record<ThemeChoice, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

/** A button in the top bar that steps through the themes: the system's, light and dark. */
export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>(readTheme);
  const next = nextTheme(choice);
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Theme: ${choice === 'auto' ? 'as the system' : LABELS[choice].toLowerCase()}. Switch to ${next === 'auto' ? 'the system' : LABELS[next].toLowerCase()}`}
      title="Theme"
      onClick={() => {
        saveTheme(next);
        setChoice(next);
      }}
    >
      <svg width={15} height={15} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth={2} />
        <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
      </svg>
      {LABELS[choice]}
    </button>
  );
}
