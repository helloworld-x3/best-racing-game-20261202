// track.js — the Ridgeline Rush circuit: one closed loop built from a
// Catmull-Rom spline through hand-placed control points. The loop has a
// long start straight, a tight hairpin on the right, a fast S-bend across
// the top and a sweeping left-hander back down to the line, so the shape
// reads at a glance. Everything else (physics, AI, rendering) asks this
// module where the road is: nearest point, tangent, distance to the edge.

export const TRACK_HALF_WIDTH = 74;
export const START_LINE_DISTANCE = 0; // the start/finish line sits at arc distance 0

// Control points, world units, y grows downwards. The loop runs clockwise.
// The first point is the start/finish line, placed mid-way along the long
// bottom straight so the grid faces down a straight and the field can
// launch cleanly before the first corner.
const CONTROL_POINTS = [
  [900, 1240],
  [1480, 1200],
  [1920, 1080],
  [2080, 820],
  [2020, 520],
  [1760, 340],
  [1380, 430],
  [1060, 300],
  [640, 340],
  [360, 560],
  [300, 900],
  [420, 1180],
];

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed spline into a dense centreline with cumulative lengths. */
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative arc length, plus a tangent per sample.
  const cumulative = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cumulative[samples.length];
  const tangents = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
  });
  return { samples, cumulative, tangents, length, halfWidth: TRACK_HALF_WIDTH };
}

function nearestSampleIndex(track, x, y, hint = 0) {
  // Coarse sweep around the hint first, then a full sweep if far away.
  const { samples } = track;
  const count = samples.length;
  let best = hint;
  let bestDist = Infinity;
  const coarse = 24;
  for (let k = 0; k < coarse; k++) {
    const i = Math.floor((k / coarse) * count);
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  // Refine in a window around the coarse best; if still far, scan all.
  const window = 64;
  for (let off = -window; off <= window; off++) {
    const i = (best + off + count) % count;
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  if (bestDist > 220 * 220) {
    for (let i = 0; i < count; i++) {
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) { bestDist = d; best = i; }
    }
  }
  return best;
}

/** Distance along the centreline (0..length) of the point nearest to (x, y). */
export function progressAt(track, x, y, hint = 0) {
  const i = nearestSampleIndex(track, x, y, hint);
  return { distance: track.cumulative[i], index: i };
}

/** Signed lateral offset from the centreline: positive is to the left of travel. */
export function lateralOffset(track, x, y, hint = 0) {
  const i = nearestSampleIndex(track, x, y, hint);
  const [sx, sy] = track.samples[i];
  const [tx, ty] = track.tangents[i];
  const dx = x - sx;
  const dy = y - sy;
  // Left normal is (-ty, tx).
  return dx * -ty + dy * tx;
}

/** Absolute distance from the centreline. */
export function distanceFromCentre(track, x, y, hint = 0) {
  return Math.abs(lateralOffset(track, x, y, hint));
}

/** Centreline point + tangent at a given arc distance (wraps around). */
export function pointAtDistance(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  const { cumulative, samples, tangents } = track;
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] <= d) lo = mid; else hi = mid;
  }
  const span = cumulative[lo + 1] - cumulative[lo] || 1;
  const t = (d - cumulative[lo]) / span;
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    angle: Math.atan2(tangents[lo][1], tangents[lo][0]),
  };
}

/** How sharply the road bends ahead of `distance` (0 = straight, 1 = hairpin). */
export function curvatureAhead(track, distance, lookAhead) {
  const a = pointAtDistance(track, distance);
  const b = pointAtDistance(track, distance + lookAhead);
  let turn = b.angle - a.angle;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return Math.abs(turn) / Math.PI;
}

/** World bounds of the whole circuit, for the overview camera. */
export function trackBounds(track) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of track.samples) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const pad = TRACK_HALF_WIDTH + 60;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

/**
 * A staggered grid slot behind the start line: two columns, rows 46 units
 * apart, so the four cars line up 2-by-2 without overlapping. slot 0 is
 * pole, at the front of the right-hand column.
 */
export function gridSlot(track, slot, total) {
  const row = Math.floor(slot / 2);
  const col = slot % 2; // 0 = right column, 1 = left column
  const behind = 60 + row * 52;
  const spot = pointAtDistance(track, track.length - behind);
  const lateral = col === 0 ? -34 : 34;
  const nx = -Math.sin(spot.angle);
  const ny = Math.cos(spot.angle);
  return { x: spot.x + nx * lateral, y: spot.y + ny * lateral, angle: spot.angle };
}
