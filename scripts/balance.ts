// Dev tool: prints how the bots fare across a range of levels.
//   npm run balance -- [seed] [from] [to] [attack|defense]
import { buildLevel } from '../src/gen/tune';
import { generateLevel } from '../src/gen/level';
import { runBot } from '../src/sim/bot';
import { Sim } from '../src/sim/sim';
import { BASE_SOLDIERS, type GameMode } from '../src/sim/types';

const seed = process.argv[2] ?? 'ALFA-1234';
const from = Number(process.argv[3] ?? 1);
const to = Number(process.argv[4] ?? 40);
const mode = (process.argv[5] ?? 'attack') as GameMode;
for (let n = from; n <= to; n++) {
  const t0 = performance.now();
  const def = buildLevel(seed, n, mode);
  const ms = performance.now() - t0;
  const raw = generateLevel(seed, n, mode);
  const run = (bot: 'good' | 'bad' | 'sloppy', dmg: number) => {
    const s = new Sim(def, { startSoldiers: BASE_SOLDIERS, dmgMul: dmg, rateMul: 1, headless: true });
    const r = runBot(s, bot);
    return `${r.won ? 'W' : 'L'} n=${String(r.n).padStart(4)} pk=${String(r.peak).padStart(4)} t=${r.time.toFixed(0).padStart(3)}`;
  };
  const gates = raw.spawns.filter((s) => s.k === 'gate').length;
  const en = raw.spawns.filter((s) => s.k === 'enemy').length;
  const cage = raw.spawns.some((s) => s.k === 'crate' && s.reward.t === 'guard') ? 'C' : ' ';
  console.log(
    `${mode[0]}${String(n).padStart(3)} k=${def.hpScale.toFixed(2)} b=${def.boss ? def.bossScale.toFixed(2) : ' -- '} len=${def.length.toFixed(0).padStart(4)} g=${gates} e=${String(en).padStart(3)}${cage} par=${String(def.par).padStart(4)} | good ${run('good', 1)} | good.8 ${run('good', 0.8)} | sloppy ${run('sloppy', 1)} | bad ${run('bad', 1)} | ${ms.toFixed(0)}ms`,
  );
}
