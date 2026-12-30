# ADR 0012: Motion, videos and range pictures in the booth

Date: 2026-12-29. Status: proposed. Bill asked for a first version after seeing a prototype. He decides whether it
is published after he has seen this one.

## Context

The booth saved stills only. Turntables came from the render queue on Bill's Mac, and nothing showed mechanisms
moving. cad2ascope already works out how a robot's mechanisms move. Path tracing a video in the browser would take
hours: one frame at Draft takes about 20 seconds.

## Decision

1. **The booth opens the zip that cad2ascope's page downloads,** as well as GLB files. The motion comes from
   `manifest.json` and `config.json`. The sweep log isn't read: cad2ascope makes it from the manifest, so a robot
   without one works too.
2. **The motion math is a copy of cad2ascope's** (`render.component_poses`, `signal_ranges` and the sweep).
   `booth/src/robot/vectors/poses.json` holds a made-up robot posed by cad2ascope itself, and a unit test compares.
   If cad2ascope changes its manifest, run `make_poses.py` there again.
3. **Mechanisms move one at a time** (cad2ascope's DECISIONS 23). One with no limits is left out until the student
   turns it on, because the CAD doesn't say how far the real one goes. Rollers spin. The booth knows a roller by its
   shape: it looks the same all the way around its axle.
4. **Ordinary three.js graphics, not the path tracer.** Each frame averages 64 quick passes (24 in "Rougher") with the
   lights, the camera and time moved a little. The page says that the light looks a little different. Materials, scene
   and key light are the same ones Render uses.
5. **The browser's own H.264 encoder (WebCodecs), and our own MP4 writer** (`booth/src/motion/mp4.ts`). Mediabunny
   (MPL-2.0) would also do it. One silent track needs so little that writing it added no package, no license to ship and
   no download. If Motion ever needs sound or other formats, use Mediabunny.
6. **A browser that can't encode H.264** says so, and offers a GIF. The range picture and the other tabs still work.
7. **Nothing new is counted, and `connect-src` doesn't change.** Opening a robot counts as opening a model, which the
   privacy page already lists. Motion's own buttons count nothing.

8. **GIF is a second kind of file** (added 2026-12-29, when Bill asked for it). Video stays the default, because it is
   sharper, smoother and has all its colors.
   - Our own encoder (`booth/src/motion/gif.ts`) needs no package and no video encoder in the browser.
   - 640 × 360 at 20 frames a second. On the Demo Robot that is 4.0 MB for the 8-second turntable and 3.9 MB for 13 seconds
     of mechanisms moving. A photo behind the robot changes in every frame: that turntable was 15 MB.
   - The page draws 12 sample frames first. They choose the colors, and packing them tells how big the file will be. On
     the 13 GIFs measured that was within about 4%. Above 10 MB the page says so.
   - All frames share one set of 255 colors, and the dots that hide bands never move, so the background doesn't flicker.

## Consequences

- Motion waits until the path tracer has prepared the model. Its background workers borrow the shapes meanwhile, and
  a robot drawn then had parts missing. The path tracer pauses while Motion is open, and carries on afterwards.
- cad2ascope simplifies models to about 300,000 triangles, so flat tubes can look crumpled up close, in stills too.
- The render queue can't open a robot zip.
- `booth.html` grew by about 0.05 MB.
