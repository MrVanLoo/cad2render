// In the WebGL fallback on a Mac, clear plastics were solid black on the first page after Chrome started.
//
// three-gpu-pathtracer 0.0.28 squares a number with pow(x, 2.0), and the number is negative when light
// leaves a clear part, and for every clearcoat. GLSL leaves pow() of a negative number undefined. With fast
// math, a GPU driver may turn it into x * x. Without, it is NaN, and one NaN keeps a pixel black.
//
// Why a reload helped, from reading ANGLE's source (Chrome's WebGL): on a Mac it turns fast math off for a
// new shader that uses isnan(), as this one does. It doesn't store that with the cached shader, so later
// pages get fast math (ProgramExecutableMtl.mm, hasIsnanOrIsinf).

/** The line in iorRatioToF0(), and the same math without pow(). */
const POW = 'return pow( ( 1.0 - eta ) / ( 1.0 + eta ), 2.0 );';
const SQUARE = 'float r = ( 1.0 - eta ) / ( 1.0 + eta ); return r * r;';

/**
 * Takes that pow() out of the path tracer's fragment shader. It throws when the line isn't there exactly
 * once: a library update must not bring the black parts back quietly.
 */
export function withoutNegativePow(fragmentShader: string): string {
  if (fragmentShader.split(POW).length !== 2) {
    throw new Error("three-gpu-pathtracer's shader isn't what the booth expects (iorRatioToF0); see src/render/shader-pow.ts");
  }
  return fragmentShader.replace(POW, SQUARE);
}
