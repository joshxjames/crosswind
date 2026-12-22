// How Crosswind regards the player: renown for honourable deeds, infamy for
// dishonourable ones. Both run from 0 to `cap` and are earned by finishing
// the city's challenges (src/challenges.ts). They are kept apart rather than
// netted out: a thief who also rescues the bullied is known for both.
//
// Consequences, all pure numbers here so they can be tested:
// - prices: infamy raises what shops ask, renown lowers it;
// - the watch: infamy makes watchmen quicker to take offence at a drawn
//   blade and, past `known`, they recognise the player on sight;
// - townsfolk: past `trusted` renown they whisper warnings of guards nearby,
//   and every challenge pays a little more silver.
export type Standing = { renown: number; infamy: number };
export const cap = 100,
  known = 40,
  trusted = 30;
const clamp = (n: number) => Math.max(0, Math.min(cap, Math.round(n)));
export function adjust(s: Standing, renown = 0, infamy = 0) {
  s.renown = clamp(s.renown + renown);
  s.infamy = clamp(s.infamy + infamy);
  return s;
}
// What a shop charges against its list price: from 0.8 for the most renowned
// to 1.5 for the most infamous.
export function priceFactor(s: Standing) {
  const f = 1 + (0.5 * s.infamy) / cap - (0.2 * s.renown) / cap;
  return Math.max(0.8, Math.min(1.5, f));
}
export const price = (s: Standing, list: number) =>
  Math.max(1, Math.round(list * priceFactor(s)));
// A challenge's silver after standing: the renowned are tipped up to a fifth
// more by grateful townsfolk.
export const payout = (s: Standing, silver: number) =>
  Math.round(silver * (1 + (0.2 * s.renown) / cap));
// How much faster than normal a watchman grows uneasy at a drawn weapon, and
// how much slower it calms: 1 at no infamy, 2 at the most.
export const wariness = (s: Standing) => 1 + s.infamy / cap;
// Unease a watchman who can see the player gains each tick for knowing the
// face, with no weapon drawn: none until `known`, then enough that at the
// most infamous it turns on the player after watching for about ten seconds.
export const recognition = (s: Standing) =>
  s.infamy < known ? 0 : (0.0034 * (s.infamy - known)) / (cap - known);
// Whether townsfolk tell the player of guards close by.
export const warned = (s: Standing) => s.renown >= trusted;
export function title(s: Standing) {
  const r = s.renown,
    i = s.infamy;
  if (r < 10 && i < 10) return "Stranger";
  if (r >= 60 && i < 20) return "Hero of Crosswind";
  if (i >= 60 && r < 20) return "Most wanted";
  if (r >= 30 && i >= 30) return "Rogue with a heart";
  if (r >= i) return r >= 30 ? "Friend of the folk" : "Known kindly";
  return i >= 30 ? "Wanted" : "Whispered about";
}
export const line = (s: Standing) =>
  title(s) + "   Renown " + s.renown + "   Infamy " + s.infamy;
