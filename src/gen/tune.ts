// Fairness tuner. Plays a freshly generated level with a bot and scales enemy
// health until:
//   - a bot making good choices, at a handicap, still wins, and
//   - a bot making bad gate choices loses (past the first few levels).

import { runBot } from '../sim/bot';
import { Sim } from '../sim/sim';
import { BASE_SOLDIERS, type LevelDef } from '../sim/types';
import { generateLevel } from './level';

/**
 * Share of full firepower the "good" bot gets while tuning. Low early on
 * (forgiving), rising with the level number (demanding). Permanent upgrades
 * give the player headroom above this.
 */
export function handicap(n: number): number {
  const a = 0.6 + 0.01 * n;
  return a < 0.95 ? a : 0.95;
}

const K_MIN = 0.15;
const K_MAX = 3;
const SLACK = 0.86;

function play(def: LevelDef, k: number, mode: 'good' | 'bad', dmgMul: number): { won: boolean; n: number } {
  const sim = new Sim({ ...def, hpScale: k }, { startSoldiers: BASE_SOLDIERS, dmgMul, rateMul: 1, headless: true });
  return runBot(sim, mode);
}

export function tuneLevel(def: LevelDef): LevelDef {
  const h = handicap(def.n);
  // Find the highest health scale the handicapped bot can still beat.
  let lo = K_MIN;
  let hi = K_MAX;
  let par = 0;
  const top = play(def, hi, 'good', h);
  if (top.won) {
    lo = hi;
    par = top.n;
  } else {
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) / 2;
      const r = play(def, mid, 'good', h);
      if (r.won) { lo = mid; par = r.n; } else { hi = mid; }
    }
  }
  let k = lo * SLACK;
  // Bad choices should not be enough. If they are, take the slack back.
  if (def.n >= 4 && play(def, k, 'bad', 1).won) k = lo * 0.98;
  const fin = play(def, k, 'good', 1);
  return { ...def, hpScale: k, par: Math.max(1, fin.won ? fin.n : par) };
}

export function buildLevel(seed: string, n: number): LevelDef {
  return tuneLevel(generateLevel(seed, n));
}
