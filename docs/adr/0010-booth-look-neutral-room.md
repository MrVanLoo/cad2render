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
   (`pnpm dev` also allows `'self'`, because Vite serves them as files there). A
   browser fetches a font file when text first uses it, which would break the no-network rule.

## Consequences

- `booth/src/look/cad2.css` and `booth/src/look/fonts/` are a temporary copy from cad2ascope. When
  cad2ascope 0.8.0 ships its colors-and-fonts file, a copy pinned to that tag replaces them, with a
  check that the two match. What only the booth needs stays in `src/app/styles.css`.
- The copied CSS is BSD-3-Clause and the fonts are under the SIL Open Font License. Their texts ship in
  `licenses/`. The booth itself stays MIT.
- `booth.html` grew by about 0.1 MB, to 11.2 MB of its 15 MB limit.
