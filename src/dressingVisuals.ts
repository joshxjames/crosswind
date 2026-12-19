import {
  Color3,
  Constants,
  Matrix,
  Mesh,
  MeshBuilder,
  MaterialPluginBase,
  PBRMaterial,
  Quaternion,
  RawTexture,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  VertexData,
  type AbstractMesh,
  type PointLight,
  type Material,
  type MaterialDefines,
  type Scene,
  type UniformBuffer,
} from "@babylonjs/core";
import { assetInfo, type Library } from "./assets";
import { cloth, dressing, flames, models, type Piece } from "./dressing";
import { createFires } from "./effects";
import { dot } from "./textures";

// Draws the town dressing laid out by dressing.ts. Static pieces are baked
// into two meshes (wood and cloth, and metal) for each 64 m square of the town, so the whole
// town costs a few dozen draw calls and distant squares are culled. Cloth
// waves in the vertex shader; flames flicker, glow into the bloom at night
// and the fires nearest the camera burn with particles.
const region = 64;
// Cloth hangs from its top edge (local y = 0) and swings more the further
// it hangs. The swing is along one of the instance's own axes.
// The plugin's shader code is gathered while it is being constructed, so
// its settings are fixed in a class made for each.
const clothWave = (axis: 1 | 2, amount: number) =>
  class ClothWave extends MaterialPluginBase {
    time = 0;
    constructor(material: Material) {
      super(material, "ClothWave", 300, { CLOTHWAVE: false });
      this._enable(true);
    }
    override prepareDefines(defines: MaterialDefines) {
      defines["CLOTHWAVE"] = true;
    }
    override getClassName() {
      return "ClothWave";
    }
    override getUniforms() {
      return {
        ubo: [{ name: "clothTime", size: 1, type: "float" }],
        vertex: "#ifdef CLOTHWAVE\nuniform float clothTime;\n#endif\n",
      };
    }
    override bindForSubMesh(ubo: UniformBuffer) {
      ubo.updateFloat("clothTime", this.time);
    }
    override getCustomCode(shaderType: string) {
      if (shaderType !== "vertex") return null;
      const k = amount.toFixed(3);
      return {
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef CLOTHWAVE
float clothDrop = max(0.0, -positionUpdated.y);
vec3 clothAxis = normalize(finalWorld[${axis}].xyz);
float clothPhase = dot(finalWorld[3].xz, vec2(0.37, 0.71));
float clothWave = sin(clothTime * 2.4 + clothPhase + clothDrop * 2.6 + positionUpdated.x * 1.9)
  + 0.45 * sin(clothTime * 4.1 + clothPhase * 1.7 + positionUpdated.x * 3.3);
worldPos.xyz += clothAxis * clothWave * ${k} * clothDrop;
worldPos.x += sin(clothTime * 1.3 + clothPhase) * 0.25 * ${k} * clothDrop;
vPositionW = worldPos.xyz;
#endif
`,
      };
    }
  };
type Surface = { positions: number[]; normals: number[]; indices: number[] };
// The model's triangles by palette colour, in the model's own frame.
function geometry(
  library: Library,
  paint: (colour: string) => Material,
  id: string,
) {
  const holder = library.spawn(id);
  const colours = (assetInfo(id)?.materials ?? []) as string[];
  const out = new Map<string, Surface>();
  const chain = (node: TransformNode) => {
    const up: TransformNode[] = [];
    for (let n: TransformNode | null = node; n; n = n.parent as TransformNode)
      up.unshift(n);
    for (const n of up) n.computeWorldMatrix(true);
  };
  for (const m of holder.getChildMeshes(false)) {
    const at = m.getVerticesData("position"),
      normal = m.getVerticesData("normal"),
      index = m.getIndices();
    if (!at || !normal || !index) continue;
    chain(m);
    const world = m.getWorldMatrix();
    const colour = colours.find((c) => paint(c) === m.material) ?? colours[0];
    let s = out.get(colour);
    if (!s) out.set(colour, (s = { positions: [], normals: [], indices: [] }));
    const start = s.positions.length / 3;
    const p = new Vector3(),
      n = new Vector3();
    for (let i = 0; i < at.length; i += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(
        at[i],
        at[i + 1],
        at[i + 2],
        world,
        p,
      );
      Vector3.TransformNormalFromFloatsToRef(
        normal[i],
        normal[i + 1],
        normal[i + 2],
        world,
        n,
      );
      n.normalize();
      s.positions.push(p.x, p.y, p.z);
      s.normals.push(n.x, n.y, n.z);
    }
    // A mirroring transform turns the winding over.
    const flip = world.determinant() < 0;
    for (let i = 0; i < index.length; i += 3)
      s.indices.push(
        start + index[i],
        start + index[flip ? i + 2 : i + 1],
        start + index[flip ? i + 1 : i + 2],
      );
  }
  holder.dispose();
  return out;
}
// A sheet of cloth, double sided, from rows of points.
function sheet(scene: Scene, name: string, rows: number[][][]) {
  const positions: number[] = [],
    indices: number[] = [];
  const across = rows[0].length;
  for (const row of rows) for (const p of row) positions.push(...p);
  for (let r = 0; r < rows.length - 1; r++)
    for (let c = 0; c < across - 1; c++) {
      const a = r * across + c,
        b = a + 1,
        d = a + across,
        e = d + 1;
      indices.push(a, b, e, a, e, d);
    }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const m = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, indices, normals }).applyToMesh(
    m,
  );
  return m;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function dressingVisuals(
  scene: Scene,
  library: Library,
  paint: (colour: string) => Material,
  cast: (m: AbstractMesh) => void,
  // A point light from the lighting's small budget, if it has one to spare.
  light?: (at: { x: number; y: number; z: number }) => PointLight | undefined,
) {
  const pieces = dressing();
  const shapes = new Map<string, Map<string, Surface>>();
  for (const id of new Set(pieces.map((p) => models[p.kind])))
    shapes.set(id, geometry(library, paint, id));
  // Bake each piece into its square's mesh, its palette colours carried per
  // vertex, so a square is one mesh for wood, cloth and stone and one for
  // metal. That keeps the whole town to a few dozen draw calls.
  const metals = new Set(["#3d3b38", "#5a5752", "#b08d3c"]);
  const batches = new Map<string, Surface & { colours: number[] }>();
  const turn = new Matrix();
  const p = new Vector3(),
    n = new Vector3();
  const tints = new Map<string, number[]>();
  const tint = (colour: string) => {
    let t = tints.get(colour);
    if (!t) {
      // The colour the material pass gives a model of this colour.
      const c = (paint(colour) as PBRMaterial).albedoColor ?? Color3.White();
      tints.set(colour, (t = [c.r, c.g, c.b, 1]));
    }
    return t;
  };
  for (const piece of pieces) {
    Matrix.ComposeToRef(
      Vector3.One(),
      Quaternion.RotationYawPitchRoll(piece.yaw, 0, 0),
      new Vector3(piece.x, piece.y, piece.z),
      turn,
    );
    const square =
      Math.floor(piece.x / region) + "," + Math.floor(piece.z / region);
    for (const [colour, s] of shapes.get(models[piece.kind])!) {
      const key = square + "|" + (metals.has(colour) ? "metal" : "matte");
      let b = batches.get(key);
      if (!b)
        batches.set(
          key,
          (b = { positions: [], normals: [], indices: [], colours: [] }),
        );
      const start = b.positions.length / 3,
        c = tint(colour);
      for (let i = 0; i < s.positions.length; i += 3) {
        Vector3.TransformCoordinatesFromFloatsToRef(
          s.positions[i],
          s.positions[i + 1],
          s.positions[i + 2],
          turn,
          p,
        );
        Vector3.TransformNormalFromFloatsToRef(
          s.normals[i],
          s.normals[i + 1],
          s.normals[i + 2],
          turn,
          n,
        );
        b.positions.push(p.x, p.y, p.z);
        b.normals.push(n.x, n.y, n.z);
        b.colours.push(c[0], c[1], c[2], c[3]);
      }
      for (const i of s.indices) b.indices.push(start + i);
    }
  }
  // The models' own finish, white so the vertex colours show, and a
  // metal one for iron and brass.
  const finish = (metal: boolean) => {
    const base = paint(metal ? "#3d3b38" : "#6b4a2f") as PBRMaterial;
    const m = base.clone("dressing " + (metal ? "metal" : "matte"));
    m.albedoColor = Color3.White();
    if (metal) {
      m.metallic = 0.55;
      m.roughness = 0.5;
    }
    return m;
  };
  const finishes = { metal: finish(true), matte: finish(false) };
  const meshes: Mesh[] = [];
  for (const [key, b] of batches) {
    const m = new Mesh("dressing " + key, scene);
    Object.assign(new VertexData(), {
      positions: b.positions,
      normals: b.normals,
      indices: b.indices,
      colors: b.colours,
    }).applyToMesh(m);
    m.material = finishes[key.split("|")[1] as "metal" | "matte"];
    m.isPickable = false;
    m.receiveShadows = true;
    m.freezeWorldMatrix();
    // The wood, stone and cloth cast shadows; the thin ironwork need not.
    if (key.endsWith("matte")) cast(m);
    meshes.push(m);
  }
  // Cloth: awnings over the stalls and banners on the poles, one thin
  // instanced mesh per cloth colour and shape.
  const fabric = (colour: string, axis: 1 | 2, amount: number) => {
    const m = new PBRMaterial("cloth" + colour + axis, scene);
    m.albedoColor = Color3.FromHexString(colour).toLinearSpace();
    m.metallic = 0;
    m.roughness = 0.92;
    m.environmentIntensity = 0.5;
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
    const wave = new (clothWave(axis, amount))(m);
    return { m, wave };
  };
  const banner = (name: string) =>
    sheet(
      scene,
      name,
      Array.from({ length: 11 }, (_, r) =>
        Array.from({ length: 5 }, (_, c) => {
          const x = lerp(-0.48, 0.48, c / 4);
          // A swallowtail: the middle of the foot is cut up into the cloth.
          const foot = -2.05 + 0.32 * (1 - Math.abs(c - 2) / 2) ** 1.5;
          return [x, lerp(-0.04, foot, r / 10), 0];
        }),
      ),
    );
  const awning = (name: string) =>
    sheet(
      scene,
      name,
      Array.from({ length: 7 }, (_, r) =>
        Array.from({ length: 9 }, (_, c) => {
          const x = lerp(-1.56, 1.56, c / 8);
          // Sloping from the wall to the front rail, then a scalloped valance.
          if (r <= 4)
            return [x, lerp(0, -0.42, r / 4), lerp(0.02, -1.9, r / 4)];
          const scallop = c % 2 ? 0.08 : 0;
          return [x, -0.42 - (r - 4) * (0.15 - scallop / 2), -1.92];
        }),
      ),
    );
  const awningCloth = cloth.map((c) => fabric(c, 1, 0.05));
  const bannerCloth = cloth.map((c) => fabric(c, 2, 0.09));
  const instanced = (
    make: (name: string) => Mesh,
    kind: Piece["kind"],
    socket: string,
    looks: { m: PBRMaterial }[],
  ) =>
    cloth.map((colour, i) => {
      const s = (assetInfo(models[kind])!.sockets as Record<string, number[]>)[
        socket
      ];
      const list = pieces.filter((q) => q.kind === kind && q.cloth === colour);
      // A mesh of its own each: clones would share the instance buffers.
      const m = make(kind + " cloth " + i);
      m.material = looks[i].m;
      m.isPickable = false;
      m.receiveShadows = true;
      const data = new Float32Array(Math.max(1, list.length) * 16);
      list.forEach((q, k) => {
        const c = Math.cos(q.yaw),
          sn = Math.sin(q.yaw);
        Matrix.ComposeToRef(
          Vector3.One(),
          Quaternion.RotationYawPitchRoll(q.yaw, 0, 0),
          new Vector3(
            q.x + s[0] * c + s[2] * sn,
            q.y + s[1],
            q.z - s[0] * sn + s[2] * c,
          ),
          turn,
        );
        turn.copyToArray(data, k * 16);
      });
      m.thinInstanceSetBuffer("matrix", data, 16, true);
      // Cull by where the instances are, not where the mesh is.
      m.thinInstanceRefreshBoundingInfo(false);
      m.thinInstanceCount = list.length;
      m.setEnabled(list.length > 0);
      cast(m);
      return m;
    });
  const clothMeshes = [
    ...instanced(awning, "stall", "awning", awningCloth),
    ...instanced(banner, "bannerpole", "banner", bannerCloth),
  ];
  const waves = [...awningCloth, ...bannerCloth].map((c) => c.wave);
  // Flames: a bright teardrop at every fire, flickering. Wall lights are lit
  // from dusk; braziers burn all day.
  const fires = flames(pieces).map((f) => ({
    ...f,
    size: f.kind === "brazier" ? 1.55 : f.kind === "torch" ? 1 : 0.55,
    phase: (f.x * 7.31 + f.z * 3.17) % 6.28,
  }));
  const hot = new StandardMaterial("flame", scene);
  hot.disableLighting = true;
  hot.emissiveColor = new Color3(1.9, 0.78, 0.18);
  hot.diffuseColor = Color3.Black();
  hot.specularColor = Color3.Black();
  // A teardrop: a squashed sphere drawn up to a point by its scaling.
  const flame = MeshBuilder.CreateSphere(
    "flame",
    { diameterX: 0.11, diameterY: 0.26, diameterZ: 0.11, segments: 5 },
    scene,
  );
  flame.material = hot;
  flame.isPickable = false;
  // A soft halo round every flame: three crossed quads of a round falloff,
  // added over the scene, so it reads as glow from any side.
  const soft = RawTexture.CreateRGBATexture(
    dot(32, 2.2).data,
    32,
    32,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  const haze = new StandardMaterial("flame halo", scene);
  haze.disableLighting = true;
  haze.opacityTexture = soft;
  haze.emissiveColor = new Color3(1, 0.5, 0.16);
  haze.diffuseColor = Color3.Black();
  haze.specularColor = Color3.Black();
  haze.alphaMode = Constants.ALPHA_ADD;
  haze.disableDepthWrite = true;
  haze.backFaceCulling = false;
  const halo = Mesh.MergeMeshes(
    [0, 1, 2].map((k) => {
      const q = MeshBuilder.CreatePlane("halo", { size: 1 }, scene);
      q.rotation.y = (k * Math.PI) / 3;
      return q;
    }),
    true,
  )!;
  halo.name = "flame halo";
  halo.material = haze;
  halo.isPickable = false;
  halo.alwaysSelectAsActiveMesh = true;
  const glass = new StandardMaterial("lantern light", scene);
  glass.disableLighting = true;
  glass.emissiveColor = new Color3(1.5, 0.72, 0.2);
  const pane = MeshBuilder.CreateBox(
    "lantern light",
    { width: 0.158, height: 0.228, depth: 0.158 },
    scene,
  );
  pane.material = glass;
  pane.isPickable = false;
  const flamed = fires.filter((f) => f.kind !== "lantern"),
    lit = fires.filter((f) => f.kind === "lantern");
  const flameData = new Float32Array(Math.max(1, flamed.length) * 16);
  const paneData = new Float32Array(Math.max(1, lit.length) * 16);
  lit.forEach((f, k) =>
    Matrix.TranslationToRef(f.x, f.y, f.z, turn).copyToArray(paneData, k * 16),
  );
  flame.thinInstanceSetBuffer("matrix", flameData, 16, false);
  const haloData = new Float32Array(Math.max(1, fires.length) * 16);
  halo.thinInstanceSetBuffer("matrix", haloData, 16, false);
  pane.thinInstanceSetBuffer("matrix", paneData, 16, true);
  // The flames move every frame; the panes stay put.
  flame.alwaysSelectAsActiveMesh = true;
  pane.thinInstanceRefreshBoundingInfo(false);
  // Light pooled on the ground under each fire at night.
  const pool = RawTexture.CreateRGBATexture(
    dot(64, 1.8).data,
    64,
    64,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  const warm = new StandardMaterial("firelight", scene);
  warm.disableLighting = true;
  warm.opacityTexture = pool;
  warm.emissiveColor = new Color3(0, 0, 0);
  warm.diffuseColor = Color3.Black();
  warm.specularColor = Color3.Black();
  warm.alphaMode = Constants.ALPHA_ADD;
  warm.disableDepthWrite = true;
  warm.zOffset = -2;
  const glowDisc = MeshBuilder.CreateGround(
    "firelight",
    { width: 1, height: 1 },
    scene,
  );
  glowDisc.material = warm;
  glowDisc.isPickable = false;
  const discData = new Float32Array(Math.max(1, fires.length) * 16);
  fires.forEach((f, k) => {
    const piece = pieces.find(
      (q) => Math.hypot(q.x - f.x, q.z - f.z) < 0.6 && q.y <= f.y,
    );
    // Wall lights throw their light out from the wall.
    const out = piece && piece.kind !== "brazier" ? 0.7 : 0;
    const r = f.kind === "brazier" ? 5.5 : f.kind === "torch" ? 4.6 : 3.6;
    const x = f.x - Math.sin(piece?.yaw ?? 0) * out,
      z = f.z - Math.cos(piece?.yaw ?? 0) * out;
    Matrix.ComposeToRef(
      new Vector3(r, 1, r),
      Quaternion.Identity(),
      new Vector3(x, 0.025, z),
      turn,
    ).copyToArray(discData, k * 16);
  });
  glowDisc.thinInstanceSetBuffer("matrix", discData, 16, true);
  glowDisc.thinInstanceRefreshBoundingInfo(false);
  const burning = createFires(scene, 6);
  // Real lights, from the lighting's budget, for the nearest few fires.
  // Off by default: moving a light changes which lights each mesh takes,
  // and every new combination compiles a shader, which hitches play.
  const realLights = 0;
  const parked = { x: 0, y: -500, z: 0 };
  const lamps = Array.from({ length: realLights }, () =>
    light?.(parked),
  ).filter((l): l is PointLight => !!l);
  let frame = 0;
  let clock = 0;
  const near: { f: (typeof fires)[number]; d: number }[] = [];
  // Fires further than this are lost in the fog.
  const sight = 70;
  return {
    count: pieces.length,
    meshes: meshes.length + clothMeshes.length + 4,
    update(
      eye: { x: number; y: number; z: number },
      night: number,
      seconds: number,
    ) {
      clock += seconds;
      for (const w of waves) w.time = clock;
      const dusk = Math.min(1, Math.max(0, (night - 0.25) / 0.35));
      // Flicker the flames and halos within sight; fog hides the rest.
      // Writes straight into the buffers: nothing is allocated per flame.
      let shown = 0,
        halos = 0;
      near.length = 0;
      for (const f of fires) {
        const d = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z);
        if (d > sight) continue;
        const alight = f.kind === "brazier" || dusk > 0;
        if (!alight) continue;
        if (f.kind !== "lantern") {
          const k =
            f.size *
            (0.85 +
              0.15 * Math.sin(clock * 13 + f.phase) +
              0.08 * Math.sin(clock * 29 + f.phase * 2));
          const o = shown++ * 16,
            lean = 0.08 * Math.sin(clock * 5 + f.phase);
          // Scale, then a small lean about Z, then the place.
          flameData[o] = k * Math.cos(lean);
          flameData[o + 1] = k * Math.sin(lean);
          flameData[o + 4] =
            -k * (0.9 + 0.25 * Math.sin(clock * 17 + f.phase)) * Math.sin(lean);
          flameData[o + 5] =
            k * (0.9 + 0.25 * Math.sin(clock * 17 + f.phase)) * Math.cos(lean);
          flameData[o + 10] = k;
          flameData[o + 12] = f.x;
          flameData[o + 13] = f.y + 0.12 * k;
          flameData[o + 14] = f.z;
          flameData[o + 15] = 1;
          if (d < 32) near.push({ f, d });
        }
        const r =
          (f.kind === "brazier" ? 1.5 : f.kind === "torch" ? 0.85 : 0.7) *
          (0.92 + 0.08 * Math.sin(clock * 11 + f.phase));
        const o = halos++ * 16;
        haloData[o] = haloData[o + 5] = haloData[o + 10] = r;
        haloData[o + 12] = f.x;
        haloData[o + 13] = f.y + (f.kind === "lantern" ? 0 : 0.1 * f.size);
        haloData[o + 14] = f.z;
        haloData[o + 15] = 1;
      }
      flame.thinInstanceCount = shown;
      if (shown) flame.thinInstanceBufferUpdated("matrix");
      flame.setEnabled(shown > 0);
      halo.thinInstanceCount = halos;
      if (halos) halo.thinInstanceBufferUpdated("matrix");
      halo.setEnabled(halos > 0);
      const bright = 0.3 + 0.7 * dusk;
      haze.emissiveColor.set(0.9 * bright, 0.42 * bright, 0.12 * bright);
      pane.setEnabled(dusk > 0);
      glass.emissiveColor.set(1.5 * dusk + 0.1, 0.72 * dusk + 0.06, 0.2 * dusk);
      const glow = 0.15 + 0.85 * dusk;
      warm.emissiveColor.set(0.55 * glow, 0.3 * glow, 0.1 * glow);
      glowDisc.setEnabled(night > 0.15);
      // Particles at the nearest burning fires.
      near.sort((a, b) => a.d - b.d);
      const closest = near.slice(0, 6).map((e) => e.f);
      burning.update(closest, 1, seconds);
      if (frame++ % 12 === 0)
        lamps.forEach((l, i) => {
          const f = closest[i];
          // By day only braziers close by are worth a light.
          const on = f && (dusk > 0 || i < 1);
          if (on) l.position.set(f.x, f.y + 0.25, f.z);
          else l.position.set(parked.x, parked.y, parked.z);
          l.range = on && f.kind === "brazier" ? 10 : 7;
        });
    },
  };
}
