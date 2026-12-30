// Runs Motion: the preview that plays on the page, and making the video or picture. The page
// (app/MotionTab.tsx) says what to make; stage.ts draws it.
import type { Texture, Vector3 } from 'three';
import type { MaterialSpec } from '../materials/physical';
import type { LoadedModel } from '../model/load';
import { exportValues } from '../robot/rig';
import type { EnvironmentState } from '../setup/renderbooth';
import { VideoMaker, videoConfig, type VideoSize } from './encode';
import { ColorCount, GifMaker, frameDelays, type Pixels } from './gif';
import { fitCamera, type FitMoment } from './fit';
import type { Mechanism } from './mechanisms';
import { MotionStage, SHUTTER, type Moment, type View } from './stage';
import { FPS, azimuthAt, ghostValues, makeStory, valuesAt, type Story } from './story';
import { TIMELINE_BAND, drawTimeline } from './timeline';

/** What to make, with everything the page's settings say about it. */
export interface Plan {
  readonly kind: 'turntable' | 'moving' | 'range';
  /** The kind of file, for the two that move. */
  readonly file: 'mp4' | 'gif';
  readonly size: VideoSize;
  /** Passes averaged per frame. */
  readonly passes: number;
  readonly seconds: number;
  /** The mechanisms to move, in order. */
  readonly picked: readonly Mechanism[];
  readonly timeline: boolean;
  /** For 'range': how many positions to show. */
  readonly positions: number;
  readonly camera: { readonly azimuthDeg: number; readonly elevationDeg: number; readonly focalLengthMm: number; readonly margin: number };
}

export interface Look {
  readonly model: LoadedModel;
  readonly specs: readonly MaterialSpec[];
  readonly env: EnvironmentState;
  readonly texture: Texture;
}

export interface MakeProgress {
  readonly done: number;
  readonly total: number;
  readonly secondsLeft: number | null;
}

export interface Made {
  readonly blob: Blob;
  readonly seconds: number;
}

export class Cancelled extends Error {}

/** The camera presets' margin: Motion fits the model itself, so only a zoom away from this counts. */
const USUAL_MARGIN = 0.08;
/** How see-through the other positions are in the range picture. */
const GHOST = 0.42;
const PICTURE_PASSES = 192;
/** The preview is this wide at most. */
const PREVIEW_WIDTH = 800;
/** Hundredths of a second each GIF frame shows. */
export const GIF_FRAME = 5;
/** Moments looked at before a GIF is made, spread over it. Each is two frames in a row. */
const GIF_SAMPLES = 6;
/** The settings have to stay the same this long before those are drawn. */
const SETTLED_MS = 500;

/** What was learned from a few of a GIF's frames, before making it. */
interface GifGuess {
  readonly frames: Pixels[];
  palette: Uint8Array | null;
}

export class MotionStudio {
  private readonly stage: MotionStage;
  private readonly gl = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private look: Look | null = null;
  private outline: Vector3[][] = [];
  private plan: Plan | null = null;
  private story: Story = makeStory([], 8);
  private view: Omit<View, 'azimuthDeg'> | null = null;
  private playing = false;
  private making = false;
  private raf = 0;
  /** The preview frame being drawn. Only one thing uses the stage at a time. */
  private drawing: Promise<void> | null = null;
  private time = 0;
  private last = 0;
  private stale = true;
  private previewPasses = 4;
  private lost = false;
  private measured: { key: string; ms: number } | null = null;
  private guess: GifGuess = { frames: [], palette: null };
  private changed = 0;
  /** Where a GIF's frames are drawn, out of sight, because their pixels are read back. */
  private readonly aside = document.createElement('canvas').getContext('2d', { alpha: false, willReadFrequently: true })!;

  /** `canvas`: where frames show on the page. The video is made from the same canvas. */
  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly onEstimate: (seconds: number) => void,
    private readonly onLost: () => void,
    private readonly onSize: (bytes: number) => void,
  ) {
    this.stage = new MotionStage(this.gl);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('no 2D canvas');
    this.ctx = ctx;
    this.gl.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.lost) return;
      this.lost = true;
      this.pause();
      this.onLost();
    });
    // The timeline's fonts are inside the page's stylesheet, but a browser reads them only when asked.
    void Promise.all(['600 16px Prompt', '400 16px Lexend'].map((f) => document.fonts.load(f))).then(() => (this.stale = true));
  }

  set(look: Look, plan: Plan): void {
    if (this.lost || this.making) return;
    const was = this.look;
    if (was && plan === this.plan && was.model === look.model && was.specs === look.specs && was.env === look.env && was.texture === look.texture) return;
    if (!this.look || this.look.model !== look.model || this.look.specs !== look.specs) {
      this.look = null; // if this throws, nothing is left half set
      this.stage.setModel(look.model, look.specs);
      this.outline = this.stage.outline();
      this.measured = null;
    }
    this.look = look;
    this.stage.setLook(look.env, look.texture, plan.camera.azimuthDeg);
    this.plan = plan;
    this.story = makeStory(plan.kind === 'moving' ? plan.picked : [], plan.seconds);
    if (this.time >= this.story.seconds) this.time = 0;
    this.view = this.fit(plan);
    this.guess = { frames: [], palette: null };
    this.changed = performance.now();
    this.stale = true;
    this.wake();
  }

  play(): void {
    this.playing = true;
    this.last = 0;
    this.wake();
  }

  private wake(): void {
    cancelAnimationFrame(this.raf);
    if (!this.drawing) this.raf = requestAnimationFrame(this.tick);
  }

  pause(): void {
    this.playing = false;
  }

  /** Makes the video or picture. Throws Cancelled when `signal` stops it. */
  async make(signal: AbortSignal, onProgress: (p: MakeProgress) => void): Promise<Made> {
    const plan = this.plan;
    if (!plan || !this.view || this.lost) throw new Error('nothing to make');
    cancelAnimationFrame(this.raf);
    this.making = true;
    await this.drawing;
    const start = performance.now();
    try {
      const make = plan.kind === 'range' ? this.makeRange : plan.file === 'gif' ? this.makeGif : this.makeVideo;
      const blob = await make.call(this, plan, signal, onProgress);
      return { blob, seconds: (performance.now() - start) / 1000 };
    } finally {
      this.making = false;
      this.stale = true;
      this.last = 0;
      if (!this.lost) this.wake();
    }
  }

  dispose(): void {
    this.lost = true;
    cancelAnimationFrame(this.raf);
    this.stage.dispose();
  }

  // -------------------------------------------------------------------------------------- one frame

  private fit(plan: Plan): Omit<View, 'azimuthDeg'> {
    const rig = this.look?.model.robot?.rig;
    const { azimuthDeg, elevationDeg, focalLengthMm, margin } = plan.camera;
    const bottom = this.withTimeline(plan) ? TIMELINE_BAND : 0;
    const still = this.stage.outlinePoints(this.outline, rig ? exportValues(rig) : null);
    const mid = (i: 0 | 1): number => {
      const [lo, hi] = still.reduce(([a, b], p) => [Math.min(a, p[i]), Math.max(b, p[i])] as const, [Infinity, -Infinity] as const);
      return (lo + hi) / 2;
    };
    let moments: FitMoment[];
    if (plan.kind === 'range') {
      moments = [{ azimuthDeg, points: still }, ...this.ghosts(plan).map((v) => ({ azimuthDeg, points: this.stage.outlinePoints(this.outline, this.withValue(plan, v)) }))];
    } else {
      // The camera and the robot together, moment by moment: an arm that reaches out while the camera is on
      // its other side needs less room than one that could reach out any time.
      const n = this.story.shots.length > 0 ? 180 : 36;
      moments = Array.from({ length: n }, (_, i) => {
        const t = (i / n) * this.story.seconds;
        return { azimuthDeg: azimuthAt(azimuthDeg, this.story, t), points: rig && this.story.shots.length > 0 ? this.stage.outlinePoints(this.outline, valuesAt(rig, this.story, t)) : still };
      });
    }
    const f = fitCamera(moments, { elevationDeg, focalLengthMm, ...plan.size, bottom }, plan.kind !== 'range' && still.length > 0 ? [mid(0), mid(1)] : null);
    return { elevationDeg, focalLengthMm, target: f.target, distance: f.distance * ((1 + margin) / (1 + USUAL_MARGIN)), radius: f.radius, bottom };
  }

  /** The export pose with the chosen mechanism somewhere else. */
  private withValue(plan: Plan, value: number): number[] {
    const rig = this.look!.model.robot!.rig;
    const values = exportValues(rig);
    values[rig.signals.indexOf(plan.picked[0]!.signals[0]!)] = value;
    return values;
  }

  private withTimeline(plan: Plan): boolean {
    return plan.kind === 'moving' && plan.timeline && plan.picked.length > 0;
  }

  /** `t` in seconds. */
  private moment(plan: Plan, t: number): Moment {
    const rig = this.look?.model.robot?.rig;
    const azimuthDeg = plan.kind === 'range' ? plan.camera.azimuthDeg : azimuthAt(plan.camera.azimuthDeg, this.story, t);
    return { view: { ...this.view!, azimuthDeg }, values: rig ? valuesAt(rig, this.story, t) : null };
  }

  private show(plan: Plan, t: number, ctx = this.ctx): void {
    ctx.drawImage(this.gl, 0, 0, ctx.canvas.width, ctx.canvas.height);
    if (!this.withTimeline(plan)) return;
    const [r, g, b] = this.stage.paper();
    const picture = this.stage.picture();
    drawTimeline(ctx, this.story, t, !picture && 0.3 * r + 0.6 * g + 0.1 * b < 0.45, picture);
  }

  /** The page's canvas is always the real size; the preview is drawn smaller and stretched over it. */
  private resize(size: VideoSize, drawn: VideoSize = size): void {
    this.stage.setSize(drawn.width, drawn.height);
    if (this.canvas.width !== size.width) this.canvas.width = size.width;
    if (this.canvas.height !== size.height) this.canvas.height = size.height;
  }

  // ---------------------------------------------------------------------------------------- preview

  private tick = (now: number): void => {
    if (this.lost || this.making || !this.plan || !this.view) return;
    const plan = this.plan;
    const moving = this.playing && plan.kind !== 'range';
    if (moving) {
      if (this.last) this.time = (this.time + Math.min(0.25, (now - this.last) / 1000)) % this.story.seconds;
      this.last = now;
    }
    const sample = !this.stale && this.wantsSample(plan) && now - this.changed > SETTLED_MS;
    if (moving || this.stale || sample) {
      const draw = moving || this.stale;
      this.stale = false;
      const work = async (): Promise<void> => {
        if (draw) await this.preview(plan, moving);
        if (sample && !this.making && !this.lost && this.plan === plan) await this.sampleGif(plan, () => undefined);
      };
      this.drawing = work().finally(() => {
        this.drawing = null;
        if (!this.making && (this.playing || this.stale || this.wantsSample(this.plan))) this.wake();
      });
      return;
    }
    this.raf = this.playing || this.wantsSample(plan) ? requestAnimationFrame(this.tick) : 0;
  };

  private async preview(plan: Plan, moving: boolean): Promise<void> {
    const k = Math.min(1, PREVIEW_WIDTH / Math.max(plan.size.width, plan.size.height));
    const size = { width: 2 * Math.round((plan.size.width * k) / 2), height: 2 * Math.round((plan.size.height * k) / 2) };
    this.resize(plan.size, size);
    const start = performance.now();
    if (plan.kind === 'range') {
      await this.drawRange(plan, 12, () => undefined);
      if (this.making || this.lost) return;
    } else {
      // A frame that stands still can take its time; one that plays gets what this computer can do.
      const passes = moving ? this.previewPasses : 24;
      const t = plan.file === 'gif' ? (Math.floor((this.time * 100) / GIF_FRAME) * GIF_FRAME) / 100 : this.time;
      this.stage.begin();
      this.stage.addPasses(0, passes, passes, () => this.moment(plan, t));
      this.stage.end();
      this.show(plan, t);
      await this.stage.settled();
      if (this.making || this.lost) return;
      const ms = performance.now() - start;
      if (moving) this.previewPasses = Math.max(2, Math.min(24, Math.round((this.previewPasses * 26) / Math.max(4, ms))));
    }
    await this.estimate(plan);
  }

  /** Times a few passes at the real size, once for each model and size, and tells the page how long it will take. */
  private async estimate(plan: Plan): Promise<void> {
    const key = `${plan.size.width}x${plan.size.height}`;
    if (this.measured?.key !== key) {
      const shown = { width: this.gl.width, height: this.gl.height };
      this.stage.setSize(plan.size.width, plan.size.height);
      const run = async (n: number): Promise<number> => {
        const start = performance.now();
        this.stage.begin();
        this.stage.addPasses(0, n, n, () => this.moment(plan, 0));
        await this.stage.settled();
        return performance.now() - start;
      };
      await run(4); // the first ones also set up the new size
      const ms = await run(32);
      if (this.making || this.lost) return;
      this.stage.setSize(shown.width, shown.height);
      this.measured = { key, ms: ms / 32 };
    }
    const layers = plan.kind === 'range' ? this.ghosts(plan).length + 1 : plan.file === 'gif' ? frameDelays(plan.seconds, GIF_FRAME).length : this.story.frames;
    const passes = plan.kind === 'range' ? PICTURE_PASSES : plan.passes;
    const frame = plan.kind === 'range' ? 0 : 6; // encoding and drawing
    this.onEstimate((layers * (passes * this.measured.ms + frame)) / 1000);
  }

  // ----------------------------------------------------------------------------------------- making

  /** Draws one layer in small groups of passes, so the page keeps answering, even on a slow computer. */
  private async draw(passes: number, at: (s: number) => Moment, check: () => void): Promise<void> {
    let step = this.measured ? Math.max(1, Math.min(passes, Math.round(60 / this.measured.ms))) : 4;
    for (let i = 0; i < passes; ) {
      const start = performance.now();
      const to = Math.min(passes, i + step);
      this.stage.addPasses(i, to, passes, at);
      await this.stage.settled();
      check();
      const ms = performance.now() - start;
      step = Math.max(1, Math.min(32, Math.round(((to - i) * 70) / Math.max(1, ms))));
      i = to;
    }
  }

  private async makeVideo(plan: Plan, signal: AbortSignal, onProgress: (p: MakeProgress) => void): Promise<Blob> {
    const settings = await videoConfig(plan.size, FPS);
    if (!settings) throw new Error("this browser can't make video");
    const check = (): void => this.check(signal);
    this.resize(plan.size);
    const maker = new VideoMaker(plan.size, FPS, settings);
    const { frames } = this.story;
    const start = performance.now();
    try {
      for (let k = 0; k < frames; k++) {
        this.stage.begin();
        await this.draw(plan.passes, (s) => this.moment(plan, (k + s * SHUTTER) / FPS), check);
        this.stage.end();
        this.show(plan, k / FPS);
        await maker.add(this.canvas, k, check);
        check();
        const each = (performance.now() - start) / 1000 / (k + 1);
        onProgress({ done: k + 1, total: frames, secondsLeft: k < 3 ? null : each * (frames - k - 1) });
      }
      return await maker.finish(frames, check);
    } catch (e) {
      maker.cancel();
      throw e;
    }
  }

  // -------------------------------------------------------------------------------------------- GIF

  private wantsSample(plan: Plan | null): boolean {
    return plan !== null && plan.kind !== 'range' && plan.file === 'gif' && !this.guess.palette && !this.lost;
  }

  /** One finished frame of a GIF, as pixels. `start` and `length` in seconds. */
  private async gifFrame(plan: Plan, start: number, length: number, check: () => void): Promise<Pixels> {
    const { width, height } = plan.size;
    const { canvas } = this.aside;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    this.stage.setSize(width, height);
    this.stage.begin();
    await this.draw(plan.passes, (s) => this.moment(plan, start + s * SHUTTER * length), check);
    this.stage.end();
    this.show(plan, start, this.aside);
    return this.aside.getImageData(0, 0, width, height).data;
  }

  /**
   * Draws one of the sample frames. After the last, picks the GIF's colors, and packs the samples to tell the page
   * about how big the file will be.
   */
  private async sampleGif(plan: Plan, check: () => void): Promise<void> {
    const guess = this.guess;
    const { width, height } = plan.size;
    const delays = frameDelays(plan.seconds, GIF_FRAME);
    const n = guess.frames.length;
    const length = GIF_FRAME / 100;
    const start = (((n >> 1) + 0.5) / GIF_SAMPLES) * plan.seconds + (n & 1) * length;
    guess.frames.push(await this.gifFrame(plan, start, length, check));
    if (guess.frames.length < 2 * GIF_SAMPLES) return;
    const count = new ColorCount();
    for (const f of guess.frames) count.add(f);
    guess.palette = count.palette();
    let first = 0;
    let later = 0;
    for (let i = 0; i < guess.frames.length; i += 2) {
      const gif = new GifMaker(width, height, guess.palette);
      const empty = gif.size;
      gif.add(guess.frames[i]!, 1);
      const one = gif.size;
      gif.add(guess.frames[i + 1]!, 1);
      first += (one - empty) / GIF_SAMPLES;
      later += (gif.size - one) / GIF_SAMPLES;
    }
    guess.frames.length = 0;
    if (guess === this.guess) this.onSize(first + later * (delays.length - 1));
  }

  private async makeGif(plan: Plan, signal: AbortSignal, onProgress: (p: MakeProgress) => void): Promise<Blob> {
    const check = (): void => this.check(signal);
    this.resize(plan.size);
    while (!this.guess.palette) await this.sampleGif(plan, check);
    const gif = new GifMaker(plan.size.width, plan.size.height, this.guess.palette);
    const delays = frameDelays(plan.seconds, GIF_FRAME);
    const start = performance.now();
    let at = 0;
    for (const [k, delay] of delays.entries()) {
      gif.add(await this.gifFrame(plan, at / 100, delay / 100, check), delay);
      this.ctx.drawImage(this.aside.canvas, 0, 0);
      at += delay;
      check();
      const each = (performance.now() - start) / 1000 / (k + 1);
      onProgress({ done: k + 1, total: delays.length, secondsLeft: k < 3 ? null : each * (delays.length - k - 1) });
    }
    return gif.finish();
  }

  private check(signal: AbortSignal): void {
    if (signal.aborted) throw new Cancelled();
    if (this.lost) throw new Error('the graphics chip stopped');
  }

  private ghosts(plan: Plan): number[] {
    const rig = this.look?.model.robot?.rig;
    const m = plan.picked[0];
    if (!rig || !m?.range) return [];
    return ghostValues(exportValues(rig)[rig.signals.indexOf(m.signals[0]!)] ?? 0, m.range, plan.positions);
  }

  /** The robot as it is, then the chosen mechanism's other positions, see-through, on top. */
  private async drawRange(plan: Plan, passes: number, check: () => void, onLayer: (done: number) => void = () => undefined): Promise<void> {
    const m = plan.picked[0];
    const base = this.moment(plan, 0);
    this.stage.begin();
    await this.draw(passes, () => base, check);
    this.stage.end();
    // Drawn aside and shown when it is whole, so the page doesn't flicker.
    const whole = document.createElement('canvas');
    whole.width = this.gl.width;
    whole.height = this.gl.height;
    const ctx = whole.getContext('2d', { alpha: false })!;
    ctx.drawImage(this.gl, 0, 0);
    onLayer(1);
    if (m) {
      ctx.globalAlpha = GHOST;
      for (const [n, value] of this.ghosts(plan).entries()) {
        const values = this.withValue(plan, value);
        this.stage.begin({ ghostOf: m.signals });
        await this.draw(passes, () => ({ ...base, values }), check);
        this.stage.end(true);
        ctx.drawImage(this.gl, 0, 0);
        onLayer(n + 2);
      }
    }
    this.ctx.drawImage(whole, 0, 0, this.canvas.width, this.canvas.height);
  }

  private async makeRange(plan: Plan, signal: AbortSignal, onProgress: (p: MakeProgress) => void): Promise<Blob> {
    this.resize(plan.size);
    const total = this.ghosts(plan).length + 1;
    const start = performance.now();
    await this.drawRange(plan, PICTURE_PASSES, () => this.check(signal), (done) => onProgress({ done, total, secondsLeft: ((performance.now() - start) / 1000 / done) * (total - done) }));
    const blob = await new Promise<Blob | null>((ok) => this.canvas.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('the browser could not make the PNG');
    return blob;
  }
}
