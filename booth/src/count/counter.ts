// Counts how the booth gets used. Only the build at render.cad2tools.org has this file in it (ADR 0011).
// https://cad2tools.org/privacy lists everything that is counted, for everyone to read.
//
// It sends only fixed words, such as "render:finished", and only from the address below. It never sends the text of a
// message, a material, a part, a name or a file. The counter adds 1 to a total for each word, and refuses words that
// aren't on its list. Nothing here can stop the booth: if the counter is blocked or down, everything works the same.
import type { RendererKind } from '../render/backend';
import type { FailureKind } from '../render/failure';

export const PAGE = 'render.cad2tools.org'; // the only address that counts
export const COUNTER = 'https://count.cad2tools.org/add';
export const OFF_KEY = 'counting'; // saved in this browser only when someone turns counting off

/** What the app tells the counter. In every other build these do nothing (none.ts). */
export interface Count {
  /** A model opened. `bytes` is the size of its file. */
  loaded(bytes: number): void;
  setupOpened(): void;
  /** Something a student gave the booth couldn't be used. */
  unreadable(what: 'glb' | 'setup' | 'other-file'): void;
  /** WebGPU or WebGL didn't start. */
  noRenderer(kind: RendererKind): void;
  started(renderer: RendererKind): void;
  finished(seconds: number): void;
  stopped(): void;
  /** `rendering`: a render was running, not only the preview. `big`: the model has a million triangles or more. */
  failed(kind: FailureKind, big: boolean, rendering: boolean): void;
  saved(what: 'picture' | 'setup'): void;
  pictureFailed(): void;
  otherTool(): void;
}

export interface CounterPage {
  readonly host: string;
  /** The browser asks sites not to track: Global Privacy Control or Do Not Track. */
  readonly asked: boolean;
  /** Reading localStorage itself can throw, so this is a getter. */
  readonly store: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  readonly fetch: (url: string, options: RequestInit) => Promise<unknown>;
}

export interface Counter extends Count {
  readonly here: boolean;
  readonly asked: boolean;
  isOff(): boolean;
  /** Turns counting off or on. False when the browser couldn't save the choice. */
  turn(off: boolean): boolean;
}

/** The first range that `n` is under. */
function range(n: number, ranges: ReadonlyArray<readonly [number, string]>, over: string): string {
  return ranges.find(([most]) => n < most)?.[1] ?? over;
}
const time = (s: number): string => `time:${range(s, [[15, 'under-15s'], [30, '15-30s'], [60, '30-60s'], [120, '1-2min'], [300, '2-5min']], 'over-5min')}`;
const size = (bytes: number): string => `size:${range(bytes / 1e6, [[5, 'under-5mb'], [20, '5-20mb'], [50, '20-50mb'], [100, '50-100mb']], 'over-100mb')}`;

export function makeCounter(page: CounterPage): Counter {
  const here = page.host === PAGE;
  let off: boolean;
  try {
    off = page.store().getItem(OFF_KEY) === 'off';
  } catch {
    off = true; // the browser won't say what was chosen, so don't count
  }

  const send = (...words: string[]): void => {
    if (!here || page.asked || off || words.length === 0) return;
    try {
      page
        .fetch(COUNTER, {
          method: 'POST',
          mode: 'no-cors',
          credentials: 'omit',
          // The counter checks which site a message is from. 'no-referrer' makes browsers hide even that; this sends the
          // site's address and not the page.
          referrerPolicy: 'strict-origin',
          keepalive: true,
          body: JSON.stringify({ tool: 'render', add: words }),
        })
        .catch(() => undefined);
    } catch {
      // Counting never gets in the way.
    }
  };

  // A step counts once, however often it happens, so the totals show how far people get.
  const done = new Set<string>();
  const step = (name: string): string[] => {
    if (done.has(name)) return [];
    done.add(name);
    return [`step:${name}`];
  };

  send(...step('opened'));
  return {
    here,
    asked: page.asked,
    isOff: () => off,
    turn(next) {
      off = next;
      try {
        if (off) page.store().setItem(OFF_KEY, 'off');
        else page.store().removeItem(OFF_KEY);
        return true;
      } catch {
        return false;
      }
    },
    loaded: (bytes) => send(...step('loaded'), size(bytes)),
    setupOpened: () => send('use:setup-opened'),
    unreadable: (what) => send(`problem:${{ glb: 'not-a-glb', setup: 'setup-file', 'other-file': 'wrong-file' }[what]}`),
    noRenderer: (kind) => send(`problem:no-${kind}`),
    started: (renderer) => send(...step('started'), `renderer:${renderer}`),
    finished: (seconds) => send(...step('finished'), 'render:finished', time(seconds)),
    stopped: () => send('render:stopped'),
    failed(kind, big, rendering) {
      const word = kind === 'device-lost' ? 'gpu-stopped' : big ? 'too-big' : kind === 'build' ? 'not-prepared' : 'gpu-error';
      send(...(rendering ? ['render:failed'] : []), `problem:${word}`);
    },
    saved: (what) => send(...(what === 'picture' ? step('saved') : []), what === 'picture' ? 'use:picture' : 'use:setup-saved'),
    pictureFailed: () => send('problem:no-picture'),
    otherTool: () => send('use:other-tool'),
  };
}
