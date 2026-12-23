# ADR 0010: The booth's look: neutral gray, dark by default

Date: 2026-12-23. Status: accepted. Bill chose mockup C, "Neutral room", out of three: "Go with
booth design C. Make the dark mode the default."

## Context

The booth joined the cad2 tools (cad2ascope, cad2yaps, cad2mosim-mod), which share a printed-manual
look: white or purple paper, Pioneer Purple, one spot ink per tool, Prompt and Lexend. Color beside
a render changes how a student judges its materials, so the booth can't copy that look whole.

## Decision

1. **Gray in place of paper.** Everything around the picture is neutral gray, in both themes.
2. **Shared:** the fonts, square controls, 2 px outlines, Pioneer Purple, links between the tools and
   the AI disclaimer. Marigold `#f7c948` is this tool's ink. It marks what is selected, only as a fill
   under dark text: on white it is 1.6:1, too faint for text or outlines.
3. **The booth's own:** the grays, and `#7a60b3` for the dark theme's Render button (Pioneer Purple is
   hard to see on dark gray). Type is 14 px and controls 34 px high, smaller than the other tools',
   because the booth has about 50 controls.
4. **Dark by default,** whatever the computer is set to. Theme buttons in the header switch to light,
   and the choice stays in that browser (`localStorage`, key `render-booth-theme`). Bill asked for the
   default; the switch is Claude's reading of the word. The theme is CSS only. It never reaches the
   renderer, the PNG or the setup file, and `e2e/theme.spec.ts` checks that.
5. **Messages use words and outlines,** not yellow and red. An error's outline is heavier. A
   "fallback" material has a dashed outline. A button that can't be used yet has a dashed outline, thin
   type and no fill, and its label keeps at least 4.5:1 contrast, though WCAG exempts it: "Render" and
   the save buttons start that way.
6. **Fonts are inside the stylesheet** as `data:` URLs in both builds, so `font-src` is `data:` alone
   (`pnpm dev` also allows `'self'`, because Vite serves them as files there; the same goes for the BVH
   worker). A
   browser fetches a font file when text first uses it, which would break the no-network rule.

7. **One screen.** The picture takes the space that is left. Under it, always in view: quality, Render,
   Save PNG and progress. One column holds five tabs: Render, Camera, Scene, Lighting and Parts. Parts
   opens first, because picking materials is the booth's main job. Only the open tab scrolls.
8. **Small windows** (under 900 px wide or 560 px high, which includes 200% zoom on a MacBook Air) stack
   the tabs under the picture, and the page scrolls.
9. **Parts are blocks, still a table.** Part, Material, Why and Override don't fit side by side in 350 px.
   Each row is drawn as a block, with table roles spelled out and the column headings kept for screen
   readers.

10. **Notes cost the settings, not the picture.** They sit over the tabs, so every tab shows them. In the
   first version they sat over the picture: five notes in a 1280 × 591 window shrank it from 688 × 387
   to 334 × 188 and cut off the last. Now it keeps its size. What a student has to check comes first,
   boxed. The list takes at most half the window, then scrolls, and can be hidden down to its count.
   Errors still sit over the picture, because nothing renders until they're resolved.

What this gives up: one group of settings at a time, so lighting and parts can't be seen together.

## Consequences

- The picture is always drawn whole, at its own shape. In 0.2.0 the canvas could have
  bars at its sides, and the click-to-focus math counted them as picture.
- Browser tests open a tab before they use what is in it (`e2e/ui.ts`), and axe scans every tab.

- `booth/src/look/tokens.css` and `booth/src/look/fonts/` are an unchanged copy from cad2ascope v0.8.0.
  `pinned.json` beside them has each file's SHA-256, and a unit test checks the copy without using the
  network. `data-tool="render"` on `<html>` picks marigold. What only the booth needs stays in
  `src/app/styles.css`, which loads second because it replaces the shared ink and color scheme.
- The copied CSS is BSD-3-Clause and the fonts are under the SIL Open Font License. Their texts ship in
  `licenses/`. The booth itself stays MIT.
- `booth.html` grew by about 0.1 MB, to 11.2 MB of its 15 MB limit.
