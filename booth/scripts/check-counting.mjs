// Only the build served at render.cad2tools.org may count anything (docs/adr/0011-counting-in-the-hosted-booth.md).
//
//   node scripts/check-counting.mjs none <build folder or .html file>...   can't reach the network, has no counting code
//   node scripts/check-counting.mjs hosted <folder> [<dist folder>]        can reach the counter and nothing else
//
// With <dist folder>, it also checks that the hosted build is the same booth: the same size, give or take the counting.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const COUNTER = 'https://count.cad2tools.org';
const COUNTING = /count\.cad2tools\.org|cad2tools\.org\/privacy|cloudflareinsights|render:finished/;
const MOST_EXTRA = 20_000; // bytes the counting may add

const files = (path) =>
  statSync(path).isFile() ? [path] : readdirSync(path, { recursive: true }).map((f) => join(path, f)).filter((f) => statSync(f).isFile());
const bytes = (path) => files(path).reduce((n, f) => n + statSync(f).size, 0);

/** What is wrong with a build, as a list of sentences. */
export function problems(kind, path) {
  const found = [];
  const pages = files(path).filter((f) => f.endsWith('.html'));
  if (pages.length === 0) found.push(`${path} has no page`);
  for (const page of pages) {
    const policies = [...readFileSync(page, 'utf8').matchAll(/http-equiv="Content-Security-Policy" content="([^"]*)"/g)].map((m) => m[1]);
    const connect = policies.length === 1 ? /(?:^|; )connect-src ([^;]*)/.exec(policies[0])?.[1] : undefined;
    const want = kind === 'hosted' ? COUNTER : "'none'";
    if (connect !== want) found.push(`${page} has connect-src ${connect ?? 'missing'}, not ${want}`);
  }
  const text = files(path).filter((f) => /\.(html|js|css)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')]);
  if (kind === 'none') for (const [f, t] of text) if (COUNTING.test(t)) found.push(`${f} has counting code in it`);
  if (kind === 'hosted') {
    if (!text.some(([, t]) => t.includes(`${COUNTER}/add`))) found.push(`${path} has no counting code in it`);
    for (const [f, t] of text) if (t.includes('cloudflareinsights')) found.push(`${f} has Cloudflare's visit script in it`);
  }
  return found;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [kind, ...paths] = process.argv.slice(2);
  if (!['none', 'hosted'].includes(kind) || paths.length === 0) {
    console.error('usage: node scripts/check-counting.mjs none <path>... | hosted <folder> [<dist folder>]');
    process.exit(2);
  }
  const found = kind === 'none' ? paths.flatMap((p) => problems(kind, p)) : problems(kind, paths[0]);
  if (kind === 'hosted' && paths[1]) {
    const extra = bytes(paths[0]) - bytes(paths[1]);
    if (extra < 0 || extra > MOST_EXTRA) found.push(`${paths[0]} is ${extra} bytes bigger than ${paths[1]}, so it isn't the same booth`);
  }
  if (found.length > 0) {
    console.error(found.map((f) => `check-counting: ${f}`).join('\n'));
    process.exit(1);
  }
  console.log(`check-counting: ${paths[0]} ${kind === 'none' ? "can't send anything and has no counting code" : `can reach ${COUNTER} and nothing else`}.`);
}
