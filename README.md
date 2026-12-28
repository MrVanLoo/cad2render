# cad2render

Realistic renders of Onshape CAD for a high school engineering class. cad2render was called
Onshape Render Kit until December 2026, and it is one of the cad2 tools, with
[cad2ascope](https://github.com/FRC1076/cad2ascope). It has three parts:

- **Render Prep** (`featurescript/`): custom Onshape features that tag parts with render materials.
- **Render Booth** (`booth/`): a static web app that path traces in the student's browser.
- **The render queue** (`render-queue/`): `renderq`, which renders final images in Blender on the
  teacher M5.

The old name lives on where changing it would break something or lose data: the `RenderKit` keyword
in saved PNGs, the `renderKit` attribute in Onshape, `RENDERKIT_HOME`, the Keychain service
`renderkit-onshape`, the `~/Library/Application Support/RenderKit/` folder, the booth's address, and
the Onshape documents. "Render Kit" in the docs means this project.

They agree only through `shared/` (material library, codegen, resolver spec, presets, assets).
See `docs/plan.md` for the full plan and `CLAUDE.md` for the working rules.
Build progress is tracked in `docs/handoff/PROGRESS.md`.
Tasks that need a person (Onshape UI, Safari, accounts, decisions) are in
`docs/handoff/HUMAN-TODO.md`.

## Add the features to Onshape

**Render Material** sets what each part is made of. **Render Check** finds parts you missed. You add them to
Onshape once.

> LINK COMING: the public Onshape document isn't online yet. Its link goes here.

1. Copy the link to the **cad2render features** document.
2. Open one of your own Part Studios. On the Feature toolbar, click the **Add Feature** icon.
3. Paste the link into the search box, then click the document's name.
4. Click **Render Material** and **Render Check**. Each one shows up on your toolbar.
5. Close the box with the X.

When there's a new version, the link icon next to a feature you used turns blue. Click it, then
**Update all**. The buttons on your toolbar keep the old version: remove them and add them again
([Onshape's help](https://cad.onshape.com/help/Content/PartStudio/add_custom_features.htm)).

## Dependency updates

Dependabot opens weekly grouped pull requests for GitHub Actions, the booth and S8 npm
packages, and the render queue's `uv.lock`. They run the same CI checks as any pull request
and must pass them, and Bill merges them. three, three-gpu-pathtracer and three-mesh-bvh 0.10+ are pinned
and updated by hand, as is Blender (ADR 0003). CI also audits dependencies and fails on high or
critical advisories. Details: `docs/dependencies.md`.
