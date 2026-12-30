// WCAG 2.1 AA checks: axe-core scans in both themes, before and after loading a GLB, plus
// keyboard reachability, the live regions and reduced motion. None of this needs the GPU (no
// render is started), so it runs on CI like the rest. VoiceOver still needs a human (README,
// "Accessibility").
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { TABS } from '../src/app/Tabs';
import { smokeModel } from './make-glb';
import { openTab } from './ui';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function open(page: Page): Promise<string[]> {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  const url = test.info().project.use.baseURL;
  if (!url) throw new Error('project has no baseURL');
  await page.goto(url);
  await page.waitForLoadState('load');
  return pageErrors;
}

async function loadModel(page: Page): Promise<void> {
  const glb = await smokeModel();
  await page.getByTestId('file-input').setInputFiles({ name: 'smoke.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(glb) });
  await expect(page.getByTestId('part-row')).toHaveCount(4);
}

/** Runs axe and fails on serious or critical violations; attaches the full result either way. */
async function scan(page: Page, label: string): Promise<void> {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  await test.info().attach(`axe-${label}.json`, { body: JSON.stringify(result.violations, null, 2), contentType: 'application/json' });
  const summary = result.violations.map((v) => `${v.id}/${v.impact ?? '?'}×${v.nodes.length}`).join(', ') || 'none';
  console.log(`axe ${test.info().project.name} ${label}: ${result.passes.length} rules pass; violations: ${summary}`);
  const bad = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `    ${n.target.join(' ')}: ${n.failureSummary ?? ''}`).join('\n')}`);
  expect(bad, `axe ${label}`).toEqual([]);
}

// One page load for both themes: setting data-theme, as the Theme buttons do, restyles the page
// live without a click that a busy page would answer late (theme.spec.ts clicks them). On CI, Chromium
// draws WebGL in software (SwiftShader), page loads take a minute or more, and with depth of field
// and the transparent background on the preview keeps it too busy to answer axe in time, so that
// third scan runs locally and in WebKit only. The DOM it checks is the same in both engines.
// axe skips what is hidden, so each tab is opened for its scan. For the same reason as above, CI's
// Chromium scans only Render on the empty page, and Parts with a model.
test('axe: no serious or critical violations, light and dark', async ({ page, browserName }) => {
  test.setTimeout(420_000);
  const schemes = ['light', 'dark'] as const;
  const scanBoth = async (label: string): Promise<void> => {
    for (const scheme of schemes) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), scheme);
      await scan(page, `${scheme}-${label}`);
    }
  };
  const errors = await open(page);
  const slow = !!process.env.CI && browserName === 'chromium';
  for (const name of slow ? (['Render'] as const) : TABS) {
    await openTab(page, name);
    await scanBoth(`empty-${name}`);
  }

  await loadModel(page);
  await openTab(page, 'Parts');
  await scanBoth('model');

  if (!slow) {
    // The controls that only show up with options on: aperture, focus note, transparent note.
    // Notes, with one to check.
    const setup = { schemaVersion: 2, overrides: { Gone: { family: 'brass' } }, colorOverrides: {} };
    await page.getByTestId('file-input').setInputFiles([
      { name: 'smoke.renderbooth.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(setup)) },
      { name: 'smoke.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(await smokeModel()) },
    ]);
    await expect(page.getByTestId('notes')).toContainText('No part matches 1 saved override(s): Gone.');
    await scanBoth('notes');
    await openTab(page, 'Camera');
    await page.getByTestId('dof').check();
    await expect(page.getByTestId('fstop')).toBeVisible();
    await scanBoth('focus');
    await openTab(page, 'Scene');
    await page.getByTestId('background').selectOption('transparent');
    await expect(page.getByTestId('transparent-note')).toBeVisible();
    await scanBoth('options');
  }
  expect(errors).toEqual([]);
});

/** Tabs from the top of the page and returns each stop as "tag:name". */
async function tabStops(page: Page, n: number): Promise<string[]> {
  const stops: string[] = [];
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return '';
        const name = el.getAttribute('aria-label') ?? (el.closest('label')?.textContent ?? el.textContent ?? '').trim();
        return `${el.tagName.toLowerCase()}:${name}`;
      }),
    );
  }
  return stops;
}

const outline = (page: Page, selector: string): Promise<string> =>
  page.locator(selector).first().evaluate((el) => getComputedStyle(el).outlineStyle);

test('keyboard: open, the drop-zone button and the canvas are reachable in order, with a focus ring', async ({ page, browserName }) => {
  const errors = await open(page);
  if (browserName === 'webkit') {
    // WebKit, like Safari by default, tabs only to text fields, selects and tabindex elements;
    // buttons and the file input need Option-Tab or Safari's "Press Tab to highlight each item"
    // (README, "Accessibility"). Check each stop takes focus instead of walking the Tab order.
    for (const el of [page.getByTestId('file-input'), page.getByRole('button', { name: 'Choose a file…' }), page.getByTestId('canvas')]) {
      await el.focus();
      await expect(el).toBeFocused();
    }
    await page.getByTestId('file-input').focus();
  } else {
    const stops = await tabStops(page, 11); // two more in a build without HDRIs, whose lighting note comes first
    const at = (re: RegExp): number => stops.findIndex((s) => re.test(s));
    const msg = stops.join(' | ');
    expect(at(/^input:Open GLB, robot or setup/), msg).toBe(0);
    expect(at(/^button:Choose a file/), msg).toBeGreaterThan(0);
    expect(at(/^canvas:Render preview/), msg).toBeGreaterThan(at(/^button:Choose a file/));
    await page.getByTestId('file-input').focus();
  }
  // The file input is visually hidden; its label draws the ring.
  expect(await outline(page, 'label.button')).not.toBe('none');

  // Arrow keys orbit: the view becomes custom, so no view preset stays pressed.
  await openTab(page, 'Camera');
  const view = page.getByRole('group', { name: 'View' });
  await expect(view.getByRole('button', { pressed: true })).toHaveCount(1);
  await page.getByTestId('canvas').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(view.getByRole('button', { pressed: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});


test('settings tabs: one Tab stop, arrow keys, Home and End, and the mouse', async ({ page }) => {
  const errors = await open(page);
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const shown = page.getByRole('tabpanel');
  await expect(tab('Parts')).toHaveAttribute('aria-selected', 'true');
  await expect(shown).toHaveCount(1);
  await expect(shown).toHaveAccessibleName('Parts');

  await tab('Motion').focus();
  await page.keyboard.press('ArrowRight'); // wraps
  await expect(tab('Render')).toBeFocused();
  await expect(shown).toHaveAccessibleName('Render');
  await page.keyboard.press('End');
  await expect(tab('Motion')).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await expect(tab('Camera')).toBeFocused();
  await expect(shown).toHaveAccessibleName('Camera');
  expect(await outline(page, '[role=tab]:focus')).not.toBe('none');
  // Only the open tab takes a Tab stop, so its panel comes next.
  expect(await page.getByRole('tab').evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex === 0).length)).toBe(1);

  await tab('Lighting').click();
  await expect(page.getByTestId('key-light')).toBeVisible();
  await expect(shown).toHaveCount(1);
  expect(errors).toEqual([]);
});

// Labels, table headers, live regions and reduced motion share one page load (see above).
test('names, table headers, live regions and reduced motion', async ({ page }) => {
  test.setTimeout(300_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await open(page);

  // A bad file: the error goes to the alert region.
  await page.getByTestId('file-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  await expect(page.getByRole('alert')).toContainText('Drop a .glb file');

  // Depth of field before the model: once a model is in, CI's Chromium answers clicks slowly.
  await openTab(page, 'Camera');
  await page.getByTestId('dof').check();
  await loadModel(page);

  // A select's name includes its value ("Aperture f/2.8"), so match the start.
  await expect(page.getByLabel(/^Aperture/)).toHaveAttribute('data-testid', 'fstop');
  await expect(page.getByLabel(/^Environment/)).toHaveAttribute('data-testid', 'environment');
  await expect(page.getByLabel(/^Background/)).toHaveAttribute('data-testid', 'background');
  // Up axis: a named select with its help text as the description, reachable from the keyboard.
  await openTab(page, 'Render');
  const upAxis = page.getByLabel(/^Up axis/);
  await expect(upAxis).toHaveAttribute('data-testid', 'up-axis');
  await expect(upAxis).toHaveAccessibleDescription(/lying flat or on its side/);
  await upAxis.focus();
  await expect(upAxis).toBeFocused();
  expect(await outline(page, '[data-testid=up-axis]:focus-visible, [data-testid=up-axis]:focus')).not.toBe('none');
  await expect(page.getByLabel(/^Depth of field/)).toHaveAttribute('data-testid', 'dof');
  await expect(page.getByLabel('Open GLB, robot or setup…')).toHaveAttribute('data-testid', 'file-input');
  await expect(page.getByLabel('Render progress')).toBeVisible();

  await openTab(page, 'Parts');
  const table = page.getByRole('table'); // still a table to a screen reader, though its rows are blocks
  await expect(table.getByRole('columnheader')).toHaveText(['Part', 'Material', 'Why', 'Override']);
  await expect(table.getByRole('rowheader')).toHaveCount(4);
  await expect(page.getByLabel('Tint for Base plate')).toBeVisible();

  // No control without a name (axe checks this too; this names the culprit directly).
  const unnamed = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('input, select, button, textarea, canvas[tabindex]')]
      .filter((el) => {
        const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el as HTMLInputElement).labels?.length;
        return !labelled && !(el.tagName === 'BUTTON' && el.textContent?.trim());
      })
      .map((el) => el.outerHTML.slice(0, 120)),
  );
  expect(unnamed).toEqual([]);

  // Live regions: the sample counter and progress bar stay silent; the render announcement is
  // live and empty while previewing (it changes only when a render starts or ends).
  const live = await page.evaluate(() => {
    const inLive = (sel: string): boolean => !!document.querySelector(sel)?.closest('[role=status], [role=alert], [aria-live]');
    return { samples: inLive('[data-testid=samples]'), progress: inLive('progress'), announce: inLive('[data-testid=render-announcement]') };
  });
  expect(live).toEqual({ samples: false, progress: false, announce: true });
  await expect(page.getByTestId('render-announcement')).toHaveText('');

  // Reduced motion: nothing animates.
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(errors).toEqual([]);
});
