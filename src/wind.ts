// One wind for everything that moves in it: grass, crops, flowers and trees
// (src/natureVisuals.ts), the sheen that gusts drag over the hills, and the
// birds on their branches (src/birds.ts).
//
// Gusts are patches of stronger air carried over the land at the speed of
// the wind, so a field moves in waves that can be watched coming, instead of
// every blade keeping time with itself. The shaders and the game work the
// same sum: `gustGlsl` and `gustAt` are twins, and change together.

const fract = (v: number) => v - Math.floor(v);
// The shaders' lattice hash and value noise (glslNoise in natureVisuals.ts).
export function shaderHash(x: number, y: number) {
  let a = fract(x * 0.1031),
    b = fract(y * 0.1031),
    c = fract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}
export function shaderNoise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = x - i,
    fy = y - j,
    u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    a = shaderHash(i, j),
    b = shaderHash(i + 1, j),
    c = shaderHash(i, j + 1),
    d = shaderHash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function shaderFbm(x: number, y: number) {
  let sum = 0,
    amp = 0.5;
  for (let o = 0; o < 4; o++) {
    sum += amp * shaderNoise(x, y);
    // mat2(1.6,1.2,-1.2,1.6)*p, by columns as the shader has it.
    const nx = 1.6 * x - 1.2 * y + 5.3,
      ny = 1.2 * x + 1.6 * y - 2.7;
    x = nx;
    y = ny;
    amp *= 0.5;
  }
  return sum / 0.9375;
}

export const wind = {
  // Which way it blows, as a unit vector, and how hard: 1 is a fresh
  // breeze that keeps the grass moving, 2 a wet gale.
  x: 0.8,
  z: 0.6,
  strength: 1,
  // How far its gusts have been carried, in metres.
  awayX: 0,
  awayZ: 0,
  time: 0,
};
// Metres a second that gusts travel in a breeze.
const carry = 6.5;
// Moves the air on. It veers a little over minutes and freshens with rain.
export function blow(seconds: number, rain: number) {
  const w = wind;
  w.time += seconds;
  const t = w.time,
    bearing =
      0.6435 + 0.34 * Math.sin(t * 0.021) + 0.16 * Math.sin(t * 0.057 + 2),
    lull = 0.86 + 0.2 * Math.sin(t * 0.083) + 0.1 * Math.sin(t * 0.19 + 1),
    aim = lull * (1 + 0.85 * rain);
  w.x = Math.cos(bearing);
  w.z = Math.sin(bearing);
  w.strength += (aim - w.strength) * Math.min(1, seconds * 0.5);
  const run = carry * (0.6 + 0.4 * w.strength) * seconds;
  w.awayX += w.x * run;
  w.awayZ += w.z * run;
  // Kept small, where the shaders' numbers are still fine; the gusts jump
  // once in ten hours.
  if (Math.abs(w.awayX) + Math.abs(w.awayZ) > 2e5) w.awayX = w.awayZ = 0;
}
// How gusty it is at a place just now: about 0.1 in a lull to 1.2 in the
// thick of a gust.
export function gustAt(x: number, z: number) {
  const u = x - wind.awayX,
    v = z - wind.awayZ,
    a = shaderNoise(u * 0.031, v * 0.031),
    b = shaderNoise(u * 0.12 + 17, v * 0.12 + 17);
  return a * a * 1.15 + b * 0.32 * (0.35 + a);
}
// natureWind is (awayX, awayZ, strength, time).
export const gustGlsl = `
float natGust(vec2 xz){
 vec2 q=xz-natureWind.xy;
 float a=natNoise(q*.031),b=natNoise(q*.12+17.);
 return a*a*1.15+b*.32*(.35+a);
}`;
// How far a tree's leaves lean out of true, in metres for each unit of the
// model's bend, for whatever sits among them. The tree shader's twin.
export function treeSway(x: number, z: number) {
  const g = gustAt(x, z),
    ph = x * 0.37 + z * 0.23,
    t = wind.time,
    lean =
      wind.strength *
      (0.25 +
        0.85 * g +
        (Math.sin(t * 1.25 + ph) * 0.34 + Math.sin(t * 2.3 + ph * 1.7) * 0.14) *
          (0.35 + g));
  return { x: wind.x * lean, z: wind.z * lean };
}
