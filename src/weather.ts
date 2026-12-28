// The weather stays clear: rain coming and going changed every surface in
// view many times a second and stalled slower machines. The developer tools
// can still hold it at one amount. Rain shortens how far enemies see and how
// far sound carries.
export class Weather {
  // 0 is clear, 1 is full rain.
  rain = 0;
  // Set by the developer tools to hold the rain at one amount.
  force?: number;
  step() {
    this.rain = this.force ?? 0;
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
