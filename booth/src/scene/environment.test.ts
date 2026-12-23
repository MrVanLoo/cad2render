// CI's builds have no HDRIs, so the e2e test of failed lighting stops before the retry there.
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('virtual:booth-hdri', () => {
  // A 2 × 1 pixel Radiance file: header, size, then RGBE bytes.
  const header = '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 2\n';
  const base64 = btoa(header + String.fromCharCode(128, 128, 128, 129, 64, 64, 64, 129));
  return { HDRI_ASSETS: { sky: { format: 'hdr', base64 } } };
});

import { cachedEnvironment, loadEnvironment } from './environment';

afterEach(() => vi.unstubAllGlobals());

it('tries an environment again after it failed to load', async () => {
  // Throwing at once, before the load first waits, is the case that used to be remembered.
  vi.stubGlobal('atob', () => {
    throw new Error('damaged data');
  });
  const failed = await loadEnvironment('sky');
  expect(failed.kind).toBe('fallback');
  expect(failed.note).toMatch(/could not be decoded.*damaged data/);
  expect(cachedEnvironment('sky')).toBeNull();

  vi.unstubAllGlobals();
  const loaded = await loadEnvironment('sky');
  expect(loaded).toMatchObject({ kind: 'hdri', encoding: 'hdr', note: null });
  expect(cachedEnvironment('sky')).toBe(loaded);
});
