// Comet Cove circuit: one closed seaside loop with a dirt shortcut.
// The centreline is a Catmull-Rom spline through hand-placed corners,
// sampled once into evenly spaced points every other system can query.

export const TRACK_WIDTH = 118;
export const SAMPLES = 720;

// Corner posts of the loop, clockwise from the start straight (world units).
const CORNERS = [
  [820, 900], [1180, 880], [1450, 760], [1520, 520], [1380, 330],
  [1120, 300], [940, 430], [760, 380], [620, 210], [380, 190],
  [190, 320], [170, 560], [330, 700], [300, 900], [520, 980],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const axis = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t +
    (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [axis(p0[0], p1[0], p2[0], p3[0]), axis(p0[1], p1[1], p2[1], p3[1])];
}

export function buildTrack() {
  const raw = [];
  const n = CORNERS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CORNERS[(i + n - 1) % n], p1 = CORNERS[i];
    const p2 = CORNERS[(i + 1) % n], p3 = CORNERS[(i + 2) % n];
    for (let s = 0; s < 60; s++) raw.push(catmullRom(p0, p1, p2, p3, s / 60));
  }
  // Resample to SAMPLES points spaced by arc length so progress is uniform.
  const lengths = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lengths[lengths.length - 1];
  const points = [];
  let seg = 1;
  for (let i = 0; i < SAMPLES; i++) {
    const want = (i / SAMPLES) * total;
    while (seg < lengths.length - 1 && lengths[seg] < want) seg++;
    const a = raw[(seg - 1) % raw.length], b = raw[seg % raw.length];
    const span = lengths[seg] - lengths[seg - 1] || 1;
    const t = (want - lengths[seg - 1]) / span;
    points.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const prev = points[(i + SAMPLES - 1) % SAMPLES];
    const next = points[(i + 1) % SAMPLES];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / len; points[i].ty = dy / len;   // tangent
    points[i].nx = -dy / len; points[i].ny = dx / len;  // left normal
    // Curvature: how hard the road bends over the next stretch, 0..1.
    const ahead = points[(i + 26) % SAMPLES];
    points[i].bend = 0; // filled below once tangents exist
    points[i].ahead = ahead;
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = points[i], b = points[(i + 26) % SAMPLES];
    a.bend = Math.min(1, Math.abs(Math.atan2(
      a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty)) / 1.15);
    delete a.ahead;
  }
  // The shortcut: a dirt chord that skips the lighthouse hairpin.
  // It leaves the road near sample 300 and rejoins near sample 392.
  const shortcut = { from: 298, to: 394, halfWidth: 44 };
  shortcut.a = { x: points[shortcut.from].x, y: points[shortcut.from].y };
  shortcut.b = { x: points[shortcut.to].x, y: points[shortcut.to].y };
  // Item-box rows: sample index of each row across the road.
  const itemRows = [70, 205, 335, 470, 600];
  return { points, length: total, shortcut, itemRows, width: TRACK_WIDTH };
}

export function pointAt(track, index, lateral = 0) {
  const i = ((Math.round(index) % SAMPLES) + SAMPLES) % SAMPLES;
  const p = track.points[i];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, tx: p.tx, ty: p.ty, bend: p.bend, index: i };
}

// Nearest centreline sample to (x, y), searching a window around `hint`
// so a kart can never teleport its progress to the far side of the loop.
export function nearestOnTrack(track, x, y, hint) {
  let best = hint, bestD2 = Infinity;
  for (let d = -70; d <= 70; d++) {
    const i = ((hint + d) % SAMPLES + SAMPLES) % SAMPLES;
    const p = track.points[i];
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD2) };
}

// If (x, y) sits on the dirt shortcut, report its mapped progress index.
export function shortcutProgress(track, x, y) {
  const { a, b, from, to, halfWidth } = track.shortcut;
  const abx = b.x - a.x, aby = b.y - a.y;
  const t = ((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby);
  if (t < 0.02 || t > 0.98) return null;
  const px = a.x + abx * t, py = a.y + aby * t;
  const dist = Math.hypot(x - px, y - py);
  if (dist > halfWidth) return null;
  return { index: from + t * (to - from), dist, t };
}

// Deterministic scenery anchors (palms, rocks, lamps) kept off the asphalt.
export function scenery(track, rng) {
  const items = [];
  let guard = 0;
  while (items.length < 90 && guard++ < 4000) {
    const x = 40 + rng() * 1620, y = 40 + rng() * 1080;
    let clear = true;
    for (let i = 0; i < SAMPLES; i += 6) {
      const p = track.points[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 105 ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    const sc = shortcutProgress(track, x, y);
    if (sc) continue;
    const kinds = ['palm', 'palm', 'pine', 'rock', 'lamp', 'bush'];
    items.push({ x, y, kind: kinds[Math.floor(rng() * kinds.length)],
      size: 0.75 + rng() * 0.7, lean: (rng() - 0.5) * 0.5 });
  }
  return items;
}
