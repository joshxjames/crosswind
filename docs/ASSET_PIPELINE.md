# Assets

All current geometry is generated in TypeScript. Keep future source models and offline processing outside dist. Export optimised GLB visuals against the existing metre-scale collision data. Resolve public assets using import.meta.env.BASE_URL and record origin and usage terms before inclusion.

## Characters

The humanoid is generated at run time from the joint table in src/skeleton.ts. UniRig and Blender were not available when it was built, so no model file, automatic rig or hand-made animation exists yet. A replacement character must use the seventeen joint names in that file, stand in the rest pose it describes and be exported as GLB. Clips made for another skeleton can be renamed with retarget in src/clips.ts.
