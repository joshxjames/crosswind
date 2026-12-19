// Makes procedural surfaces off the main thread (see src/surfaces.ts).
import { recipes, type SurfaceKind } from "./surfaceRecipes";
import type { Surface } from "./textures";

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<SurfaceKind[]>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};
scope.onmessage = (e) => {
  for (const kind of e.data) {
    const { make, size } = recipes[kind],
      surface: Surface = make(size);
    const images = [surface.colour, surface.normal, surface.surface];
    if (surface.glow) images.push(surface.glow);
    const transfer: Transferable[] = images.map((p) => p.data.buffer);
    if (surface.plaster) transfer.push(surface.plaster.buffer);
    scope.postMessage({ kind, surface }, [...new Set(transfer)]);
  }
};
