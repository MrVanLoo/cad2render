// What every build has except the one at render.cad2tools.org: nothing is counted and nothing is sent. In that one
// build, vite.config.ts puts hosted.tsx in place of this file (ADR 0011).
import type { JSX } from 'preact';
import type { Count } from './counter';

const nothing = (): void => undefined;
export const count: Count = {
  loaded: nothing,
  setupOpened: nothing,
  unreadable: nothing,
  noRenderer: nothing,
  started: nothing,
  finished: nothing,
  stopped: nothing,
  failed: nothing,
  saved: nothing,
  pictureFailed: nothing,
  otherTool: nothing,
};

/** Beside the version number. True for this build: the browser blocks every request (connect-src 'none'). */
export const PROMISE: string = 'nothing leaves this computer';

/** The line in the footer about counting. */
export const CountingLine = (): JSX.Element | null => null;
