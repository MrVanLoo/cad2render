import { expect, test, type Page } from '@playwright/test';
import type { TabName } from '../src/app/Tabs';

/**
 * Opens a settings tab. A dispatched click skips Playwright's wait for a still, responsive page,
 * which Chromium on CI (software WebGL) can't give while it previews. a11y.spec.ts opens the tabs
 * with a real mouse and keyboard.
 */
export async function openTab(page: Page, name: TabName): Promise<void> {
  const tab = page.getByRole('tab', { name, exact: true });
  await tab.dispatchEvent('click');
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/**
 * Skips a test in CI's Chromium, which draws WebGL in software and takes over a minute to load a
 * page. WebKit on CI, and Chrome on a Mac, still run it.
 */
export function skipInCiChromium(): void {
  test.skip(!!process.env.CI && !test.info().project.name.startsWith('webkit'), 'software WebGL on CI is slow; WebKit on CI and local runs cover this');
}

/** Render (or Stop), Save PNG, the progress bar and the whole picture are in the window, and the page doesn't scroll. */
export async function expectControlsInView(page: Page, label: string): Promise<void> {
  // Motion shows its own picture and buttons in the same place.
  const motion = await page.getByTestId('motion-canvas').isVisible();
  for (const [name, what] of motion ? ([
    ['picture', page.getByTestId('motion-canvas')],
    ['Make', page.getByRole('button', { name: /^Make (video|picture)$/ })],
    ['progress', page.getByTestId('motion-progress')],
  ] as const) : ([
    ['picture', page.getByTestId('canvas')],
    ['Render or Stop', page.getByRole('button', { name: /^(Render|Stop)$/ })],
    ['Save PNG', page.getByRole('button', { name: 'Save PNG' })],
    ['progress', page.getByTestId('progress')],
  ] as const)) {
    await expect(what, `${name}, ${label}`).toBeInViewport({ ratio: 1 });
  }
  const over = await page.evaluate(() => {
    const d = document.documentElement;
    return { x: d.scrollWidth - d.clientWidth, y: d.scrollHeight - d.clientHeight };
  });
  expect(over, label).toEqual({ x: 0, y: 0 });
}
