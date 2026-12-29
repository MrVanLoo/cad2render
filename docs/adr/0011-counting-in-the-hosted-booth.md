# ADR 0011: The booth at render.cad2tools.org counts how it gets used

Date: 2026-12-28. Status: proposed. Bill asked for the counting: "I do want to count GitHub and cad2render as
well." He approves the wording on the page before this merges.

## Context

The booth made no network requests at all, and its header said "nothing leaves this computer". So nobody could tell
how many people use it, or where they get stuck. The other cad2 tools send totals to a counter at
count.cad2tools.org, which keeps one number per day and word, and nothing about who sent it.

## Decision

1. **Only the build at render.cad2tools.org counts.** The release zip, `booth.html`, the github.io copy and dev builds
   keep `connect-src 'none'` and have no counting code in them. `booth/scripts/check-counting.mjs` checks every build.
2. **The hosted build can reach https://count.cad2tools.org and nothing else.** It uses our own counter only.
   Cloudflare's visit script would need two more addresses.
3. **Fixed words only** (`booth/src/count/counter.ts`): how far people get, whether a render finished, stopped or
   failed, known problems, WebGPU or WebGL, time and file size as ranges, and whether a picture or setup was saved.
   Never a name, a file, a material or the text of a message.
4. **People can turn it off** with a switch in the footer. Global Privacy Control and Do Not Track turn it off too.
   The choice is saved in that browser only (`localStorage`, key `counting`), and only when it is off.
5. **The header tells the truth for each build.** Hosted: "your CAD never leaves this computer". Everywhere else:
   "nothing leaves this computer".
6. **Counting can't get in the way.** The booth works the same with the counter blocked or down.

## Consequences

- https://cad2tools.org/privacy has to list a word before the booth sends it.
- The published files are no longer the ones in the release zip. `publish-booth.yml` checks that the hosted build is
  the same size as the zip's, give or take the counting, and runs the browser tests on the published files.
- Counts are low, because ad blockers stop them. Anyone can send false ones, so they aren't exact.
