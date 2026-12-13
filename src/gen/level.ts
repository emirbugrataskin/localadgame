// Level generator: level = f(world seed, level number).
//
// Randomness only decides *how* a level's threat budget is spent. The budget
// itself follows a curve, and every threat is sized against the army a player
// making good choices would have at that point in the level.

import { Rng, hashStr, mix } from '../core/rng';
import { opValue } from '../sim/sim';
import {
  BASE_SOLDIERS, HOLD_SPEED, ROAD_HALF, VIEW,
  type BossDef, type EnemyKind, type LevelDef, type Op, type PaneDef, type Reward, type Spawn, type SpeedSeg,
} from '../sim/types';
import { FIRE_HALF, WEAPON_EST } from '../sim/weapons';

/** Bump when generation changes, so cached tuning results are not reused. */
export const GEN_VERSION = 1;

export interface Features {
  sub: boolean; crate: boolean; runner: boolean; mul: boolean; barrel: boolean; buff: boolean;
  hold: boolean; brute: boolean; mul3: boolean; grow: boolean; moving: boolean; bomber: boolean;
}

export const UNLOCKS = {
  sub: 2, crate: 2, runner: 3, mul: 4, barrel: 6, buff: 6, hold: 7, brute: 8, mul3: 10, grow: 11, moving: 14, bomber: 16,
} as const;

export function features(n: number): Features {
  const f = {} as Features;
  for (const k of Object.keys(UNLOCKS) as (keyof Features)[]) f[k] = n >= UNLOCKS[k];
  return f;
}

const TIER_LEVELS = [1, 2, 6, 12, 20, 30];
export function maxTier(n: number): number {
  let t = 1;
  for (let i = 0; i < TIER_LEVELS.length; i++) if (n >= TIER_LEVELS[i]) t = i + 1;
  return t;
}
/** The level at which a weapon tier first shows up in crates. */
export function tierUnlockLevel(tier: number): number {
  return TIER_LEVELS[tier - 1];
}
export function startTier(n: number): number {
  return n >= 40 ? 3 : n >= 18 ? 2 : 1;
}
export function isBossLevel(n: number): boolean {
  return n % 5 === 0;
}

/** How hard waves press, as a share of what a good army can kill in time. */
export function intensity(n: number): number {
  const base = 0.4 + (0.32 * n) / (n + 20);
  const cyc = [-0.08, -0.02, 0.02, 0.05, 0.03][(n - 1) % 5];
  return base + cyc;
}

const SPEED: Record<EnemyKind, number> = { grunt: 2.6, runner: 5.2, brute: 1.7, bomber: 3.2, boss: 1.3 };
const WEIGHT: Record<EnemyKind, number> = { grunt: 1, runner: 0.6, brute: 6, bomber: 1.4, boss: 0 };

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function generateLevel(seed: string, n: number): LevelDef {
  const rng = new Rng(mix(hashStr(seed), n));
  const f = features(n);
  const boss = isBossLevel(n);
  const I = intensity(n);
  const spawns: Spawn[] = [];
  const segs: SpeedSeg[] = [];
  const tMax = maxTier(n);

  let z = 22;
  let Ng = BASE_SOLDIERS;
  let tier = startTier(n);
  let buff = 1;
  let weaponCrates = 0;
  let holds = 0;
  let gateRows = 0;
  const dps = (): number => Ng * WEAPON_EST[tier - 1] * buff;

  // Things that must appear on the level that introduces them.
  const force = {
    mul: n === UNLOCKS.mul, buff: n === UNLOCKS.buff, grow: n === UNLOCKS.grow, moving: n === UNLOCKS.moving,
    hold: n === UNLOCKS.hold, runner: n === UNLOCKS.runner, brute: n === UNLOCKS.brute,
    bomber: n === UNLOCKS.bomber, barrel: n === UNLOCKS.barrel, weapon: tier < tMax && TIER_LEVELS.includes(n),
  };

  // The army a well-played run should have after each gate row. Gate values
  // are chosen to follow this curve instead of compounding freely.
  const rows = n === 1 ? 3 : 3 + Math.min(5, Math.floor(n / 3)) + rng.int(0, 1);
  const jackpot = n > 5 && rng.chance(0.1) ? 2.5 : 1;
  const target = Math.min(2400, (18 + 9 * n) * rng.range(0.75, 1.35) * jackpot);
  const plan = (i: number): number => {
    const u = Math.min(1, (i + 1) / rows);
    return BASE_SOLDIERS + (target - BASE_SOLDIERS) * u * Math.sqrt(u);
  };

  const addFloor = 2 + Math.floor(n / 4);
  /** A loss: always proportional, so it stings without ending the run outright. */
  const subVal = (lo: number, hi: number): number => Math.max(1, Math.round(Ng * rng.range(lo, hi)));
  /** A gain that brings the army to about `goal`. */
  const gainTo = (goal: number): number => Math.max(addFloor, Math.round((goal - Ng) * rng.range(0.85, 1.15)));
  const mulFits = (m: number, goal: number): boolean => Ng * m <= goal * 1.3 && Ng * m >= goal * 0.6;

  function goodOp(goal: number): Op {
    if (f.mul3 && mulFits(3, goal) && rng.chance(0.5)) return { t: 'mul', v: 3 };
    if (f.mul && mulFits(2, goal) && rng.chance(0.65)) return { t: 'mul', v: 2 };
    return { t: 'add', v: gainTo(goal) };
  }
  function badOp(): Op {
    if (f.mul && rng.chance(0.3)) return { t: 'div', v: f.mul3 && rng.chance(0.2) ? 3 : 2 };
    if (f.sub) return { t: 'add', v: -subVal(0.2, 0.5) };
    return { t: 'add', v: 1 };
  }
  const buffOp = (): Op => ({ t: rng.chance(0.5) ? 'rate' : 'dmg', v: 5 * rng.int(3, 6) });

  function gateRow(): void {
    const goal = plan(gateRows);
    let a: Op;
    let b: Op;
    let grow = false;
    let moving = false;
    const r = rng.next();
    if (force.grow || (f.grow && gateRows > 0 && rng.chance(0.2))) {
      force.grow = false;
      grow = true;
      a = { t: 'add', v: -subVal(0.2, 0.45) };
      b = { t: 'add', v: -subVal(0.2, 0.45) };
    } else if (force.mul) {
      force.mul = false;
      a = { t: 'mul', v: 2 };
      b = { t: 'add', v: Math.max(1, Math.round(Ng * 0.5)) };
    } else if (force.buff) {
      force.buff = false;
      a = { t: 'rate', v: 25 };
      b = { t: 'add', v: Math.max(1, Math.round(Ng * 0.15)) };
    } else if (gateRows === 0) {
      // Open with a real boost so the level gets going.
      a = { t: 'add', v: gainTo(goal) };
      b = n > 1 && rng.chance(0.5) ? badOp() : { t: 'add', v: Math.max(1, Math.round(a.v * rng.range(0.25, 0.5))) };
    } else if (f.mul && mulFits(2, goal) && r < 0.35) {
      // Close call: which one is bigger depends on the current army size.
      a = { t: 'mul', v: 2 };
      b = { t: 'add', v: Math.max(addFloor, Math.round(Ng * rng.range(0.6, 1.5))) };
    } else if (f.buff && r < 0.47) {
      // Firepower now, or bodies?
      a = buffOp();
      b = { t: 'add', v: Math.max(1, Math.round(gainTo(goal) * rng.range(0.3, 0.6))) };
    } else if (f.barrel && gateRows > 1 && gateRows < rows - 1 && r < 0.54) {
      // Lesser of two evils.
      a = { t: 'add', v: -subVal(0.15, 0.4) };
      b = f.mul ? { t: 'div', v: 2 } : { t: 'add', v: -subVal(0.4, 0.6) };
    } else if (r < 0.7) {
      // Good against merely fine.
      a = goodOp(goal);
      b = { t: 'add', v: Math.max(1, Math.round(gainTo(goal) * rng.range(0.25, 0.55))) };
    } else {
      a = goodOp(goal);
      b = badOp();
    }
    if (force.moving || (f.moving && !grow && rng.chance(0.25))) {
      force.moving = false;
      moving = true;
    }

    const flip = rng.chance(0.5);
    const L = flip ? b : a;
    const R = flip ? a : b;
    const panes: PaneDef[] = moving
      ? [{ x: -1.6, w: 3.4, op: L, vx: -rng.range(2, 3.4) }, { x: 1.6, w: 3.4, op: R, vx: rng.range(2, 3.4) }]
      : [{ x: -ROAD_HALF / 2, w: ROAD_HALF, op: L }, { x: ROAD_HALF / 2, w: ROAD_HALF, op: R }];

    let best: Op = opValue(a, Ng) >= opValue(b, Ng) ? a : b;
    if (grow) {
      const need = Math.max(addFloor, goal - Ng);
      for (let i = 0; i < 2; i++) {
        const p = panes[i];
        const max = Math.max(addFloor, Math.round(need * (i === 0 ? rng.range(1.1, 1.5) : rng.range(0.5, 0.9))));
        const span = max - p.op.v;
        const step = Math.max(1, Math.round(span / 24));
        // Reaching the cap takes a couple of seconds of fire on that pane.
        p.grow = { per: (dps() * rng.range(1.2, 1.8) * step) / span, step, max };
      }
      if (rng.chance(0.5)) {
        const g0 = panes[0].grow;
        panes[0].grow = panes[1].grow;
        panes[1].grow = g0;
      }
      const top = panes[0].grow!.max >= panes[1].grow!.max ? panes[0] : panes[1];
      best = { t: 'add', v: Math.round(top.op.v + (top.grow!.max - top.op.v) * 0.7) };
      // Leave room to shoot at the panes before reaching them.
      z += 10;
    }
    spawns.push({ k: 'gate', z, panes });
    switch (best.t) {
      case 'add': Ng = Math.max(1, Ng + best.v); break;
      case 'mul': Ng *= best.v; break;
      case 'div': Ng = Math.max(1, Math.ceil(Ng / best.v)); break;
      default: buff *= 1 + best.v / 100;
    }
    gateRows++;
    z += 17 + rng.range(0, 5);
  }

  /** Share of the squad's fire that lands on a target this wide. */
  const focus = (halfWidth: number): number => {
    const col = Math.min(FIRE_HALF, (0.55 + 0.17 * Math.sqrt(Math.min(Ng, 150))) * 0.85);
    return Math.min(1, halfWidth / col);
  };

  function layout(c: number): { x: number; dz: number }[] {
    const out: { x: number; dz: number }[] = [];
    const form = c > 12 ? 5 : rng.int(0, 4);
    const cx = rng.range(-2.2, 2.2);
    for (let i = 0; i < c; i++) {
      const u = c > 1 ? i / (c - 1) : 0.5; // 0..1 across the group
      if (form === 0) {
        const wd = Math.min(8, c * 1.0);
        out.push({ x: (u - 0.5) * wd, dz: rng.range(0, 0.6) });
      } else if (form === 1) {
        const wd = Math.min(8, c * 1.0);
        const x = (u - 0.5) * wd;
        out.push({ x, dz: Math.abs(x) * 0.9 });
      } else if (form === 2) {
        out.push({ x: cx + rng.range(-1.8, 1.8), dz: rng.range(0, 3.5) });
      } else if (form === 3) {
        const side = i % 2 === 0 ? -1 : 1;
        out.push({ x: side * rng.range(2.4, 4.3), dz: rng.range(0, 4) });
      } else if (form === 4) {
        out.push({ x: cx + rng.range(-0.9, 0.9), dz: i * 0.9 });
      } else {
        const per = 9;
        const row = Math.floor(i / per);
        const inRow = Math.min(per, c - row * per);
        const col = i % per;
        out.push({ x: (col - (inRow - 1) / 2) * 0.98 + rng.range(-0.15, 0.15), dz: row * 1.15 });
      }
    }
    for (const p of out) p.x = clamp(p.x, -ROAD_HALF + 0.6, ROAD_HALF - 0.6);
    return out;
  }

  /** Places one group of enemies at world position `at`. Returns its depth. */
  function wave(mult: number, window: number, rush: boolean, at: number): number {
    const H = I * mult * dps() * window;
    const lethal = Ng * rng.range(0.9, 1.3) * mult;
    const count = clamp(Math.round(3 + Math.sqrt(Ng) * rng.range(1.2, 2.4)), 3, 36);
    const kinds: EnemyKind[] = [];
    let brutes = 0;
    if (force.brute || (f.brute && rng.chance(0.35))) brutes = clamp(Math.round(count / 9), 1, 3);
    const runnerShare = force.runner ? 0.6 : f.runner && rng.chance(0.5) ? rng.range(0.2, 0.6) : 0;
    const bomberShare = force.bomber ? 0.25 : f.bomber && rng.chance(0.3) ? 0.15 : 0;
    force.brute = force.runner = force.bomber = false;
    for (let i = 0; i < count; i++) {
      if (i < brutes) kinds.push('brute');
      else {
        const c = rng.next();
        kinds.push(c < bomberShare ? 'bomber' : c < bomberShare + runnerShare ? 'runner' : 'grunt');
      }
    }
    let wsum = 0;
    for (const k of kinds) wsum += WEIGHT[k];
    const pts = layout(count);
    let depth = 0;
    for (let i = 0; i < count; i++) {
      const k = kinds[i];
      const share = WEIGHT[k] / wsum;
      const hp = H * share;
      if (pts[i].dz > depth) depth = pts[i].dz;
      spawns.push({
        k: 'enemy', kind: k, x: pts[i].x, z: at + pts[i].dz, hp,
        dmg: Math.max(1, Math.round(lethal * share)), speed: SPEED[k] * rng.range(0.9, 1.1),
        rush: rush || undefined, blast: k === 'bomber' ? hp * 1.5 : undefined,
      });
    }
    if (!rush && (force.barrel || (f.barrel && rng.chance(0.3)))) {
      force.barrel = false;
      const p = pts[rng.int(0, count - 1)];
      spawns.push({ k: 'barrel', x: p.x, z: at + p.dz - 1.4, hp: dps() * focus(0.6) * 0.3, blast: (H / count) * 2, radius: 3.2 });
    }
    Ng = Math.max(1, Ng - Math.round(Ng * 0.1 * I));
    return depth;
  }

  function crate(at: number, allowWeapon: boolean): void {
    let reward: Reward;
    const c = rng.next();
    if (allowWeapon && tier < tMax && weaponCrates < 2 && (force.weapon || c < 0.45)) {
      force.weapon = false;
      reward = { t: 'weapon' };
      weaponCrates++;
    } else if (c < 0.7) {
      reward = { t: 'soldiers', v: Math.max(addFloor, Math.round(Ng * rng.range(0.2, 0.4))) };
    } else if (f.buff && c < 0.88) {
      reward = { t: 'rate', v: 20 };
    } else {
      reward = { t: 'coins', v: 10 + 3 * n };
    }
    const x = rng.pick([-3.2, 0, 3.2]);
    spawns.push({ k: 'crate', x, z: at, hp: dps() * focus(0.9) * rng.range(0.9, 1.5), dmg: Math.max(1, Math.round(Ng * 0.2)), reward });
    if (reward.t === 'weapon') tier++;
    else if (reward.t === 'soldiers') Ng += reward.v;
    else if (reward.t === 'rate') buff *= 1.2;
  }

  function hold(): void {
    const T = rng.range(10, 15);
    const z0 = z;
    const z1 = z0 + HOLD_SPEED * T;
    segs.push({ z0, z1, speed: HOLD_SPEED });
    const iv = rng.range(2.6, 3.8);
    for (let t = 0.4; t < T - 2.5; t += iv) {
      wave(0.8, iv, true, z0 + HOLD_SPEED * t + VIEW);
    }
    if (f.crate && rng.chance(0.6)) crate(z0 + 13, false);
    holds++;
    z = z1 + 16;
  }

  for (let i = 0; i < rows; i++) {
    gateRow();
    if (i > 0 && f.crate && (force.weapon || rng.chance(0.35))) {
      crate(z, true);
      z += 15 + rng.range(0, 4);
    }
    if (force.hold || (f.hold && i > 0 && holds < (n >= 20 ? 2 : 1) && rng.chance(0.25))) {
      force.hold = false;
      hold();
    } else {
      z += wave(1, 2.6, false, z) + 15 + rng.range(0, 5);
      if (n >= 9 && rng.chance(0.25)) z += wave(0.8, 2.6, false, z) + 15 + rng.range(0, 5);
    }
  }

  let bossDef: BossDef | undefined;
  let length: number;
  if (boss) {
    const stopZ = z + 6;
    bossDef = {
      stopZ, z: stopZ + 30, hp: I * dps() * focus(2) * 10, drain: Math.max(2, Ng * 0.6), speed: SPEED.boss,
      minion: {
        every: rng.range(2.8, 3.6), count: clamp(2 + Math.floor(Math.sqrt(Ng) / 1.5), 2, 8),
        hp: dps() * 0.12, dmg: Math.max(1, Math.round(Ng * 0.04)), kind: f.runner && rng.chance(0.4) ? 'runner' : 'grunt',
      },
    };
    length = stopZ + 12;
  } else {
    z += wave(1.35, 2.6, false, z);
    length = z + 14;
  }

  spawns.sort((p, q) => p.z - q.z);
  return {
    seed, n, length, spawns, segs, boss: bossDef, startTier: startTier(n), maxTier: tMax,
    hpScale: 1, par: Ng, coinBase: 20 + 6 * n, biome: Math.floor((n - 1) / 10),
  };
}
