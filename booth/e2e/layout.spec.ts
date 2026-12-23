// The one-screen layout (ADR 0010): the whole picture and the Render button stay in view, for every
// output shape, with many parts, and in a small window. No render is started.
import { expect, test, type Page } from '@playwright/test';
import { bigModel, smokeModel } from './make-glb';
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
