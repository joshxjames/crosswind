// Weather on a fixed cycle, counted in simulation ticks so that it pauses
// with the game and repeats exactly. Rain shortens how far enemies see and
// how far sound carries.
export const clearSeconds = 70,
  rainSeconds = 50,
  fadeSeconds = 6;
export class Weather {
  clock = 0;
  // 0 is clear, 1 is full rain.
  rain = 0;
  // Set by the developer tools to hold the rain at one amount.
  force?: number;
  step() {
    this.clock++;
    const t = ((this.clock / 60) % (clearSeconds + rainSeconds)) - clearSeconds;
    this.rain =
      this.force ??
      (t < 0
        ? 0
        : Math.min(1, t / fadeSeconds, (rainSeconds - t) / fadeSeconds));
    return this.conditions;
  }
  get conditions() {
    return {
      sight: 1 - 0.3 * this.rain,
      hearing: 1 - 0.45 * this.rain,
      rain: this.rain,
    };
  }
  get label() {
    return this.rain > 0.5
      ? "Rain: you are harder to see and hear"
      : this.rain > 0
        ? "Rain moving through"
        : "";
  }
}
