// Notes from a load sit over the settings (ADR 0010): they never shrink the picture, what to check
// can't be missed on any tab, and errors stay. Lighting that fails to load is one of them.
import { expect, test, type Page } from '@playwright/test';
import { TABS } from '../src/app/Tabs';
import { asGltf, facesGltf, smokeModel, yUpExportModel } from './make-glb';
import { expectControlsInView, openTab, skipInCiChromium } from './ui';

const SIZES = [
  { width: 1280, height: 591 },
  { width: 1470, height: 800 },
];

async function open(page: Page): Promise<void> {
  const url = test.info().project.use.baseURL;
  if (!url) throw new Error('project has no baseURL');
  await page.goto(url);
  await page.waitForLoadState('load');
}

const pictureSize = (page: Page): Promise<number[]> =>
  page.getByTestId('canvas').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.width), Math.round(r.height)];
  });

/** A setup file and a Y-up model that together give two notes to check and three to know. */
async function loadWithNotes(page: Page): Promise<void> {
  const setup = {
    schemaVersion: 2,
    overrides: { 'Old bracket': { family: 'steel' }, 'Old cover': { family: 'steel' } },
    colorOverrides: {},
    output: { id: 'poster', quality: 'draft' },
  };
  await page.getByTestId('file-input').setInputFiles([
    { name: 'Sample-Box.renderbooth.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(setup)) },
    { name: 'Sample-Box.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(await yUpExportModel()) },
  ]);
  await expect(page.getByTestId('part-row')).toHaveCount(2);
}

const theme = (page: Page, name: string): Promise<void> => page.getByRole('group', { name: 'Theme' }).getByRole('button', { name }).click();

test('notes stay readable on every tab and never shrink the picture; errors stay until a load works', async ({ page }) => {
  skipInCiChromium();
  const [small, large] = SIZES as [(typeof SIZES)[0], (typeof SIZES)[0]];
  await page.setViewportSize(small);
  await open(page);
  const notes = page.getByTestId('notes');
  const before = await pictureSize(page);
  // The status regions a screen reader listens to are here before there is anything to say.
  const regions = notes.locator('[role=status]');
  await expect(regions).toHaveCount(2);
  await regions.last().evaluate((el) => (el.dataset.sameRegion = 'yes'));

  await loadWithNotes(page);
  await expect(page.getByTestId('notes-count')).toHaveText(/notes?, \d to check$/);
  await expect(regions.last()).toHaveAttribute('data-same-region', 'yes');
  const toCheck = [/unknown output "poster"/, /No part matches 2 saved override\(s\): Old bracket, Old cover\./];
  for (const size of [small, large]) {
    await page.setViewportSize(size);
    for (const scheme of ['Light', 'Dark']) {
      await theme(page, scheme);
      for (const tab of TABS) {
        await openTab(page, tab);
        const label = `${size.width}x${size.height}, ${scheme}, ${tab}`;
        for (const text of toCheck) await expect(notes.getByText(text), label).toBeInViewport({ ratio: 1 });
        await expectControlsInView(page, label);
      }
    }
  }
  await page.setViewportSize(small);
  await openTab(page, 'Parts');
  expect(await pictureSize(page)).toEqual(before);

  // What doesn't fit is a scroll away, from the keyboard too.
  const last = regions.last().locator('p').last();
  await notes.getByRole('group', { name: 'Notes' }).focus();
  await page.keyboard.press('End');
  await expect(last).toBeInViewport({ ratio: 1 });

  // Hidden, the count and the way back stay.
  await notes.getByRole('button', { name: 'Hide notes' }).click();
  await expect(notes.getByText(toCheck[1]!)).toHaveCount(0);
  await expect(page.getByTestId('notes-count')).toHaveText(/to check$/);
  await notes.getByRole('button', { name: 'Show notes' }).click();
  await expect(notes.getByText(toCheck[1]!)).toBeVisible();

  // A wrong file is an error. It stays, and so do the notes of the model that is still open.
  await page.getByTestId('file-input').setInputFiles({ name: 'homework.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  const error = page.getByRole('alert').getByText(/Drop a \.glb file/);
  await notes.getByRole('button', { name: 'Hide notes' }).click();
  for (const tab of TABS) {
    await openTab(page, tab);
    await expect(error, tab).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByTestId('notes-count')).toHaveText(/to check$/);

  // The next load that works clears the error and opens the notes again.
  await loadWithNotes(page);
  await expect(error).toHaveCount(0);
  await expect(notes.getByText(toCheck[1]!)).toBeVisible();
});

test('lighting that fails to load says so on every tab, until it loads', async ({ page }) => {
  skipInCiChromium();
  // Embedded HDRIs are base64 text, decoded with atob. Failing it is a damaged file.
  await page.addInitScript(() => {
    const real = window.atob.bind(window);
    const w = window as unknown as { breakLighting: boolean };
    w.breakLighting = true;
    window.atob = (s) => {
      if (w.breakLighting) throw new Error('test: damaged data');
      return real(s);
    };
  });
  await page.setViewportSize(SIZES[0]!);
  await open(page);
  const warning = page.getByTestId('notes').getByRole('status').getByText(/lighting didn't load/);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const scheme of ['Light', 'Dark']) {
      await theme(page, scheme);
      for (const tab of TABS) {
        await openTab(page, tab);
        await expect(warning, `${size.width}x${size.height}, ${scheme}, ${tab}`).toBeInViewport({ ratio: 1 });
      }
    }
  }

  // It comes back if the next environment fails too.
  await page.getByRole('button', { name: 'Hide notes' }).click();
  await expect(warning).toHaveCount(0);
  await openTab(page, 'Scene');
  const environment = page.getByTestId('environment');
  await environment.selectOption('workshop');
  await expect(warning).toBeVisible();

  // Following its advice works, in a build that has the lighting (CI's may not).
  if ((await environment.locator('option').allTextContents()).join().includes('(neutral)')) return;
  await page.evaluate(() => ((window as unknown as { breakLighting: boolean }).breakLighting = false));
  await environment.selectOption('studio_white');
  await expect(warning).toHaveCount(0);
  await environment.selectOption('workshop');
  await expect(page.getByTestId('env-encoding')).not.toHaveAttribute('data-encoding', 'fallback');
  await expect(warning).toHaveCount(0);
});

test('a .gltf file opens like a GLB, and one that cannot be read gets a short message', async ({ page }) => {
  skipInCiChromium();
  await open(page);
  const glb = await smokeModel();
  const give = (name: string, buffer: Buffer): Promise<void> => page.getByTestId('file-input').setInputFiles({ name, mimeType: 'model/gltf+json', buffer });
  await give('smoke.gltf', asGltf(glb));
  await expect(page.getByTestId('part-row')).toHaveCount(4);
  await expect(page.getByTestId('error')).toHaveCount(0);

  await give('split.gltf', asGltf(glb, 'split.bin'));
  await expect(page.getByTestId('error')).toHaveText(/Couldn't read split\.gltf: its shapes are in a separate file, "split\.bin"\. Export a GLB instead: it keeps everything in one file\./);
  await give('damaged.gltf', asGltf(glb, `data:application/octet-stream;base64,${'!'.repeat(9000)}`));
  await expect(page.getByTestId('error')).toContainText("Couldn't read damaged.gltf: the shapes in it are damaged.");
  expect((await page.getByTestId('error').innerText()).length).toBeLessThan(300);
  await expect(page.getByTestId('part-row')).toHaveCount(4); // the last model is still open

  // A part from Onshape's robot export: one row for each color, not for each face.
  await give('pulley.gltf', facesGltf());
  await expect(page.getByTestId('error')).toHaveCount(0);
  await expect(page.getByTestId('part-row')).toHaveCount(2);
  await expect(page.getByTestId('part-row').first()).toContainText('Color #');
});
