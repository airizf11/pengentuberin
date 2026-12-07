# Character files

The character lives in `public/character/` and is **git-ignored** (your art stays private).

```
public/character/
  character.json        positions of the eyes, mouth, jaw, neck pivot… (see character.example.json)
  layers/
    body.png            hoodie / torso / neck            (drawn first)
    back_hair.png       hair outside the face
    face.png            face, eyes, nose, mouth
    bangs.png           hair hanging over the face       (drawn last)
    tips.json           pointy hair tips for strand physics (optional)
```

All layers are the same size (e.g. 1200×1200), aligned so that stacking them recreates the original image.
Hidden areas should be painted in (skin under the bangs, hair behind the face, neck under the jaw, the hoodie under hair tips) so nothing shows through when parts move.

## Building layers from a single image

`tools/` contains the scripts used to split the original RizianSG artwork (one flat PNG) into these layers. They are tuned to that artwork — the face/jaw/eye coordinates are hand-measured — but are a good starting point for another character:

1. Put the source PNG in `art/` (git-ignored) and adjust `SRC` and the geometry at the top of `tools/build_layers.py`.
2. `mise run layers` — writes the layers + `tips.json`, and previews to `art/previews/`
   (`segmentation.png` shows which pixels went to which layer, `tips.png` the detected hair tips).
3. Set the coordinates in `character.json` (`tools/grid.py` renders a coordinate grid over any region to help measuring).

Generic character setup (placing eyes/mouth from the UI, importing pre-layered PNGs) is planned.
