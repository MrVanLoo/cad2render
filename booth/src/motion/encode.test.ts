import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EncoderStopped, QUIET_MS, VideoMaker, videoConfig } from './encode';

/** Stands in for the browser's encoder. `gives`: how many frames it hands back before it goes quiet. */
class FakeEncoder {
  static gives = Infinity;
  static everyMs = 5;
  static flushAnswers = true;
  static supported: () => Promise<{ supported: boolean }> = () => Promise.resolve({ supported: true });
  static isConfigSupported = (): Promise<{ supported: boolean }> => FakeEncoder.supported();
  encodeQueueSize = 0;
  state = 'configured';
  private given = 0;
  constructor(private readonly init: VideoEncoderInit) {}
  configure(): void {}
  encode(f: { timestamp: number }): void {
    this.encodeQueueSize++;
    const n = this.given++;
    if (n >= FakeEncoder.gives) return;
    setTimeout(() => {
      this.encodeQueueSize--;
      const chunk = { byteLength: 3, type: n ? 'delta' : 'key', timestamp: f.timestamp, copyTo: (b: Uint8Array) => b.fill(n) };
      this.init.output(chunk as unknown as EncodedVideoChunk, { decoderConfig: { codec: 'avc1', description: new Uint8Array([1, 100, 0, 40]) } } as EncodedVideoChunkMetadata);
    }, FakeEncoder.everyMs * this.encodeQueueSize);
  }
  flush(): Promise<void> {
    return new Promise((ok) => {
      const look = (): void => void (this.encodeQueueSize === 0 && FakeEncoder.flushAnswers ? ok() : setTimeout(look, 5));
      look();
    });
  }
  close(): void {
    this.state = 'closed';
  }
}

const size = { width: 320, height: 180 };
/** Makes a video of `n` frames and says how it ended, and after how long. */
async function make(n: number, check: () => void = () => undefined): Promise<{ end: unknown; ms: number }> {
  const start = performance.now();
  const work = (async () => {
    const m = new VideoMaker(size, 30, {} as VideoEncoderConfig);
    for (let k = 0; k < n; k++) await m.add({} as HTMLCanvasElement, k, check);
    return m.finish(n, check);
  })().then(
    (end: unknown) => ({ end, ms: performance.now() - start }),
    (end: unknown) => ({ end, ms: performance.now() - start }),
  );
  await vi.advanceTimersByTimeAsync(600_000);
  return work;
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(FakeEncoder, { gives: Infinity, everyMs: 5, flushAnswers: true, supported: () => Promise.resolve({ supported: true }) });
  vi.stubGlobal('VideoEncoder', FakeEncoder);
  vi.stubGlobal('VideoFrame', class {
    readonly timestamp: number;
    constructor(_: unknown, o: { timestamp: number }) {
      this.timestamp = o.timestamp;
    }
    close(): void {}
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('VideoMaker', () => {
  it('packs every frame', async () => {
    expect((await make(12)).end).toBeInstanceOf(Blob);
  });
  it.each([0, 3])('gives up on an encoder that goes quiet after %i frames', async (gives) => {
    FakeEncoder.gives = gives;
    const { end, ms } = await make(30);
    expect(end).toBeInstanceOf(EncoderStopped);
    expect(ms).toBeGreaterThan(QUIET_MS);
    expect(ms).toBeLessThan(QUIET_MS + 2000);
  });
  it('gives up when it goes quiet at the very end', async () => {
    FakeEncoder.gives = 9;
    expect((await make(10)).end).toBeInstanceOf(EncoderStopped); // the last frame never comes
  });
  it('has the whole video even if flush never answers', async () => {
    FakeEncoder.flushAnswers = false;
    expect((await make(12)).end).toBeInstanceOf(Blob);
  });
  it('waits for a slow encoder', async () => {
    FakeEncoder.everyMs = 3000;
    const { end, ms } = await make(12);
    expect(end).toBeInstanceOf(Blob);
    expect(ms).toBeGreaterThan(QUIET_MS);
  });
  it('can be cancelled while the encoder is quiet', async () => {
    FakeEncoder.gives = 0;
    const start = performance.now();
    const { end, ms } = await make(30, () => {
      if (performance.now() - start > 1000) throw new Error('cancelled');
    });
    expect(end).toEqual(new Error('cancelled'));
    expect(ms).toBeLessThan(1100);
  });
});

describe('videoConfig', () => {
  it('finds settings, or says no, or gives up on a browser that never answers', async () => {
    expect((await videoConfig(size, 30))?.codec).toBe('avc1.640028');
    FakeEncoder.supported = () => Promise.resolve({ supported: false });
    expect(await videoConfig(size, 30)).toBeNull();
    FakeEncoder.supported = () => new Promise(() => undefined);
    const asked = videoConfig(size, 30);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await asked).toBeNull();
  });
});
