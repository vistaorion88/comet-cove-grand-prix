// Comet Cove Grand Prix — boot, input (keyboard, mouse, touch pedals),
// fixed-step loop and the staged scenes used for screenshots / demo play.

import { createRace, stepRace, useItem } from './race.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const demo = params.has('demo');
const scene = params.get('scene');

let race = createRace(Number(params.get('seed')) || 20261222);
let title = !demo && !scene;
let paused = false;
let view = { w: 1280, h: 800, touch: false, portrait: false, title, paused };

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  view.portrait = view.h > view.w;
  view.touch = matchMedia('(pointer: coarse)').matches || view.w < 760;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  canvas.style.width = `${view.w}px`;
  canvas.style.height = `${view.h}px`;
  canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  document.body.classList.toggle('touch', view.touch && !title);
}
window.addEventListener('resize', resize);
resize();

// ---- input -------------------------------------------------------------
const keys = new Set();
const touchInput = { steer: 0, throttle: 0, drift: false };

function currentInput() {
  let steer = touchInput.steer;
  let throttle = touchInput.throttle;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) throttle += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) throttle -= 1;
  return {
    steer: Math.max(-1, Math.min(1, steer)),
    throttle: Math.max(-1, Math.min(1, throttle)),
    drift: touchInput.drift || keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

function startRace() {
  audio.unlock();
  race = createRace((Math.random() * 1e9) | 0);
  title = false;
  paused = false;
  document.body.classList.toggle('touch', view.touch);
}

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  keys.add(event.code);
  audio.unlock();
  if (event.repeat) return;
  if (title && (event.code === 'Enter' || event.code === 'Space')) startRace();
  else if (race.phase === 'finished' && (event.code === 'Enter' || event.code === 'KeyR')) startRace();
  else if (event.code === 'Space' || event.code === 'Enter') useItem(race, race.karts[0]);
  else if (event.code === 'KeyP' || event.code === 'Escape') paused = !paused;
  else if (event.code === 'KeyR') startRace();
  else if (event.code === 'KeyM') audio.toggleMute();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  if (title || race.phase === 'finished') startRace();
  else if (event.pointerType === 'mouse') useItem(race, race.karts[0]);
});

// On-screen pedals: hold to steer / accelerate / brake / drift, tap ITEM.
function bindButton(id, on, off) {
  const el = document.getElementById(id);
  if (!el) return;
  const press = (event) => { event.preventDefault(); audio.unlock(); el.classList.add('held'); on(); };
  const release = (event) => { event.preventDefault(); el.classList.remove('held'); off(); };
  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointerleave', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('contextmenu', (event) => event.preventDefault());
}
bindButton('btn-left', () => { touchInput.steer = -1; },
  () => { if (touchInput.steer < 0) touchInput.steer = 0; });
bindButton('btn-right', () => { touchInput.steer = 1; },
  () => { if (touchInput.steer > 0) touchInput.steer = 0; });
bindButton('btn-gas', () => { touchInput.throttle = 1; },
  () => { if (touchInput.throttle > 0) touchInput.throttle = 0; });
bindButton('btn-brake', () => { touchInput.throttle = -1; },
  () => { if (touchInput.throttle < 0) touchInput.throttle = 0; });
bindButton('btn-drift', () => { touchInput.drift = true; },
  () => { touchInput.drift = false; });
bindButton('btn-item', () => useItem(race, race.karts[0]), () => {});

// ---- staged scenes for screenshots (real simulation, fast-forwarded) --
function stageScene(name) {
  const run = (seconds, input = null) => {
    for (let t = 0; t < seconds; t += 1 / 60) stepRace(race, input, 1 / 60);
  };
  if (name === 'grid') {
    race.countdown = 2.4;
  } else if (name === 'drift') {
    run(16);
    const player = race.karts[0];
    player.item = 'turbo';
    player.drifting = true;
    player.driftCharge = 0.95;
    player.boost = 1.2;
    race.message = 'DRIFT BOOST!';
    race.messageUntil = race.time + 3;
  } else if (name === 'items') {
    run(26);
    const player = race.karts[0];
    player.item = 'shield';
    player.shield = 8;
    race.bananas.push({ x: player.x + 70, y: player.y - 26, owner: 2, age: 2 });
    race.message = 'SHIELD UP!';
    race.messageUntil = race.time + 3;
  } else if (name === 'finish') {
    let guard = 0;
    while (race.phase !== 'finished' && guard++ < 60 * 180) {
      stepRace(race, null, 1 / 60);
    }
  }
  title = false;
}
if (scene) stageScene(scene);

// ---- main loop ----------------------------------------------------------
let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!title && !paused && !scene) {
    accumulator += elapsed;
    const step = 1 / 60;
    while (accumulator >= step) {
      stepRace(race, demo ? null : currentInput(), step);
      accumulator -= step;
      for (const event of race.events) {
        audio.event(event.type, event.kart === 0);
      }
    }
  }
  const player = race.karts[0];
  audio.engine(Math.min(1, Math.abs(player.speed) / 360),
    race.phase === 'racing' && !title && !paused);
  view.title = title;
  view.paused = paused;
  renderer.draw(race, view);
}
requestAnimationFrame(frame);

// Small handle for automated play-tests.
window.__cometCove = {
  get race() { return race; },
  start: startRace,
  // Fast-forward the demo field; used by automated play-tests.
  step(seconds) {
    title = false;
    for (let t = 0; t < seconds; t += 1 / 60) stepRace(race, null, 1 / 60);
    renderer.draw(race, view);
    return race.phase;
  },
};
