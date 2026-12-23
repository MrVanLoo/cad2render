// Dark or light. The booth opens in dark whatever the computer is set to (Bill, 2026-12-23), and a
// student's own choice is kept in this browser only. The theme is page color and nothing else: it
// never reaches the renderer, the saved PNG or the setup file.
export type Theme = 'dark' | 'light';
export const DEFAULT_THEME: Theme = 'dark';
export const THEME_KEY = 'render-booth-theme';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Reading localStorage itself can throw (blocked site data), so callers pass a getter. */
export function savedTheme(store: () => Store): Theme {
  try {
    return store().getItem(THEME_KEY) === 'light' ? 'light' : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(theme: Theme, store: () => Store): void {
  try {
    store().setItem(THEME_KEY, theme);
  } catch {
    // Not remembered; the switch still works for this visit.
  }
}
