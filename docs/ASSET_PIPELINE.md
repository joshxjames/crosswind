# Asset pipeline

The pipeline turns model sources into validated GLB files with a manifest the game reads. It runs offline with Node alone and its output is committed, so the browser only ever loads finished files.

## Commands

- `npm run assets` builds every model, the manifest and the licence register, validates them and writes any file that changed.
- `npm run assets:check` builds in memory and fails if a model breaks the contract or a committed file is out of date. Continuous integration runs it.
- With `npm run dev` running, open `/tools/assets.html` to see every model as the game's glTF loader reads it. Add `?clip=NAME` to play an animation on the humanoid, `?turn=DEGREES` to rotate the models and `?lod=1` to show the coarse versions.

Output is deterministic: the same sources always give byte-identical files.

## Stages

1. Sources. `tools/asset-pipeline/sources.ts` lists each model as coloured boxes with an id, a category, named sockets, the collision box it dresses and traversal tags. The humanoid comes from the game's own skeleton, block figure and clips in `src/skeleton.ts`, `src/figure.ts` and `src/clips.ts`.
2. Geometry. `model.ts` builds one surface per colour with outward normals and counter-clockwise triangles.
3. Level of detail. Parts much smaller than a model's largest part are dropped to make a coarser model. Nothing is written when that would change nothing.
4. Export. `glb.ts` writes binary glTF 2.0. `humanoid.ts` adds the skin, the joint hierarchy and one animation per clip.
5. Manifest. `build.ts` measures each file and writes `assets/manifest.json` and `docs/ASSET_LICENSES.md`.
6. Validation. `validate.ts` re-reads every file and checks it against the contract below. A failure stops the build.

## Conventions

Units are metres and scale is always 1. Game space is left-handed with +Y up, +Z forward and +X to the right. glTF is right-handed, so files store X mirrored and the loader mirrors it back. Props have their origin at the centre of the base. Weapons have their origin at the grip with the blade or barrel along +Z.

Materials carry a palette colour in their name and in `extras.colour`. The game replaces them with its own shared material for that colour, so loaded models and generated geometry are lit alike and nothing depends on image-based lighting.

## Runtime asset contract

Each manifest entry records:

| Field | Meaning |
|---|---|
| id | `category.name`, unique |
| category | weapons, props or characters |
| model | path of the GLB under `assets/` |
| lods | coarser models with the distance at which each takes over, its triangle count and size |
| dimensions | width, height and depth in metres |
| scale | always 1 |
| triangles, bytes, sha256 | measured from the file |
| collision | the gameplay collision box the model dresses, or null |
| materials | palette colours used |
| sockets | named attachment points in model space |
| traversal | traversal tags such as pushable or carry |
| animations, skeleton | clip names and the skeleton specification, for characters |
| licence, source, provenance | terms, the source file and how the model was made |

Validation checks that every file is well-formed glTF 2.0 with one scene, has finite positions inside its declared bounds, unit normals, in-range indices and triangles that wind with their normals, is between 1 cm and 50 m across, fits its size budget of 64 KB for a static model and 1.125 MB for a character, matches the manifest's dimensions, triangle count, size and hash, exactly fills its collision box and contains its sockets. For a skinned model it also checks the joint names and order against the humanoid specification, that parents precede children, that skin weights sum to one, and that every animation targets joints with ordered key times and unit rotations. The manifest must have unique ids, a known category, a licence and a provenance for every entry.

## In the game

`src/assets.ts` loads the weapon and prop models listed in the manifest before play starts, through Babylon's glTF loader. Vite resolves the files, so a hosted build fetches them relative to its base path and the single-file edition embeds them. A model that fails to load stops start-up with a message naming the file. `spawn` returns an instance under its own node, and `tick` swaps distant instances to their coarse model.

Collision stays in gameplay data. A barrel, the pushable crate and the power cell are invisible collision boxes dressed with a model, which is why the validator requires the model to fill the box exactly.

The humanoid file is not loaded by the game, which still builds the same figure at run time. It is the interchange copy for modelling tools and the reference a replacement character must match.

## Adding a model

Add an entry to `sources.ts`, run `npm run assets`, look at it in the viewer and commit the new files with the source. To use it, call `library.spawn(id)`.

## External tools

None of the roadmap's external tools was available when this was built, and none is used.

- Sculta, MapAnything and UniRig are not installed. No model, reconstruction or automatic rig from them exists.
- Blender is not installed. No retopology, baking, level-of-detail generation or export has been scripted for it.
- No Poly Haven textures, models or lighting have been downloaded. The game has no textures at all.

The pipeline has no stage that takes a GLB made elsewhere. The validator's checks apply to such a file, but the palette-material and exact-collision rules assume box models, so an imported model would need its own profile. A character from another tool must follow the joint names and rest pose in `src/skeleton.ts`. Clips made on another skeleton can be renamed with `retarget` in `src/clips.ts`.
