// The build at render.cad2tools.org counts, and only there (docs/adr/0011-counting-in-the-hosted-booth.md). These tests
// serve that build at its real address and stand in for the counter, so nothing reaches the network.
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { readStandins, STANDINS_DIR } from './global-setup';
import { skipInCiChromium } from './ui';

// publish-booth.yml puts the files it is about to publish in dist/.
const SITE = join(import.meta.dirname, '..', process.env.BOOTH_E2E_PREBUILT ? 'dist' : 'dist-hosted');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const HOSTED = 'https://render.cad2tools.org/';

test.beforeEach(() => {
  test.skip(test.info().project.name.endsWith('single'), 'the single-file build never counts');
  skipInCiChromium();
});

interface Watch {
  words: string[];
  others: string[];
  errors: string[];
}

/** Opens the hosted build. `counter` says what happens to a message: it arrives, or something blocks it. */
async function open(page: Page, { counter = 'works', url = HOSTED }: { counter?: 'works' | 'blocked' | 'broken'; url?: string } = {}): Promise<Watch> {
  const w: Watch = { words: [], others: [], errors: [] };
  page.on('pageerror', (e) => w.errors.push(String(e)));
  await page.context().route(/^https?:/, async (route) => {
    const to = new URL(route.request().url());
    if (to.href === 'https://count.cad2tools.org/add') {
      const { tool, add } = JSON.parse(route.request().postData() ?? '{}') as { tool: string; add: string[] };
      expect(tool).toBe('render');
      w.words.push(...add);
      if (counter === 'blocked') return route.abort('blockedbyclient');
      return route.fulfill({ status: counter === 'broken' ? 500 : 204 });
    }
    const file = join(SITE, to.pathname === '/' ? 'index.html' : to.pathname);
    if (to.origin !== new URL(url).origin || !existsSync(file)) {
      w.others.push(to.href);
      return route.abort();
    }
    return route.fulfill({ contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  await page.goto(url);
  await expect(page.getByTestId('renderer')).toBeVisible();
  return w;
}

async function loadModel(page: Page): Promise<void> {
  const f = readStandins().files['RK-02-standin'];
  if (!f) throw new Error('no RK-02 stand-in');
  await page.getByTestId('file-input').setInputFiles(join(STANDINS_DIR, 'RK-02-standin.glb'));
  await expect(page.getByTestId('part-row')).toHaveCount(f.parts.length);
}

/** Loads a model, starts a render and saves the picture. */
async function useIt(page: Page): Promise<void> {
  await loadModel(page);
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save PNG' }).click();
  expect((await download).suggestedFilename()).toMatch(/^render-.*\.png$/);
}

test('the hosted booth sends fixed words to the counter and nothing else', async ({ page }) => {
  const w = await open(page);
  await expect(page.getByText('your CAD never leaves this computer')).toBeVisible();
  await expect(page.getByTestId('counting')).toContainText('Counting is on.');
  await useIt(page);
  await page.getByRole('button', { name: 'Stop' }).click();
  const kind = await page.getByTestId('renderer').getAttribute('data-renderer');
  await expect.poll(() => w.words).toEqual(['step:opened', 'step:loaded', 'size:under-5mb', 'step:started', `renderer:${kind}`, 'step:saved', 'use:picture', 'render:stopped']);
  expect(w.others).toEqual([]);
  expect(w.errors).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test('a finished render counts once, with its time as a range', async ({ page }) => {
  test.skip(test.info().project.name !== 'chrome-webgpu', 'a whole render is slow without a real GPU');
  const w = await open(page);
  await loadModel(page);
  await page.getByRole('button', { name: /^Draft/ }).click();
  await page.getByRole('button', { name: 'Render', exact: true }).click();
  const done = (): string[] => w.words.filter((x) => /^(render|time):|finished/.test(x));
  await expect.poll(done).toEqual(['step:finished', 'render:finished', expect.stringMatching(/^time:/)]);
  // A new angle renders again by itself. That isn't a new render that someone asked for, and stopping it isn't a stopped one.
  await page.getByTestId('canvas').press('ArrowLeft');
  await expect(page.getByTestId('render-announcement')).toHaveText('Rendering.');
  await expect(page.getByTestId('render-announcement')).toContainText('Render done');
  await page.getByRole('button', { name: 'Stop' }).click();
  expect(done()).toHaveLength(3);
});

test('turned off, it sends nothing, and stays off', async ({ page }) => {
  const w = await open(page);
  await page.getByRole('button', { name: 'Turn it off' }).click();
  await expect(page.getByTestId('counting')).toContainText('Counting is off in this browser.');
  await useIt(page);
  await page.reload();
  await expect(page.getByTestId('counting')).toContainText('Counting is off in this browser.');
  await loadModel(page);
  expect(w.words).toEqual(['step:opened']);
  await page.getByRole('button', { name: 'Turn it on' }).click();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test('a browser that asks not to be tracked sends nothing', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { value: true }));
  const w = await open(page);
  await expect(page.getByTestId('counting')).toContainText('Your browser asks sites not to track you, so nothing is counted.');
  await useIt(page);
  expect(w.words).toEqual([]);
});

for (const counter of ['blocked', 'broken'] as const) {
  test(`the booth works the same with the counter ${counter}`, async ({ page }) => {
    const w = await open(page, { counter });
    await useIt(page);
    await expect.poll(() => w.words).toContain('step:saved');
    expect(w.errors).toEqual([]);
  });
}

test('the same files at any other address send nothing', async ({ page }) => {
  const w = await open(page, { url: 'https://cad2render.pages.dev/' });
  await expect(page.getByTestId('counting')).not.toContainText('Counting is');
  await useIt(page);
  expect([...w.words, ...w.others]).toEqual([]);
});
