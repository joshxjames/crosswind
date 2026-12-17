# Asset licence and provenance register

This file is written by the asset pipeline from assets/manifest.json. Do not edit it by hand. Run `npm run assets` after changing a source.

Every model in the game is listed here. An asset may only be added with its licence and origin recorded.

| Asset | File | Licence | Source | Provenance |
|---|---|---|---|---|
| weapon.sword | models/weapons/sword.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. One-handed sword. Origin at the grip, blade along +Z. |
| weapon.dagger | models/weapons/dagger.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. Dagger. Origin at the grip, blade along +Z. |
| weapon.bow | models/weapons/bow.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. Recurve bow held upright. Origin at the grip, arrow along +Z. |
| weapon.pistol | models/weapons/pistol.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. Pistol. Origin at the grip, barrel along +Z. |
| weapon.rifle | models/weapons/rifle.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. Rifle. Origin at the trigger grip, barrel along +Z. |
| prop.barrel | models/props/barrel.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. Explosive barrel. Origin at the centre of its base. |
| prop.crate | models/props/crate.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. Pushable wooden crate. Origin at the centre of its base. |
| prop.cell | models/props/cell.glb | Original work made for Crosswind. No third-party content. | tools/asset-pipeline/sources.ts | Generated procedurally. Power cell that can be carried. Origin at the centre of its base. |
| character.humanoid | models/characters/humanoid.glb | Original work made for Crosswind. No third-party content. | src/skeleton.ts, src/figure.ts, src/clips.ts | Generated procedurally from the game's skeleton, block figure and keyframed clips. Reference height 1.81 m. The game builds this figure at run time, and this file is the interchange copy for modelling tools. |

## Third-party software

Babylon.js core and loaders 9.40.0 are used under the Apache License 2.0. Havok Physics for the web 1.3.10 is used under the MIT License. Their notices ship in public/notices.txt and inside the portable HTML file.

## Third-party assets

None. No textures, models, audio or animation from outside the project are included.
