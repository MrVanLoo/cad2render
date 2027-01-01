import type { JSX } from 'preact';
import type { Texture } from 'three';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CameraParams } from '../framing/framing';
import { orbit } from '../framing/framing';
import { F_STOPS, depthOfFieldM, isClick, pointerToNdc } from '../framing/focus';
import { hexRgb, rgbHex, type MaterialChoice } from '../materials/library';
import { CountingLine, PROMISE, count } from '../count/none';
import { flagsFor, materialSpec, type MaterialFlags, type MaterialSpec } from '../materials/physical';
import { loadGlb, type LoadedModel } from '../model/load';
import { NotARobotZip, loadRobot } from '../robot/load';
import { isZip } from '../robot/zip';
import { TRIANGLE_WARNING, effectiveChoice, type Overrides, type PartInfo } from '../model/parts';
import { ENVIRONMENTS, LIGHTING, OUTPUTS, QUALITIES, VIEWS, output as outputPreset, quality as qualityPreset } from '../presets/presets';
import type { RendererKind } from '../render/backend';
import { Booth, NeedsFreshCanvas, type BoothStatus } from '../render/booth';
import { RateWindow, estimateRenderSeconds, formatEstimate, formatSeconds, predictedRate, progress } from '../render/progress';
import { hdriAvailable, type EnvEncoding } from '../scene/environment';
import { keyLightSide } from '../scene/lighting';
import { isClearBackground } from '../render/transparent';
import { defaultCamera, defaultEnvironment, defaultSceneState, parse, reapplyReport, serialize, setupFileName, type CameraState, type EnvironmentState, type OutputState } from '../setup/renderbooth';
import { AUTO_Y_UP_NOTE, UP_AXES, UP_AXIS_LABELS, isUpAxis, type UpAxis } from '../glb/up-axis';
import { Notes, check, info, type Note } from './Notes';
import { MotionControls, MotionSettings, useMotion } from './Motion';
import { PartList } from './PartList';
import { provenance, stampPng } from './provenance';
import { TabList, TabPanel, type TabName } from './Tabs';
import { savedTheme, saveTheme, type Theme } from './theme';

const BOOTH_VERSION = __BOOTH_VERSION__;

/** ?renderer=webgl forces the WebGL fallback (for testing it on a WebGPU machine). */
function rendererPrefFromUrl(): 'auto' | 'webgl' {
  return new URLSearchParams(location.search).get('renderer') === 'webgl' ? 'webgl' : 'auto';
}

/**
 * The menu, in the same order on every cad2 page. New tabs, so a click never loses the model and its overrides.
 */
const CAD2_MENU = [
  { name: 'cad2tools', url: 'https://cad2tools.org' },
  { name: 'cad2ascope', url: 'https://ascope.cad2tools.org' },
  { name: 'cad2mosim-mod', url: 'https://mosim.cad2tools.org' },
  { name: 'cad2render', url: null }, // this page
  { name: 'cad2wireframe', url: 'https://wireframe.cad2tools.org' },
] as const;

/** The public Onshape document with Render Material and Render Check (docs/handoff/onshape-features-release.md). */
const ONSHAPE_FEATURES = 'https://cad.onshape.com/documents/e8deac30064deef236a8a79d/w/7f43d2fd4d23817b6fd88dad/e/f900b3d0e8db77669c9bc88d';

const RENDERER_LABEL: Record<RendererKind, string> = { webgpu: 'WebGPU', webgl: 'WebGL' };

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function stamp(): string {
  const d = new Date();
  const p = (n: number): string => n.toString().padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function specsFor(model: LoadedModel, overrides: Overrides, flags: MaterialFlags): MaterialSpec[] {
  const specs: MaterialSpec[] = [];
  for (const part of model.parts) {
    for (const prim of part.primitives) {
      specs[prim.index] = materialSpec(effectiveChoice(part, prim, overrides).choice, prim.partColor, flags);
    }
  }
  return specs;
}

/** A GLB, or a robot zip from cad2ascope. */
const loadModel = (bytes: Uint8Array, up: UpAxis): Promise<LoadedModel> => (isZip(bytes) ? loadRobot(bytes, up) : loadGlb(bytes, up));

/** Motion's graphics have no brushed look, as in the WebGL fallback. */
const MOTION_FLAGS: MaterialFlags = { anisotropy: false, clearcoat: true };

export function App(): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const boothRef = useRef<Booth | null>(null);
  // The path tracer (ADR 0007): WebGPU when available, else WebGL. A WebGPU start that fails after
  // claiming the canvas retries with WebGL on a new canvas (canvasKey remounts it).
  const [rendererPref, setRendererPref] = useState(rendererPrefFromUrl);
  const [canvasKey, setCanvasKey] = useState(0);
  const [rendererKind, setRendererKind] = useState<RendererKind | null>(null);
  const [rendererNote, setRendererNote] = useState<string | null>(null);
  // Bumped when a Booth is ready, so the effects below push the current state into it.
  const [boothReady, setBoothReady] = useState(0);
  const flags = useMemo(() => flagsFor(rendererKind, location.search), [rendererKind]);

  const [model, setModel] = useState<LoadedModel | null>(null);
  // The loaded GLB's file name, so a saved setup file is named after it (setupFileName).
  const [glbName, setGlbName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<{ id: number; items: Note[] }>({ id: 0, items: [] });
  // Hidden notes come back with the next load, or when the lighting fails.
  const [notesOpen, setNotesOpen] = useState(true);
  const showNotes = useCallback((items: Note[]) => {
    setNotes((n) => ({ id: n.id + 1, items }));
    setNotesOpen(true);
  }, []);
  const [overrides, setOverrides] = useState<Overrides>({ parts: {}, colors: {} });
  const [camera, setCamera] = useState<CameraState>(defaultCamera());
  const [env, setEnv] = useState<EnvironmentState>(defaultEnvironment());
  const [out, setOut] = useState<OutputState>(defaultSceneState().output);
  const [envNote, setEnvNote] = useState<string | null>(null);
  const [envEncoding, setEnvEncoding] = useState<EnvEncoding>('fallback');
  const [envTexture, setEnvTexture] = useState<Texture | null>(null);
  const [focusNote, setFocusNote] = useState<string | null>(null);
  const [status, setStatus] = useState<BoothStatus | null>(null);
  const rateWindow = useRef(new RateWindow());
  const barFloor = useRef(0);
  const lastElapsed = useRef(0);
  // True from Render until that render finishes, stops or fails, so each one is counted once.
  const renderOpen = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const orbiting = useRef(false);
  // Parts first: picking materials is the booth's main job.
  const [tab, setTab] = useState<TabName>('Parts');
  const [theme, setTheme] = useState<Theme>(() => savedTheme(() => localStorage));
  const [preparing, setPreparing] = useState(false);
  // BVH build progress (0..1) during a WebGPU worker build, else null.
  const [buildProgress, setBuildProgress] = useState<number | null>(null);
  // Which GLB axis points up (glb/up-axis.ts). Changing it loads the kept GLB bytes again.
  const [upAxis, setUpAxis] = useState<UpAxis>('auto');
  const glbBytes = useRef<Uint8Array | null>(null);
  const loadSeq = useRef(0);

  // Renderer lifetime.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let t: ReturnType<typeof setInterval> | undefined;
    void Booth.create(
      canvas,
      {
        onPreparing: (p) => {
          setPreparing(p);
          setBuildProgress(null);
        },
        onBuildProgress: setBuildProgress,
        onFailure: (message, kind, big) => {
          setError(message);
          count.failed(kind, big, renderOpen.current);
          renderOpen.current = false;
        },
        onEnvironment: (env) => {
          setEnvNote(env.note);
          if (env.note) setNotesOpen(true);
          setEnvEncoding(env.encoding);
          setEnvTexture(env.texture);
        },
      },
      { prefer: rendererPref },
    ).then(
      ({ booth, fallbackReason }) => {
        if (cancelled) {
          booth.dispose();
          return;
        }
        boothRef.current = booth;
        setRendererKind(booth.status().renderer);
        setRendererNote((prev) => (fallbackReason ? (prev ? `${prev}; ` : '') + `using WebGL: ${fallbackReason}` : prev));
        setBoothReady((n) => n + 1);
        t = setInterval(() => {
          const b = boothRef.current;
          if (!b) return;
          const st = b.status();
          // Feed the recent-speed window during a render; a new render (elapsed going back)
          // starts it over.
          if (st.rendering) {
            if (st.elapsedMs < lastElapsed.current) {
              rateWindow.current.reset();
              barFloor.current = 0;
            }
            rateWindow.current.add(st.elapsedMs, st.samples);
          } else {
            rateWindow.current.reset();
            barFloor.current = 0;
          }
          lastElapsed.current = st.elapsedMs;
          if (renderOpen.current && st.rendering && st.samples >= st.target) {
            renderOpen.current = false;
            count.finished(st.elapsedMs / 1000);
          }
          setStatus(st);
        }, 250);
      },
      (e: unknown) => {
        if (cancelled) return;
        if (e instanceof NeedsFreshCanvas) {
          count.noRenderer('webgpu');
          setRendererNote(e.message);
          setRendererPref('webgl');
          setCanvasKey((k) => k + 1);
          return;
        }
        count.noRenderer('webgl');
        setWebglError(`This browser couldn't start WebGL 2 (${String(e)}).`);
      },
    );
    return () => {
      cancelled = true;
      if (t) clearInterval(t);
      boothRef.current?.dispose();
      boothRef.current = null;
    };
  }, [canvasKey, rendererPref]);

  const pickTheme = (next: Theme): void => {
    document.documentElement.dataset.theme = next;
    saveTheme(next, () => localStorage);
    setTheme(next);
  };

  const outPreset = outputPreset(out.id);
  useEffect(() => boothRef.current?.setOutputSize(outPreset.width, outPreset.height), [outPreset.width, outPreset.height, boothReady]);
  useEffect(() => boothRef.current?.setEnvironment(env), [env, boothReady]);
  useEffect(() => boothRef.current?.setModel(model), [model, boothReady]);
  useEffect(() => {
    if (model) boothRef.current?.setMaterials(specsFor(model, overrides, flags));
  }, [model, overrides, flags, boothReady]);
  useEffect(() => boothRef.current?.setCamera(camera, !orbiting.current), [camera, boothReady]);

  const motionSpecs = useMemo(() => (model ? specsFor(model, overrides, MOTION_FLAGS) : []), [model, overrides]);
  const motion = useMotion({ open: tab === 'Motion', model, specs: motionSpecs, env, texture: envTexture, camera, outputId: out.id, fileName: glbName, preparing, isPreparing: () => boothRef.current?.status().preparing ?? false, download });
  // Only one of them draws at a time. A picture that was rendering carries on afterwards.
  useEffect(() => boothRef.current?.setPaused(motion.showing), [motion.showing, boothReady]);

  // Loading.
  const loadFiles = useCallback(async (files: FileList | File[] | null) => {
    if (!files) return;
    const list = [...files];
    const glb = list.find((f) => /\.(glb|gltf|zip)$/i.test(f.name) || f.type === 'model/gltf-binary');
    const setup = list.find((f) => /\.renderbooth\.json$|\.json$/i.test(f.name));
    setError(null);
    const msgs: Note[] = [];
    let nextOverrides = overrides;
    let nextUp = upAxis;
    if (setup) {
      try {
        const r = parse(await setup.text());
        nextOverrides = r.state.overrides;
        nextUp = r.state.model.upAxis;
        setOverrides(r.state.overrides);
        setCamera(r.state.camera);
        setEnv(r.state.environment);
        setOut(r.state.output);
        setUpAxis(nextUp);
        count.setupOpened();
        msgs.push(info(`Loaded setup ${setup.name}.`), ...r.warnings.map((w) => check(`In the setup file, ${w}.`)));
      } catch (e) {
        count.unreadable('setup');
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
    }
    const bytes = glb ? new Uint8Array(await glb.arrayBuffer()) : glbBytes.current;
    // A setup file alone, with a model already loaded, may turn that model.
    if (bytes && (glb || (model && model.normalize.upAxis !== nextUp))) {
      const seq = ++loadSeq.current;
      setLoading(true);
      try {
        const m = await loadModel(bytes, nextUp);
        if (seq !== loadSeq.current) return; // a newer load or up-axis change won
        glbBytes.current = bytes;
        setModel(m);
        if (glb) {
          setGlbName(glb.name);
          count.loaded(bytes.byteLength);
        }
        if (m.triangles > TRIANGLE_WARNING) {
          msgs.push(
            check(`This model has ${m.triangles.toLocaleString()} triangles, more than ${TRIANGLE_WARNING.toLocaleString()}. Rendering will be slow. Re-export the GLB from Onshape at Coarse or Medium resolution.`),
          );
        }
        if (m.robot && glb) msgs.push(info(`Opened the robot ${m.robot.rig.name}. The Motion tab can move its mechanisms.`));
        if (nextUp !== 'auto') msgs.push(info(`Up axis: ${UP_AXIS_LABELS[nextUp]}.`));
        else if (!m.robot && m.normalize.upAxisUsed === '+Y') msgs.push(info(AUTO_Y_UP_NOTE));
        const rep = reapplyReport(m.parts, nextOverrides);
        if (rep.matched.length + rep.matchedColors.length > 0) msgs.push(info(`Reapplied ${rep.matched.length} part and ${rep.matchedColors.length} color overrides.`));
        if (rep.unmatched.length > 0) msgs.push(check(`No part matches ${rep.unmatched.length} saved override(s): ${rep.unmatched.join(', ')}.`));
      } catch (e) {
        if (e instanceof NotARobotZip) {
          count.unreadable('other-file');
          setError(e.message);
          return;
        }
        if (glb) count.unreadable('glb');
        setError(`Couldn't read ${glb?.name ?? glbName ?? 'the model'}: ${e instanceof Error ? e.message : String(e)}`);
        if (!setup) return; // the last model is still open, and so are its notes
      } finally {
        if (seq === loadSeq.current) setLoading(false);
      }
    } else if (!setup) {
      count.unreadable('other-file');
      setError('Drop a .glb file exported from Onshape, a robot .zip from cad2ascope, or a .renderbooth.json setup file.');
      return;
    }
    showNotes(msgs);
  }, [overrides, upAxis, model, glbName, showNotes]);

  // Up axis: load the same GLB again with the new turn, so framing, the floor, the ground shadow,
  // part boxes and wood coordinates all follow (Booth.setModel re-frames and restarts the tracer).
  // A clicked focus point was in the old frame, so focus goes back to the model center.
  const changeUpAxis = useCallback(async (up: UpAxis) => {
    setUpAxis(up);
    const bytes = glbBytes.current;
    if (!bytes) return;
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    try {
      const m = await loadModel(bytes, up);
      if (seq !== loadSeq.current) return;
      setModel(m);
      setCamera((c) => (c.dof.focusPoint ? { ...c, dof: { ...c.dof, focusPoint: null, focusDistanceM: null } } : c));
      showNotes([info(`Turned the model: ${UP_AXIS_LABELS[up]}.`), ...(up === 'auto' && m.normalize.upAxisUsed === '+Y' ? [info(AUTO_Y_UP_NOTE)] : [])]);
    } catch (e) {
      setError(`Couldn't turn the model: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, []);

  // Overrides.
  const onOverride = useCallback((part: PartInfo, choice: MaterialChoice | null) => {
    setOverrides((o) => {
      const parts = { ...o.parts };
      if (choice) parts[part.key] = choice;
      else delete parts[part.key];
      return { ...o, parts };
    });
  }, []);
  const onColorOverride = useCallback((color: string, choice: MaterialChoice) => {
    setOverrides((o) => {
      // The color rule covers every part of this color; drop part overrides it would duplicate.
      const parts = { ...o.parts };
      for (const p of model?.parts ?? []) {
        if (p.primitives.some((pr) => rgbHex(pr.partColor) === color)) delete parts[p.key];
      }
      return { parts, colors: { ...o.colors, [color]: choice } };
    });
  }, [model]);

  // Camera.
  // A press that moves less than a few pixels is a click: with depth of field on, it focuses on
  // the point of the model under the pointer. Anything longer orbits.
  const dragFrom = useRef<{ x: number; y: number; cam: CameraParams; moved: boolean } | null>(null);
  const onPointerDown = (e: PointerEvent): void => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragFrom.current = { x: e.clientX, y: e.clientY, cam: camera, moved: false };
  };
  const onPointerMove = (e: PointerEvent): void => {
    const d = dragFrom.current;
    if (!d) return;
    if (!d.moved && isClick(e.clientX - d.x, e.clientY - d.y)) return;
    d.moved = true;
    orbiting.current = true;
    const next = orbit(d.cam, e.clientX - d.x, e.clientY - d.y);
    setCamera({ ...camera, ...next, view: 'custom' });
  };
  const onPointerUp = (e: PointerEvent): void => {
    const d = dragFrom.current;
    dragFrom.current = null;
    orbiting.current = false;
    if (d && !d.moved) {
      if (camera.dof.enabled && !motion.showing) focusAt(e);
      return;
    }
    boothRef.current?.setCamera(camera, true);
  };
  const focusAt = (e: PointerEvent): void => {
    const canvas = e.currentTarget as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const [nx, ny] = pointerToNdc(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
    const point = boothRef.current?.pickFocusPoint(nx, ny) ?? null;
    if (!point) {
      setFocusNote('That spot misses the model. Click on a part to focus there.');
      return;
    }
    setFocusNote(null);
    setCamera({ ...camera, dof: { ...camera.dof, focusPoint: point, focusDistanceM: null } });
  };
  const focusM = status?.focusDistanceM ?? null;
  // Keyboard alternative to dragging: arrows orbit (15° a press), + and - zoom the margin.
  const onCanvasKey = (e: KeyboardEvent): void => {
    const step = 50; // pixels of drag; orbit() turns 0.3° per pixel
    const turn: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const t = turn[e.key];
    if (t) {
      e.preventDefault();
      setCamera({ ...camera, ...orbit(camera, t[0], t[1]), view: 'custom' });
    } else if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') {
      e.preventDefault();
      const d = e.key === '-' || e.key === '_' ? 0.1 : -0.1;
      setCamera({ ...camera, margin: Math.max(-0.5, Math.min(3, camera.margin + d)) });
    }
  };

  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    setCamera({ ...camera, margin: Math.max(-0.5, Math.min(3, camera.margin + e.deltaY * 0.001)) });
  };

  // Rendering.
  const q = qualityPreset(out.quality);
  const rendering = status?.rendering ?? false;
  // Time estimates (render/progress.ts): before a render, from the preview's measured speed; during
  // one, from the recent speed, blended with that estimate at first. The bar never moves backward.
  const rendererForEstimate = status?.renderer ?? rendererKind ?? 'webgpu';
  const estimateFor = (samples: number): number | null =>
    status ? estimateRenderSeconds(samples, status.previewPixelRate, status.outputPixels, rendererForEstimate) : null;
  const prog = status
    ? progress({
        samples: status.samples,
        target: status.target,
        elapsedMs: status.elapsedMs,
        firstSampleMs: status.firstSampleMs,
        recentRate: rendering ? rateWindow.current.rate() : null,
        priorRate: rendering ? predictedRate(status.previewPixelRate, status.outputPixels, rendererForEstimate) : null,
      })
    : null;
  const barFraction = rendering && prog ? Math.max(prog.fraction, barFloor.current) : (prog?.fraction ?? 0);
  if (rendering) barFloor.current = prog?.done ? 0 : barFraction;
  // For the live region: changes only when a render starts, finishes or stops, never per sample.
  const renderAnnouncement = rendering ? (prog?.done ? `Render done at ${prog.target} samples. Save PNG is ready.` : 'Rendering.') : '';
  const startRender = (): void => {
    boothRef.current?.startRender(q.samples);
    renderOpen.current = true;
    if (rendererKind) count.started(rendererKind);
  };
  const stopRender = (): void => {
    boothRef.current?.stopRender();
    if (renderOpen.current) count.stopped();
    renderOpen.current = false;
  };
  const savePng = (): void => {
    const b = boothRef.current;
    if (!b || !model) return;
    const envInfo = b.environmentInfo();
    const hdri = envInfo?.kind ?? 'fallback';
    const encoding = envInfo?.encoding ?? 'fallback';
    b.requestSave((blob, samples, info) => {
      if (!blob) {
        count.pictureFailed();
        setError('The browser could not encode the PNG.');
        return;
      }
      const meta = provenance({
        boothVersion: BOOTH_VERSION,
        output: { ...out, width: outPreset.width, height: outPreset.height },
        samples,
        targetSamples: q.samples,
        camera: { ...camera, dof: { ...camera.dof, focusDistanceM: info.focusDistanceM ?? camera.dof.focusDistanceM } },
        environment: { ...env, hdri, encoding },
        render: info,
        parts: model.parts,
        overrides,
        normalizer: `${model.normalize.provisional ? 'provisional (pre-S1)' : 'GLB.md'}${model.normalize.upAxis === 'auto' ? (model.normalize.upAxisUsed === '+Y' ? ', up axis auto (+Y)' : '') : `, up axis ${model.normalize.upAxis}`}`,
      });
      void stampPng(blob, meta).then((png) => {
        download(png, `render-${out.id}-${stamp()}.png`);
        count.saved('picture');
      });
    });
  };
  const saveSetup = (): void => {
    // Record the focus distance the booth resolved, for reference (the render queue uses focusPoint).
    const cam = { ...camera, dof: { ...camera.dof, focusDistanceM: boothRef.current?.focusDistance() ?? camera.dof.focusDistanceM } };
    const text = serialize({ overrides, camera: cam, environment: env, output: out, model: { upAxis } }, BOOTH_VERSION);
    download(new Blob([text], { type: 'application/json' }), setupFileName(glbName, stamp()));
    count.saved('setup');
  };

  // A new environment preset keeps a transparent background (a choice for slides) and the ground
  // shadow toggle; otherwise it takes the preset's own background (studio_white: white). The
  // sweep's shadow catcher comes from the preset.
  const envPresetFor = (id: string): EnvironmentState => {
    const d = defaultEnvironment(id);
    return { ...d, background: env.background === 'transparent' ? 'transparent' : d.background, groundShadow: env.groundShadow };
  };
  // Transparent and white both render with no environment behind the model.
  const transparent = isClearBackground(env.background);
  const white = env.background === 'white';

  return (
    <div
      class={`app${dragging ? ' dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void loadFiles(e.dataTransfer?.files ?? null);
      }}
    >
      <header>
        <h1>Render Booth</h1>
        <label class="button">
          Open GLB, robot or setup…
          <input
            ref={fileRef}
            type="file"
            class="visually-hidden"
            data-testid="file-input"
            accept=".glb,.gltf,model/gltf-binary,.zip,.json"
            multiple
            onChange={(e) => {
              void loadFiles(e.currentTarget.files);
              e.currentTarget.value = '';
            }}
          />
        </label>
        <button type="button" onClick={saveSetup} disabled={!model} title="Saves your materials, camera, lighting and scene as a .renderbooth.json named after your GLB. Turn it in with the GLB.">
          Save setup
        </button>
        <span class="muted">v{BOOTH_VERSION} · {PROMISE}</span>
        <div class="theme" role="group" aria-label="Theme">
          <span aria-hidden="true">Theme</span>
          <button type="button" aria-pressed={theme === 'dark'} onClick={() => pickTheme('dark')}>
            Dark
          </button>
          <button type="button" aria-pressed={theme === 'light'} onClick={() => pickTheme('light')}>
            Light
          </button>
        </div>
        <nav aria-label="cad2 tools (open in a new tab)">
          {CAD2_MENU.map((t) =>
            t.url === null ? (
              <span key={t.name} aria-current="page">
                {t.name}
              </span>
            ) : (
              // The home page isn't a tool, so a click on it isn't counted as one.
              <a key={t.name} href={t.url} target="_blank" rel="noopener noreferrer" title="Opens in a new tab" onClick={() => t.name !== 'cad2tools' && count.otherTool()}>
                {t.name}
              </a>
            ),
          )}
        </nav>
      </header>

      <main>
        <Notes loadId={notes.id} loadNotes={notes.items} lightingFailed={envNote !== null} open={notesOpen} onToggle={setNotesOpen} />
        <section class="viewport" aria-label="Preview">
          {/* Live regions stay in the DOM so screen readers hear what is added to them. */}
          <div role="alert" class="errors">
            {webglError && <p class="error">{webglError}</p>}
            {error && <p class="error" data-testid="error">{error}</p>}
          </div>
          <div class="picture">
            {/* Before the canvas so it comes first in the Tab order; it is drawn on top. */}
            {!model && (
              <div class="drop-hint">
                <p>Drop a GLB from Onshape or a robot zip from cad2ascope here</p>
                <button type="button" onClick={() => fileRef.current?.click()}>
                  Choose a file…
                </button>
              </div>
            )}
            <canvas
              key={canvasKey}
              ref={canvasRef}
              hidden={motion.showing}
              data-testid="canvas"
              tabIndex={0}
              role="img"
              aria-label="Render preview. Drag or use the arrow keys to orbit; plus and minus zoom."
              onKeyDown={onCanvasKey}
              class={`${white ? 'white-bg' : transparent ? 'checker' : ''}${camera.dof.enabled ? ' focus-pick' : ''}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onWheel={onWheel}
            />
            <canvas
              ref={motion.canvasRef}
              data-testid="motion-canvas"
              hidden={!motion.showing}
              tabIndex={0}
              role="img"
              aria-label="Motion preview. Drag or use the arrow keys to pick where the camera starts; plus and minus zoom."
              onKeyDown={onCanvasKey}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onWheel={onWheel}
            />
            {/* Over the picture, so it doesn't change size while a model loads or after a missed click. */}
            <div class="on-picture">
              <div role="status">
                {loading && <p class="note small">Loading…</p>}
                {preparing && (
                  <p class="note small" data-testid="preparing">
                    Preparing model…{buildProgress !== null && buildProgress < 1 ? ` ${Math.round(buildProgress * 100)}%` : ''}
                  </p>
                )}
              </div>
              <div role="status">
                {motion.showing && rendering && !prog?.done && (
                  <p class="note small" data-testid="render-paused">
                    Your render is paused while Motion {motion.making && tab !== 'Motion' ? 'finishes' : 'is open'}. It carries on after.
                  </p>
                )}
              </div>
              <div role="status">{focusNote && <p class="note small">{focusNote}</p>}</div>
            </div>
          </div>
          {motion.showing && <MotionControls motion={motion} />}
          <div class="controls" hidden={motion.showing}>
            <div class="buttons" role="group" aria-label="Quality">
              {QUALITIES.map((x) => (
                <button key={x.id} type="button" aria-pressed={x.id === out.quality} onClick={() => setOut({ ...out, quality: x.id })}>
                  {x.label} {x.samples}
                  {estimateFor(x.samples) !== null && (
                    <span class="estimate" data-testid={`estimate-${x.id}`}>
                      {' '}
                      · {formatEstimate(estimateFor(x.samples))}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div class="buttons">
              {rendering ? (
                <button type="button" onClick={stopRender}>
                  Stop
                </button>
              ) : (
                <button type="button" class="primary" onClick={startRender} disabled={!model || status?.failed}>
                  Render
                </button>
              )}
              <button type="button" onClick={savePng} disabled={!model || !rendering || status?.failed}>
                Save PNG
              </button>
            </div>
            <div class="progress" data-testid="progress">
              <progress max={1} value={barFraction} aria-label="Render progress" data-testid="render-progress" />
              <span data-testid="samples" data-samples={Math.floor(status?.samples ?? 0)} data-preview-rate={status?.previewRate?.toFixed(2)} data-first-sample-ms={status?.firstSampleMs?.toFixed(0)}>
                {Math.floor(prog?.samples ?? 0)} / {prog?.target ?? 0} samples
              </span>
              <span class="muted">{rendering ? (prog?.done ? 'done' : formatSeconds(prog?.secondsLeft ?? null)) : 'preview'}</span>
              <span role="status" class="visually-hidden" data-testid="render-announcement">
                {renderAnnouncement}
              </span>
              {rendererKind && (
                <span class="muted" data-testid="renderer" data-renderer={rendererKind} title={rendererNote ?? undefined}>
                  {RENDERER_LABEL[rendererKind]}
                </span>
              )}
            </div>
          </div>
        </section>

        <aside aria-label="Settings and parts">
          <TabList selected={tab} onSelect={setTab} />
          <TabPanel name="Render" selected={tab}>
            <fieldset>
              <legend>Model</legend>
              <label>
                Up axis
                <select
                  data-testid="up-axis"
                  aria-describedby="up-axis-help"
                  value={upAxis}
                  onChange={(e) => {
                    const v = e.currentTarget.value;
                    if (isUpAxis(v)) void changeUpAxis(v);
                  }}
                >
                  {UP_AXES.map((a) => (
                    <option key={a} value={a}>
                      {UP_AXIS_LABELS[a]}
                    </option>
                  ))}
                </select>
              </label>
              <p class="muted small" id="up-axis-help">
                Model lying flat or on its side? Pick the axis that should point up. If you exported with “Export models oriented Y axis up” off, try Z up.
              </p>
            </fieldset>
            <fieldset>
              <legend>Render</legend>
              <label>
                Output
                <select value={out.id} onChange={(e) => setOut({ ...out, id: e.currentTarget.value })}>
                  {OUTPUTS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label} ({o.width}×{o.height})
                    </option>
                  ))}
                </select>
              </label>
              {model?.robot && <p class="small">The render queue can't open a robot zip yet, so it can't make your final render from this one. Save your pictures and videos here.</p>}
              <details class="handoff" data-testid="handoff">
                <summary>Turning it in: how your final render is made</summary>
                <ol class="small">
                  <li>
                    Click <strong>Save setup</strong>. It saves <code>{glbName ? setupFileName(glbName, '') : 'Lastname-Project.renderbooth.json'}</code>, named after your GLB, with your materials, camera, lighting and scene.
                  </li>
                  <li>
                    Turn in <strong>both</strong> files: the <code>.glb</code> and the <code>.renderbooth.json</code>. Don't rename either one: matching names are how the render queue pairs them.
                  </li>
                  <li>
                    Your teacher's render queue renders them in Blender with the same settings, for a sharper, more realistic final still, a contact sheet and a turntable video. The PNG you save here is your own preview.
                  </li>
                </ol>
              </details>
            </fieldset>
          </TabPanel>
          <TabPanel name="Camera" selected={tab}>
            <fieldset>
              <legend>Camera</legend>
              <div class="buttons" role="group" aria-label="View">
                {VIEWS.map((v) => (
                  <button key={v.id} type="button" aria-pressed={v.id === camera.view} onClick={() => setCamera(defaultCamera(v.id))}>
                    {v.label}
                  </button>
                ))}
              </div>
              <label>
                Focal length {camera.focalLengthMm} mm
                <input type="range" min={18} max={200} step={1} aria-valuetext={`${camera.focalLengthMm} mm`} value={camera.focalLengthMm} onInput={(e) => setCamera({ ...camera, focalLengthMm: Number(e.currentTarget.value) })} />
              </label>
              <label>
                Margin {Math.round(camera.margin * 100)}%
                <input type="range" min={-50} max={100} step={1} aria-valuetext={`${Math.round(camera.margin * 100)}%`} value={Math.round(camera.margin * 100)} onInput={(e) => setCamera({ ...camera, margin: Number(e.currentTarget.value) / 100 })} />
              </label>
              <label class="check">
                <input
                  type="checkbox"
                  data-testid="dof"
                  checked={camera.dof.enabled}
                  onChange={(e) => setCamera({ ...camera, dof: { ...camera.dof, enabled: e.currentTarget.checked } })}
                />
                Depth of field
              </label>
              {camera.dof.enabled && (
                <>
                  <label>
                    Aperture
                    <select
                      data-testid="fstop"
                      value={String(camera.dof.fStop)}
                      onChange={(e) => setCamera({ ...camera, dof: { ...camera.dof, fStop: Number(e.currentTarget.value) } })}
                    >
                      {F_STOPS.map((f) => (
                        <option key={f} value={String(f)}>
                          f/{f}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p class="note small" data-testid="focus-note">
                    Focus starts on the model center. Optionally, click the model to focus on another spot. Lower f-numbers blur more.
                    {focusM !== null && (
                      <>
                        {' '}
                        Focus {focusM.toFixed(3)} m, sharp zone about {formatDepth(depthOfFieldM(camera.focalLengthMm, camera.dof.fStop, focusM))}
                        {camera.dof.focusPoint ? '' : ' (model center)'}.
                      </>
                    )}
                  </p>
                  {camera.dof.focusPoint && (
                    <button type="button" onClick={() => setCamera({ ...camera, dof: { ...camera.dof, focusPoint: null, focusDistanceM: null } })}>
                      Focus on the model center
                    </button>
                  )}
                </>
              )}
              <p class="muted">Drag the image to orbit, or select it and use the arrow keys.</p>
            </fieldset>
          </TabPanel>
          <TabPanel name="Scene" selected={tab}>
            <fieldset>
              <legend>Scene</legend>
              <label>
                Environment
                <select data-testid="environment" value={env.id} onChange={(e) => setEnv(envPresetFor(e.currentTarget.value))}>
                  {ENVIRONMENTS.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                      {hdriAvailable(x.hdri) ? '' : ' (neutral)'}
                    </option>
                  ))}
                </select>
              </label>
              {envNote && <p class="note small">{envNote}</p>}
              <p class="muted small" data-testid="env-encoding" data-encoding={envEncoding}>
                {envEncoding === 'ultrahdr' ? 'Ultra HDR environment' : envEncoding === 'hdr' ? 'Radiance HDR environment' : 'Neutral environment'}
              </p>
              <label>
                Background
                <select
                  data-testid="background"
                  value={env.background}
                  onChange={(e) =>
                    setEnv(
                      // Each mode keeps its own shadow setting (shadowCatcher for the sweep,
                      // groundShadow for transparent), so switching back and forth loses nothing.
                      { ...env, background: e.currentTarget.value === 'transparent' ? 'transparent' : e.currentTarget.value === 'white' ? 'white' : 'sweep' },
                    )
                  }
                >
                  <option value="white">White, like Onshape</option>
                  <option value="sweep">Sweep or environment</option>
                  <option value="transparent">Transparent (PNG)</option>
                </select>
              </label>
              {white && (
                <p class="note small" data-testid="white-note">
                  The saved PNG puts your model on pure white, like Onshape, with a soft shadow.
                  {env.groundShadow ? ' The preview shows the gray floor that catches the shadow; the PNG keeps only the shadow.' : ' No ground: the model floats, with no shadow.'}
                </p>
              )}
              {transparent && !white && (
                <p class="note small" data-testid="transparent-note">
                  The saved PNG has a see-through background, for slides and posters. The environment still lights the model.
                  {env.groundShadow
                    ? ' The preview shows the ground; the PNG keeps only its shadow, as see-through black.'
                    : ' No ground: the model floats, with no shadow.'}
                </p>
              )}
              <label class="check">
                <input
                  type="checkbox"
                  checked={env.backdrop.enabled}
                  disabled={transparent}
                  onChange={(e) => setEnv({ ...env, backdrop: { ...env.backdrop, enabled: e.currentTarget.checked } })}
                />
                Backdrop sweep
              </label>
              <label>
                Sweep or ground color
                <input
                  type="color"
                  value={rgbHex(env.backdrop.rgb)}
                  disabled={transparent || (!env.backdrop.enabled && !env.shadowCatcher)}
                  onInput={(e) => {
                    const rgb = hexRgb(e.currentTarget.value);
                    if (rgb) setEnv({ ...env, backdrop: { ...env.backdrop, rgb } });
                  }}
                />
              </label>
              <label class="check" title={env.backdrop.enabled && !transparent ? 'The sweep already catches shadows' : ''}>
                <input
                  type="checkbox"
                  data-testid="shadow-catcher"
                  checked={transparent ? env.groundShadow : env.shadowCatcher}
                  disabled={env.backdrop.enabled && !transparent}
                  onChange={(e) =>
                    setEnv(transparent ? { ...env, groundShadow: e.currentTarget.checked } : { ...env, shadowCatcher: e.currentTarget.checked })
                  }
                />
                {transparent ? 'Keep the ground shadow' : 'Shadow catcher'}
              </label>
            </fieldset>
          </TabPanel>
          <TabPanel name="Lighting" selected={tab}>
            <fieldset data-testid="lighting">
              <legend>Lighting</legend>
              <label>
                Fill light {formatEv(env.intensityEv)}
                <input
                  type="range"
                  data-testid="env-light"
                  min={LIGHTING.intensityEv.min}
                  max={LIGHTING.intensityEv.max}
                  step={LIGHTING.intensityEv.step ?? 0.25}
                  aria-valuetext={`${formatEv(env.intensityEv)}`}
                  value={env.intensityEv}
                  onInput={(e) => setEnv({ ...env, intensityEv: Number(e.currentTarget.value) })}
                />
              </label>
              <label>
                Turn environment {env.rotationDeg}°
                <input type="range" min={0} max={359} step={1} aria-valuetext={`${env.rotationDeg} degrees`} value={env.rotationDeg} onInput={(e) => setEnv({ ...env, rotationDeg: Number(e.currentTarget.value) })} />
              </label>
              <label class="check">
                <input type="checkbox" data-testid="key-light" checked={env.keyLight.enabled} onChange={(e) => setEnv({ ...env, keyLight: { ...env.keyLight, enabled: e.currentTarget.checked } })} />
                Key light
              </label>
              <label>
                Key strength {env.keyLight.strength.toFixed(2).replace(/\.?0+$/, '')}
                <input
                  type="range"
                  data-testid="key-strength"
                  min={LIGHTING.keyLight.strength.min}
                  max={LIGHTING.keyLight.strength.max}
                  step={LIGHTING.keyLight.strength.step ?? 0.25}
                  disabled={!env.keyLight.enabled}
                  value={env.keyLight.strength}
                  onInput={(e) => setEnv({ ...env, keyLight: { ...env.keyLight, strength: Number(e.currentTarget.value) } })}
                />
              </label>
              <label>
                Key direction {env.keyLight.azimuthDeg}° (from {keyLightSide(env.keyLight.azimuthDeg)})
                <input
                  type="range"
                  data-testid="key-direction"
                  min={0}
                  max={359}
                  step={1}
                  disabled={!env.keyLight.enabled}
                  aria-valuetext={`${env.keyLight.azimuthDeg} degrees, from ${keyLightSide(env.keyLight.azimuthDeg)}`}
                  value={env.keyLight.azimuthDeg}
                  onInput={(e) => setEnv({ ...env, keyLight: { ...env.keyLight, azimuthDeg: Number(e.currentTarget.value) } })}
                />
              </label>
              <label>
                Key height {env.keyLight.elevationDeg}°
                <input
                  type="range"
                  data-testid="key-height"
                  min={LIGHTING.keyLight.elevationDeg.min}
                  max={LIGHTING.keyLight.elevationDeg.max}
                  step={1}
                  disabled={!env.keyLight.enabled}
                  aria-valuetext={`${env.keyLight.elevationDeg} degrees above the floor`}
                  value={env.keyLight.elevationDeg}
                  onInput={(e) => setEnv({ ...env, keyLight: { ...env.keyLight, elevationDeg: Number(e.currentTarget.value) } })}
                />
              </label>
              <p class="muted small">Fill light is the soft light from all around. Looks washed out? Turn the fill light down and the key light up: the key light shades each side of the model differently.</p>
            </fieldset>
          </TabPanel>
          <TabPanel name="Parts" selected={tab}>
            <h2 id="parts-heading">Parts and materials</h2>
            <p class="muted small onshape-note">
              Using Onshape? Add the free{' '}
              <a href={ONSHAPE_FEATURES} target="_blank" rel="noopener noreferrer" title="Opens in a new tab">
                Render Material feature
              </a>{' '}
              to set materials in your CAD. They come with your GLB.
            </p>
            {model ? (
              <>
                {/* data-size: width, depth, height in mm (presets frame), for the e2e up-axis checks. */}
                <p data-testid="model-stats" data-size={model.box.max.map((v, i) => Math.round((v - model.box.min[i]!) * 1000)).join(',')}>
                  {model.parts.length} parts · {model.triangles.toLocaleString()} triangles
                </p>
                <PartList parts={model.parts} overrides={overrides} onOverride={onOverride} onColorOverride={onColorOverride} />
              </>
            ) : (
              <p>Open a GLB to see its parts here, with the material the booth picked for each one.</p>
            )}
          </TabPanel>
          <TabPanel name="Motion" selected={tab}>
            <MotionSettings motion={motion} />
          </TabPanel>
        </aside>
      </main>

      <footer>
        <p>
          Render Booth is part of cad2render, built by Bill Van Loo using Claude Code. It is released under an MIT license. Please don't use cad2render if you're uncomfortable using tools built with AI assistance.
        </p>
        <CountingLine />
      </footer>
    </div>
  );
}

/** Stops, signed, in quarters: "0", "+0.5", "−1.25". */
function formatEv(ev: number): string {
  if (ev === 0) return '0 stops';
  const s = `${Math.abs(ev)}`;
  return `${ev > 0 ? '+' : '−'}${s} ${Math.abs(ev) === 1 ? 'stop' : 'stops'}`;
}

function formatDepth(m: number): string {
  if (!Number.isFinite(m)) return 'to infinity';
  return m < 1 ? `${Math.round(m * 1000)} mm` : `${m.toFixed(1)} m`;
}
