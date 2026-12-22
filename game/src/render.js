// Canvas rendering for Comet Cove Grand Prix: sunset cove, kerbed asphalt,
// hand-drawn karts, item boxes, HUD, minimap and the results podium.
// Everything is vector shapes drawn each frame — no image assets.

import { pointAt, scenery, SAMPLES } from './track.js';
import { LAPS, formatTime, makeRng, standings } from './race.js';

const ITEM_STYLE = {
  turbo: { label: 'TURBO', icon: '»', color: '#ff8a3d' },
  banana: { label: 'PEEL', icon: '◠', color: '#ffd93d' },
  shield: { label: 'SHIELD', icon: '◎', color: '#4dc9ff' },
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let decor = null;
  return {
    draw(race, view) {
      const { w, h } = view;
      if (!decor) decor = scenery(race.track, makeRng(777));
      const player = race.karts[0];
      const zoom = Math.max(0.42, Math.min(w / 1180, h / 780)) *
        (view.portrait ? 1.35 : 1);
      const camX = clamp(player.x + Math.cos(player.angle) * 70, w / zoom / 2 - 120, 1700 - w / zoom / 2 + 120);
      const camY = clamp(player.y + Math.sin(player.angle) * 70, h / zoom / 2 - 120, 1160 - h / zoom / 2 + 120);
      ctx.save();
      ctx.fillStyle = '#0e7d8c';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);
      drawCove(ctx, race);
      drawShortcut(ctx, race);
      drawRoad(ctx, race);
      drawSkids(ctx, race);
      for (const item of decor) drawScenery(ctx, item);
      drawLighthouse(ctx);
      drawItemBoxes(ctx, race);
      drawBananas(ctx, race);
      drawParticles(ctx, race, 'smoke');
      const sorted = [...race.karts].sort((a, b) => a.y - b.y);
      for (const kart of sorted) drawKart(ctx, race, kart);
      drawParticles(ctx, race, 'flame');
      ctx.restore();
      drawHud(ctx, race, view);
      if (race.phase === 'countdown' && !view.title) drawCountdown(ctx, race, view);
      if (view.title) drawTitle(ctx, race, view);
      if (race.phase === 'finished') drawResults(ctx, race, view);
      if (view.paused) banner(ctx, view, 'PAUSED', 'P to resume · R to restart');
    },
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function drawCove(ctx, race) {
  // Sand island the circuit sits on, with a foam edge in teal water.
  ctx.fillStyle = '#0a6a7d';
  ctx.fillRect(-400, -400, 2500, 1960);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const y = -260 + i * 62;
    ctx.beginPath();
    for (let x = -380; x < 2080; x += 90) {
      ctx.moveTo(x + (i % 3) * 26, y);
      ctx.quadraticCurveTo(x + 24, y - 7, x + 48, y);
    }
    ctx.stroke();
  }
  blob(ctx, 850, 580, 880, 560, '#f2d492');
  blob(ctx, 850, 580, 828, 512, '#8fd07a');
  blob(ctx, 850, 580, 770, 462, '#79bd66');
  // Mown stripes on the infield grass.
  ctx.save();
  blobPath(ctx, 850, 580, 770, 462);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let x = -100; x < 1800; x += 150) ctx.fillRect(x, 0, 75, 1160);
  ctx.restore();
}

function blobPath(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const wobble = 1 + Math.sin(a * 3 + 1.2) * 0.045 + Math.cos(a * 5) * 0.03;
    const x = cx + Math.cos(a) * rx * wobble;
    const y = cy + Math.sin(a) * ry * wobble;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function blob(ctx, cx, cy, rx, ry, color) {
  blobPath(ctx, cx, cy, rx, ry);
  ctx.fillStyle = color;
  ctx.fill();
}

function roadPath(ctx, race, offset = 0) {
  const pts = race.track.points;
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 3) {
    const p = pts[i % SAMPLES];
    const x = p.x + p.nx * offset, y = p.y + p.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawRoad(ctx, race) {
  const width = race.track.width;
  ctx.lineJoin = 'round';
  // Kerbs: alternating coral and cream dashes under the asphalt edge.
  for (const side of [-1, 1]) {
    for (let i = 0; i < SAMPLES; i += 6) {
      const a = pointAt(race.track, i, side * (width / 2 + 3));
      const b = pointAt(race.track, i + 6, side * (width / 2 + 3));
      ctx.strokeStyle = (i / 6) % 2 === 0 ? '#ff5347' : '#fff3e0';
      ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  roadPath(ctx, race);
  ctx.strokeStyle = '#3d4457';
  ctx.lineWidth = width;
  ctx.stroke();
  roadPath(ctx, race);
  ctx.strokeStyle = '#454e63';
  ctx.lineWidth = width - 16;
  ctx.stroke();
  // Edge lines and centre dashes.
  for (const side of [-1, 1]) {
    roadPath(ctx, race, side * (width / 2 - 7));
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,217,61,0.75)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  roadPath(ctx, race);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx, race);
  drawDirectionArrows(ctx, race);
}

function drawStartLine(ctx, race) {
  const p = pointAt(race.track, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  const half = race.track.width / 2;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#17202e' : '#ffffff';
      ctx.fillRect(-9 + row * 9, -half + col * (half * 2 / 8), 9, half * 2 / 8);
    }
  }
  // Start gantry posts.
  ctx.fillStyle = '#17202e';
  ctx.fillRect(-6, -half - 26, 12, 20);
  ctx.fillRect(-6, half + 6, 12, 20);
  ctx.restore();
}

function drawDirectionArrows(ctx, race) {
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (const index of [120, 265, 430, 565, 680]) {
    const p = pointAt(race.track, index);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-12, -15); ctx.lineTo(-4, 0); ctx.lineTo(-12, 15);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawShortcut(ctx, race) {
  const { a, b } = race.track.shortcut;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c99a5b';
  ctx.lineWidth = 92;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = '#dcb276';
  ctx.lineWidth = 74;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  // Tyre tracks and a hand-painted sign so the cut reads at a glance.
  ctx.strokeStyle = 'rgba(120,82,40,0.55)';
  ctx.lineWidth = 7;
  for (const off of [-17, 17]) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len * off, ny = dx / len * off;
    ctx.beginPath();
    ctx.moveTo(a.x + nx, a.y + ny); ctx.lineTo(b.x + nx, b.y + ny);
    ctx.stroke();
  }
  const signX = a.x - 66, signY = a.y + 52;
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(signX - 3, signY, 6, 34);
  ctx.fillStyle = '#a86a32';
  roundRect(ctx, signX - 44, signY - 26, 88, 28, 5); ctx.fill();
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SHORTCUT →', signX, signY - 11);
}

function drawSkids(ctx, race) {
  ctx.strokeStyle = 'rgba(20,24,34,0.4)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const s of race.skids) {
    if (s.age > 5) continue;
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * 7, s.y - Math.sin(s.angle) * 7);
    ctx.lineTo(s.x + Math.cos(s.angle) * 7, s.y + Math.sin(s.angle) * 7);
    ctx.stroke();
  }
}

function drawScenery(ctx, item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.scale(item.size, item.size);
  ctx.fillStyle = 'rgba(30,60,40,0.22)';
  ctx.beginPath(); ctx.ellipse(5, 7, 17, 7, 0, 0, 6.29); ctx.fill();
  if (item.kind === 'palm') {
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(item.lean * 22, -12, item.lean * 34, -26); ctx.stroke();
    ctx.strokeStyle = '#2e9e5b'; ctx.lineWidth = 4.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + item.lean;
      ctx.beginPath();
      ctx.moveTo(item.lean * 34, -26);
      ctx.quadraticCurveTo(
        item.lean * 34 + Math.cos(a) * 17, -26 + Math.sin(a) * 9 - 7,
        item.lean * 34 + Math.cos(a) * 29, -26 + Math.sin(a) * 15 + 5);
      ctx.stroke();
    }
  } else if (item.kind === 'pine') {
    ctx.fillStyle = '#1f7a4d';
    for (const [y, r] of [[2, 19], [-13, 14], [-26, 9]]) {
      ctx.beginPath(); ctx.arc(0, y, r, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = '#2e9e5b';
    ctx.beginPath(); ctx.arc(-4, -18, 8, 0, 6.29); ctx.fill();
  } else if (item.kind === 'rock') {
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath();
    ctx.moveTo(-15, 7); ctx.lineTo(-8, -9); ctx.lineTo(5, -13);
    ctx.lineTo(16, 2); ctx.lineTo(11, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c3ccd6';
    ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(5, -13); ctx.lineTo(8, -2); ctx.lineTo(-3, 1); ctx.closePath(); ctx.fill();
  } else if (item.kind === 'lamp') {
    ctx.strokeStyle = '#33404f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -20); ctx.stroke();
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath(); ctx.arc(0, -24, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,61,0.25)';
    ctx.beginPath(); ctx.arc(0, -24, 13, 0, 6.29); ctx.fill();
  } else {
    ctx.fillStyle = '#3aa655';
    for (const [x, y, r] of [[-9, 2, 10], [8, 3, 11], [0, -6, 12]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = '#ff7ab6';
    for (const [x, y] of [[-7, -4], [5, -10], [10, 2]]) {
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.29); ctx.fill();
    }
  }
  ctx.restore();
}

function drawLighthouse(ctx) {
  ctx.save();
  ctx.translate(855, 585);
  ctx.fillStyle = 'rgba(30,60,40,0.22)';
  ctx.beginPath(); ctx.ellipse(10, 34, 34, 11, 0, 0, 6.29); ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ff5347' : '#fff3e0';
    const wTop = 17 - i * 1.6, wBot = 19 - i * 1.6;
    ctx.beginPath();
    ctx.moveTo(-wBot, 32 - i * 21); ctx.lineTo(wBot, 32 - i * 21);
    ctx.lineTo(wTop, 11 - i * 21); ctx.lineTo(-wTop, 11 - i * 21);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#17202e';
  ctx.fillRect(-13, -62, 26, 12);
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath(); ctx.arc(0, -56, 6, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,217,61,0.2)';
  ctx.beginPath();
  ctx.moveTo(0, -56); ctx.lineTo(150, -86); ctx.lineTo(150, -30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17202e';
  ctx.beginPath(); ctx.moveTo(-16, -62); ctx.lineTo(0, -78); ctx.lineTo(16, -62); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawItemBoxes(ctx, race) {
  for (const box of race.boxes) {
    if (box.respawn > 0) continue;
    const bob = Math.sin(box.spin * 1.6) * 3;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 15 - bob, 15, 5, 0, 0, 6.29); ctx.fill();
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    glow.addColorStop(0, 'rgba(255,217,61,0.55)');
    glow.addColorStop(1, 'rgba(255,217,61,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, 6.29); ctx.fill();
    ctx.rotate(Math.sin(box.spin) * 0.22);
    const grad = ctx.createLinearGradient(-14, -14, 14, 14);
    grad.addColorStop(0, '#ffe873'); grad.addColorStop(1, '#ff9d2e');
    ctx.fillStyle = grad;
    roundRect(ctx, -14, -14, 28, 28, 6); ctx.fill();
    ctx.strokeStyle = '#fff3e0'; ctx.lineWidth = 2.5;
    roundRect(ctx, -14, -14, 28, 28, 6); ctx.stroke();
    ctx.fillStyle = '#7a3b00';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
}

function drawBananas(ctx, race) {
  for (const peel of race.bananas) {
    ctx.save();
    ctx.translate(peel.x, peel.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(1, 4, 12, 4, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const a of [-0.9, -0.3, 0.3, 0.9]) {
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(Math.sin(a) * 9, -6, Math.sin(a) * 14, 3 - Math.abs(a) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = '#c47d05';
    ctx.beginPath(); ctx.arc(0, 1, 3.4, 0, 6.29); ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, race, kind) {
  for (const p of race.particles) {
    if (p.kind !== kind) continue;
    const t = 1 - p.age / p.life;
    ctx.fillStyle = kind === 'flame'
      ? `rgba(255,${Math.round(120 + 110 * t)},40,${0.75 * t})`
      : `rgba(240,240,240,${0.4 * t})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (kind === 'smoke' ? 1.7 - t * 0.7 : t), 0, 6.29);
    ctx.fill();
  }
}

function drawKart(ctx, race, kart) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 7, 21, 11, 0, 0, 6.29); ctx.fill();
  ctx.rotate(kart.angle);
  const { color, dark } = kart.driver;
  // Wheels.
  ctx.fillStyle = '#141a24';
  for (const [x, y] of [[12, -13], [12, 13], [-13, -14], [-13, 14]]) {
    roundRect(ctx, x - 6, y - 4.5, 12, 9, 3); ctx.fill();
  }
  ctx.fillStyle = '#e8edf2';
  for (const [x, y] of [[12, -13], [12, 13], [-13, -14], [-13, 14]]) {
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.29); ctx.fill();
  }
  // Body, nose and side pods.
  ctx.fillStyle = color;
  roundRect(ctx, -19, -12, 38, 24, 9); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15, -8); ctx.lineTo(27, 0); ctx.lineTo(15, 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark;
  roundRect(ctx, -19, -12, 12, 24, 6); ctx.fill();
  // Rear wing.
  ctx.fillStyle = '#17202e';
  roundRect(ctx, -24, -15, 6, 30, 2); ctx.fill();
  ctx.fillStyle = '#fff3e0';
  ctx.font = '900 9px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.translate(-21, 0); ctx.rotate(-Math.PI / 2);
  ctx.fillText(String(kart.id + 1), 0, 0); ctx.restore();
  // Cockpit and driver helmet.
  ctx.fillStyle = '#22304a';
  roundRect(ctx, -8, -8, 17, 16, 6); ctx.fill();
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath(); ctx.arc(-1, 0, 6.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(-1, 0, 6.5, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
  ctx.fillStyle = '#17202e';
  roundRect(ctx, 1.5, -4.5, 4.5, 9, 2); ctx.fill();
  // Racing stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(8, -2.2, 15, 4.4);
  ctx.restore();
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(77,201,255,0.9)';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(77,201,255,0.16)';
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 30, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  if (kart.spin > 0) {
    ctx.fillStyle = '#ffd93d';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = race.time * 7 + i * 2.1;
      ctx.fillText('★', kart.x + Math.cos(a) * 18, kart.y - 20 + Math.sin(a) * 5);
    }
  }
  // Name plate so every rival reads at a glance.
  ctx.font = 'bold 12px system-ui, sans-serif';
  const label = kart.isPlayer ? 'YOU' : kart.driver.name.toUpperCase();
  const wText = ctx.measureText(label).width + 12;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,83,71,0.92)' : 'rgba(18,26,38,0.72)';
  roundRect(ctx, kart.x - wText / 2, kart.y - 42, wText, 17, 8); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, kart.x, kart.y - 33);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(13,22,36,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

function drawHud(ctx, race, view) {
  const { w, h } = view;
  const player = race.karts[0];
  const small = w < 640;
  // Position + lap, top left.
  panel(ctx, 14, 14, small ? 150 : 196, small ? 78 : 96);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = `900 ${small ? 34 : 44}px system-ui, sans-serif`;
  ctx.fillText(`${player.place}${ordinal(player.place)}`, 28, small ? 56 : 64);
  ctx.font = `bold ${small ? 15 : 18}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffd93d';
  ctx.fillText(`LAP ${player.lap}/${LAPS}`, small ? 96 : 118, small ? 42 : 46);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `${small ? 13 : 15}px system-ui, sans-serif`;
  ctx.fillText(formatTime(race.time), small ? 96 : 118, small ? 64 : 72);
  if (player.bestLap) {
    ctx.fillText(`best ${formatTime(player.bestLap)}`, 28, small ? 84 : 100);
  }
  drawStandings(ctx, race, view);
  drawMinimap(ctx, race, view);
  // Item slot, bottom centre.
  const slotW = small ? 118 : 148, slotH = small ? 52 : 62;
  const slotX = w / 2 - slotW / 2, slotY = h - slotH - 14;
  panel(ctx, slotX, slotY, slotW, slotH, 0.85);
  if (player.item) {
    const style = ITEM_STYLE[player.item];
    ctx.fillStyle = style.color;
    ctx.font = `900 ${small ? 24 : 30}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(style.icon, slotX + 30, slotY + slotH / 2 + 10);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${small ? 15 : 18}px system-ui, sans-serif`;
    ctx.fillText(style.label, slotX + slotW / 2 + 14, slotY + slotH / 2 + 2);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(view.touch ? 'tap ITEM' : 'SPACE to use', slotX + slotW / 2 + 14, slotY + slotH / 2 + 18);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `bold ${small ? 13 : 15}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('grab a ? box', w / 2, slotY + slotH / 2 + 5);
  }
  // Speed + drift charge, bottom right (above touch buttons on phones).
  const speedY = view.touch ? h - 308 : h - 96;
  panel(ctx, w - 158, speedY, 144, 82);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(String(Math.round(Math.abs(player.speed) * 0.36)), w - 62, speedY + 42);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('km/h', w - 28, speedY + 42);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  roundRect(ctx, w - 142, speedY + 56, 114, 10, 5); ctx.fill();
  const charge = Math.min(1, player.driftCharge / 0.9);
  ctx.fillStyle = player.boost > 0 ? '#ff8a3d' : charge > 0.62 ? '#ffd93d' : '#4dc9ff';
  if (charge > 0 || player.boost > 0) {
    roundRect(ctx, w - 142, speedY + 56, 114 * (player.boost > 0 ? 1 : charge), 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(player.boost > 0 ? 'BOOST!' : 'DRIFT', w - 142, speedY + 52);
  // Centre message.
  if (race.message && race.time < race.messageUntil && race.phase === 'racing') {
    ctx.font = `900 ${small ? 30 : 44}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(13,22,36,0.85)';
    ctx.strokeText(race.message, w / 2, h * 0.24);
    ctx.fillStyle = '#ffd93d';
    ctx.fillText(race.message, w / 2, h * 0.24);
  }
  if (player.wrongWay && race.phase === 'racing') {
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5347';
    ctx.fillText('⚠ WRONG WAY', w / 2, h * 0.34);
  }
}

function ordinal(n) {
  return n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
}

function drawStandings(ctx, race, view) {
  if (view.w < 640) return;
  const x = 14, y = 122, wRow = 168;
  panel(ctx, x, y, wRow, 26 + race.karts.length * 24, 0.66);
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('STANDINGS', x + 12, y + 19);
  standings(race).forEach((kart, i) => {
    const ry = y + 42 + i * 24;
    ctx.fillStyle = kart.driver.color;
    ctx.beginPath(); ctx.arc(x + 16, ry - 4, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd93d' : '#ffffff';
    ctx.font = `${kart.isPlayer ? '900' : 'bold'} 14px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${kart.isPlayer ? 'You' : kart.driver.name}`, x + 30, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : `lap ${kart.lap}`, x + wRow - 10, ry);
    ctx.textAlign = 'left';
  });
}

function drawMinimap(ctx, race, view) {
  const { w } = view;
  const mw = view.w < 640 ? 132 : 196, mh = mw * 0.68;
  const x = w - mw - 14, y = 14;
  panel(ctx, x, y, mw, mh, 0.7);
  const sx = (px) => x + 10 + (px / 1700) * (mw - 20);
  const sy = (py) => y + 8 + (py / 1160) * (mh - 16);
  ctx.strokeStyle = '#e8edf2';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  race.track.points.forEach((p, i) => {
    if (i % 4 !== 0) return;
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  });
  ctx.closePath(); ctx.stroke();
  const sc = race.track.shortcut;
  ctx.strokeStyle = '#dcb276';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(sx(sc.a.x), sy(sc.a.y)); ctx.lineTo(sx(sc.b.x), sy(sc.b.y)); ctx.stroke();
  ctx.setLineDash([]);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.driver.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = kart.isPlayer ? 2.5 : 1;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 6 : 4.5, 0, 6.29);
    ctx.fill(); ctx.stroke();
  }
}

function drawCountdown(ctx, race, view) {
  const n = Math.ceil(race.countdown);
  const frac = race.countdown - Math.floor(race.countdown);
  const scale = 1 + (1 - frac) * 0.25;
  ctx.save();
  ctx.translate(view.w / 2, view.h * 0.29);
  ctx.scale(scale, scale);
  ctx.font = '900 118px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(13,22,36,0.9)';
  const text = n > 0 ? String(n) : 'GO!';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = n > 0 ? '#ffd93d' : '#3ddc84';
  ctx.fillText(text, 0, 0);
  ctx.restore();
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillText('3 laps · 5 karts · grab ? boxes · drift the hairpins',
    view.w / 2, view.h * 0.29 + 92);
}

function banner(ctx, view, title, sub) {
  ctx.fillStyle = 'rgba(10,18,30,0.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(title, view.w / 2, view.h / 2);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = '#ffd93d';
  ctx.fillText(sub, view.w / 2, view.h / 2 + 42);
}

function drawTitle(ctx, race, view) {
  const { w, h } = view;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(16,32,54,0.62)');
  grad.addColorStop(0.55, 'rgba(16,32,54,0.25)');
  grad.addColorStop(1, 'rgba(16,32,54,0.66)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = `900 ${Math.min(76, w * 0.085)}px system-ui, sans-serif`;
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(13,22,36,0.9)';
  ctx.strokeText('COMET COVE', w / 2, h * 0.2);
  ctx.fillStyle = '#ffd93d';
  ctx.fillText('COMET COVE', w / 2, h * 0.2);
  ctx.font = `900 ${Math.min(40, w * 0.05)}px system-ui, sans-serif`;
  ctx.strokeText('GRAND PRIX', w / 2, h * 0.2 + Math.min(52, w * 0.06));
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GRAND PRIX', w / 2, h * 0.2 + Math.min(52, w * 0.06));
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('5 karts · 3 laps · turbo, peels & shields · one dirt shortcut',
    w / 2, h * 0.2 + Math.min(92, w * 0.1));
  const bw = 250, bh = 58, bx = w / 2 - bw / 2, by = h * 0.72;
  ctx.fillStyle = '#ff5347';
  roundRect(ctx, bx, by, bw, bh, 16); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  roundRect(ctx, bx, by, bw, bh, 16); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('▶  START RACE', w / 2, by + 38);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(view.touch
    ? 'On-screen pedals & steering · ITEM fires your pickup'
    : 'Arrows / WASD drive · SHIFT drift · SPACE item · P pause',
    w / 2, by + bh + 34);
}

function drawResults(ctx, race, view) {
  const { w, h } = view;
  ctx.fillStyle = 'rgba(10,18,30,0.6)';
  ctx.fillRect(0, 0, w, h);
  const order = standings(race);
  const player = race.karts[0];
  const pw = Math.min(520, w - 32), ph = 392;
  const px = w / 2 - pw / 2, py = h / 2 - ph / 2;
  panel(ctx, px, py, pw, ph, 0.94);
  ctx.textAlign = 'center';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillStyle = player.place === 1 ? '#ffd93d' : '#ffffff';
  ctx.fillText(player.place === 1 ? '🏆 YOU WIN!' : `YOU FINISH ${player.place}${ordinal(player.place).toUpperCase()}`,
    w / 2, py + 56);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`,
    w / 2, py + 84);
  order.forEach((kart, i) => {
    const ry = py + 126 + i * 42;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,217,61,0.16)';
      roundRect(ctx, px + 18, ry - 27, pw - 36, 36, 10); ctx.fill();
    }
    ctx.fillStyle = i === 0 ? '#ffd93d' : '#ffffff';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, px + 38, ry);
    ctx.fillStyle = kart.driver.color;
    ctx.beginPath(); ctx.arc(px + 74, ry - 7, 10, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `${kart.isPlayer ? '900' : 'bold'} 20px system-ui, sans-serif`;
    ctx.fillText(kart.isPlayer ? 'You' : kart.driver.name, px + 96, ry);
    ctx.textAlign = 'right';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const gap = kart.finished
      ? (i === 0 ? formatTime(kart.finishTime)
        : `+${(kart.finishTime - order[0].finishTime).toFixed(1)}s`)
      : `lap ${kart.lap}/${LAPS}`;
    ctx.fillText(gap, px + pw - 38, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5347';
  const bw = 240, bh = 50;
  roundRect(ctx, w / 2 - bw / 2, py + ph - 68, bw, bh, 14); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText('↻  RACE AGAIN', w / 2, py + ph - 35);
}
