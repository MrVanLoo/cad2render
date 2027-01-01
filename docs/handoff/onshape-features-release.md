# Put Render Material and Render Check online

**Online since 2026-12-31:** [cad2render features](https://cad.onshape.com/documents/e8deac30064deef236a8a79d/w/7f43d2fd4d23817b6fd88dad/e/f900b3d0e8db77669c9bc88d).
It opens without signing in, and its code tab starts with version 1.0.0. The feature
names work: Bill saw `Render: Brass (1 part)` while signed in. Without signing in, the list says only "Render Material".
Bill also exported parts and checked them in Render Booth, and added both features from another account with the
**Custom features** button.

For Bill. This makes one public Onshape document, **cad2render features**, that any team can add the two
features from. It takes no API calls. Everything to paste is in one file, with no imports to connect.

Onshape's names for buttons come from its help pages, read on 2026-12-28. They are linked at each part.

## Before you start: which account

Onshape says a document that belongs to an **enterprise** can't be public, and its **Share** dialog has no
**Public** tab ([help](https://cad.onshape.com/help/Content/Collaboration/share_documents.htm)). If your school
account is part of an enterprise, make this document with an Onshape account that isn't. You can check first:
open **Share** on any document you own and look for the **Public** tab. Don't make that one public.

## 1. Make the document and paste

1. Make a new document named `cad2render features`.
2. Add a Feature Studio with the plus button for new tabs (**Insert new tab**). Name the tab `cad2render features`.
3. On GitHub, open [`featurescript/release/cad2render-features.fs`](../../featurescript/release/cad2render-features.fs)
   and copy the whole file.
4. In the Feature Studio, select all the starter text and paste over it. The first line must be
   `FeatureScript 3132;`, and there must be only one such line.
5. Click **Commit** ([help](https://cad.onshape.com/help/Content/FeatureStudio/feature_studios.htm)). There should
   be no errors. If there are, stop and send Claude the text and line number of the first one.

If Onshape offers to update the FeatureScript version, don't. The file is made for 3132.

## 2. Try it before anyone else can see it

In a Part Studio in the same document, make three simple parts. The two features are in the list of custom
features on the toolbar.

- [ ] **Render Material** on two parts, *Aluminum, anodized*, *Red*. The feature list says
      `Render: Aluminum, anodized red (2 parts)`, and both parts turn red.
- [ ] You can pick only solid parts, not faces or sketches.
- [ ] **Color** changes with the material. *Light* also has **Brightness**.
- [ ] **Render Check** at the end of the list warns `1 of 3 parts have no render material`. While its dialog is
      open, that part is red. It's easier to see if that part isn't next to the red ones.
- [ ] Export the Part Studio as GLB, **Medium**, with "Export models oriented Y axis up" unchecked. Open it in the
      booth. In the **Parts** tab, the two red parts say **palette match**.

Nobody has recorded that last check yet, so it matters most. If it fails, stop here.

Then delete the test Part Studio, so the public document holds only the features.

## 3. Save version v1.0.0

[Help](https://cad.onshape.com/help/Content/Document/versions_and_history.htm)

1. Click **Create version**.
2. Name it `v1.0.0`. The top of the file says the same number.
3. **Publish custom features and tables** is optional. It makes the features easier to find in Onshape's search.
   Leave it unchecked if only people with the link should find them. You can publish the version later.
4. Click **Create**, or **Create and publish** if you checked the box.

## 4. Make it public

[Help](https://cad.onshape.com/help/Content/Collaboration/share_documents.htm)

Every Onshape user can then see and copy the document. They can't change yours. To undo it, open **Share** again
and click the X next to **All Onshape users**.

1. Click **Share**, then the **Public** tab, then **Make public**.
2. Copy the document's link.
3. From a second account, follow the [steps for teams](../../README.md#add-the-features-to-onshape). A free account
   that isn't part of the school is the best test.
4. Done: the link is in the README, the student handout and the booth's **Parts** tab (`ONSHAPE_FEATURES` in
   `booth/src/app/App.tsx`). If the document ever moves, change all of them.

## Later: a new version

1. After a change to the features, raise `VERSION` in `featurescript/tools/bundle_fs.py` and run it.
2. Paste the new file over the old one, commit, and try it again as in part 2.
3. Create a version with the new number. Teams then see the update icon on features they already used.
