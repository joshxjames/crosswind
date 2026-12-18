import {
  Color3,
  DirectionalLight,
  HemisphericLight,
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
  VertexBuffer,
  type AbstractMesh,
} from "@babylonjs/core";
import type { Rgb, Sky } from "./daylight";

// Sky dome, sun, moon and stars, the two scene lights, sun shadows and fog.
// Everything is driven from one Sky value each frame.
type Point = { x: number; y: number; z: number };
const shadowReach = 46;
export function createAtmosphere(scene: Scene) {
  const ambient = new HemisphericLight("ambient", new Vector3(0, 1, 0), scene);
  ambient.groundColor = new Color3(0.32, 0.3, 0.28);
  ambient.specular = Color3.Black();
  const sun = new DirectionalLight("sun", new Vector3(-0.5, -1, 0.3), scene);
  sun.autoUpdateExtends = false;
  sun.orthoLeft = sun.orthoBottom = -shadowReach;
  sun.orthoRight = sun.orthoTop = shadowReach;
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 220;
  const flat = (name: string) => {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true;
    m.diffuseColor = Color3.Black();
    m.emissiveColor = Color3.White();
    m.fogEnabled = false;
    m.disableDepthWrite = true;
    return m;
  };
  const backdrop = (m: Mesh) => {
    m.infiniteDistance = true;
    m.isPickable = false;
    m.applyFog = false;
    m.alwaysSelectAsActiveMesh = true;
    return m;
  };
  // The dome is coloured per vertex: horizon to zenith, brighter by the sun.
  const dome = backdrop(
    MeshBuilder.CreateSphere(
      "sky",
      { diameter: 150, segments: 14, sideOrientation: Mesh.BACKSIDE },
      scene,
    ),
  );
  dome.material = flat("sky");
  const at = dome.getVerticesData(VertexBuffer.PositionKind)!;
  const colours = new Float32Array((at.length / 3) * 4).fill(1);
  dome.setVerticesData(VertexBuffer.ColorKind, colours, true);
  const disc = (name: string, size: number) => {
    const m = backdrop(
      MeshBuilder.CreateSphere(name, { diameter: size, segments: 8 }, scene),
    );
    m.material = flat(name);
    return m;
  };
  const sunDisc = disc("sun disc", 7),
    moonDisc = disc("moon disc", 4.5);
  // Stars: one small cube drawn many times on the upper dome.
  const stars = backdrop(MeshBuilder.CreateBox("stars", { size: 0.3 }, scene));
  stars.material = flat("stars");
  const count = 260,
    places = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    // An even scatter over the hemisphere from the golden angle.
    const y = 0.12 + 0.88 * ((i + 0.5) / count),
      r = Math.sqrt(1 - y * y),
      a = i * 2.399963;
    const p = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).scale(70);
    const size = 0.6 + ((i * 37) % 10) / 9;
    Matrix.Compose(
      new Vector3(size, size, size),
      Quaternion.Identity(),
      p,
    ).copyToArray(places, i * 16);
  }
  stars.thinInstanceSetBuffer("matrix", places, 16, true);
  let shadows: ShadowGenerator | undefined,
    casters: AbstractMesh[] = [],
    frame = 0;
  const tint = (c: Rgb) => new Color3(c[0], c[1], c[2]);
  return {
    // Meshes that may cast a shadow. Disposed ones drop out on their own.
    cast(m: AbstractMesh) {
      casters.push(m);
      // Forget it once it is gone, whether or not shadows are on.
      m.onDisposeObservable.addOnce(() => {
        const i = casters.indexOf(m);
        if (i >= 0) casters.splice(i, 1);
      });
    },
    // A shadow map of the given size, or none for size zero.
    setShadows(size: number) {
      shadows?.dispose();
      shadows = undefined;
      if (!size) return;
      shadows = new ShadowGenerator(size, sun);
      shadows.usePercentageCloserFiltering = true;
      shadows.bias = 0.0015;
      shadows.normalBias = 0.03;
      shadows.setDarkness(0.3);
      frame = 0;
    },
    update(s: Sky, focus: Point, underwater: boolean, rain: number) {
      ambient.intensity = s.ambient;
      ambient.diffuse = tint(s.ambientColour);
      sun.intensity = s.lightStrength;
      sun.diffuse = sun.specular = tint(s.lightColour);
      sun.direction.set(-s.light[0], -s.light[1], -s.light[2]);
      sun.position.set(
        focus.x + s.light[0] * 110,
        focus.y + s.light[1] * 110,
        focus.z + s.light[2] * 110,
      );
      // Fog takes the colour of the horizon and thickens in the rain.
      const haze = underwater ? ([0.16, 0.45, 0.58] as Rgb) : s.horizon;
      scene.fogColor.set(haze[0], haze[1], haze[2]);
      scene.clearColor.set(haze[0], haze[1], haze[2], 1);
      scene.fogStart = underwater ? 1 : 33 - 19 * rain;
      scene.fogEnd = underwater ? 16 : 59 - 21 * rain;
      // Repaint the dome a few times a second: it changes slowly.
      if (frame % 6 === 0) {
        const glow = [1, 0.82 + 0.16 * s.daylight, 0.55 + 0.35 * s.daylight];
        for (let i = 0; i < at.length; i += 3) {
          const l = Math.hypot(at[i], at[i + 1], at[i + 2]) || 1,
            up = at[i + 1] / l;
          const k = Math.sqrt(Math.max(0, up));
          const near = Math.max(
            0,
            (at[i] * s.sun[0] + at[i + 1] * s.sun[1] + at[i + 2] * s.sun[2]) /
              l,
          );
          // The glow around the sun fades with daylight instead of
          // switching, and keeps the sun's colour after the moon takes over.
          const halo = near ** 24 * 0.55 * (1 - rain) * s.daylight;
          for (let c = 0; c < 3; c++)
            colours[(i / 3) * 4 + c] =
              up < 0
                ? haze[c]
                : Math.min(
                    1,
                    s.horizon[c] +
                      (s.zenith[c] - s.horizon[c]) * k +
                      halo * glow[c],
                  );
        }
        dome.updateVerticesData(VertexBuffer.ColorKind, colours);
      }
      sunDisc.position.set(s.sun[0] * 68, s.sun[1] * 68, s.sun[2] * 68);
      sunDisc.setEnabled(s.sun[1] > -0.08 && rain < 0.7);
      moonDisc.position.set(-s.sun[0] * 66, -s.sun[1] * 66 + 4, -s.sun[2] * 66);
      moonDisc.setEnabled(s.sun[1] < 0.08 && rain < 0.7);
      (sunDisc.material as StandardMaterial).emissiveColor = tint([
        1,
        0.82 + 0.16 * s.daylight,
        0.55 + 0.35 * s.daylight,
      ]);
      (moonDisc.material as StandardMaterial).emissiveColor = tint([
        0.85, 0.9, 1,
      ]);
      stars.visibility = Math.max(0, s.night - 0.35) * 1.5 * (1 - rain);
      stars.setEnabled(stars.visibility > 0.02);
      // Only nearby meshes are drawn into the shadow map.
      if (shadows && frame % 20 === 0) {
        casters = casters.filter((m) => !m.isDisposed());
        shadows.getShadowMap()!.renderList = casters.filter((m) => {
          // A batch can be wide, so allow for its size.
          const sphere = m.getBoundingInfo().boundingSphere,
            c = sphere.centerWorld,
            reach = shadowReach + 8 + sphere.radiusWorld;
          return (
            Math.abs(c.x - focus.x) < reach && Math.abs(c.z - focus.z) < reach
          );
        });
      }
      frame++;
    },
  };
}
export type Atmosphere = ReturnType<typeof createAtmosphere>;
