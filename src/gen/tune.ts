// Fairness tuner. Plays a freshly generated level with a bot and scales enemy
// health until:
//   - a bot making good choices wins, but loses a set share of its army on
//     the way (so a clean run is an achievement, not the default), and
//   - a bot making bad gate choices loses (past the first few levels).
// Boss levels get a second pass that sizes the boss itself, so the boss fight
// is a real test and not whatever was left over from tuning the road.

import { runBot, type BotResult } from '../sim/bot';
import { Sim } from '../sim/sim';
import { BASE_SOLDIERS, type GameMode, type LevelDef } from '../sim/types';
import { generateLevel } from './level';

/**
 * Share of its army (losses over its largest size) that a bot picking the
 * right gates, at full firepower, is made to lose on the way. Early levels
 * are gentle; later ones bite.
 */
export function toll(n: number): number {
  const a = 0.06 + 0.01 * (n - 1);
  return a > 0.22 ? 0.22 : a;
}
/** The boss fight may cost that bot this much more. */
const BOSS_TOLL = 0.12;

const K_MIN = 0.15;
const K_MAX = 3.5;
const B_MIN = 0.2;
const B_MAX = 5;
/** While the road is being tuned the boss is a pushover. */
const B_EASY = 0.2;

function play(def: LevelDef, k: number, b: number, mode: 'good' | 'bad'): BotResult {
  const sim = new Sim({ ...def, hpScale: k, bossScale: b }, { startSoldiers: BASE_SOLDIERS, dmgMul: 1, rateMul: 1, headless: true });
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
  const easy = def.boss ? B_EASY : 1;
  const max = toll(def.n);
  // Enemies get as tough as they can while the good bot still wins and its
  // losses stay within the toll. A player who does as well loses soldiers on
  // the way; one who picks the wrong gates should not get through at all.
  let road = play(def, K_MIN, easy, 'good');
  let k = highest(K_MIN, K_MAX, 5, (v) => {
    const r = play(def, v, easy, 'good');
    const ok = r.won && r.lost <= r.peak * max;
    if (ok) road = r;
    return ok;
  });
  if (def.n >= 4 && play(def, k, easy, 'bad').won) {
    // Bad choices were still enough: give up some of the good bot's margin.
    const limit = highest(k, K_MAX, 4, (v) => play(def, v, easy, 'good').won);
    k = k + (limit - k) * 0.4;
    road = play(def, k, easy, 'good');
  }
  let b = 1;
  let fin = road;
  if (def.boss) {
    fin = play(def, k, B_MIN, 'good');
    b = highest(B_MIN, B_MAX, 5, (v) => {
      const r = play(def, k, v, 'good');
      const ok = r.won && r.lost <= road.lost + r.peak * BOSS_TOLL;
      if (ok) fin = r;
      return ok;
    });
  }
  return { ...def, hpScale: k, bossScale: b, par: Math.max(1, fin.won ? fin.n : def.par) };
}

export function buildLevel(seed: string, n: number, mode: GameMode = 'attack'): LevelDef {
  return tuneLevel(generateLevel(seed, n, mode));
}
