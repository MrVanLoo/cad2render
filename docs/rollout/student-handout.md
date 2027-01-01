# Render Kit: make a realistic picture of your CAD model

You'll turn your Onshape model into a photo-quality image, right in your browser. Four steps:

1. **Tag** your parts with materials in Onshape.
2. **Export** a GLB file.
3. **Render** it in the Render Booth.
4. **Submit** your files on Schoology.

You need a school MacBook with **Chrome**. Plug it in: rendering works the computer hard.

---

## 1. Tag your parts with Render Material

Render Material tells the renderer what each part is made of, like anodized aluminum, birch
plywood, or clear acrylic.

**The first time only,** add the features to your toolbar:

1. Sign in to Onshape and open the
   [**cad2render features**](https://cad.onshape.com/documents/e8deac30064deef236a8a79d/w/7f43d2fd4d23817b6fd88dad/e/f900b3d0e8db77669c9bc88d)
   document.
2. In the bar at the top, next to "This document is view only", click **Custom features**.
3. Add **Render Material** and **Render Check**. They show up on your toolbar when you're in a Part Studio.

No button? Copy the document's link. In your Part Studio, click the **Add Feature** icon on the toolbar, paste the link
into the search box, click the document's name, then click both features.

**Then tag your parts:**

1. In your Part Studio, click **Render Material** in the toolbar.
2. **Parts:** click every part that gets this material. You can pick many at once.
3. **Material:** choose one, like *Aluminum, anodized* or *Plywood, birch*.
4. **Color:** pick a color if the material has them. *Light* parts also get **Brightness**.
5. Leave **Set Onshape material** checked. That also fixes your part's mass properties.
6. Click the green check.

The feature list names it for you, like `Render: Aluminum, anodized red (3 parts)`.

Tips:

- Add one Render Material per material. A later one wins if a part is tagged twice.
- Add **Render Check** at the bottom of the feature list. It counts untagged parts and turns
  them red while its dialog is open.
- Don't recolor a tagged part by hand. Change its Render Material instead.
- No time to tag? The booth still works. Untagged parts show as plastic in their own color,
  and you can change them in the booth (step 3).

## 2. Export a GLB from Onshape

Exporting from the Onshape website is free and doesn't use up the school's Onshape allowance.

1. Right-click your Part Studio or Assembly tab and choose **Export**.
2. **Format:** GLB (glTF binary).
3. **Resolution:** **Medium**.
4. **Y axis up:** leave "Export models oriented Y axis up" **unchecked**. The booth expects
   that, and your model will stand the right way up.
5. Click **Export** and save the `.glb` file.

Name it `Lastname-Project.glb`, for example `Rivera-Gearbox.glb`.

If the booth says your model has more than 2 million triangles, export again at **Coarse**.

## 3. Render in the Render Booth

Open the booth at **https://render.cad2tools.org**. It runs on your laptop. Your files never leave it.

The picture is on the left, with **Render** under it. Everything else is in the tabs on the right:
**Render**, **Camera**, **Scene**, **Lighting**, **Parts** and **Motion**. The booth opens in dark. To change that,
pick **Light** next to **Theme** at the top; it doesn't change your picture.

### Load your model

Drag your `.glb` into the window, or click **Open GLB, robot or setup…**.

### Model lying flat or on its side?

In the **Render** tab, change **Up axis** until your model stands the right way up. **Auto** is right
for an export with "Export models oriented Y axis up" unchecked, and usually for one with it
checked too. If Auto still gets it wrong, try **Z up** or **Y up**. The camera,
floor and shadow follow the model. Your setup file remembers the choice.

### Read the notes

Notes about your files show above the tabs. Read any that start with **Check this**: something in your
model, setup file or lighting needs a look. **Hide notes** makes room; **Show notes** brings them back.

### Check the parts list

The **Parts** tab lists every part. The label in the box, such as *palette match*, says why the booth
chose that material:

| Label | Means |
| --- | --- |
| render tag / palette match | Your Render Material worked |
| fallback | Untagged: plain plastic in the part's color |
| your override | You changed it in the booth |

### Change a material (override)

Under a part's name in the **Parts** tab, pick a material, then a color or brightness. **All this color**
applies it to every part with the same color. **Reset** undoes it.

### Scene

In the **Scene** tab:

- **Environment:** the lighting. *Studio, white (like Onshape)* is the default: your colors as
  Onshape shows them, on white, with a soft shadow. Use *Studio, night* if your model has Light
  parts.
- **Background:** *White, like Onshape*, a *Sweep*, or *Transparent (PNG)* for slides.
- **Backdrop sweep** is the curved floor behind your model. You can change its color.

### Lighting

In the **Lighting** tab:

- **Fill light** makes the soft light from all around brighter or darker.
- **Turn environment** moves the reflections around.
- **Key light** is one strong light, like a lamp. It gives each side of your model a different
  shade and casts a crisp shadow. Change its **strength**, its **direction** (seen from the camera:
  front left, the right, behind…) and its **height**.
- Colors look pale or washed out? Turn **Fill light** down and **Key strength** up, or go
  back to *Studio, white (like Onshape)* in the **Scene** tab.

### Camera

In the **Camera** tab:

- Click a view: **Hero**, **Front**, **Isometric**, and more.
- Drag the picture to orbit, on any tab. Scroll on it to zoom out or in.
- **Focal length:** higher numbers flatten the look, like a zoom lens.

### Depth of field (blurry background)

1. In the **Camera** tab, check **Depth of field**. The aperture starts at **f/2.8**.
2. **Click the spot on your model** you want sharp. The booth focuses there.
3. Lower f-numbers blur more. f/5.6 and up looks almost all sharp.

### Videos (Motion)

In the **Motion** tab:

- **Turntable video** turns your model once and saves an MP4.
- To see a robot's mechanisms move, build it at https://ascope.cad2tools.org, click **Download the model (zip)**,
  and open that zip in the booth. Then pick **Moving video** or **Range picture**.
- Check or uncheck what moves, and set the length. **Play preview** shows it before you save.
- A mechanism with no limits in your CAD starts unchecked, because nobody can tell how far the real one goes.
- Under **File**, pick **Video (MP4)** or **GIF**. A video looks better and suits slides. A GIF plays by itself, over and
  over, in places that don't take videos. If the page says your GIF is too big, pick a smaller size or a shorter length.
- Keep the tab open while it works. Motion uses faster graphics, so the light looks a little different from a render.

### Transparent PNG (for slides and posters)

In the **Scene** tab, set **Background** to **Transparent (PNG)**. Keep **Keep the ground shadow** checked so your
model doesn't float. The checkerboard shows where the PNG will be see-through.

### Render and save the picture

1. In the **Render** tab, pick an **Output** size (Slide 16:9 is a good start).
2. Under the picture, pick a quality: **Draft** to test, **Good** for most work, **Final** for your best shot. Each
   button shows about how long it will take on your computer.
3. Click **Render** and wait for the bar to fill. The time left is shown next to it.
4. Click **Save PNG**.

### Save your setup file

Click **Save setup**. The file is named after your GLB: `Rivera-Gearbox.glb` gives you
`Rivera-Gearbox.renderbooth.json`. It remembers your materials, camera, lighting, and scene.
Mr. Van Loo's render queue uses it to make your final render in Blender, with the same settings.
The booth explains this too, in the **Render** tab: *Turning it in*. Don't rename
either file. Matching names are how Mr. Van Loo's renderer finds your settings.

### Changed your design? Reapply your setup

1. Export a new GLB (same settings as before).
2. Click **Open GLB, robot or setup…** and pick **both** the new `.glb` and your `.renderbooth.json`
   (hold ⌘ to pick two). Or drag both in together.
3. Your materials and camera come back. A **Check this** note above the tabs lists any
   overrides whose part is gone.

## 4. Submit on Schoology

Upload **both** files to the Schoology assignment:

- `Lastname-Project.glb`
- `Lastname-Project.renderbooth.json`

Same name, two endings. Add your PNG too if the assignment asks for it.

---

**Stuck?**

- Booth is blank or says WebGL failed: make sure you're in Chrome, then quit and reopen Chrome.
- Rendering is very slow: use Draft, a smaller Output, or export your model at Coarse.
- Model lying flat, on its side, or upside down: change **Up axis** in the **Render** tab (step 3). If no
  choice fixes it, tell Mr. Van Loo, and include your GLB.
- A note says the lighting didn't load: in the **Scene** tab, pick another **Environment**, then yours
  again. If the note stays, tell Mr. Van Loo.
- Parts look wrong: tell Mr. Van Loo, and include your GLB.
