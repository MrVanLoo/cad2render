import { describe, expect, it } from 'vitest';
import { THEME_KEY, savedTheme, saveTheme } from './theme';

const store = (init: Record<string, string> = {}) => {
  const data = new Map(Object.entries(init));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const blocked = (): never => {
  throw new Error('SecurityError');
};

describe('theme', () => {
  it('is dark until the student picks light', () => {
    expect(savedTheme(() => store())).toBe('dark');
    expect(savedTheme(() => store({ [THEME_KEY]: 'nonsense' }))).toBe('dark');
  });
  it('remembers the choice', () => {
    const s = store();
    saveTheme('light', () => s);
    expect(savedTheme(() => s)).toBe('light');
    saveTheme('dark', () => s);
    expect(savedTheme(() => s)).toBe('dark');
  });
  it('works when the browser blocks storage', () => {
    expect(savedTheme(blocked)).toBe('dark');
    expect(() => saveTheme('light', blocked)).not.toThrow();
  });
});
