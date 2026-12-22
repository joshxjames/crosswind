// Powers the player earns in play rather than starts with. Each is on
// unless the game says otherwise, so the simulation and its tests have
// every move; the game turns the mist off at the start of a session until
// the saved profile says the witch's draught was drunk (src/trade.ts,
// src/witch.ts).
export const powers = {
  // The blink: Space again in mid-air vanishes in mist and reappears ahead
  // (src/controller.ts).
  mist: true,
  // The developer panel's grant of the mist for this session, whatever the
  // save says (src/devtools.ts).
  granted: false,
};
