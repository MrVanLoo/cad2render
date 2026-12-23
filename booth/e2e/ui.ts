import { expect, type Page } from '@playwright/test';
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
