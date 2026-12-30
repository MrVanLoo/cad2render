// Turns finished frames into an MP4 with the browser's own video encoder (WebCodecs).
import { packMp4, type Mp4Frame } from './mp4';

export interface VideoSize {
  readonly width: number;
  readonly height: number;
}

/** H.264, because slides, phones and video sites all play it. High profile first, then simpler ones. */
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];

function config(codec: string, size: VideoSize, fps: number): VideoEncoderConfig {
  // About 9 million bits a second at 1280 × 720 and 30 frames.
  const bitrate = Math.round(size.width * size.height * fps * 0.33);
  return { codec, ...size, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } };
}

/** An encoder that gives nothing back for this long has stopped. A slow one still gives a frame now and then. */
export const QUIET_MS = 20_000;
const ANSWER_MS = 10_000;

/** The browser's encoder stopped answering. Without this, the page would wait for ever. */
export class EncoderStopped extends Error {
  constructor() {
    super("the browser's video encoder stopped answering");
  }
}

const later = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The settings this browser can make video with, or null when it can't. */
export async function videoConfig(size: VideoSize, fps: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const codec of CODECS) {
    try {
      const c = config(codec, size, fps);
      const answer = await Promise.race([VideoEncoder.isConfigSupported(c), later(ANSWER_MS)]);
      if (!answer) return null;
      if (answer.supported) return c;
    } catch {
      // Not this one.
    }
  }
  return null;
}

export class VideoMaker {
  private readonly frames: Mp4Frame[] = [];
  private avcC: Uint8Array | null = null;
  private error: Error | null = null;
  private readonly encoder: VideoEncoder;

  constructor(
    private readonly size: VideoSize,
    private readonly fps: number,
    settings: VideoEncoderConfig,
  ) {
    this.encoder = new VideoEncoder({
      output: (chunk, meta) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.frames.push({ data, key: chunk.type === 'key', index: Math.round((chunk.timestamp * fps) / 1e6) });
        const d = meta?.decoderConfig?.description;
        if (d) this.avcC = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice() : new Uint8Array(d).slice();
      },
      error: (e) => (this.error = e),
    });
    this.encoder.configure(settings);
  }

  /** `check` throws when the student cancels. */
  async add(canvas: HTMLCanvasElement, index: number, check: () => void): Promise<void> {
    if (this.error) throw this.error;
    const frame = new VideoFrame(canvas, { timestamp: Math.round((index * 1e6) / this.fps), duration: Math.round(1e6 / this.fps), alpha: 'discard' });
    this.encoder.encode(frame, { keyFrame: index % (2 * this.fps) === 0 });
    frame.close();
    await this.until(() => this.encoder.encodeQueueSize <= 4, check);
  }

  /** Waits for the encoder, as long as it keeps giving frames back. */
  private async until(done: () => boolean, check: () => void): Promise<void> {
    let quiet = 0;
    let got = this.frames.length;
    let last = performance.now();
    while (!this.error && !done()) {
      await later(2);
      check();
      const now = performance.now();
      // At most a second a turn, so a laptop that slept doesn't count as an encoder that stopped.
      quiet = this.frames.length === got ? quiet + Math.min(1000, now - last) : 0;
      got = this.frames.length;
      last = now;
      if (quiet > QUIET_MS) throw new EncoderStopped();
    }
    if (this.error) throw this.error;
  }

  async finish(expected: number, check: () => void): Promise<Blob> {
    let flushed = false;
    this.encoder.flush().then(
      () => (flushed = true),
      (e: unknown) => (this.error ??= e instanceof Error ? e : new Error(String(e))),
    );
    await this.until(() => flushed || this.frames.length === expected, check);
    this.cancel();
    if (!this.avcC || this.frames.length !== expected) throw new Error(`the browser's video encoder gave ${this.frames.length} of ${expected} frames`);
    return new Blob([packMp4({ ...this.size, fps: this.fps, avcC: this.avcC, frames: this.frames })], { type: 'video/mp4' });
  }

  cancel(): void {
    if (this.encoder.state !== 'closed') this.encoder.close();
  }
}
