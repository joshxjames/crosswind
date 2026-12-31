import {
  CascadedShadowGenerator,
  Color3,
  CubeMapToSphericalPolynomialTools,
  DirectionalLight,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PointLight,
  ReflectionProbe,
  RenderTargetTexture,
  Scene,
  ShaderMaterial,
  ShadowGenerator,
  Texture,
  Vector3,
  VolumetricLightScatteringPostProcess,
  type AbstractMesh,
  type Camera,
} from "@babylonjs/core";
import { lin, mix, skyLook, smooth, type Rgb, type Sky } from "./daylight";
import type { Quality } from "./quality";
import { aerial, installAerialFog, skyFragment, skyVertex } from "./sky";
import { cullCasters } from "./shadowCulling";
import { fogLayers } from "./fog";
import { cascadeBias, lightSize } from "./softShadows";
import { createVolumetricFog } from "./volumetricFog";
import { hdrTarget } from "./glow";

// Sky, sun and moon light, shadows, image-based lighting, aerial fog and
// sun shafts. Everything is driven from one Sky value each frame.
type Point = { x: number; y: number; z: number };
// Half the width of the single shadow map drawn round the player.
const shadowReach = 46;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
// How far from the camera cascaded shadows reach, by cascade count.
export const shadowDistance = (cascades: number) =>
  cascades >= 4 ? 120 : cascades === 3 ? 100 : 70;
// How many torch lights may exist at once. Each material lights a mesh with
// at most its maxSimultaneousLights nearest lights, sun and sky included.
export const torchBudget = 12;
// Strength of the captured sky in reflections and in diffuse light. The
// diffuse is a little over the sky's own so that shade (timber under the
// eaves above all) stays a readable colour rather than sinking to black.
const reflectionLevel = 0.5,
  diffuseLevel = 1.35;
export function createAtmosphere(scene: Scene) {
  installAerialFog();
  const engine = scene.getEngine();
  scene.fogMode = Scene.FOGMODE_EXP2;
  const ambient = new HemisphericLight("ambient", new Vector3(0, 1, 0), scene);
  ambient.groundColor = new Color3(0.32, 0.3, 0.28);
  ambient.specular = Color3.Black();
  const sun = new DirectionalLight("sun", new Vector3(-0.5, -1, 0.3), scene);
  sun.autoUpdateExtends = false;
  sun.orthoLeft = sun.orthoBottom = -shadowReach;
  sun.orthoRight = sun.orthoTop = shadowReach;
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 220;
  // The sky: one shader on a dome that sits on the far plane.
  const dome = MeshBuilder.CreateSphere(
    "sky",
    { diameter: 100, segments: 24, sideOrientation: Mesh.BACKSIDE },
    scene,
  );
  dome.infiniteDistance = true;
  dome.isPickable = false;
  dome.applyFog = false;
  dome.alwaysSelectAsActiveMesh = true;
  dome.receiveShadows = false;
  const sky = new ShaderMaterial(
    "sky",
    scene,
    { vertexSource: skyVertex, fragmentSource: skyFragment },
    {
      attributes: ["position"],
      uniforms: [
        "worldViewProjection",
        "sunDir",
        "moonDir",
        "zenithCol",
        "horizonCol",
        "sunCol",
        "glow",
        "state",
        "look",
        "cloudLit",
        "cloudShade",
      ],
    },
  );
  sky.backFaceCulling = false;
  sky.disableDepthWrite = true;
  sky.fogEnabled = false;
  dome.material = sky;
  // How the sky writes its colour: 0 linear for the post-processing
  // pipeline, 1 tone mapped and gamma encoded, 2 gamma encoded only.
  let output = 0,
    exposure = 1,
    octaves = 4;
  // The eye adapts: exposure rises as the light goes at dusk and after
  // dark, so streets in shade still read. `gain0` is the preset's own.
  let gain0 = 1,
    adapted = 1;
  const setLook = (mode: number, probe: number) =>
    sky.setArray4("look", [mode, exposure, probe, octaves]);
  setLook(output, 0);
  let shadows: ShadowGenerator | CascadedShadowGenerator | undefined,
    cascaded = false,
    casters: AbstractMesh[] = [],
    frame = 0,
    listed = 0,
    time = 0;
  // Image-based lighting: the sky captured into a small cube now and then.
  let probe: ReflectionProbe | undefined,
    captured = { hour: -99, rain: -1 },
    reading = false;
  function setEnvironment(size: number) {
    probe?.dispose();
    probe = undefined;
    scene.environmentTexture = null;
    if (!size) return;
    // Not the probe's own linear mode: that flips the scene's tone mapping
    // switch round every capture, and each flip has every material in the
    // world check its shaders again, a long hitch every few seconds. The sky
    // is all it draws, and that writes linear light here by itself.
    probe = new ReflectionProbe("sky probe", size, scene, true, true, false);
    probe.renderList!.push(dome);
    const cube = probe.cubeTexture;
    cube.gammaSpace = false;
    cube.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    // Linear sky without the sun disc: the sun lamp lights directly.
    cube.onBeforeRenderObservable.add(() => setLook(0, 1));
    cube.onAfterRenderObservable.add(() => {
      setLook(output, 0);
      // Diffuse light from the new capture. The old one stays until the
      // new one is read back, so materials never lose their ambient.
      if (reading) return;
      reading = true;
      const read =
        CubeMapToSphericalPolynomialTools.ConvertCubeMapTextureToSphericalPolynomial(
          cube,
        );
      if (!read) {
        reading = false;
        return;
      }
      void read
        .then((p) => {
          if (!p || probe?.cubeTexture !== cube) return;
          // The cube's level dims reflections; give diffuse back its own.
          p.scaleInPlace(diffuseLevel / reflectionLevel);
          cube.sphericalPolynomial = p;
        })
        .finally(() => (reading = false));
    });
    // Rough stone and timber pick up a sheen of sky at grazing angles: keep
    // reflections modest and let the diffuse sky light carry the shade.
    cube.level = reflectionLevel;
    scene.environmentTexture = cube;
    captured = { hour: -99, rain: -1 };
  }
  // Light shafts: the sun and its glow, masked by everything in front, blurred
  // out from the sun's place on screen.
  let shafts: VolumetricLightScatteringPostProcess | undefined,
    shaftPass: RenderTargetTexture | undefined;
  // The shafts' mask redraws everything in view: skip it when they are off.
  const unmasked: AbstractMesh[] = [];
  function setShafts(on: boolean, camera: Camera) {
    if (shafts) {
      shafts.dispose(camera);
      shafts = undefined;
      shaftPass = undefined;
    }
    if (!on) return;
    shafts = new VolumetricLightScatteringPostProcess(
      "shafts",
      0.5,
      camera,
      dome,
      64,
      Texture.BILINEAR_SAMPLINGMODE,
      engine,
      false,
      scene,
      // The scene is drawn into this pass's target: half float, so light
      // over 1 still reaches the bloom and tone mapping (src/glow.ts).
      hdrTarget(engine),
    );
    shafts.useCustomMeshPosition = true;
    shafts.decay = 0.955;
    shafts.weight = 0.55;
    shafts.density = 0.92;
    shafts.exposure = 0;
    const pass = camera.customRenderTargets.at(-1);
    shaftPass = pass;
    pass?.onBeforeRenderObservable.add(() => setLook(3, 1));
    pass?.onAfterRenderObservable.add(() => setLook(output, 0));
  }
  // Soft sun shadows (src/softShadows.ts): cascades
  // that hold still as the camera moves and blend into one another, each
  // with its own bias for its texel size, so neither acne nor a gap at the
  // foot of a wall; contact hardening (PCSS) where the preset can afford it,
  // so a shadow is sharp where it touches its caster and widens away.
  let contactShadows = false;
  function setShadows(size: number, cascades: number, contact: boolean) {
    shadows?.dispose();
    shadows = undefined;
    cascaded = contactShadows = false;
    if (!size) return;
    if (cascades && engine.version >= 2) {
      const c = new CascadedShadowGenerator(size, sun);
      c.numCascades = cascades;
      // Most of the resolution near the player, the last cascade far out.
      c.shadowMaxZ = shadowDistance(cascades);
      c.lambda = 0.86;
      // Cascades snap to whole texels and keep a fixed size, so shadow
      // edges do not crawl as the camera turns and moves.
      c.stabilizeCascades = true;
      c.cascadeBlendPercentage = 0.15;
      c.depthClamp = true;
      c.autoCalcDepthBounds = false;
      if (contact) {
        c.useContactHardeningShadow = true;
        c.contactHardeningLightSizeUVRatio = 0.05;
        c.penumbraDarkness = 0.9;
        contactShadows = true;
      } else c.usePercentageCloserFiltering = true;
      // Contact hardening with two cascades (High) takes the cheaper
      // filter; Ultra's three take the finer one.
      c.filteringQuality =
        contact && cascades < 3
          ? ShadowGenerator.QUALITY_LOW
          : ShadowGenerator.QUALITY_MEDIUM;
      const bias = cascadeBias(cascades);
      c.bias = bias[0].bias;
      c.normalBias = bias[0].normal;
      // The casters' bias is read as each mesh is drawn: set it per cascade.
      c.getShadowMap()!.onBeforeRenderObservable.add((layer: number) => {
        const b = bias[Math.min(layer, bias.length - 1)];
        c.bias = b.bias;
        c.normalBias = b.normal;
      });
      shadows = c;
      cascaded = true;
    } else {
      const g = new ShadowGenerator(size, sun);
      // Soft-edged PCF on one map. (Poisson, which this used to take, is
      // four fixed taps: grainy edges and stair-stepped at 1024.)
      g.usePercentageCloserFiltering = true;
      g.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
      g.bias = 0.0015;
      g.normalBias = 0.035;
      shadows = g;
    }
    shadows.setDarkness(0.05);
    // Each pass draws only the casters that can shade the view.
    shadows.getShadowMap()!.getCustomRenderList = cullCasters(
      shadows,
      () => scene.activeCamera,
      size,
    );
    frame = 0;
  }
  // Exposure is a uniform, sent with every draw. Babylon's setter also has
  // every material check its shaders again, a hitch several times a second
  // at dawn and dusk; that is needed only to or from exactly 1, where the
  // shaders leave it out.
  function expose(value: number) {
    const imaging = scene.imageProcessingConfiguration;
    if (value === 1 || imaging.exposure === 1) imaging.exposure = value;
    else (imaging as unknown as { _exposure: number })._exposure = value;
  }
  // Torches: point lights the props can ask for, within the budget.
  const torches: {
    light: PointLight;
    base: number;
    seed: number;
    steady: boolean;
  }[] = [];
  const tint = (c: Rgb) => new Color3(c[0], c[1], c[2]);
  const volumetric = createVolumetricFog(scene);
  let marched = false;
  return {
    // The sky dome, for anything that should ignore it (picking, effects).
    dome,
    sun,
    // The way the light falls while there are shadows, else nothing.
    shade: () => (shadows ? sun.direction : undefined),
    // How far from the player shadows are drawn, or 0 where there are none.
    shadowed: () =>
      !shadows
        ? 0
        : cascaded
          ? (shadows as CascadedShadowGenerator).shadowMaxZ
          : shadowReach,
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
      setShadows(size, 0, false);
    },
    // The ray-marched fog: build it once ambient occlusion is in the chain,
    // before bloom and tone mapping (src/volumetricFog.ts). Without it the
    // materials' analytic height fog carries the sun's glow in full.
    fog(q: Quality, camera: Camera) {
      marched = volumetric.configure(q, camera);
      aerial.glowScale = marched ? 0.6 : 1;
    },
    // Apply a graphics preset's sky, shadow, lighting and shaft settings.
    // Call before the post-processing pipeline is built, so the shafts land
    // ahead of tone mapping. `linear` is true when the pipeline will do the
    // image processing, so the sky leaves its colour in linear light.
    configure(q: Quality, camera: Camera, linear: boolean, gain: number) {
      // The pass is rebuilt after ambient occlusion (fog() below).
      volumetric.dispose();
      marched = false;
      aerial.glowScale = 1;
      setShadows(q.shadows, q.cascades, q.contact);
      setEnvironment(q.environment);
      octaves = q.clouds;
      exposure = gain;
      output = linear ? 0 : q.tone ? 1 : 2;
      setLook(output, 0);
      setShafts(q.volumetric && q.post, camera);
      gain0 = gain;
      // Adapt afresh on the next frame.
      adapted = -1;
    },
    get environment() {
      return !!probe;
    },
    // A flickering warm point light, as from a torch or brazier, or nothing
    // when the budget is spent. Dispose the light to give its place back.
    // Materials light each mesh with their nearest few lights only (see
    // maxSimultaneousLights), so keep torches a few metres apart.
    //
    // For lit rooms and shop interiors pass `steady: true`: a lamp that
    // neither flickers nor fades by day, for light that comes from within.
    // It shares the torch budget, so dispose it when the room is left.
    addTorchLight(
      at: Point,
      options: {
        colour?: Rgb;
        range?: number;
        intensity?: number;
        steady?: boolean;
      } = {},
    ) {
      if (torches.length >= torchBudget) return undefined;
      const light = new PointLight(
        "torch",
        new Vector3(at.x, at.y, at.z),
        scene,
      );
      light.diffuse = tint(options.colour ?? [1, 0.62, 0.3]);
      light.specular = light.diffuse.scale(0.4);
      light.range = options.range ?? 9;
      light.falloffType = PointLight.FALLOFF_PHYSICAL;
      const base = options.intensity ?? 6;
      light.intensity = base;
      scene.requireLightSorting = true;
      const torch = {
        light,
        base,
        seed: torches.length * 7.31,
        steady: !!options.steady,
      };
      torches.push(torch);
      light.onDisposeObservable.addOnce(() => {
        const i = torches.indexOf(torch);
        if (i >= 0) torches.splice(i, 1);
      });
      return light;
    },
    // Under water the fog closes in: a clear blue in a tank, a short murky
    // green in the river ("murky").
    update(s: Sky, focus: Point, underwater: boolean | "murky", rain: number) {
      const seconds = Math.min(0.1, engine.getDeltaTime() / 1000);
      time += seconds;
      const v = skyLook(s, rain);
      const camera = scene.activeCamera;
      // Without tone mapping (Low) the picture is left as lit: night
      // there is already bright enough.
      const adapt = output === 2 ? 1 : adaptation(s, rain);
      if (Math.abs(adapt - adapted) > 0.004) {
        adapted = adapt;
        exposure = gain0 * adapt;
        expose(exposure);
        setLook(output, 0);
      }
      // Lamps: the sun or moon, and a sky fill that gives way to the
      // captured sky where image-based lighting is on.
      const env = !!probe;
      // With the sky lighting the shade, the sky lamp only tops it up; at
      // night it carries a cool moonlit fill so the streets still read.
      ambient.intensity =
        s.ambient * (env ? 0.22 + 0.95 * s.night : 1 + 0.6 * s.night);
      ambient.diffuse = tint(
        mix(
          env ? mix(v.horizon, s.zenith, 0.5) : s.ambientColour,
          [0.42, 0.52, 0.85],
          s.night,
        ),
      );
      ambient.groundColor.set(0.34, 0.28, 0.22);
      // A strong sun against a soft sky gives shade its depth. The moon
      // is brighter than nature, for play.
      sun.intensity = s.lightStrength * (1.55 - 0.35 * rain + 0.6 * s.night);
      sun.diffuse = tint(s.lightColour);
      sun.specular = sun.diffuse;
      sun.direction.set(-s.light[0], -s.light[1], -s.light[2]);
      sun.position.set(
        focus.x + s.light[0] * 110,
        focus.y + s.light[1] * 110,
        focus.z + s.light[2] * 110,
      );
      // Fog takes the colour of the horizon. Babylon reads it as sRGB.
      const haze: Rgb =
        underwater === "murky"
          ? [0.09, 0.25, 0.22]
          : underwater
            ? [0.16, 0.45, 0.58]
            : v.horizon;
      scene.fogColor.set(haze[0], haze[1], haze[2]);
      scene.clearColor.set(haze[0], haze[1], haze[2], 1);
      // Haze aloft and mist in the streets (src/fog.ts).
      const layers = fogLayers(s, rain, v.density);
      aerial.density =
        underwater === "murky" ? 0.24 : underwater ? 0.12 : layers.haze;
      aerial.falloff = underwater ? 0 : layers.hazeFalloff;
      aerial.mist = underwater ? 0 : layers.mist;
      aerial.mistFalloff = layers.mistFalloff;
      aerial.base = layers.base;
      aerial.start = underwater ? 0.5 : 6;
      aerial.sun = s.sun;
      aerial.glow = underwater ? [0, 0, 0] : v.glow;
      aerial.cool = underwater ? 0 : layers.cool;
      scene.fogDensity = aerial.density;
      // The sun's penumbra widens as it sinks.
      if (contactShadows)
        (shadows as CascadedShadowGenerator).contactHardeningLightSizeUVRatio =
          lightSize(s);
      if (marched)
        volumetric.update({
          layers,
          light: s.light,
          colour: underwater
            ? [0, 0, 0]
            : s.lightColour.map((c) => c * sun.intensity),
          // Shafts in clear air; rain greys them into the haze.
          shafts: 0.1 * (1 - 0.6 * rain),
          // Lantern halos after dark; by day the lamps are lost in the light.
          halo: 0.6 * s.night * s.night,
          time,
          shadows: cascaded ? (shadows as CascadedShadowGenerator) : undefined,
          torches: torches.map((t) => t.light),
        });
      // The sky shader.
      const moon = unit([-s.sun[0], Math.abs(s.sun[1]) + 0.35, -s.sun[2]]);
      sky.setVector3("sunDir", new Vector3(...s.sun));
      sky.setVector3("moonDir", new Vector3(...moon));
      sky.setColor3("zenithCol", tint(lin(v.zenith)));
      sky.setColor3("horizonCol", tint(lin(haze)));
      sky.setColor3("sunCol", tint(v.sun));
      // The glow's w is how much the haze cools away from the sun.
      sky.setArray4("glow", [...v.glow, aerial.cool]);
      sky.setArray4("state", [s.daylight, s.night, rain, time]);
      sky.setColor3("cloudLit", tint(v.cloudLit));
      sky.setColor3("cloudShade", tint(v.cloudShade));
      // Capture the sky again once it has changed enough to notice.
      if (
        probe &&
        camera &&
        (Math.abs(s.hour - captured.hour) > 0.08 ||
          Math.abs(rain - captured.rain) > 0.04)
      ) {
        captured = { hour: s.hour, rain };
        probe.position.copyFrom(camera.globalPosition);
        probe.cubeTexture.resetRefreshCounter();
      }
      // Shafts show only with the sun up, in clear air, ahead of the view.
      if (shafts && camera) {
        const ahead = camera.getForwardRay(1).direction;
        const facing = clamp01(
          (ahead.x * s.sun[0] + ahead.y * s.sun[1] + ahead.z * s.sun[2] - 0.2) /
            0.6,
        );
        shafts.customMeshPosition.set(
          camera.globalPosition.x + s.sun[0] * 400,
          camera.globalPosition.y + s.sun[1] * 400,
          camera.globalPosition.z + s.sun[2] * 400,
        );
        shafts.exposure =
          0.14 * facing * smooth((s.sun[1] + 0.02) / 0.2) * (1 - rain);
        const list = shafts.exposure > 0 ? null : unmasked;
        if (shaftPass && shaftPass.renderList !== list)
          shaftPass.renderList = list;
      }
      // Torches flicker and matter more after dark.
      for (const t of torches) {
        if (t.steady) continue;
        const k = time * 9 + t.seed;
        const flicker =
          0.82 + 0.1 * Math.sin(k) + 0.08 * Math.sin(k * 2.7 + 1.3);
        t.light.intensity = t.base * flicker * (0.45 + 0.55 * s.night);
      }
      // Only nearby meshes are drawn into the shadow map. The list is made
      // again every third of a second (and on the first frame), so figures
      // that have just come into view cast even when frames run slow.
      listed += seconds;
      if (shadows && (frame === 0 || listed > 0.33)) {
        listed = 0;
        casters = casters.filter((m) => !m.isDisposed());
        // Cascades follow the camera's view out to their distance; the
        // single map covers a square round the player.
        const reach = cascaded
            ? (shadows as CascadedShadowGenerator).shadowMaxZ
            : shadowReach,
          centre = cascaded && camera ? camera.globalPosition : focus;
        shadows.getShadowMap()!.renderList = casters.filter((m) => {
          // A batch can be wide, so allow for its size.
          const sphere = m.getBoundingInfo().boundingSphere,
            c = sphere.centerWorld,
            r = reach + 8 + sphere.radiusWorld;
          return cascaded
            ? Math.hypot(c.x - centre.x, c.z - centre.z) < r
            : Math.abs(c.x - centre.x) < r && Math.abs(c.z - centre.z) < r;
        });
      }
      frame++;
    },
  };
}
// How much brighter than the preset the picture is exposed, from the light:
// up to about a quarter more with the sun on the horizon, a little more
// again at night and under rain.
export function adaptation(s: Sky, rain = 0) {
  const low = 1 - smooth(Math.abs(s.sun[1]) / 0.42);
  return 1 + 0.4 * low * s.daylight + 0.14 * s.night + 0.12 * rain;
}
function unit(v: Rgb): Rgb {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
export type Atmosphere = ReturnType<typeof createAtmosphere>;
