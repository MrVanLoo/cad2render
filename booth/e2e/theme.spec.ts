// Dark by default, a labeled switch, and proof that the theme stays out of the render, the setup
// file and the network (ADR 0010).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { smokeModel } from './make-glb';

const theme = (page: Page): Promise<string | undefined> => page.evaluate(() => document.documentElement.dataset.theme);
const pageColor = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK = 'rgb(38, 38, 38)';
const LIGHT = 'rgb(220, 220, 220)';

async function open(page: Page): Promise<void> {
  const url = test.info().project.use.baseURL;
  if (!url) throw new Error('project has no baseURL');
  await page.goto(url);
  await page.waitForLoadState('load');
}

test('opens in dark on a computer set to light, and remembers a switch to light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  const group = page.getByRole('group', { name: 'Theme' });
  expect(await pageColor(page)).toBe(DARK);
  await expect(group.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');

  await group.getByRole('button', { name: 'Light' }).click();
  expect(await pageColor(page)).toBe(LIGHT);
  await expect(group.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
  await expect(group.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'false');

  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page);
  expect(await theme(page)).toBe('light');
  expect(await pageColor(page)).toBe(LIGHT);
});

test('the theme changes neither the setup file nor the render, and fetches nothing', async ({ page }) => {
  test.skip(!!process.env.CI && !test.info().project.name.startsWith('webkit'), 'software WebGL on CI answers clicks too slowly; WebKit on CI and local runs cover this');
  const requests: string[] = [];
  await open(page);
  page.on('request', (r) => {
    if (!/^(blob|data):/.test(r.url())) requests.push(r.url());
  });
  await page.getByTestId('file-input').setInputFiles({ name: 'smoke.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(await smokeModel()) });
  await expect(page.getByTestId('part-row')).toHaveCount(4);
  const samples = async (): Promise<number> => Number(await page.getByTestId('samples').getAttribute('data-samples'));
  const setup = async (): Promise<Record<string, unknown>> => {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save setup' }).click();
    const json = JSON.parse(readFileSync(await (await download).path(), 'utf8')) as Record<string, unknown>;
    delete json.savedAt;
    return json;
  };
  const dark = await setup();
  await expect.poll(samples, { timeout: 120_000 }).toBeGreaterThan(2);
  const before = await samples();
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Light' }).click();
  expect(await pageColor(page)).toBe(LIGHT);
  // The picture carries on where it was: a restart would count from 0 again.
  expect(await samples()).toBeGreaterThanOrEqual(before);
  const light = await setup();
  expect(light).toEqual(dark);
  expect(JSON.stringify(light)).not.toMatch(/theme/i);

  // Every font the page uses is already in the stylesheet.
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`));
  expect(fonts).toEqual(expect.arrayContaining(['Lexend 300', 'Lexend 400', 'Lexend 600', 'Prompt 500', 'Prompt 600']));
  expect(requests).toEqual([]);
});
