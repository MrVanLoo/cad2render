// scripts/check-counting.mjs keeps the counting out of every build but the hosted one.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
// @ts-expect-error a plain script, without types
import { problems } from '../../scripts/check-counting.mjs';

const find = problems as (kind: 'none' | 'hosted', path: string) => string[];
let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'booth-'))));
afterEach(() => rmSync(dir, { recursive: true }));

const build = (connect: string, js: string): void => {
  writeFileSync(join(dir, 'index.html'), `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src ${connect}; base-uri 'none'" />`);
  writeFileSync(join(dir, 'index.js'), js);
};
const COUNTS = "fetch('https://count.cad2tools.org/add')";

it('a build that counts nothing passes only as that', () => {
  build("'none'", 'render()');
  expect(find('none', dir)).toEqual([]);
  expect(find('hosted', dir)).toHaveLength(2);
});
it('the hosted build passes only as that', () => {
  build('https://count.cad2tools.org', COUNTS);
  expect(find('hosted', dir)).toEqual([]);
  expect(find('none', dir)).toHaveLength(3); // the policy, and the address in both files
});
it('counting code alone, or a second address, is refused', () => {
  build("'none'", COUNTS);
  expect(find('none', dir)).toHaveLength(1);
  build('https://count.cad2tools.org https://example.com', COUNTS);
  expect(find('hosted', dir)).toHaveLength(1);
});
