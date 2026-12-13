// Fairness tuner. Plays a freshly generated level with a bot and scales enemy
// health until:
//   - a bot making good choices, at a handicap, still wins, and
//   - a bot making bad gate choices loses (past the first few levels).
// Boss levels get a second pass that sizes the boss itself, so the boss fight
// is a real test and not whatever was left over from tuning the road.

import { runBot } from '../sim/bot';
import { Sim } from '../sim/sim';
import { BASE_SOLDIERS, type GameMode, type LevelDef } from '../sim/types';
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
/** Bosses are tuned closer to the limit than the road leading to them. */
export function bossHandicap(n: number): number {
  const a = handicap(n) + 0.12;
  return a < 0.97 ? a : 0.97;
}

const K_MIN = 0.15;
const K_MAX = 3;
const SLACK = 0.86;
const B_MIN = 0.2;
const B_MAX = 5;
const B_SLACK = 0.9;
/** While the road is being tuned the boss is a pushover. */
const B_EASY = 0.2;

function play(def: LevelDef, k: number, b: number, mode: 'good' | 'bad', dmgMul: number): { won: boolean; n: number } {
  const sim = new Sim({ ...def, hpScale: k, bossScale: b }, { startSoldiers: BASE_SOLDIERS, dmgMul, rateMul: 1, headless: true });
  return runBot(sim, mode);
}

/** Highest value in [lo, hi] for which `ok` holds, by bisection. */
function highest(lo: number, hi: number, steps: number, ok: (v: number) => boolean): number {
  if (ok(hi)) return hi;
  for (let i = 0; i < steps; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function tuneLevel(def: LevelDef): LevelDef {
  const h = handicap(def.n);
  const easy = def.boss ? B_EASY : 1;
  const lo = highest(K_MIN, K_MAX, 5, (k) => play(def, k, easy, 'good', h).won);
  let k = lo * SLACK;
  // Bad choices should not be enough. If they are, take the slack back.
  if (def.n >= 4 && play(def, k, easy, 'bad', 1).won) k = lo * 0.98;
  let b = 1;
  if (def.boss) {
    const hb = bossHandicap(def.n);
    b = highest(B_MIN, B_MAX, 5, (v) => play(def, k, v, 'good', hb).won) * B_SLACK;
  }
  const fin = play(def, k, b, 'good', 1);
  return { ...def, hpScale: k, bossScale: b, par: Math.max(1, fin.won ? fin.n : def.par) };
}

export function buildLevel(seed: string, n: number, mode: GameMode = 'attack'): LevelDef {
  return tuneLevel(generateLevel(seed, n, mode));
}
