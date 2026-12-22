// Time of day and what the sky looks like at each hour. Pure arithmetic:
// the renderer and the stealth rules both read from it.
export type Rgb = [number, number, number];
export const dayMinutes = 10,
  startHour = 9;
// The clock advances in simulation ticks, so it pauses with the game.
export class DayCycle {
  hour: number;
  // Any hour wraps into 0 to 24. Anything that is not a number is the start.
  constructor(hour = startHour) {
    this.hour = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : startHour;
  }
  step() {
    this.hour = (this.hour + 24 / (dayMinutes * 3600)) % 24;
    return this.hour;
  }
}
export const clock = (hour: number) => {
  const minutes = Math.floor((((hour % 24) + 24) % 24) * 60);
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
};
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const night = { zenith: [0.03, 0.05, 0.13], horizon: [0.09, 0.14, 0.26] },
  low = { zenith: [0.2, 0.33, 0.56], horizon: [1, 0.6, 0.36] },
  day = { zenith: [0.3, 0.56, 0.9], horizon: [0.81, 0.89, 0.94] },
  storm: Rgb = [0.5, 0.57, 0.64];
export type Sky = {
  hour: number;
  // Unit vector towards the sun, and towards whichever body lights the scene.
  sun: Rgb;
  light: Rgb;
  // 1 in full daylight, 0 at night, and its opposite.
  daylight: number;
  night: number;
  zenith: Rgb;
  horizon: Rgb;
  // Colour and strength of the directional light and of the ambient fill.
  lightColour: Rgb;
  lightStrength: number;
  ambient: number;
  ambientColour: Rgb;
  // Multiplier on how far enemies can see.
  sight: number;
};
export function sky(hour: number, rain = 0): Sky {
  // The sun rises at 6, peaks at 12 and sets at 18, tilted to the south.
  const turn = ((hour - 6) / 12) * Math.PI;
  const up = Math.sin(turn);
  const sun: Rgb = unit([Math.cos(turn), up * 0.9, -0.35]);
  // Twilight runs for about an hour either side of sunrise and sunset.
  const daylight = smooth((up + 0.25) / 0.5),
    glow = 1 - smooth(Math.abs(up) / 0.45);
  // Above the horizon the sky runs from the dawn colours to noon.
  const base = {
    zenith: mix(low.zenith as Rgb, day.zenith as Rgb, smooth(up / 0.5)),
    horizon: mix(low.horizon as Rgb, day.horizon as Rgb, smooth(up / 0.45)),
  };
  let zenith = mix(night.zenith as Rgb, base.zenith, daylight),
    horizon = mix(night.horizon as Rgb, base.horizon, daylight);
  // Rain greys the sky. A wet night stays dark.
  const grey = mix(night.horizon as Rgb, storm, daylight);
  zenith = mix(zenith, mix(grey, [0, 0, 0], 0.25), rain * 0.85);
  horizon = mix(horizon, grey, rain * 0.85);
  // After dark the moon stands opposite the sun.
  const moonlit = daylight < 0.5;
  const light: Rgb = moonlit
    ? unit([-sun[0], Math.abs(sun[1]) + 0.35, -sun[2]])
    : sun;
  const warm: Rgb = [1, 0.72, 0.5],
    white: Rgb = [1, 0.97, 0.9],
    moon: Rgb = [0.55, 0.66, 0.95];
  const lightColour = moonlit ? moon : mix(white, warm, glow);
  // The light fades through zero as it hands over from sun to moon.
  const hand = Math.abs(daylight - 0.5) * 2;
  const lightStrength = (moonlit ? 0.5 : 2.1) * smooth(hand) * (1 - 0.6 * rain);
  return {
    hour,
    sun,
    light,
    daylight,
    night: 1 - daylight,
    zenith,
    horizon,
    lightColour,
    lightStrength,
    ambient: 0.3 + 0.4 * daylight - 0.1 * rain * daylight,
    ambientColour: mix([0.5, 0.6, 0.95], [1, 1, 1], daylight),
    sight: 0.6 + 0.4 * daylight,
  };
}
function unit(v: Rgb): Rgb {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
export const lin = (c: Rgb, k = 1): Rgb => [
  c[0] ** 2.2 * k,
  c[1] ** 2.2 * k,
  c[2] ** 2.2 * k,
];
// What the renderer draws from the hour and the weather beyond the values
// above: sky and fog colours in linear light, cloud tones and fog density.
export function skyLook(s: Sky, rain: number) {
  const height = s.sun[1];
  // 1 with the sun on the horizon, 0 once it is well up.
  const low = 1 - smooth(Math.abs(height) / 0.42);
  // The sun reddens as it sinks.
  const sunTint = mix([1, 0.93, 0.8], [1, 0.5, 0.2], low);
  const above = smooth((height + 0.06) / 0.16);
  const clear = 1 - 0.85 * rain;
  // A golden haze on the horizon, faint at noon so the distance stays
  // a cool blue-white, stronger as the sun sinks. Overcast skies stay grey.
  const horizon = mix(
    s.horizon,
    [0.95, 0.84, 0.68],
    (0.1 + 0.37 * low) * s.daylight * (1 - rain),
  );
  return {
    horizon,
    zenith: s.zenith,
    // Linear, high dynamic range: the disc runs well past white for bloom.
    sun: lin(sunTint, 3.2 * above * clear),
    // Inscattering towards the sun, on the sky's horizon and in the fog.
    glow: lin(sunTint, (0.12 + 0.75 * low) * above * clear),
    cloudLit: mix(
      lin([0.12, 0.14, 0.2]),
      lin(
        mix(
          mix([1, 1, 1], sunTint, 0.55 + 0.4 * low),
          [0.62, 0.64, 0.68],
          rain,
        ),
      ),
      s.daylight,
    ),
    cloudShade: mix(
      lin([0.04, 0.05, 0.08]),
      lin(mix(mix(s.zenith, [0.55, 0.55, 0.6], 0.6), [0.33, 0.35, 0.39], rain)),
      s.daylight,
    ),
    // Fog thickens in rain and a little at dawn and dusk.
    density: 0.0038 + 0.002 * low * s.daylight + 0.011 * rain,
  };
}
export const skyLabel = (s: Sky) =>
  s.night > 0.6
    ? "Night: enemies see less far"
    : s.night > 0.2
      ? (s.hour % 24) % 24 < 12
        ? "Dawn"
        : "Dusk"
      : "";
