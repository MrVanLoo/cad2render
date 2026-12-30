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

/** The settings this browser can make video with, or null when it can't. */
export async function videoConfig(size: VideoSize, fps: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const codec of CODECS) {
    try {
      const c = config(codec, size, fps);
      if ((await VideoEncoder.isConfigSupported(c)).supported) return c;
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

  async add(canvas: HTMLCanvasElement, index: number): Promise<void> {
    if (this.error) throw this.error;
    const frame = new VideoFrame(canvas, { timestamp: Math.round((index * 1e6) / this.fps), duration: Math.round(1e6 / this.fps), alpha: 'discard' });
    this.encoder.encode(frame, { keyFrame: index % (2 * this.fps) === 0 });
    frame.close();
    while (this.encoder.encodeQueueSize > 4 && !this.error) await new Promise((r) => setTimeout(r, 2));
  }

  async finish(expected: number): Promise<Blob> {
    await this.encoder.flush();
    this.encoder.close();
    if (this.error) throw this.error;
    if (!this.avcC || this.frames.length !== expected) throw new Error(`the browser's video encoder gave ${this.frames.length} of ${expected} frames`);
    return new Blob([packMp4({ ...this.size, fps: this.fps, avcC: this.avcC, frames: this.frames })], { type: 'video/mp4' });
  }

  cancel(): void {
    if (this.encoder.state !== 'closed') this.encoder.close();
  }
}
