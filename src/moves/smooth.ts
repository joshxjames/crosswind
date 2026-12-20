import type { Pose, Quat, Vec } from "../skeleton";

// Smooth playback for clips played by the progress of a climbing move.
// A clip blends straight from key to key, so a limb moves at one speed up
// to a key and at another after it, a jolt at every key that shows tick by
// tick. A clip compiled with `smooth` instead follows a monotone cubic
// through its keys, every part of every joint's rotation and the root:
// smooth through every key, never past one, still at the first and last.
// The keys stay as authored, so the exported clips keep their size.
type Track = { t: number; q: Quat[]; root: Vec };
// Each rotation turned onto the same side as the one before it, so the
// curve through them takes the short way round.
export function alignTracks(tracks: Track[]) {
  for (let i = 1; i < tracks.length; i++)
    tracks[i].q = tracks[i].q.map((q, b) => {
      const p = tracks[i - 1].q[b],
        d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
      return d < 0 ? (q.map((v) => -v) as Quat) : q;
    });
}
// The pose at `phase` between tracks i and i + 1, the root scaled by
// `scale`.
export function smoothSample(
  tracks: Track[],
  i: number,
  phase: number,
  scale: number,
  out: Pose,
) {
  const n = tracks.length,
    ts = tracks.map((k) => k.t),
    at = (pick: (k: Track) => number) =>
      monotone(
        ts,
        (j) => pick(tracks[Math.max(0, Math.min(n - 1, j))]),
        n,
        i,
        phase,
      );
  for (let b = 0; b < tracks[0].q.length; b++) {
    const q = [0, 1, 2, 3].map((c) => at((k) => k.q[b][c])),
      l = Math.hypot(...q) || 1;
    out.q[b] = q.map((v) => v / l) as Quat;
  }
  out.root = [0, 1, 2].map((c) => at((k) => k.root[c]) * scale) as Vec;
}
// A monotone cubic through (ts[j], y(j)) at k, which lies between point i
// and i + 1 (as curve in traversal.ts).
function monotone(
  ts: number[],
  y: (j: number) => number,
  n: number,
  i: number,
  k: number,
) {
  const d = (j: number) => (y(j + 1) - y(j)) / (ts[j + 1] - ts[j] || 1);
  const slope = (j: number) => {
    if (j <= 0 || j >= n - 1) return 0;
    const a = d(j - 1),
      b = d(j);
    if (a * b <= 0) return 0;
    const h0 = ts[j] - ts[j - 1],
      h1 = ts[j + 1] - ts[j],
      wa = 2 * h1 + h0,
      wb = h1 + 2 * h0;
    return (wa + wb) / (wa / a + wb / b);
  };
  const h = ts[i + 1] - ts[i] || 1,
    t = (k - ts[i]) / h,
    t2 = t * t,
    t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * y(i) +
    (t3 - 2 * t2 + t) * h * slope(i) +
    (-2 * t3 + 3 * t2) * y(i + 1) +
    (t3 - t2) * h * slope(i + 1)
  );
}
