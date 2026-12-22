// Race state and simulation: kart physics, drift, items and rival AI.
// Pure logic with a seeded RNG — no DOM — so Node can run a whole race
// headlessly and the browser only draws what this module decides.

import { buildTrack, pointAt, nearestOnTrack, shortcutProgress, SAMPLES } from './track.js';

export const LAPS = 3;
export const ITEMS = ['turbo', 'banana', 'shield'];
export const DRIVERS = [
  { name: 'You', color: '#ff5347', dark: '#b92c22', skill: 1 },
  { name: 'Pip', color: '#18b7a6', dark: '#0c7a6e', skill: 0.965 },
  { name: 'Zara', color: '#8b5cf6', dark: '#5f36b8', skill: 0.985 },
  { name: 'Bruno', color: '#ffb020', dark: '#c47d05', skill: 0.945 },
  { name: 'Yuki', color: '#ff7ab6', dark: '#c94a86', skill: 0.975 },
];

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createRace(seed = 20261222) {
  const track = buildTrack();
  const rng = makeRng(seed);
  const gridSlot = [2, 0, 1, 3, 4]; // player starts mid-grid, third slot
  const karts = DRIVERS.map((driver, i) => {
    const slot = gridSlot[i];
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 44 + row * 62;
    const spot = pointAt(track, -back / track.length * SAMPLES, col === 0 ? -27 : 27);
    return {
      id: i, driver, isPlayer: i === 0,
      x: spot.x, y: spot.y, angle: Math.atan2(spot.ty, spot.tx),
      vx: 0, vy: 0, speed: 0,
      sample: ((Math.round(-back / track.length * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES,
      progress: -back / track.length * SAMPLES, // unwrapped, in samples
      lap: 1, place: slot + 1, finished: false, finishTime: null,
      item: null, shield: 0, boost: 0, spin: 0, offRoad: false, onDirt: false,
      drifting: false, driftCharge: 0, driftDir: 0,
      aiOffset: (rng() - 0.5) * 56, aiWander: rng() * 10,
      aiItemTimer: 0, takesShortcut: i === 2 || i === 4,
      bestLap: null, lapStart: 0, wrongWay: false,
    };
  });
  const boxes = [];
  for (const row of track.itemRows) {
    for (const lateral of [-34, 0, 34]) {
      const p = pointAt(track, row, lateral);
      boxes.push({ x: p.x, y: p.y, row, respawn: 0, spin: rng() * 6.28 });
    }
  }
  return {
    track, rng, karts, boxes, bananas: [], particles: [], skids: [],
    phase: 'countdown', countdown: 3.0, time: 0, message: '', messageUntil: 0,
    events: [], seed,
  };
}

function say(race, text, seconds = 2.2) {
  race.message = text;
  race.messageUntil = race.time + seconds;
}

function grantItem(race, kart) {
  // Comeback weighting: karts further back draw turbos more often.
  const back = (kart.place - 1) / (race.karts.length - 1);
  const roll = race.rng();
  kart.item = roll < 0.3 + back * 0.42 ? 'turbo'
    : roll < 0.72 ? 'banana' : 'shield';
  race.events.push({ type: 'pickup', kart: kart.id, item: kart.item });
}

export function useItem(race, kart) {
  if (!kart.item || kart.spin > 0 || race.phase !== 'racing') return;
  const item = kart.item;
  kart.item = null;
  if (item === 'turbo') {
    kart.boost = Math.max(kart.boost, 1.7);
    race.events.push({ type: 'boost', kart: kart.id });
  } else if (item === 'shield') {
    kart.shield = 9;
    race.events.push({ type: 'shield', kart: kart.id });
  } else {
    race.bananas.push({
      x: kart.x - Math.cos(kart.angle) * 30,
      y: kart.y - Math.sin(kart.angle) * 30,
      owner: kart.id, age: 0,
    });
    race.events.push({ type: 'banana', kart: kart.id });
  }
}

// Steering/throttle decision for one AI kart (also drives demo mode).
export function aiInput(race, kart, dt) {
  const look = 34 + Math.abs(kart.speed) * 0.16;
  let targetIndex = kart.sample + look;
  let lateral = kart.aiOffset + Math.sin(race.time * 0.35 + kart.aiWander) * 16;
  // Two rivals know the dirt shortcut and dive for it when it comes up.
  const sc = race.track.shortcut;
  const toShortcut = ((sc.from - kart.sample) % SAMPLES + SAMPLES) % SAMPLES;
  if (kart.takesShortcut && toShortcut < 90 && kart.progress % SAMPLES < sc.to) {
    const mid = { x: (sc.a.x + sc.b.x) / 2, y: (sc.a.y + sc.b.y) / 2 };
    if (Math.hypot(mid.x - kart.x, mid.y - kart.y) > 60 && toShortcut > 4) {
      return steerToward(kart, mid.x, mid.y, 0.92);
    }
  }
  // Sidestep a banana peel sitting on the racing line.
  for (const peel of race.bananas) {
    const dx = peel.x - kart.x, dy = peel.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 10 && ahead < 95 && Math.abs(side) < 30) {
      lateral += side > 0 ? -42 : 42;
    }
  }
  const target = pointAt(race.track, targetIndex, Math.max(-42, Math.min(42, lateral)));
  const bend = pointAt(race.track, kart.sample + 30).bend;
  const throttle = bend > 0.72 && kart.speed > 235 ? 0.25
    : bend > 0.5 && kart.speed > 285 ? 0.55 : 1;
  const input = steerToward(kart, target.x, target.y, throttle);
  input.drift = bend > 0.62 && kart.speed > 215 && Math.abs(input.steer) > 0.55;
  // Spend items after a human-ish delay.
  if (kart.item) { // aiInput only drives the player kart in demo mode
    kart.aiItemTimer -= dt;
    if (kart.aiItemTimer <= 0) {
      const rivalClose = race.karts.some((other) => other !== kart &&
        Math.hypot(other.x - kart.x, other.y - kart.y) < 150);
      if (kart.item !== 'banana' || rivalClose) {
        useItem(race, kart);
        kart.aiItemTimer = 1.5 + race.rng() * 2.5;
      }
    }
  }
  return input;
}

function steerToward(kart, tx, ty, throttle) {
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = wrapAngle(want - kart.angle);
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.1)),
    throttle: Math.abs(diff) > 1.9 ? -0.6 : throttle,
    drift: false,
  };
}

const MAX_SPEED = 342;

function stepKart(race, kart, input, dt) {
  const track = race.track;
  const near = nearestOnTrack(track, kart.x, kart.y, kart.sample);
  const dirt = shortcutProgress(track, kart.x, kart.y);
  kart.onDirt = !!dirt;
  kart.offRoad = !dirt && near.dist > track.width / 2;
  // Unwrapped progress: accept the nearer of road / shortcut readings.
  let reading = near.index;
  if (dirt) {
    const dRoad = Math.abs(((near.index - kart.sample + SAMPLES * 1.5) % SAMPLES) - SAMPLES / 2);
    const dDirt = Math.abs(((Math.round(dirt.index) - kart.sample + SAMPLES * 1.5) % SAMPLES) - SAMPLES / 2);
    if (dDirt <= dRoad + 12) reading = Math.round(dirt.index);
  }
  let delta = ((reading - kart.sample + SAMPLES * 1.5) % SAMPLES) - SAMPLES / 2;
  if (Math.abs(delta) < 90) kart.progress += delta;
  kart.sample = reading;
  const newLap = Math.max(1, Math.min(LAPS, Math.floor(kart.progress / SAMPLES) + 1));
  if (newLap > kart.lap && !kart.finished) {
    const lapTime = race.time - kart.lapStart;
    if (kart.bestLap === null || lapTime < kart.bestLap) kart.bestLap = lapTime;
    kart.lapStart = race.time;
    if (kart.isPlayer) {
      say(race, newLap === LAPS ? 'FINAL LAP!' : `LAP ${newLap} / ${LAPS}`);
      race.events.push({ type: 'lap', kart: kart.id, lap: newLap });
    }
  }
  kart.lap = newLap;
  if (!kart.finished && kart.progress >= LAPS * SAMPLES) {
    kart.finished = true;
    kart.finishTime = race.time;
    race.events.push({ type: 'finish', kart: kart.id, place: kart.place });
    if (kart.isPlayer) say(race, 'FINISH!', 4);
  }

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  kart.speed = kart.vx * fx + kart.vy * fy;
  const lateralSpeed = -kart.vx * fy + kart.vy * fx;
  const player = race.karts[0];
  // Mild rubber-banding keeps the pack honest without deciding the race.
  const gap = kart.isPlayer ? 0 : (player.progress - kart.progress) / SAMPLES;
  const band = kart.isPlayer ? 1 : Math.max(0.94, Math.min(1.055, 1 + gap * 0.05));
  let topSpeed = MAX_SPEED * kart.driver.skill * band;
  if (kart.offRoad) topSpeed *= 0.46;
  else if (kart.onDirt) topSpeed *= 0.84;
  if (kart.boost > 0) topSpeed *= 1.42;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 9.5 * (kart.id % 2 === 0 ? 1 : -1);
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    kart.drifting = false; kart.driftCharge = 0;
  } else {
    const steer = Math.max(-1, Math.min(1, input.steer || 0));
    const wantsDrift = input.drift && Math.abs(steer) > 0.25 && kart.speed > 150;
    if (wantsDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(steer); }
    if (kart.drifting) {
      if (!input.drift || kart.speed < 110) {
        if (kart.driftCharge > 0.55) {
          kart.boost = Math.max(kart.boost, 0.55 + kart.driftCharge * 0.75);
          race.events.push({ type: 'driftBoost', kart: kart.id });
        }
        kart.drifting = false; kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
      }
    }
    const turnRate = (kart.drifting ? 3.15 : 2.35) *
      Math.min(1, Math.abs(kart.speed) / 120) * (kart.speed < 0 ? -1 : 1);
    kart.angle += steer * turnRate * dt;
    const throttle = Math.max(-1, Math.min(1, input.throttle || 0));
    const accel = throttle > 0 ? 265 : throttle < 0 ? (kart.speed > 12 ? -330 : -150) : 0;
    kart.vx += fx * accel * dt;
    kart.vy += fy * accel * dt;
    if (kart.boost > 0) {
      kart.boost -= dt;
      kart.vx += fx * 430 * dt; kart.vy += fy * 430 * dt;
      spawnParticle(race, kart.x - fx * 20, kart.y - fy * 20, 'flame');
    }
    // Grip: bleed sideways velocity; drifting keeps the slide alive.
    const grip = kart.drifting ? 1.15 : 7.5;
    const bleed = Math.min(1, grip * dt);
    kart.vx -= -fy * lateralSpeed * bleed;
    kart.vy -= fx * lateralSpeed * bleed;
    // Rolling drag toward the surface's top speed.
    const drag = kart.offRoad ? 1.7 : kart.onDirt ? 0.55 : 0.22;
    const keep = Math.exp(-drag * dt);
    kart.vx *= keep;
    kart.vy *= keep;
    const sp = Math.hypot(kart.vx, kart.vy);
    const cap = throttle < 0 && kart.speed < 0 ? 105 : topSpeed;
    if (sp > cap && kart.boost <= 0) {
      const ease = Math.max(cap, sp - 260 * dt) / sp;
      kart.vx *= ease; kart.vy *= ease;
    }
    if (kart.drifting) {
      race.skids.push({ x: kart.x, y: kart.y, angle: kart.angle, age: 0 });
      if (race.skids.length > 420) race.skids.splice(0, race.skids.length - 420);
      spawnParticle(race, kart.x, kart.y, 'smoke');
    }
  }
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.x = Math.max(24, Math.min(1676, kart.x));
  kart.y = Math.max(24, Math.min(1136, kart.y));
  if (kart.shield > 0) kart.shield -= dt;
  const tangent = track.points[kart.sample];
  kart.wrongWay = kart.speed > 70 &&
    (fx * tangent.tx + fy * tangent.ty) < -0.35 && !kart.onDirt;
}

function spawnParticle(race, x, y, kind) {
  if (race.particles.length > 260) return;
  race.particles.push({
    x, y, kind, age: 0, life: kind === 'flame' ? 0.32 : 0.7,
    vx: (race.rng() - 0.5) * 46, vy: (race.rng() - 0.5) * 46,
    size: 4 + race.rng() * 7,
  });
}

function collideKarts(race) {
  const karts = race.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 34 * 34 || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (34 - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const bump = 26;
      a.vx -= nx * bump; a.vy -= ny * bump;
      b.vx += nx * bump; b.vy += ny * bump;
    }
  }
}

function stepItems(race, dt) {
  for (const box of race.boxes) {
    box.spin += dt * 2.4;
    if (box.respawn > 0) { box.respawn -= dt; continue; }
    for (const kart of race.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 30) {
        box.respawn = 6;
        grantItem(race, kart);
        break;
      }
    }
  }
  for (const peel of race.bananas) peel.age += dt;
  race.bananas = race.bananas.filter((peel) => {
    if (peel.age > 26) return false;
    for (const kart of race.karts) {
      if (peel.age < 0.7 && kart.id === peel.owner) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 24) {
        if (kart.shield > 0) {
          kart.shield = 0;
          race.events.push({ type: 'shieldBlock', kart: kart.id });
          if (kart.isPlayer) say(race, 'SHIELD BLOCKED IT!');
        } else if (kart.spin <= 0) {
          kart.spin = 1.15; // exactly one spin, then control returns
          kart.boost = 0;
          race.events.push({ type: 'spin', kart: kart.id });
          if (kart.isPlayer) say(race, 'BANANA! YOU SPUN OUT');
        }
        return false;
      }
    }
    return true;
  });
}

export function standings(race) {
  return [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

// Advance the race. `playerInput` is {steer, throttle, drift} or null
// to let the AI drive the player kart too (demo / headless tests).
export function stepRace(race, playerInput, dt) {
  race.events.length = 0;
  if (race.phase === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 0) {
      race.events.push({ type: after === 0 ? 'go' : 'count', n: after });
    }
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.time = 0;
      for (const kart of race.karts) kart.lapStart = 0;
      say(race, 'GO!', 1.1);
    }
    return race;
  }
  if (race.phase !== 'racing') return race;
  race.time += dt;
  for (const kart of race.karts) {
    let input;
    if (kart.finished) input = aiInput(race, kart, dt);
    else if (kart.isPlayer && playerInput) input = playerInput;
    else input = aiInput(race, kart, dt);
    stepKart(race, kart, input, dt);
  }
  collideKarts(race);
  stepItems(race, dt);
  const order = standings(race);
  order.forEach((kart, i) => { kart.place = i + 1; });
  for (const p of race.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  race.particles = race.particles.filter((p) => p.age < p.life);
  for (const s of race.skids) s.age += dt;
  race.skids = race.skids.filter((s) => s.age < 7);
  const player = race.karts[0];
  if (player.finished) race.phase = 'finished';
  return race;
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
