# What's new in the Render Booth

For students and teachers. The version is at the top of the booth, next to **Save setup**.

## December 31, 2026

- **Set materials in Onshape.** The new [**cad2render features**](https://cad.onshape.com/documents/e8deac30064deef236a8a79d/w/7f43d2fd4d23817b6fd88dad/e/f900b3d0e8db77669c9bc88d)
  document has two free features for your Onshape toolbar. **Render Material** sets what a part is made of, and
  **Render Check** finds parts you missed. The PDF in that document has the steps. The **Parts** tab links to it too.

## December 30, 2026

Online now. The version at the top of the booth still says 0.3.1.

- **Make videos.** The new **Motion** tab turns your model on a turntable and saves an MP4 for your slides.
- **Or make a GIF.** Under **File**, pick **GIF**. It plays by itself, over and over. The page tells you about how
  big the file will be before you make it.
- **Watch your robot move.** Build your robot at [cad2ascope](https://ascope.cad2tools.org), click **Download the
  model (zip)**, and open that zip in the booth. The **Motion** tab moves each mechanism in turn between the limits in
  your CAD, or draws one mechanism in several positions at once. It uses faster graphics than **Render**, so the
  light looks a little different. Use Chrome to make videos. GIFs work in other browsers too.
- **Clear plastic is no longer black on computers without WebGPU.** It could come out solid black until you
  reloaded the page. You don't need to reload anymore.
- **Anodized and painted metal have their clear coat back on computers without WebGPU.** They were a little duller there.
- **The booth has an icon in your browser tab:** a camera.
- **Machined aluminum is no longer too dark on computers without WebGPU.** It still has no brushed streaks there.
- **`.gltf` files open.** The booth let you pick one, then showed a wall of code. Now it opens like a GLB. If its
  shapes are in a separate file, the booth asks for a GLB instead.
- **A shorter parts list.** A part from Onshape's robot export gets one row for each color in the **Parts** tab, not one
  for each face. A pulley went from 716 rows to 1.
- **No more black patches on robots.** Pictures of a robot from cad2ascope could have black triangles on its frame tubes.
- **Robots with smooth tubes.** Tubes used to look dented, because cad2ascope simplified the robot a lot. It keeps more
  detail now. If you saved a robot zip before December 30, build it again at cad2ascope. To see small holes too, check
  **Export at full quality** there.

## 0.3.1

Everything in 0.3.0, plus one fix.

- **Picked materials show up on computers without WebGPU.** If it says WebGL next to your progress bar, picking a
  material used to change nothing in the picture. Now the picture follows your choice. If clear plastic comes
  out solid black there, reload the page and open your model again.

## 0.3.0

Everything since 0.1.0. (0.2.0 and 0.3.0 were never put online.)

### Your pictures look different

- **Colors look like Onshape.** The booth starts with *Studio, white (like Onshape)*: your model on
  white, with a soft shadow. Colors no longer look washed out.
- **You control the light.** The **Lighting** tab has **Fill light** and a **Key light** with its own
  strength, direction and height.
- **Wood looks right.** In 0.1.0, a wood you picked after loading your model could show another wood's color
  and grain, or come out dark. If you picked wood in 0.1.0, render it again.
- **4:5 and square pictures** no longer come out squashed when you pick the size after loading your model.

### The booth is easier to use

- **It fits on one screen.** The picture stays in view, with **Render**, **Save PNG** and the progress bar
  under it. The settings are in five tabs: **Render**, **Camera**, **Scene**, **Lighting** and **Parts**.
- **It opens in dark.** To change that, pick **Light** next to **Theme**. The theme never changes your
  picture.
- **Notes sit above the tabs.** Read any that start with **Check this**.
- **Big models work better.** If a model is too big for your computer, the booth says so and tells you how
  to export it again.
- **Turning it in** (in the **Render** tab) explains which files make your final render.

### If you used 0.1.0

- **Old setup files still open.** Your materials, camera and scene settings come back.
- **The picture won't match an old PNG.** The new colors and lighting apply to old setup files too. For the
  look of a new project, open the **Scene** tab and pick *Studio, white (like Onshape)*, then save your
  setup again.

### For teachers

- The address is the same, and models still never leave the student's computer.
- The render queue uses the same new colors and lighting. Update the queue before you render setup files
  from 0.3.0 or later, so the final renders match the booth.
- The [student handout](student-handout.md) describes this version.
