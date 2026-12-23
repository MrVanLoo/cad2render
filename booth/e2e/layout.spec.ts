// The one-screen layout (ADR 0010): the whole picture and the Render button stay in view, for every
// output shape, with many parts, during a render, and in a small window.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { bigModel, smokeModel } from './make-glb';
import { TABS } from '../src/app/Tabs';
import { openTab } from './ui';

async function open(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  const url = test.info().project.use.baseURL;
  if (!url) throw new Error('project has no baseURL');
  await page.goto(url);
  await page.waitForLoadState('load');
}

const overflow = (page: Page): Promise<{ x: number; y: number }> =>
  page.evaluate(() => {
    const d = document.documentElement;
    return { x: d.scrollWidth - d.clientWidth, y: d.scrollHeight - d.clientHeight };
  });

async function box(page: Page, what: ReturnType<Page['locator']>): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await what.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
}

test('MacBook Air size: slide, 4:5 and square pictures show whole, with Render in view', async ({ page }) => {
  await open(page, 1470, 800);
  await openTab(page, 'Render');
  for (const [id, ratio] of [['slide_16x9', 16 / 9], ['portfolio_4x5', 4 / 5], ['square', 1]] as const) {
    await page.getByLabel(/^Output/).selectOption(id);
    const canvas = page.getByTestId('canvas');
    await expect.poll(async () => { const b = await box(page, canvas); return b.width / b.height; }).toBeCloseTo(ratio, 1);
    const pic = await box(page, canvas);
    const render = await box(page, page.getByRole('button', { name: 'Render', exact: true }));
    expect(pic.height, id).toBeGreaterThan(400);
    expect(pic.y + pic.height, id).toBeLessThanOrEqual(render.y);
    expect(render.y + render.height, id).toBeLessThan(800);
    expect(await overflow(page), id).toEqual({ x: 0, y: 0 });
  }
});

/** Render (or Stop), Save PNG, the progress bar and the whole picture are in the window, and the page doesn't scroll. */
async function expectControlsInView(page: Page, label: string): Promise<void> {
  for (const [name, what] of [
    ['picture', page.getByTestId('canvas')],
    ['Render or Stop', page.getByRole('button', { name: /^(Render|Stop)$/ })],
    ['Save PNG', page.getByRole('button', { name: 'Save PNG' })],
    ['progress', page.getByTestId('progress')],
  ] as const) {
    await expect(what, `${name}, ${label}`).toBeInViewport({ ratio: 1 });
  }
  expect(await overflow(page), label).toEqual({ x: 0, y: 0 });
}

test('a render keeps going while tabs change, with its controls in view and every choice kept', async ({ page, browserName }) => {
  test.skip(!!process.env.CI && browserName === 'chromium', 'software WebGL on CI is too slow for a render; WebKit on CI and local runs cover this');
  await open(page, 1470, 800);
  await expectControlsInView(page, 'no model');
  await page.getByTestId('file-input').setInputFiles({ name: 'many.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(await bigModel(20_000, 40)) });
  await expect(page.getByTestId('part-row')).toHaveCount(40);
  await expectControlsInView(page, 'model');

  const setup = async (): Promise<Record<string, unknown>> => {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save setup' }).click();
    const json = JSON.parse(readFileSync(await (await download).path(), 'utf8')) as Record<string, unknown>;
    delete json.savedAt;
    return json;
  };
  const untouched = await setup();
  const row = page.getByTestId('part-row').nth(30);
  const family = row.getByRole('combobox', { name: /^Material family/ });
  await family.selectOption('brass');
  await page.getByTestId('canvas').focus();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button', { name: /^Final/ }).click();
  const chosen = await setup();
  expect(chosen).not.toEqual(untouched);

  await row.scrollIntoViewIfNeeded();
  const panel = page.getByRole('tabpanel');
  const scrolled = await panel.evaluate((el) => el.scrollTop);
  expect(scrolled).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Render', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  const samples = async (): Promise<number> => Number(await page.getByTestId('samples').getAttribute('data-samples'));
  await expect.poll(samples, { timeout: 120_000 }).toBeGreaterThan(1);
  let last = await samples();
  for (const scheme of ['Light', 'Dark']) {
    await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: scheme }).click();
    for (const name of TABS) {
      await openTab(page, name);
      await expectControlsInView(page, `rendering, ${name}, ${scheme}`);
      // A restart would count from 0 again.
      const now = await samples();
      expect(now, name).toBeGreaterThanOrEqual(last);
      last = now;
    }
  }
  await expect.poll(samples, { timeout: 120_000 }).toBeGreaterThan(last);
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(family).toHaveValue('brass');
  expect(await panel.evaluate((el) => el.scrollTop), 'the list is where it was').toBe(scrolled);
  expect(await setup()).toEqual(chosen);
});

test('many parts: only the Parts tab scrolls', async ({ page }) => {
  await open(page, 1470, 800);
  await page.getByTestId('file-input').setInputFiles({ name: 'many.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(await bigModel(20_000, 300)) });
  await expect(page.getByTestId('part-row')).toHaveCount(300);
  expect(await overflow(page)).toEqual({ x: 0, y: 0 });
  await page.getByTestId('part-row').last().scrollIntoViewIfNeeded();
  await expect(page.getByTestId('part-row').last()).toBeInViewport();
  await expect(page.getByTestId('canvas')).toBeInViewport();
});

test('a narrow window stacks the tabs under the picture, and nothing runs off the side', async ({ page }) => {
  await open(page, 480, 800);
  await page.getByTestId('file-input').setInputFiles({ name: 'smoke.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(await smokeModel()) });
  await expect(page.getByTestId('part-row')).toHaveCount(4);
  const pic = await box(page, page.getByTestId('canvas'));
  const tabs = await box(page, page.getByRole('tablist'));
  expect(tabs.y).toBeGreaterThan(pic.y + pic.height);
  for (const name of ['Render', 'Camera', 'Scene', 'Lighting', 'Parts'] as const) {
    await openTab(page, name);
    expect((await overflow(page)).x, name).toBe(0);
  }
});
