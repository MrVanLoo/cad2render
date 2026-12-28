// Dark by default, a labeled switch, and proof that the theme stays out of the render, the setup
// file and the network (ADR 0010).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { smokeModel } from './make-glb';

const theme = (page: Page): Promise<string | undefined> => page.evaluate(() => document.documentElement.dataset.theme);
const pageColor = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK = 'rgb(38, 38, 38)';
const LIGHT = 'rgb(220, 220, 220)';

/** Label contrast (WCAG) of each disabled button, counting opacity, against the first solid color behind it. */
const disabledContrast = (page: Page): Promise<Record<string, number>> =>
  page.evaluate(() => {
    const rgba = (c: string): number[] => {
      const [r = 0, g = 0, b = 0, a = 1] = (c.match(/[\d.]+/g) ?? []).map(Number);
      return [r, g, b, a];
    };
    const luminance = (c: number[]): number => {
      const [r = 0, g = 0, b = 0] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const over = (top: number[], alpha: number, under: number[]): number[] => under.map((u, i) => alpha * (top[i] ?? 0) + (1 - alpha) * u);
    const out: Record<string, number> = {};
    for (const el of document.querySelectorAll<HTMLButtonElement>('button:disabled')) {
      let behind = el.parentElement;
      while (behind && rgba(getComputedStyle(behind).backgroundColor)[3] !== 1) behind = behind.parentElement;
      const page = rgba(getComputedStyle(behind ?? document.body).backgroundColor).slice(0, 3);
      const style = getComputedStyle(el);
      const opacity = Number(style.opacity);
      const fill = rgba(style.backgroundColor);
      const text = rgba(style.color);
      const back = over(fill, (fill[3] ?? 1) * opacity, page);
      const label = over(over(text, text[3] ?? 1, over(fill, fill[3] ?? 1, page)), opacity, page);
      const [hi = 0, lo = 0] = [luminance(label), luminance(back)].sort((a, b) => b - a);
      out[el.textContent?.trim() ?? ''] = Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
    }
    return out;
  });

/** Render, Save PNG and Save setup are off until a model is in, and must still be readable. */
async function expectReadableWhenOff(page: Page, label: string): Promise<void> {
  const ratios = await disabledContrast(page);
  console.log(`disabled buttons ${test.info().project.name} ${label}: ${JSON.stringify(ratios)}`);
  expect(Object.keys(ratios)).toEqual(expect.arrayContaining(['Render', 'Save PNG', 'Save setup']));
  for (const [name, ratio] of Object.entries(ratios)) expect.soft(ratio, `${name}, ${label}`).toBeGreaterThanOrEqual(4.5);
}

async function open(page: Page): Promise<void> {
  const url = test.info().project.use.baseURL;
  if (!url) throw new Error('project has no baseURL');
  await page.goto(url);
  await page.waitForLoadState('load');
}

test('the tab icon is part of the page and draws', async ({ page }) => {
  await open(page);
  const href = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(href).toMatch(/^data:image\/svg\+xml,/);
  const width = await page.evaluate(async (src) => {
    const icon = new Image();
    icon.src = src;
    await icon.decode();
    return icon.naturalWidth;
  }, href ?? '');
  expect(width).toBeGreaterThan(0);
});

test('opens in dark on a computer set to light, and remembers a switch to light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  const group = page.getByRole('group', { name: 'Theme' });
  expect(await pageColor(page)).toBe(DARK);
  await expect(group.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  await expectReadableWhenOff(page, 'dark');
  for (const [name, url] of [
    ['cad2ascope', 'https://ascope.cad2tools.org'],
    ['cad2yaps', 'https://yaps.cad2tools.org'],
    ['cad2mosim-mod', 'https://mosim.cad2tools.org'],
  ] as const) {
    await expect(page.locator('header nav').getByRole('link', { name })).toHaveAttribute('href', url);
  }

  await group.getByRole('button', { name: 'Light' }).click();
  expect(await pageColor(page)).toBe(LIGHT);
  await expectReadableWhenOff(page, 'light');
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
