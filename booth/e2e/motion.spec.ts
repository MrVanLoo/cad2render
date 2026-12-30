// Motion: a robot zip from cad2ascope opens, its mechanisms are listed, and a video or picture comes
// out. The browsers on CI may not be able to encode H.264 (Playwright's builds leave it out), so there
// the test checks the message and the picture instead. Chrome on a Mac makes the video.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { smokeModel } from './make-glb';
import { madeUpRobot } from './make-robot';
import { openTab, skipInCiChromium } from './ui';

async function open(page: Page): Promise<string[]> {
  const requests: string[] = [];
  const url = test.info().project.use.baseURL;
  if (!url) throw new Error('project has no baseURL');
  await page.goto(url);
  await page.waitForLoadState('load');
  page.on('request', (r) => {
    if (!/^(blob|data):/.test(r.url())) requests.push(r.url());
  });
  return requests;
}
const give = (page: Page, name: string, buffer: Buffer): Promise<void> => page.getByTestId('file-input').setInputFiles({ name, mimeType: 'application/zip', buffer });
const press = (page: Page, name: string | RegExp): Promise<void> => page.getByRole('button', { name }).dispatchEvent('click');

/** Share of the motion canvas's pixels that aren't its background. */
const drawn = (page: Page): Promise<number> =>
  page.getByTestId('motion-canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]! < 235 && d[i + 3] === 255) n++;
    return n / (d.length / 4);
  });

async function canMakeVideo(page: Page): Promise<boolean> {
  const make = page.getByRole('button', { name: 'Make video' });
  await expect.poll(async () => (await make.isEnabled()) || (await page.getByTestId('motion-blocked').count()) > 0).toBe(true);
  return make.isEnabled();
}

test('a robot from cad2ascope moves, saves a video and a range picture, and sends nothing', async ({ page }) => {
  skipInCiChromium();
  const requests = await open(page);
  await give(page, 'cad2ascope-Robot_Made_Up.zip', await madeUpRobot());
  await expect(page.getByTestId('part-row')).toHaveCount(8);
  await expect(page.getByText('Opened the robot Made-up robot.')).toBeVisible();
  await openTab(page, 'Motion');
  const box = (name: string) => page.getByRole('checkbox', { name, exact: true });
  for (const name of ['turret', 'hood', 'lift', 'wrist']) await expect(box(name)).toBeChecked();
  await expect(box('wheel')).not.toBeChecked();
  await expect(box('wheel')).toHaveAccessibleDescription(/^Left out: your CAD sets no limits/);
  await expect(box('slide')).toBeDisabled();
  await expect(box('slide')).toHaveAccessibleDescription(/^Can't move/);
  await expect(box('turret')).toHaveAccessibleDescription('Moves 344° in all, between the limits in your CAD.');
  await expect(page.getByTestId('motion')).toContainText('the light and shadows look a little different from your pictures');

  // Its own frames, in the page: something is drawn, and it moves.
  await expect.poll(() => drawn(page)).toBeGreaterThan(0.02);

  const video = await canMakeVideo(page);
  console.log(`motion ${test.info().project.name}: ${video ? 'makes video' : 'no video encoder'}`);
  if (video) {
    await page.getByTestId('motion-seconds').fill('4');
    await page.getByTestId('motion-shadows').selectOption('fast');
    const download = page.waitForEvent('download');
    await press(page, 'Make video');
    await expect(page.getByTestId('motion-progress')).toContainText(/Frame \d+ of 120/);
    const file = await download;
    expect(file.suggestedFilename()).toBe('cad2ascope-Robot_Made_Up-moving.mp4');
    const bytes = readFileSync(await file.path());
    expect(bytes.toString('latin1', 4, 8)).toBe('ftyp');
    await expect(page.getByTestId('motion-result')).toContainText('Saved cad2ascope-Robot_Made_Up-moving.mp4');

    await press(page, 'Make video');
    await expect(page.getByTestId('motion-progress')).toContainText(/Frame \d+ of 120/);
    await press(page, 'Cancel');
    await expect(page.getByRole('button', { name: 'Make video' })).toBeEnabled();
    await expect(page.getByTestId('motion-result')).toHaveCount(0);
    await expect(page.getByTestId('motion-problem')).toHaveCount(0);
  } else {
    await expect(page.getByTestId('motion-blocked')).toContainText("This browser can't make videos. Range picture still works here");
  }

  await press(page, 'Range picture');
  await page.getByTestId('range-mechanism').selectOption('lift');
  const download = page.waitForEvent('download');
  await expect(page.getByRole('button', { name: 'Make picture' })).toBeEnabled();
  await press(page, 'Make picture');
  const png = await download;
  expect(png.suggestedFilename()).toBe('cad2ascope-Robot_Made_Up-lift-range.png');
  const head = readFileSync(await png.path());
  expect([head.readUInt32BE(16), head.readUInt32BE(20)]).toEqual([1920, 1080]);
  expect(await drawn(page)).toBeGreaterThan(0.02);
  expect(requests).toEqual([]);
});

test('a plain GLB gets a turntable, and a page that says how to get moving mechanisms', async ({ page }) => {
  skipInCiChromium();
  await open(page);
  await openTab(page, 'Motion');
  await expect(page.getByRole('tabpanel')).toContainText('Open a GLB to make a turntable video.');
  await give(page, 'smoke.glb', Buffer.from(await smokeModel()));
  await expect(page.getByTestId('motion')).toContainText('A GLB can only turn.');
  await expect(page.getByRole('button', { name: 'Moving video' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Range picture' })).toBeDisabled();
  await expect.poll(() => drawn(page)).toBeGreaterThan(0.02);
  // The pictures come back when Motion closes.
  await openTab(page, 'Parts');
  await expect(page.getByTestId('canvas')).toBeVisible();
  await expect(page.getByTestId('motion-canvas')).toBeHidden();
  await expect(page.getByTestId('part-row')).toHaveCount(4);
});

test('a zip that is not a robot says what to do, and keeps the open model', async ({ page }) => {
  skipInCiChromium();
  await open(page);
  await give(page, 'smoke.glb', Buffer.from(await smokeModel()));
  await expect(page.getByTestId('part-row')).toHaveCount(4);
  await give(page, 'robot.zip', await madeUpRobot(['manifest.json']));
  await expect(page.getByTestId('error')).toContainText('This zip has no robot from cad2ascope in it.');
  await give(page, 'robot.zip', await madeUpRobot(['model_3.glb']));
  await expect(page.getByTestId('error')).toContainText("Couldn't read robot.zip: model_3.glb is missing from the zip");
  await expect(page.getByTestId('part-row')).toHaveCount(4);
});
