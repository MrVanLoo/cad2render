import { describe, expect, it } from 'vitest';
import { COUNTER, OFF_KEY, PAGE, makeCounter, type Counter, type CounterPage } from './counter';

interface Sent {
  url: string;
  options: RequestInit;
  words: string[];
}

function open(over: Partial<CounterPage> = {}, saved?: string): { counter: Counter; sent: Sent[]; kept: Map<string, string> } {
  const sent: Sent[] = [];
  const kept = new Map<string, string>(saved ? [[OFF_KEY, saved]] : []);
  const counter = makeCounter({
    host: PAGE,
    asked: false,
    store: () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }),
    fetch: (url, options) => {
      sent.push({ url, options, words: (JSON.parse(String(options.body)) as { add: string[] }).add });
      return Promise.resolve();
    },
    ...over,
  });
  return { counter, sent, kept };
}

/** Everything a student can do, once. */
function useAll(c: Counter): void {
  c.loaded(12_000_000);
  c.setupOpened();
  c.unreadable('glb');
  c.unreadable('setup');
  c.unreadable('other-file');
  c.noRenderer('webgpu');
  c.noRenderer('webgl');
  c.started('webgpu');
  c.finished(42);
  c.stopped();
  c.failed('build', false, true);
  c.failed('gpu-error', false, false);
  c.failed('gpu-error', true, false);
  c.failed('device-lost', true, false);
  c.saved('picture');
  c.saved('setup');
  c.pictureFailed();
  c.otherTool();
}

describe('the counter', () => {
  it('sends only these words', () => {
    const { counter, sent } = open();
    useAll(counter);
    expect(sent.map((s) => s.words)).toEqual([
      ['step:opened'],
      ['step:loaded', 'size:5-20mb'],
      ['use:setup-opened'],
      ['problem:not-a-glb'],
      ['problem:setup-file'],
      ['problem:wrong-file'],
      ['problem:no-webgpu'],
      ['problem:no-webgl'],
      ['step:started', 'renderer:webgpu'],
      ['step:finished', 'render:finished', 'time:30-60s'],
      ['render:stopped'],
      ['render:failed', 'problem:not-prepared'],
      ['problem:gpu-error'],
      ['problem:too-big'],
      ['problem:gpu-stopped'],
      ['step:saved', 'use:picture'],
      ['use:setup-saved'],
      ['problem:no-picture'],
      ['use:other-tool'],
    ]);
  });

  it('sends them to the counter without cookies, and lets the address of the site through', () => {
    const { sent } = open();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(COUNTER);
    expect(sent[0]?.options).toEqual({
      method: 'POST',
      mode: 'no-cors',
      credentials: 'omit',
      referrerPolicy: 'strict-origin',
      keepalive: true,
      body: '{"tool":"render","add":["step:opened"]}',
    });
  });

  it('counts a step once', () => {
    const { counter, sent } = open();
    counter.started('webgl');
    counter.started('webgl');
    expect(sent.map((s) => s.words)).toEqual([['step:opened'], ['step:started', 'renderer:webgl'], ['renderer:webgl']]);
  });

  it.each([
    ['another address', { host: 'mrvanloo.github.io' }],
    ["Cloudflare's own address for the site", { host: 'cad2render.pages.dev' }],
    ['a computer', { host: '127.0.0.1' }],
    ['a file', { host: '' }],
    ['a browser that asks not to be tracked', { asked: true }],
    ['a browser that blocks storage', { store: () => { throw new Error('blocked'); } }],
  ])('sends nothing from %s', (_, over) => {
    const { counter, sent } = open(over as Partial<CounterPage>);
    useAll(counter);
    expect(sent).toEqual([]);
  });

  it('stays off once it is turned off, and saves only that', () => {
    const { counter, sent, kept } = open();
    expect([...kept]).toEqual([]);
    expect(counter.turn(true)).toBe(true);
    useAll(counter);
    expect(sent).toHaveLength(1); // the page had opened before
    expect([...kept]).toEqual([['counting', 'off']]);

    const next = open({}, 'off');
    useAll(next.counter);
    expect(next.sent).toEqual([]);
    next.counter.turn(false);
    next.counter.otherTool();
    expect(next.sent.map((s) => s.words)).toEqual([['use:other-tool']]);
    expect([...next.kept]).toEqual([]);
  });

  it.each([
    ['blocked', () => Promise.reject(new Error('blocked'))],
    ['missing', () => { throw new Error('no fetch'); }],
  ])('never throws when the counter is %s', async (_, fetch) => {
    const { counter } = open({ fetch: fetch as CounterPage['fetch'] });
    expect(() => useAll(counter)).not.toThrow();
    await new Promise((done) => setTimeout(done)); // an unhandled rejection would fail the run
  });
});
