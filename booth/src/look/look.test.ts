import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pinned from './pinned.json';

const booth = new URL('../../', import.meta.url);
const read = (file: string): Buffer => readFileSync(new URL(file, booth));

describe(`shared look, copied from cad2ascope ${pinned.tag}`, () => {
  it.each(pinned.files)('$file is unchanged', ({ file, sha256 }) => {
    expect(createHash('sha256').update(read(file)).digest('hex')).toBe(sha256);
  });
  it('pins the stylesheet and every font', () => {
    const fonts = readdirSync(new URL('src/look/fonts/', booth)).map((f) => `src/look/fonts/${f}`);
    expect(pinned.files.map((f) => f.file)).toEqual(expect.arrayContaining(['src/look/tokens.css', ...fonts]));
  });
  it("uses cad2render's ink, and loads the booth's own styles last", () => {
    expect(read('index.html').toString()).toMatch(/<html[^>]* data-tool="render"/);
    const main = read('src/main.tsx').toString();
    expect(main.indexOf("'./look/tokens.css'")).toBeGreaterThan(-1);
    expect(main.indexOf("'./app/styles.css'")).toBeGreaterThan(main.indexOf("'./look/tokens.css'"));
  });
});
