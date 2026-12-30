// Draws Motion's frames. Not the path tracer: ordinary three.js graphics, many quick passes per frame
// averaged together. Each pass moves the lights, the camera (by part of a pixel) and time a little, which
// gives soft shadows, smooth edges and motion blur. A frame takes a fraction of a second where a path traced
// one takes many seconds.
//
// It reads the same materials, environment and key light as the booth's pictures. What it leaves out:
// light bouncing between parts (a floor bounce stands in for it), reflections of the robot in itself,
// and bending light in clear plastic, which is drawn as see-through.
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  FloatType,
  Group,
  HalfFloatType,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  NeutralToneMapping,
  NoToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  type DataTexture,
  type Material,
  type MeshPhysicalMaterial,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { cameraDirection, cameraUp, fieldOfView, presetToThree, threeToPreset, type Vec3 } from '../framing/framing';
import { buildMaterial, type MaterialSpec } from '../materials/physical';
import type { LoadedModel } from '../model/load';
import { LOOK, environment as envPreset, lookToneMapping } from '../presets/presets';
import { upwardIrradiance } from '../render/transparent';
import { componentPoses, exportValues, movedBy } from '../robot/rig';
import { keyLightWorldAzimuth, lightDirection } from '../scene/lighting';
import type { EnvironmentState } from '../setup/renderbooth';

const DEG = Math.PI / 180;
/** How much of a frame's time the "shutter" is open, for motion blur. */
export const SHUTTER = 0.3;
/** Half-width of the key light, in radians: the softness of its shadows. */
const KEY_SOFT = 0.07;
/** How bright clear plastic's own color is drawn, from 0 (invisible) to 1 (solid). */
const CLEAR_OPACITY = 0.38;

export interface View {
  readonly azimuthDeg: number;
  readonly elevationDeg: number;
  readonly focalLengthMm: number;
  readonly target: Vec3;
  readonly distance: number;
  /** Everything that is drawn is this close to the target. */
  readonly radius: number;
  /** Part of the frame's height kept clear at the bottom. */
  readonly bottom: number;
}

/** One moment: where the camera is, and the robot's signal values (null for a model that isn't a robot). */
export interface Moment {
  readonly view: View;
  readonly values: readonly number[] | null;
}

/** What to draw: everything; or only what these signals move, with the rest hiding what is behind it. */
export type Layer = 'all' | { readonly ghostOf: readonly string[] };

/** The model's shapes are gone: the path tracer's workers borrowed them and failed before giving them back. */
export class LostShapes extends Error {}

export class MotionStage {
  readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  /** First, so the shaders can rely on its number: it only finds out how much sky each point sees. */
  private readonly sky = new DirectionalLight(0xffffff, 0);
  private readonly key = new DirectionalLight(0xffffff, 1);
  private readonly ground: Mesh<CircleGeometry, ShadowMaterial>;
  /** Drivetrain, then the components. */
  private groups: Group[] = [];
  /** The same shapes again at the export pose, which only hide things (see Layer). */
  private blockers: Group[] = [];
  private readonly blocker = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
  private solid = new Map<Mesh, Material>();
  private model: LoadedModel | null = null;
  private env: EnvironmentState | null = null;
  private envTexture: Texture | null = null;
  /** The environment's light on a floor, before its brightness settings. */
  private skyLight: readonly [number, number, number] = [2, 2, 2];
  private floor: readonly [number, number, number] = [1, 1, 1];
  private startAzimuth = 0;
  private width = 0;
  private height = 0;
  private one: WebGLRenderTarget | null = null;
  private sum: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  private passes = 0;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly add = quad('uniform sampler2D a, b; void main() { vec4 p = texture2D(b, v); gl_FragColor = texture2D(a, v) + vec4(min(p.rgb, vec3(6.)), p.a); }', { a: { value: null }, b: { value: null } });
  private readonly finish = quad(
    `${ShaderChunk.tonemapping_pars_fragment}
    uniform sampler2D a; uniform float n; uniform vec4 paper;
    vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    void main() {
      vec4 p = texture2D(a, v) / n;
      float cover = clamp(p.a, 0., 1.);
      vec3 c = cover > 0. ? srgb(clamp(TONE(p.rgb / cover), 0., 1.)) * cover : vec3(0.);
      float left = (1. - cover) * paper.a;
      gl_FragColor = vec4(c + paper.rgb * left, cover + left);
    }`.replace('TONE', toneFunction()),
    { a: { value: null }, n: { value: 1 }, paper: { value: [1, 1, 1, 1] }, toneMappingExposure: { value: 2 ** LOOK.exposureEv } },
  );
  /** Shared by every material: light from the sky, from the floor, and the key light on the floor. */
  private readonly uniforms = { floorBounce: { value: new Color(0, 0, 0) }, skyPart: { value: 1 }, shadowSpot: { value: new Vector2() } };

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0, 0);
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.autoClear = true;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    // The sky's shadows are blurry, so no single direction leaves a line on the floor.
    for (const [light, size, blur] of [[this.sky, 1024, 5], [this.key, 2048, 3]] as const) {
      light.shadow.radius = blur;
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      this.scene.add(light, light.target);
    }
    const m = new ShadowMaterial({ color: 0, opacity: 1 });
    m.onBeforeCompile = (shader) => this.patchGround(shader);
    this.ground = new Mesh(new CircleGeometry(1, 96).rotateX(-Math.PI / 2), m);
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.blocker.name = 'blocker';
  }

  /** `specs`: one per mesh of the model, as Booth.setMaterials gets them. */
  setModel(model: LoadedModel | null, specs: readonly MaterialSpec[]): void {
    for (const g of [...this.groups, ...this.blockers]) this.scene.remove(g);
    for (const mesh of this.solid.keys()) mesh.geometry.dispose();
    for (const m of new Set(this.solid.values())) m.dispose();
    this.solid.clear();
    this.groups = [];
    this.blockers = [];
    this.model = model;
    if (!model) return;
    model.root.updateMatrixWorld(true);
    const holders = model.robot ? [model.robot.base, ...model.robot.components] : [model.root];
    const materials = new Map<string, Material>();
    for (const holder of holders) {
      // One mesh per material in each moving group: hundreds of parts would be hundreds of draws, in every pass.
      const byMaterial = new Map<string, { spec: MaterialSpec; meshes: Mesh[] }>();
      model.meshes.forEach((mesh, i) => {
        const spec = specs[i];
        if (!spec || !isUnder(mesh, holder)) return;
        const k = JSON.stringify(spec);
        const entry = byMaterial.get(k) ?? { spec, meshes: [] };
        entry.meshes.push(mesh);
        byMaterial.set(k, entry);
      });
      const group = new Group();
      const block = new Group();
      const inverse = holder.matrixWorld.clone().invert();
      for (const [k, { spec, meshes }] of byMaterial) {
        const material = materials.get(k) ?? this.motionMaterial(spec);
        materials.set(k, material);
        const mesh = new Mesh(mergeGeometry(meshes, inverse), material);
        mesh.castShadow = !material.transparent;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        this.solid.set(mesh, material);
        group.add(mesh);
        if (!material.transparent) {
          const b = new Mesh(mesh.geometry, this.blocker);
          b.renderOrder = -1;
          block.add(b);
        }
      }
      for (const g of [group, block]) {
        g.matrixAutoUpdate = false;
        g.matrix.copy(holder.matrixWorld);
        g.matrixWorldNeedsUpdate = true;
        this.scene.add(g);
      }
      block.visible = false;
      this.groups.push(group);
      this.blockers.push(block);
    }
  }

  /** `startAzimuthDeg`: with an environment picture behind the model, the light stays put while the camera moves. */
  setLook(env: EnvironmentState, texture: Texture, startAzimuthDeg: number): void {
    this.startAzimuth = startAzimuthDeg;
    if (this.env === env && this.envTexture === texture) return;
    this.env = env;
    if (this.envTexture !== texture) {
      const img = texture.image as { data?: ArrayLike<number>; width: number; height: number };
      const e = img.data ? upwardIrradiance(img.data, img.width, img.height, texture.flipY, (texture as DataTexture).type === HalfFloatType) : ([2, 2, 2] as const);
      this.skyLight = e;
    }
    this.envTexture = texture;
    const preset = envPreset(env.id);
    const intensity = 2 ** (preset.exposureEv + env.intensityEv);
    this.scene.environment = texture;
    this.scene.environmentIntensity = intensity;
    this.scene.background = this.picture() ? texture : null;
    this.scene.backgroundIntensity = intensity;
    const k = env.keyLight;
    const keyOn = k.enabled && k.strength > 0;
    this.key.intensity = keyOn ? k.strength : 0;
    const floorKey = keyOn ? k.strength * Math.sin(k.elevationDeg * DEG) : 0;
    const [er, eg, eb] = this.skyLight;
    const floorSky = (0.2126 * er + 0.7152 * eg + 0.0722 * eb) * intensity;
    this.uniforms.skyPart.value = floorSky / Math.max(1e-6, floorSky + floorKey);
    // Light the floor sends back up, which fills in the undersides.
    this.uniforms.floorBounce.value.setRGB(env.backdrop.rgb[0] / 255, env.backdrop.rgb[1] / 255, env.backdrop.rgb[2] / 255, SRGBColorSpace);
    const f = this.uniforms.floorBounce.value;
    // A sweep's wall and floor light each other, which brightens a white one a lot and a dark one hardly at all.
    const again = (albedo: number): number => (env.backdrop.enabled ? 1 / (1 - 0.38 * albedo) : 1);
    this.floor = displayed([er, eg, eb].map((e, i) => {
      const albedo = [f.r, f.g, f.b][i]!;
      return ((albedo * again(albedo) * (e * intensity + floorKey)) / Math.PI) * 2 ** LOOK.exposureEv;
    }) as [number, number, number]);
    f.multiplyScalar(floorSky + floorKey);
    this.ground.visible = this.hasFloor();
    this.ground.material.opacity = env.background === 'sweep' ? 0.8 : (preset.shadowOpacity ?? 0.5);
  }

  /** The environment's own picture is behind the model. With a floor on, the floor fills the frame, as in Render. */
  picture(): boolean {
    return this.env?.background === 'sweep' && !this.env.backdrop.enabled && !this.env.shadowCatcher;
  }

  /** The plain color behind the model, 0 to 1. A video can't be see-through, so "transparent" is white too. */
  paper(): readonly [number, number, number] {
    return this.env?.background === 'sweep' ? this.floor : [1, 1, 1];
  }

  private hasFloor(): boolean {
    const env = this.env;
    return env !== null && (env.background === 'sweep' ? env.backdrop.enabled || env.shadowCatcher : env.groundShadow);
  }

  setSize(width: number, height: number): void {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.one?.dispose();
    this.sum?.forEach((t) => t.dispose());
    const make = (type: typeof FloatType | typeof HalfFloatType, depth: boolean): WebGLRenderTarget => new WebGLRenderTarget(width, height, { type, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: depth });
    this.one = make(HalfFloatType, true);
    this.sum = [make(FloatType, false), make(FloatType, false)];
  }

  /** Starts a frame. */
  begin(layer: Layer = 'all'): void {
    if (!this.sum) return;
    this.passes = 0;
    this.renderer.setRenderTarget(this.sum[0]);
    this.renderer.clear();
    const rig = this.model?.robot?.rig;
    const moved = layer !== 'all' && rig ? [false, ...movedBy(rig, layer.ghostOf)] : null;
    this.groups.forEach((g, i) => {
      for (const o of g.children) {
        const mesh = o as Mesh;
        const solid = this.solid.get(mesh)!;
        const hide = moved !== null && !moved[i];
        mesh.material = hide ? this.blocker : solid;
        mesh.visible = !(hide && solid.transparent);
        mesh.renderOrder = hide ? -1 : 0;
      }
    });
    // The solid copy of what moves hides the ghosts behind it.
    this.blockers.forEach((b, i) => (b.visible = moved?.[i] === true));
    this.ground.visible = layer === 'all' && this.hasFloor();
    if (moved) this.pose(this.blockers, exportValues(rig!));
  }

  /** Adds passes `from` up to `to` of `total`. `at(s)`: the moment a fraction `s` through the open shutter. */
  addPasses(from: number, to: number, total: number, at: (s: number) => Moment): void {
    const { one, sum, env, renderer } = this;
    if (!one || !sum || !env) return;
    for (let i = from; i < to; i++) {
      const { view, values } = at(i / total);
      if (values) this.pose(this.groups, values);
      this.aim(view, i);
      renderer.setRenderTarget(one);
      renderer.render(this.scene, this.camera);
      const u = this.add.material.uniforms;
      u.a!.value = sum[0].texture;
      u.b!.value = one.texture;
      renderer.setRenderTarget(sum[1]);
      renderer.render(this.add.scene, this.flat);
      sum.reverse();
      this.passes++;
    }
  }

  /** Puts the finished frame on the canvas. `clear` leaves out everything behind the model. */
  end(clear = false): void {
    if (!this.sum) return;
    const u = this.finish.material.uniforms;
    u.a!.value = this.sum[0].texture;
    u.n!.value = Math.max(1, this.passes);
    u.paper!.value = clear ? [0, 0, 0, 0] : [...this.paper(), 1];
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.finish.scene, this.flat);
  }

  /** Points on the outside of each moving group, in that group's own frame, for the camera to fit. */
  outline(): Vector3[][] {
    const directions: Vector3[] = [];
    for (let i = 0; i < 60; i++) {
      const y = 1 - (2 * (i + 0.5)) / 60;
      const r = Math.sqrt(1 - y * y);
      directions.push(new Vector3(r * Math.cos(i * 2.39996), y, r * Math.sin(i * 2.39996)));
    }
    return this.groups.map((g) => {
      const best = directions.map(() => ({ d: -Infinity, p: new Vector3() }));
      const v = new Vector3();
      for (const o of g.children) {
        const pos = (o as Mesh).geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          directions.forEach((dir, k) => {
            const d = v.dot(dir);
            if (d > best[k]!.d) {
              best[k]!.d = d;
              best[k]!.p.copy(v);
            }
          });
        }
      }
      return best.filter((b) => b.d > -Infinity).map((b) => b.p);
    });
  }

  /** The outline's points in the presets frame, with the robot's signals at `values`. */
  outlinePoints(outline: readonly Vector3[][], values: readonly number[] | null): Vec3[] {
    if (values) this.pose(this.groups, values);
    return outline.flatMap((points, g) =>
      points.map((p) => {
        const w = p.clone().applyMatrix4(this.groups[g]!.matrix);
        return threeToPreset([w.x, w.y, w.z]);
      }),
    );
  }

  /** Resolves when the graphics chip has finished everything asked of it so far. */
  async settled(): Promise<void> {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    gl.flush();
    for (let i = 0; i < 20_000; i++) {
      await nextTask();
      const s = gl.clientWaitSync(fence, 0, 0);
      if (s !== gl.TIMEOUT_EXPIRED) break;
      if (i > 20) await new Promise((r) => setTimeout(r, 1));
    }
    gl.deleteSync(fence);
  }

  dispose(): void {
    this.setModel(null, []);
    this.one?.dispose();
    this.sum?.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private pose(groups: readonly Group[], values: readonly number[]): void {
    const robot = this.model?.robot;
    if (!robot) return;
    componentPoses(robot.rig, values).forEach((p, i) => {
      const g = groups[i + 1];
      if (!g) return;
      g.matrix.copy(robot.frame.matrixWorld).multiply(p).multiply(robot.rig.components[i]!.zeroed);
      g.matrixWorldNeedsUpdate = true;
    });
  }

  private aim(view: View, i: number): void {
    const { camera, width, height, env } = this;
    if (!env) return;
    const target = new Vector3(...presetToThree(view.target));
    const r = view.radius;
    const toCamera = new Vector3(...presetToThree(cameraDirection(view.azimuthDeg, view.elevationDeg)));
    camera.fov = fieldOfView(view.focalLengthMm, width, height).fovVerticalRad / DEG;
    camera.aspect = width / height;
    camera.near = Math.max(view.distance - r * 1.2, view.distance * 0.02);
    camera.far = view.distance + r * 40;
    camera.up.set(...presetToThree(cameraUp(view.azimuthDeg, view.elevationDeg)));
    camera.position.copy(target).addScaledVector(toCamera, view.distance);
    camera.lookAt(target);
    // A different part of a pixel each pass, and the picture moved up to clear the timeline.
    camera.setViewOffset(width, height, halton(i + 1, 5) - 0.5, halton(i + 1, 7) - 0.5 + (view.bottom * height) / 2, width, height);

    // As on a real turntable, the light goes with the camera. With an environment picture it stays in place.
    const lightAzimuth = this.picture() ? this.startAzimuth : view.azimuthDeg;
    const turn = (env.rotationDeg + lightAzimuth - this.startAzimuth) * DEG;
    this.scene.environmentRotation.set(0, turn, 0);
    this.scene.backgroundRotation.set(0, turn, 0);

    const k = env.keyLight;
    const toKey = new Vector3(...presetToThree(lightDirection(keyLightWorldAzimuth(k.azimuthDeg, lightAzimuth), k.elevationDeg)));
    // A spot inside a disc: the light has a size, so its shadows have soft edges.
    const a = 2 * Math.PI * halton(i + 1, 3);
    const d = KEY_SOFT * Math.sqrt(halton(i + 1, 2));
    const side = new Vector3(0, 1, 0).cross(toKey).normalize();
    const over = new Vector3().crossVectors(toKey, side);
    toKey.addScaledVector(side, d * Math.cos(a)).addScaledVector(over, d * Math.sin(a)).normalize();
    // Even over the half of the sky above the floor.
    const h = halton(i + 1, 3) * 0.97 + 0.03;
    const s = Math.sqrt(1 - h * h);
    const b = 2 * Math.PI * halton(i + 1, 2);
    const toSky = new Vector3(s * Math.cos(b), h, s * Math.sin(b));
    for (const [light, to] of [[this.key, toKey], [this.sky, toSky]] as const) {
      light.target.position.copy(target);
      light.position.copy(target).addScaledVector(to, r * 3);
      const c = light.shadow.camera;
      c.left = c.bottom = -r * 1.02;
      c.right = c.top = r * 1.02;
      c.near = r * 1.5;
      c.far = r * 14;
      c.updateProjectionMatrix();
      const texel = (2 * r) / light.shadow.mapSize.x;
      light.shadow.normalBias = texel * (0.7 + 0.6 * light.shadow.radius);
      light.shadow.bias = (-(0.8 + 0.4 * light.shadow.radius) * texel) / (c.far - c.near);
      light.updateMatrixWorld();
      light.target.updateMatrixWorld();
    }
    const w = 2 * Math.PI * halton(i + 29, 2);
    this.uniforms.shadowSpot.value.set(Math.cos(w), Math.sin(w)).multiplyScalar(Math.sqrt(halton(i + 29, 3)));
    this.ground.scale.setScalar(r * 30);
    this.ground.position.set(target.x, -r * 0.0005, target.z);
    // Seen from below, the floor would hide the model.
    this.ground.visible &&= view.elevationDeg > -1;
  }

  private motionMaterial(spec: MaterialSpec): MeshPhysicalMaterial {
    const clear = spec.transmission > 0;
    const m = buildMaterial(clear ? { ...spec, transmission: 0, color: spec.attenuationColor } : spec);
    m.side = DoubleSide;
    if (clear) {
      m.transparent = true;
      m.opacity = CLEAR_OPACITY;
      m.depthWrite = false;
    }
    m.onBeforeCompile = (shader) => this.patchLight(shader);
    m.customProgramCacheKey = () => 'motion';
    return m;
  }

  /**
   * three.js lights every surface with the whole environment, even inside the robot. This asks the
   * sky light's shadow map whether each point sees the sky in this pass's direction, and counts the
   * environment only then. Averaged over the passes, that is a soft shadow from the whole sky.
   */
  private patchLight(shader: WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms);
    const maps = ShaderChunk.lights_fragment_maps
      .replace(
        'iblIrradiance += getIBLIrradiance( geometryNormal );',
        `iblIrradiance += getIBLIrradiance( geometryNormal ) * ( 2.0 * skySeen * max( 0.0, dot( geometryNormal, directionalLights[ 0 ].direction ) ) + 0.12 );
        iblIrradiance += floorBounce * ( 0.5 - 0.5 * skyUp ) * 0.55 + floorBounce * 0.1;`,
      )
      .replace('radiance += iblRadiance;', 'radiance += iblRadiance * mix( 0.55, 1.0, skySeen );');
    shader.fragmentShader = `uniform vec3 floorBounce;\n${withMovingShadows(shader.fragmentShader)}`.replace(
      '#include <lights_fragment_maps>',
      `float skySeen = ${shadowOf(0)};
      float skyUp = ( vec4( geometryNormal, 0.0 ) * viewMatrix ).y;
      ${maps}`,
    );
  }

  /** The floor shows only shadow: the part of its light, from the key light and the sky, that is blocked. */
  private patchGround(shader: WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms);
    shader.fragmentShader = `uniform float skyPart;\n${withMovingShadows(shader.fragmentShader)}`.replace('void main() {', `${SKY_ON_FLOOR}\nvoid main() {`).replace(
      '1.0 - getShadowMask()',
      `skyPart * ( 1.0 - skyOnFloor() ) * 2.0 * ( vec4( directionalLights[ 0 ].direction, 0.0 ) * viewMatrix ).y + ( 1.0 - skyPart ) * ( 1.0 - ${shadowOf(1)} )`,
    );
  }
}

/**
 * three.js blurs a shadow's edge with the same five spots in every pass, which leaves a pattern of dots in
 * the average. This looks at one spot, and each pass moves it (the uniform shadowSpot).
 */
export function withMovingShadows(shader: string): string {
  const chunk = ShaderChunk.shadowmap_pars_fragment;
  const from = chunk.indexOf('shadow = (');
  const end = ') * 0.2;';
  const to = chunk.indexOf(end, from) + end.length;
  if (from < 0 || to < end.length) throw new Error("three.js's shadow code has changed");
  return `uniform vec2 shadowSpot;\n${shader}`.replace(
    '#include <shadowmap_pars_fragment>',
    () => `${chunk.slice(0, from)}shadow = texture( shadowMap, vec3( shadowCoord.xy + shadowSpot * radius, shadowCoord.z ) );${chunk.slice(to)}`,
  );
}

/** On the floor, each sky direction's shadow is blurred too: a few dozen directions would leave streaks. */
const SKY_ON_FLOOR = `float skyOnFloor() {
  float seen = 0.0;
  vec4 c = vDirectionalShadowCoord[ 0 ];
  float turn = atan( shadowSpot.y, shadowSpot.x );
  // Floor past the map's reach is lit, not shaded.
  float depth = min( c.z / c.w, 1.0 );
  for ( int i = 0; i < 16; i ++ ) seen += texture( directionalShadowMap[ 0 ], vec3( c.xy / c.w + vogelDiskSample( i, 16, turn ) * 0.045, depth ) );
  return seen / 16.0;
}`;

const shadowOf = (i: number): string =>
  `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;

/** look.json's tone mapping, the same one the pictures get. */
function toneFunction(): string {
  const t = lookToneMapping();
  return t === NoToneMapping ? '' : { 6: 'AgXToneMapping', 7: 'NeutralToneMapping' }[t as number] ?? '';
}

/** Linear light as the screen shows it, 0 to 1: Khronos PBR Neutral, as three.js does it, then sRGB. */
export function displayed(rgb: readonly [number, number, number]): [number, number, number] {
  let c = [...rgb];
  if (lookToneMapping() === NeutralToneMapping) {
    const low = Math.min(...c);
    const offset = low < 0.08 ? low - 6.25 * low * low : 0.04;
    c = c.map((v) => v - offset);
    const peak = Math.max(...c);
    if (peak >= 0.76) {
      const top = 1 - 0.0576 / (peak + 0.24 - 0.76);
      const g = 1 - 1 / (0.15 * (peak - top) + 1);
      c = c.map((v) => (v * top) / peak).map((v) => v + (top - v) * g);
    }
  }
  return c.map((v) => Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) as [number, number, number];
}

function quad(fragment: string, uniforms: Record<string, { value: unknown }>): { scene: Scene; material: ShaderMaterial } {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 v;\n${fragment}`,
    depthTest: false,
    depthWrite: false,
    blending: 0,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  return { scene, material };
}

/** Evenly spread numbers from 0 to 1, the same every frame, so nothing flickers. */
export function halton(i: number, base: number): number {
  let f = 1;
  let x = 0;
  for (let n = i; n > 0; n = Math.floor(n / base)) {
    f /= base;
    x += f * (n % base);
  }
  return x;
}

function isUnder(o: Mesh, holder: LoadedModel['root']): boolean {
  let p: LoadedModel['root'] | null = o;
  while (p && p !== holder) p = p.parent;
  return p === holder;
}

/** The meshes as one geometry, in the frame `toFrame` takes world space to. */
export function mergeGeometry(meshes: readonly Mesh[], toFrame: Matrix4): BufferGeometry {
  const uv = meshes.every((m) => m.geometry.hasAttribute('uv'));
  const count = meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count, 0);
  const corners = meshes.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count), 0);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uvs = uv ? new Float32Array(count * 2) : null;
  const idx = new Uint32Array(corners);
  let v0 = 0;
  let i0 = 0;
  const p = new Vector3();
  for (const mesh of meshes) {
    const g = mesh.geometry;
    if (g.getAttribute('position').array.length === 0) throw new LostShapes('a shape is missing');
    if (!g.hasAttribute('normal')) g.computeVertexNormals();
    const m = toFrame.clone().multiply(mesh.matrixWorld);
    const nm = new Matrix3().getNormalMatrix(m);
    const mirrored = m.determinant() < 0;
    const [P, N, T] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv')];
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, (v0 + i) * 3);
      p.fromBufferAttribute(N, i).applyNormalMatrix(nm).toArray(nor, (v0 + i) * 3);
      if (uvs) uvs.set([T.getX(i), T.getY(i)], (v0 + i) * 2);
    }
    const n = g.index?.count ?? P.count;
    for (let i = 0; i < n; i++) {
      // A mirrored part's triangles face the other way, so turn them back.
      const from = mirrored ? (i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i) : i;
      idx[i0 + i] = v0 + (g.index ? g.index.getX(from) : from);
    }
    v0 += P.count;
    i0 += n;
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(pos, 3));
  out.setAttribute('normal', new BufferAttribute(nor, 3));
  if (uvs) out.setAttribute('uv', new BufferAttribute(uvs, 2));
  out.setIndex(new BufferAttribute(idx, 1));
  return out;
}

/** Lets the page handle clicks between passes. Unlike a timer, it isn't slowed down in a background tab. */
const nextTask = (): Promise<void> =>
  new Promise((ok) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      ok();
    };
    c.port2.postMessage(null);
  });
