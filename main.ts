// Comet Cove Grand Prix hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into the output directory
// and writes dossier.json with the vendored make.fun library. Before that
// it replays one whole seeded race through the game's own simulation
// modules and prints the result, so a broken race fails the hand-in
// instead of reaching the judge. Output bytes are deterministic: the
// simulation is seeded and the dossier builder is a pure function.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';
// @ts-ignore -- plain ES module shared with the browser game
import { createRace, stepRace, standings, formatTime } from './game/src/race.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Replay a full 3-lap race, every kart AI-driven, fixed seed and step.
const race = createRace(20261222);
let guard = 0;
while (race.phase !== 'finished' && guard++ < 60 * 240) {
  stepRace(race, null, 1 / 60);
}
if (race.phase !== 'finished') {
  console.error('simulation: race did not finish');
  process.exit(1);
}
for (const [i, kart] of standings(race).entries()) {
  console.log(
    `${i + 1}. ${kart.driver.name} ` +
    (kart.finished ? formatTime(kart.finishTime) : `lap ${kart.lap}`));
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('dossier written');
