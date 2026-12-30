// The Motion tab: what to make, its settings, and the picture area while it is open. motion/studio.ts
// does the drawing.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Texture } from 'three';
import type { MaterialSpec } from '../materials/physical';
import type { LoadedModel } from '../model/load';
import { EncoderStopped, videoConfig } from '../motion/encode';
import type { Mechanism } from '../motion/mechanisms';
import { FPS, SECONDS, SHORT_MOVE_S, defaultSeconds, makeStory, shortestMove } from '../motion/story';
import { LostShapes } from '../motion/stage';
import { Cancelled, MotionStudio, type MakeProgress, type Plan } from '../motion/studio';
import { output as outputPreset } from '../presets/presets';
import { formatEstimate, formatSeconds } from '../render/progress';
import type { CameraState, EnvironmentState } from '../setup/renderbooth';

const KINDS = [
  { id: 'turntable', label: 'Turntable video' },
  { id: 'moving', label: 'Moving video' },
  { id: 'range', label: 'Range picture' },
] as const;

const SIZES = [
  { id: '720', label: '1280 × 720, for slides', width: 1280, height: 720 },
  { id: '1080', label: '1920 × 1080, sharper and slower', width: 1920, height: 1080 },
  { id: 'square', label: '1080 × 1080, square', width: 1080, height: 1080 },
] as const;

const FILES = [
  { id: 'mp4', label: 'Video (MP4)' },
  { id: 'gif', label: 'GIF' },
] as const;

const GIF_SIZES = [
  { id: 'small', label: '480 × 270, smaller file', width: 480, height: 270 },
  { id: 'medium', label: '640 × 360', width: 640, height: 360 },
  { id: 'large', label: '800 × 450, bigger file', width: 800, height: 450 },
  { id: 'square', label: '480 × 480, square', width: 480, height: 480 },
] as const;

const SHADOWS = [
  { id: 'soft', label: 'Soft (best)', passes: 64 },
  { id: 'fast', label: 'Rougher (2 to 3 times faster)', passes: 24 },
] as const;

/** Longer than this, the page suggests a faster choice. */
const LONG_S = 300;

/** Bytes. Above this, the page warns that a GIF is big. */
const BIG_GIF = 10e6;

export interface MotionInput {
  readonly open: boolean;
  readonly model: LoadedModel | null;
  readonly specs: readonly MaterialSpec[];
  readonly env: EnvironmentState;
  readonly texture: Texture | null;
  readonly camera: CameraState;
  readonly outputId: string;
  /** The opened file's name, for naming what is saved. */
  readonly fileName: string | null;
  /**
   * The path tracer is preparing the model. Its background workers borrow the shapes while they do
   * (render/bvh-worker.ts), so Motion has to wait. `isPreparing` is up to date before the page is.
   */
  readonly preparing: boolean;
  readonly isPreparing: () => boolean;
  readonly download: (blob: Blob, name: string) => void;
}

interface Result {
  readonly text: string;
  readonly blob: Blob;
  readonly name: string;
}

export function useMotion(input: MotionInput) {
  const { model, specs, env, texture, camera, outputId, fileName, download } = input;
  const robot = model?.robot ?? null;
  const [picked, setPicked] = useState<Plan['kind']>('moving');
  const [on, setOn] = useState<Readonly<Record<string, boolean>>>({});
  const [ranged, setRanged] = useState<string | null>(null);
  const [positions, setPositions] = useState(6);
  const [length, setLength] = useState<number | null>(null);
  const [timeline, setTimeline] = useState(true);
  const [file, setFile] = useState<Plan['file']>('mp4');
  const [videoSize, setVideoSize] = useState<string>('720');
  const [gifSize, setGifSize] = useState<string>('medium');
  const [bytes, setBytes] = useState<number | null>(null);
  const [shadows, setShadows] = useState<string>('soft');
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [progress, setProgress] = useState<MakeProgress | null>(null);
  const [making, setMaking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The studio has this model, so there is something to make.
  const [ready, setReady] = useState(false);
  const [canVideo, setCanVideo] = useState<boolean | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const studio = useRef<MotionStudio | null>(null);
  const stop = useRef<AbortController | null>(null);

  // Another model: its own mechanisms, and nothing left over from the last one.
  useEffect(() => {
    setReady(false);
    setOn({});
    setRanged(null);
    setLength(null);
    setResult(null);
    setProblem(null);
    setEstimate(null);
  }, [model]);

  const mechanisms: readonly Mechanism[] = robot?.mechanisms ?? [];
  const isOn = (m: Mechanism): boolean => m.kind !== 'slides' && (on[m.id] ?? m.on);
  const limited = mechanisms.filter((m) => m.range);
  const rangedOne = limited.find((m) => m.id === ranged) ?? limited[0] ?? null;
  const kind: Plan['kind'] = robot ? picked : 'turntable';
  const moving = mechanisms.filter(isOn);
  const seconds = length ?? (kind === 'moving' ? defaultSeconds(moving) : 8);
  const gif = kind !== 'range' && file === 'gif';
  const sizes = gif ? GIF_SIZES : SIZES;
  const sizeId = gif ? gifSize : videoSize;
  const size = sizes.find((s) => s.id === sizeId) ?? sizes[0];
  const still = outputPreset(outputId);
  const pickedKey = moving.map((m) => m.id).join();

  const plan = useMemo<Plan>(
    () => ({
      kind,
      file,
      size: kind === 'range' ? { width: still.width, height: still.height } : { width: size.width, height: size.height },
      passes: SHADOWS.find((s) => s.id === shadows)?.passes ?? 64,
      seconds,
      picked: kind === 'moving' ? moving : kind === 'range' && rangedOne ? [rangedOne] : [],
      timeline,
      positions,
      camera: { azimuthDeg: camera.azimuthDeg, elevationDeg: camera.elevationDeg, focalLengthMm: camera.focalLengthMm, margin: camera.margin },
    }),
    [model, kind, file, size, still, shadows, seconds, pickedKey, rangedOne, timeline, positions, camera.azimuthDeg, camera.elevationDeg, camera.focalLengthMm, camera.margin],
  );
  // What was made no longer matches the settings.
  useEffect(() => {
    setResult(null);
    setBytes(null);
  }, [plan, specs, env]);

  useEffect(() => {
    if (!input.open || canVideo !== null) return;
    void videoConfig(SIZES[0], FPS).then((c) => setCanVideo(c !== null));
  }, [input.open, canVideo]);

  // The making of a video goes on while the student looks at other tabs.
  const showing = (input.open || making) && model !== null;
  useEffect(() => {
    if (!showing || making || !model || !texture || !canvasRef.current || input.preparing || input.isPreparing()) return;
    try {
      studio.current ??= new MotionStudio(canvasRef.current, setEstimate, () => {
        setProblem('Motion stopped: your graphics chip ran out of room or was busy. Reload the page and open your model again. A smaller size may help.');
      }, setBytes);
      studio.current.set({ model, specs, env, texture }, plan);
      setReady(true);
    } catch (e) {
      setReady(false);
      setProblem(e instanceof LostShapes ? "Motion can't use this model, because the booth couldn't prepare it. Reload the page and open it again." : "Motion couldn't start in this browser. It needs WebGL 2.");
    }
  }, [showing, making, model, specs, env, texture, plan, input.preparing]);
  useEffect(() => {
    if (showing && playing) studio.current?.play();
    else studio.current?.pause();
  }, [showing, playing, model, texture]);
  useEffect(
    () => () => {
      stop.current?.abort();
      studio.current?.dispose();
      studio.current = null;
    },
    [],
  );

  const make = async (): Promise<void> => {
    const s = studio.current;
    if (!s || making || !model || !texture) return;
    const control = new AbortController();
    stop.current = control;
    setProblem(null);
    setResult(null);
    setProgress(null);
    setMaking(true);
    try {
      // The page tells the studio about a change a moment later. Clicking at once must not make the one before.
      s.set({ model, specs, env, texture }, plan);
      const made = await s.make(control.signal, setProgress);
      const stem = fileName?.replace(/\.(glb|gltf|zip)$/i, '').trim() || 'model';
      const name = kind === 'range' ? `${stem}-${(rangedOne?.label ?? 'range').replaceAll(' ', '-')}-range.png` : `${stem}-${kind}.${file}`;
      download(made.blob, name);
      setResult({ name, blob: made.blob, text: `Saved ${name} (${(made.blob.size / 1e6).toFixed(1)} MB). It took ${formatEstimate(made.seconds).replace(/^about /, '')}.` });
    } catch (e) {
      if (e instanceof EncoderStopped) setProblem(`This browser stopped partway through the video, so nothing was saved. GIFs still work here: under File, pick GIF. ${robot ? 'Range picture works too. ' : ''}For videos, open the booth in Chrome.`);
      else if (!(e instanceof Cancelled)) setProblem(`Motion couldn't finish: ${e instanceof Error ? e.message : String(e)}. Try a smaller size or a shorter ${kind === 'range' || !gif ? 'video' : 'GIF'}.`);
    } finally {
      setMaking(false);
      setProgress(null);
    }
  };

  const story = makeStory(plan.picked, seconds);
  return {
    ...{ canvasRef, showing, robot, kind, setKind: setPicked, mechanisms, isOn, moving, limited, rangedOne, setRanged, positions, setPositions, seconds, setLength, timeline, setTimeline, file, setFile, gif, bytes, sizes, sizeId: size.id, setSizeId: gif ? setGifSize : setVideoSize, shadows, setShadows, playing, setPlaying, estimate, progress, making, ready, result, problem, canVideo, make, story, download, model },
    setOn: (m: Mechanism, v: boolean) => setOn((o) => ({ ...o, [m.id]: v })),
    cancel: () => stop.current?.abort(),
  };
}
export type Motion = ReturnType<typeof useMotion>;

/** Whether there is something to make, and if not, why. */
function blocked(m: Motion): string | null {
  if (m.kind === 'range') return m.rangedOne ? null : 'No mechanism on this robot has limits, so there is no range to show. Add limits to its mates in Onshape, then make the model again.';
  if (!m.gif && m.canVideo === false) return "This browser can't make videos, but it can make GIFs. Under File, pick GIF. For videos, open the booth in Chrome.";
  if (m.kind === 'moving' && m.moving.length === 0) return 'Pick at least one mechanism to move.';
  return null;
}

const megabytes = (bytes: number): string => `${bytes < 9.5e6 ? Math.max(0.1, bytes / 1e6).toFixed(1) : Math.round(bytes / 1e6)} MB`;

/** Under the picture, in place of Render and Save PNG. */
export function MotionControls({ motion: m }: { motion: Motion }): JSX.Element {
  const what = m.kind === 'range' ? 'picture' : m.gif ? 'GIF' : 'video';
  const stopped = blocked(m);
  const p = m.progress;
  return (
    <div class="controls" data-testid="motion-controls">
      <div class="buttons">
        {m.kind !== 'range' && (
          <button type="button" onClick={() => m.setPlaying(!m.playing)} disabled={m.making}>
            {m.playing ? 'Pause preview' : 'Play preview'}
          </button>
        )}
        {m.making ? (
          <button type="button" onClick={m.cancel}>
            Cancel
          </button>
        ) : (
          <button type="button" class="primary" onClick={() => void m.make()} disabled={!m.ready || stopped !== null || (what === 'video' && !m.canVideo)}>
            Make {what}
          </button>
        )}
        {m.result && (
          <button type="button" onClick={() => m.download(m.result!.blob, m.result!.name)}>
            Save it again
          </button>
        )}
      </div>
      <div class="progress" data-testid="motion-progress">
        <progress max={1} value={p ? p.done / p.total : m.result ? 1 : 0} aria-label={`Making the ${what}`} />
        <span>
          {m.making
            ? p
              ? `${what === 'picture' ? 'Position' : 'Frame'} ${p.done} of ${p.total}${p.secondsLeft === null ? '' : ` · ${formatSeconds(p.secondsLeft)}`}`
              : 'Starting…'
            : m.result
              ? 'done'
              : stopped || m.problem
                ? ''
                : m.estimate === null
                  ? 'Working out the time…'
                  : `Takes ${formatEstimate(m.estimate)} on this computer${m.gif && m.bytes !== null ? ` · about ${megabytes(m.bytes)}` : ''}`}
        </span>
        <span role="status" class="visually-hidden">
          {m.making ? `Making the ${what}.` : ''}
        </span>
      </div>
    </div>
  );
}

function why(m: Mechanism): string {
  switch (m.kind) {
    case 'limits':
      return `Moves ${m.travel} in all, between the limits in your CAD.`;
    case 'roller':
      return `${m.signals.length > 1 ? `${m.signals.length} rollers. They spin` : 'A roller. It spins'} in place.`;
    case 'turns':
      return "Left out: your CAD sets no limits, so nobody can tell from it how far the real one turns. If you turn it on, it goes all the way around.";
    case 'slides':
      return "Can't move: your CAD sets no limits, so the booth can't tell how far it slides. Add limits to its mate in Onshape, then make the model again.";
  }
}

export function MotionSettings({ motion: m }: { motion: Motion }): JSX.Element {
  if (!m.model) return <p>Open a GLB to make a turntable video. Open a robot from cad2ascope to see its mechanisms move.</p>;
  const stopped = blocked(m);
  const range = m.kind === 'range';
  return (
    <fieldset disabled={m.making} data-testid="motion">
      <legend>Motion</legend>
      <div class="buttons" role="group" aria-label="What to make">
        {KINDS.map((k) => (
          <button key={k.id} type="button" aria-pressed={k.id === m.kind} disabled={!m.robot && k.id !== 'turntable'} onClick={() => m.setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      {!m.robot && (
        <p class="small">
          A GLB can only turn. To see mechanisms move, build your robot at{' '}
          <a href="https://ascope.cad2tools.org" target="_blank" rel="noopener noreferrer" title="Opens in a new tab">
            cad2ascope
          </a>
          , click <strong>Download the model (zip)</strong>, and open that zip here.
        </p>
      )}
      <div role="status">
        {stopped && <p class="note small" data-testid="motion-blocked">{stopped}</p>}
        {m.problem && <p class="note small" data-testid="motion-problem">{m.problem}</p>}
        {m.result && <p class="note small" data-testid="motion-result">{m.result.text}</p>}
      </div>

      {m.kind === 'moving' && (
        <div role="group" aria-labelledby="movers-heading" class="movers">
          <h3 id="movers-heading">What moves</h3>
          <p class="small">One at a time, because your robot may not be able to do everything at once.</p>
          {m.mechanisms.map((x) => (
            <div key={x.id} class="mover">
              <label class="check">
                <input type="checkbox" checked={m.isOn(x)} disabled={x.kind === 'slides'} aria-describedby={`why-${x.id}`} onChange={(e) => m.setOn(x, e.currentTarget.checked)} />
                {x.label}
              </label>
              <p class="small" id={`why-${x.id}`}>
                {why(x)}
              </p>
            </div>
          ))}
        </div>
      )}
      {range && m.rangedOne && (
        <>
          <label>
            Mechanism
            <select data-testid="range-mechanism" value={m.rangedOne.id} onChange={(e) => m.setRanged(e.currentTarget.value)}>
              {m.limited.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label} ({x.travel})
                </option>
              ))}
            </select>
          </label>
          <label>
            Positions: {m.positions}
            <input type="range" min={2} max={12} step={1} value={m.positions} aria-valuetext={`${m.positions} positions`} onInput={(e) => m.setPositions(Number(e.currentTarget.value))} />
          </label>
          <p class="small">The solid one is where your CAD has it. The see-through ones are spread evenly between its limits. The picture is the size you picked in the Render tab.</p>
        </>
      )}

      {!range && (
        <>
          <label>
            File
            <select data-testid="motion-file" value={m.file} onChange={(e) => m.setFile(e.currentTarget.value === 'gif' ? 'gif' : 'mp4')}>
              {FILES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          {m.gif && <p class="small">A GIF plays by itself, over and over, in places that don't take videos. It has fewer colors than a video, and a smaller picture.</p>}
          <label>
            Length {m.seconds} seconds
            <input type="range" data-testid="motion-seconds" min={SECONDS.min} max={SECONDS.max} step={1} value={m.seconds} aria-valuetext={`${m.seconds} seconds`} onInput={(e) => m.setLength(Number(e.currentTarget.value))} />
          </label>
          {shortestMove(m.story) < SHORT_MOVE_S && m.kind === 'moving' && <p class="small">That's quick: under {SHORT_MOVE_S} seconds for some mechanisms. A longer {m.gif ? 'GIF' : 'video'} is easier to follow.</p>}
          {m.kind === 'moving' && (
            <label class="check">
              <input type="checkbox" checked={m.timeline} onChange={(e) => m.setTimeline(e.currentTarget.checked)} />
              Names and timeline
            </label>
          )}
          <label>
            Size
            <select data-testid="motion-size" value={m.sizeId} onChange={(e) => m.setSizeId(e.currentTarget.value)}>
              {m.sizes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Shadows
            <select data-testid="motion-shadows" value={m.shadows} onChange={(e) => m.setShadows(e.currentTarget.value)}>
              {SHADOWS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {!m.making && m.estimate !== null && m.estimate > LONG_S && !stopped && <p class="note small">That's a long wait on this computer. Try rougher shadows, a smaller size or a shorter {m.gif ? 'GIF' : 'video'}.</p>}
          {m.gif && !m.making && m.bytes !== null && m.bytes > BIG_GIF && !stopped && (
            <p class="note small" data-testid="motion-big">
              This GIF will be about {megabytes(m.bytes)}, which is too big for some sites. For a smaller file, pick a smaller size or a shorter length, or pick Video (MP4).
            </p>
          )}
        </>
      )}
      <p class="small">
        Motion uses faster graphics than Render, so the light and shadows look a little different from your pictures. Drag the picture to pick where the camera starts. Your materials, scene and lighting come from the other tabs.
        {!range && ' Keep this tab open while it works.'}
      </p>
    </fieldset>
  );
}
