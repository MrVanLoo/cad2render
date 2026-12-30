// Motion: a robot zip from cad2ascope opens, its mechanisms are listed, and a video or picture comes
// out. The browsers on CI may not be able to encode H.264 (Playwright's builds leave it out), so there
// the test checks the message and the picture instead. Chrome on a Mac makes the video.
//
// CI has no graphics chip. WebKit there took 1 to 2.5 seconds to draw each frame (measured 2026-12-29; its
// encoder needed 4 seconds for 120 frames), so on CI the video is 12 frames, not the slider's shortest, 120.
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

/** What the browser's own GIF reader makes of a file. Not every browser lists the frames. */
const readGif = (page: Page, bytes: Buffer): Promise<{ width: number; height: number; dark: number; frames: number | null; loops: number | null; ms: number }> =>
  page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([data], { type: 'image/gif' }));
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i]! < 235) dark++;
    let [frames, loops, ms] = [null as number | null, null as number | null, 0];
    if (typeof ImageDecoder !== 'undefined' && (await ImageDecoder.isTypeSupported('image/gif'))) {
      const d = new ImageDecoder({ data, type: 'image/gif' });
      await d.tracks.ready;
      await d.completed;
      frames = d.tracks.selectedTrack!.frameCount;
      loops = d.tracks.selectedTrack!.repetitionCount;
      for (let i = 0; i < frames; i++) ms += (await d.decode({ frameIndex: i })).image.duration! / 1000;
    }
    return { width: c.width, height: c.height, dark: dark / (px.length / 4), frames, loops, ms };
  }, bytes.toString('base64'));

async function canMakeVideo(page: Page): Promise<boolean> {
  const make = page.getByRole('button', { name: 'Make video' });
  await expect.poll(async () => (await make.isEnabled()) || (await page.getByTestId('motion-blocked').count()) > 0).toBe(true);
  return make.isEnabled();
}

const FRAMES = process.env.CI ? 12 : 120;
/** The shortest video, or on CI a shorter one than the slider allows. */
const shortVideo = async (page: Page): Promise<void> => {
  await page.getByTestId('motion-seconds').evaluate((e: HTMLInputElement, seconds) => {
    e.min = e.step = '0.1';
    e.value = String(seconds);
    e.dispatchEvent(new Event('input', { bubbles: true }));
  }, FRAMES / 30);
  await page.getByTestId('motion-shadows').selectOption('fast');
};

/** Makes a range picture of the lift, with few positions, and returns the PNG. */
async function rangePicture(page: Page): Promise<{ name: string; bytes: Buffer }> {
  await press(page, 'Range picture');
  await page.getByTestId('range-mechanism').selectOption('lift');
  await page.getByRole('slider', { name: /^Positions/ }).fill('2');
  const download = page.waitForEvent('download');
  await expect(page.getByRole('button', { name: 'Make picture' })).toBeEnabled();
  await press(page, 'Make picture');
  const png = await download;
  return { name: png.suggestedFilename(), bytes: readFileSync(await png.path()) };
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
    await shortVideo(page);
    const download = page.waitForEvent('download');
    await press(page, 'Make video');
    await expect(page.getByTestId('motion-progress')).toContainText(new RegExp(`Frame \\d+ of ${FRAMES}`));
    const file = await download;
    expect(file.suggestedFilename()).toBe('cad2ascope-Robot_Made_Up-moving.mp4');
    const bytes = readFileSync(await file.path());
    expect(bytes.toString('latin1', 4, 8)).toBe('ftyp');
    // The number of frames in the file, from its table of frame sizes.
    expect(bytes.readUInt32BE(bytes.indexOf('stsz', 0, 'latin1') + 12)).toBe(FRAMES);
    await expect(page.getByTestId('motion-result')).toContainText('Saved cad2ascope-Robot_Made_Up-moving.mp4');

    await press(page, 'Make video');
    await expect(page.getByTestId('motion-progress')).toContainText(new RegExp(`Frame \\d+ of ${FRAMES}`));
    await press(page, 'Cancel');
    await expect(page.getByRole('button', { name: 'Make video' })).toBeEnabled();
    await expect(page.getByTestId('motion-result')).toHaveCount(0);
    await expect(page.getByTestId('motion-problem')).toHaveCount(0);
  } else {
    await expect(page.getByTestId('motion-blocked')).toContainText("This browser can't make videos, but it can make GIFs");
  }

  const { name, bytes: head } = await rangePicture(page);
  expect(name).toBe('cad2ascope-Robot_Made_Up-lift-range.png');
  expect([head.readUInt32BE(16), head.readUInt32BE(20)]).toEqual([1920, 1080]);
  expect(await drawn(page)).toBeGreaterThan(0.02);
  expect(requests).toEqual([]);
});

test('a browser that cannot make videos makes a GIF instead', async ({ page }) => {
  skipInCiChromium();
  await page.addInitScript(() => Reflect.deleteProperty(window, 'VideoEncoder'));
  const requests = await open(page);
  await give(page, 'robot.zip', await madeUpRobot());
  await openTab(page, 'Motion');
  await expect(page.getByTestId('motion-blocked')).toContainText("This browser can't make videos, but it can make GIFs. Under File, pick GIF.");
  await expect(page.getByRole('button', { name: 'Make video' })).toBeDisabled();
  await page.getByTestId('motion-file').selectOption('gif');
  await expect(page.getByTestId('motion-blocked')).toHaveCount(0);
  await shortVideo(page);
  // 20 frames a second, and how big the file will be before it is made.
  const frames = (FRAMES / 30) * 20;
  await expect(page.getByTestId('motion-progress')).toContainText(/about [\d.]+ MB/);
  await expect(page.getByTestId('motion-big')).toHaveCount(0);

  // Everything the progress line says: a fast computer makes a short GIF between two looks at the page.
  await page.getByTestId('motion-progress').evaluate((e) => {
    const said: string[] = [];
    Object.assign(window, { said });
    new MutationObserver(() => said.push(e.textContent)).observe(e, { subtree: true, childList: true, characterData: true });
  });
  let moving = 0;
  for (const [kind, name] of [['Moving video', 'robot-moving.gif'], ['Turntable video', 'robot-turntable.gif']] as const) {
    await press(page, kind);
    const download = page.waitForEvent('download');
    await press(page, 'Make GIF');
    const file = await download;
    expect(await page.evaluate(() => (window as unknown as { said: string[] }).said.splice(0).join())).toMatch(new RegExp(`Frame \\d+ of ${frames}`));
    expect(file.suggestedFilename()).toBe(name);
    await expect(page.getByTestId('motion-result')).toContainText(`Saved ${name}`);
    const bytes = readFileSync(await file.path());
    // The file's own loop setting, 0: for ever.
    const loop = bytes.indexOf('NETSCAPE2.0', 0, 'latin1') + 13;
    expect(bytes.readUInt16LE(loop)).toBe(0);
    const gif = await readGif(page, bytes);
    console.log(`motion ${test.info().project.name}: ${name} ${JSON.stringify(gif)}`);
    expect([gif.width, gif.height]).toEqual([640, 360]);
    expect(gif.dark).toBeGreaterThan(0.02);
    // The model is bigger in the turntable, so this is not the moving one again, although Make was clicked at once.
    if (kind === 'Turntable video') expect(gif.dark).toBeGreaterThan(2 * moving);
    else moving = gif.dark;
    if (gif.frames !== null) expect([gif.frames, gif.loops, Math.round(gif.ms)]).toEqual([frames, expect.any(Number), (FRAMES / 30) * 1000]);
    // For ever is Infinity, but -1 in Playwright's WebKit, which passes on its own number for it
    // (RepetitionCountInfinite). The same file set to stop shows the difference.
    const stops = Buffer.from(bytes);
    stops.writeUInt16LE(3, loop);
    console.log(`motion ${test.info().project.name}: for ever = ${String(gif.loops)}, 3 more times = ${String((await readGif(page, stops)).loops)}`);
    if (gif.loops !== null) expect(test.info().project.name.startsWith('webkit') ? [Infinity, -1] : [Infinity]).toContain(gif.loops);
  }

  // Long enough that it can't finish first.
  await page.getByTestId('motion-seconds').fill('20');
  await press(page, 'Make GIF');
  await expect(page.getByTestId('motion-progress')).toContainText(/Frame \d+ of 400/);
  await press(page, 'Cancel');
  await expect(page.getByRole('button', { name: 'Make GIF' })).toBeEnabled();
  await expect(page.getByTestId('motion-result')).toHaveCount(0);
  await expect(page.getByTestId('motion-problem')).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('a video encoder that never answers ends in a message, and the range picture still works', async ({ page }) => {
  skipInCiChromium();
  // Says yes to everything, then never gives a frame back.
  await page.addInitScript(() => {
    class Silent {
      static isConfigSupported = (config: VideoEncoderConfig) => Promise.resolve({ supported: true, config });
      encodeQueueSize = 0;
      state = 'configured';
      configure(): void {}
      encode(): void {
        this.encodeQueueSize++;
      }
      flush(): Promise<void> {
        return new Promise(() => undefined);
      }
      close(): void {
        this.state = 'closed';
      }
    }
    window.VideoEncoder = Silent as unknown as typeof VideoEncoder;
    window.VideoFrame ??= class {
      close(): void {}
    } as unknown as typeof VideoFrame;
  });
  await open(page);
  await give(page, 'robot.zip', await madeUpRobot());
  await openTab(page, 'Motion');
  await shortVideo(page);
  await expect(page.getByRole('button', { name: 'Make video' })).toBeEnabled();

  // Stuck, it can still be cancelled.
  await press(page, 'Make video');
  await expect(page.getByTestId('motion-progress')).toContainText(`Frame 4 of ${FRAMES}`);
  await page.waitForTimeout(3000);
  await press(page, 'Cancel');
  await expect(page.getByRole('button', { name: 'Make video' })).toBeEnabled();
  await expect(page.getByTestId('motion-problem')).toHaveCount(0);

  await press(page, 'Make video');
  await expect(page.getByTestId('motion-problem')).toContainText('This browser stopped partway through the video, so nothing was saved. GIFs still work here: under File, pick GIF. Range picture works too.');
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  expect((await rangePicture(page)).name).toBe('robot-lift-range.png');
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
