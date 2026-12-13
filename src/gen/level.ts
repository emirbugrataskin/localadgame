// Level generator: level = f(world seed, game mode, level number).
//
// Randomness only decides *how* a level's threat budget is spent. The budget
// itself follows a curve, and every threat is sized against the army a player
// making good choices would have at that point in the level.

import { Rng, hashStr, mix } from '../core/rng';
import { opValue } from '../sim/sim';
import {
  BASE_SOLDIERS, DEF_SPEED, ROAD_HALF, RUN_SPEED, VIEW,
  type BossDef, type EnemyKind, type GameMode, type LevelDef, type Op, type PaneDef, type Reward, type Spawn,
} from '../sim/types';
import { FIRE_HALF, WEAPON_EST } from '../sim/weapons';

/** Bump when generation changes, so cached tuning results are not reused. */
export const GEN_VERSION = 3;

export interface Features {
  sub: boolean; crate: boolean; runner: boolean; mul: boolean; barrel: boolean; buff: boolean;
  mystery: boolean; brute: boolean; guard: boolean; mul3: boolean; grow: boolean; moving: boolean; bomber: boolean;
}

export const UNLOCKS = {
  sub: 2, crate: 2, runner: 3, mul: 4, barrel: 6, buff: 6, mystery: 7, brute: 8, guard: 9, mul3: 10, grow: 11, moving: 14, bomber: 16,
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

/**
 * Soldiers lost if a whole wave walked in untouched, as a share of the army.
 * Well under 1: attackers that get through are a toll, not a wipe, so a level
 * wears the squad down instead of flipping from "nothing lost" to "all lost".
 */
const LETHAL = [0.4, 0.55];

/** Seconds of fire a wave gets in attack mode, from first sight to contact. */
const ATTACK_WINDOW = 3.4;
/** Defense enemies cross the whole field, so they move a little faster. */
const DEF_RUSH = 1.25;

export function generateLevel(seed: string, n: number, mode: GameMode = 'attack'): LevelDef {
  const def = mode === 'defense';
  const rng = new Rng(mix(hashStr(seed), def ? n + 500009 : n));
  const f = features(n);
  const boss = isBossLevel(n);
  const I = intensity(n);
  const spawns: Spawn[] = [];
  const waves: number[] = [];
  const tMax = maxTier(n);

  let z = 22;
  let Ng = BASE_SOLDIERS;
  let tier = startTier(n);
  let buff = 1;
  let weaponCrates = 0;
  let caged = false;
  let gateRows = 0;
  const dps = (): number => Ng * WEAPON_EST[tier - 1] * buff;

  // Things that must appear on the level that introduces them.
  const force = {
    mul: n === UNLOCKS.mul, buff: n === UNLOCKS.buff, grow: n === UNLOCKS.grow, moving: n === UNLOCKS.moving,
    guard: n === UNLOCKS.guard, mystery: n === UNLOCKS.mystery, runner: n === UNLOCKS.runner, brute: n === UNLOCKS.brute,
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
    // Rows with one clearly good pane can swap the other for a mystery pane.
    let open = false;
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
    } else if (force.mystery) {
      a = goodOp(goal);
      b = a;
      open = true;
    } else if (f.mul && mulFits(2, goal) && r < 0.35) {
      // Close call: which one is bigger depends on the current army size.
      a = { t: 'mul', v: 2 };
      b = { t: 'add', v: Math.max(addFloor, Math.round(Ng * rng.range(0.6, 1.5))) };
    } else if (f.buff && r < 0.47) {
      // Firepower now, or bodies?
      a = buffOp();
      b = { t: 'add', v: Math.max(1, Math.round(gainTo(goal) * rng.range(0.3, 0.6))) };
      open = true;
    } else if (f.barrel && gateRows > 1 && gateRows < rows - 1 && r < 0.54) {
      // Lesser of two evils.
      a = { t: 'add', v: -subVal(0.15, 0.4) };
      b = f.mul ? { t: 'div', v: 2 } : { t: 'add', v: -subVal(0.4, 0.6) };
    } else if (r < 0.7) {
      // Good against merely fine.
      a = goodOp(goal);
      b = { t: 'add', v: Math.max(1, Math.round(gainTo(goal) * rng.range(0.25, 0.55))) };
      open = true;
    } else {
      a = goodOp(goal);
      b = badOp();
      open = true;
    }
    // The mystery pane: a known good thing on one side, a gamble on the other.
    // It pays clearly more than the sure pane a bit over half the time and
    // costs a slice of the army otherwise, so on average it is about even.
    let mystery = false;
    if (open && (force.mystery || (f.mystery && rng.chance(0.22)))) {
      force.mystery = false;
      mystery = true;
      const sure = a.t === 'rate' || a.t === 'dmg' ? Ng * 0.5 : opValue(a, Ng) - Ng;
      const gain = Math.max(sure, Ng * 0.3, addFloor);
      b = rng.chance(0.55)
        ? { t: 'add', v: Math.round(gain * rng.range(1.6, 2.1)) }
        : { t: 'add', v: -subVal(0.1, 0.25) };
    }
    if (force.moving || (f.moving && !grow && rng.chance(0.25))) {
      force.moving = false;
      moving = true;
    }

    const flip = rng.chance(0.5);
    const L = flip ? b : a;
    const R = flip ? a : b;
    // A moving gate is narrower than the road and slides as one piece.
    const vx = rng.range(2, 3.4) * (rng.chance(0.5) ? 1 : -1);
    const panes: PaneDef[] = moving
      ? [{ x: -1.5, w: 3, op: L, vx }, { x: 1.5, w: 3, op: R, vx }]
      : [{ x: -ROAD_HALF / 2, w: ROAD_HALF, op: L }, { x: ROAD_HALF / 2, w: ROAD_HALF, op: R }];
    if (mystery) panes[flip ? 0 : 1].hidden = true;

    // The plan follows the pane a careful player takes: the best one in sight.
    let best: Op = mystery || opValue(a, Ng) >= opValue(b, Ng) ? a : b;
    if (grow) {
      const need = Math.max(addFloor, goal - Ng);
      for (let i = 0; i < 2; i++) {
        const p = panes[i];
        const max = Math.max(addFloor, Math.round(need * (i === 0 ? rng.range(1.1, 1.5) : rng.range(0.5, 0.9))));
        const span = max - p.op.v;
        const step = Math.max(1, Math.round(span / 24));
        // Reaching the cap takes a few seconds of fire on that pane; in defense
        // the gate is in view much longer, so it asks for more.
        const secs = def ? rng.range(3, 5) : rng.range(1.2, 1.8);
        p.grow = { per: (dps() * secs * step) / span, step, max };
      }
      if (rng.chance(0.5)) {
        const g0 = panes[0].grow;
        panes[0].grow = panes[1].grow;
        panes[1].grow = g0;
      }
      const top = panes[0].grow!.max >= panes[1].grow!.max ? panes[0] : panes[1];
      best = { t: 'add', v: Math.round(top.op.v + (top.grow!.max - top.op.v) * 0.7) };
      // Leave room to shoot at the panes before reaching them.
      if (!def) z += 10;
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
    const H = I * mult * dps() * window * (def ? 0.75 : 1);
    const lethal = Ng * rng.range(LETHAL[0], LETHAL[1]) * mult;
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
        dmg: Math.max(1, Math.round(lethal * share)), speed: SPEED[k] * rng.range(0.9, 1.1) * (def ? DEF_RUSH : 1),
        rush: rush || undefined, blast: k === 'bomber' ? hp * 1.5 : undefined,
      });
    }
    if (force.barrel || (f.barrel && rng.chance(0.3))) {
      force.barrel = false;
      const p = pts[rng.int(0, count - 1)];
      // Attack: among the waiting pack. Defense: mid-field, on the wave's path.
      const bz = def ? at - rng.range(18, 28) : at + p.dz - 1.4;
      spawns.push({ k: 'barrel', x: p.x, z: bz, hp: dps() * focus(0.6) * 0.3, blast: (H / count) * 2, radius: 3.2 });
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

  /** A caged heavy ally. Much tougher than a crate: freeing it means giving up fire on the wave. */
  function cage(at: number): void {
    caged = true;
    force.guard = false;
    // The first cage a player meets is a little kinder.
    const secs = (def ? rng.range(2.5, 3.5) : rng.range(1.6, 2.4)) * (n === UNLOCKS.guard ? 0.8 : 1);
    spawns.push({
      k: 'crate', x: rng.pick([-3.2, 3.2]), z: at, hp: dps() * focus(1.1) * secs,
      dmg: Math.max(1, Math.round(Ng * 0.25)), reward: { t: 'guard' },
    });
  }
  const wantCage = (i: number): boolean => (force.guard && i >= 1) || (f.guard && !caged && i >= 2 && i < rows - 1 && rng.chance(0.14));

  function bossDef(stopZ: number): BossDef {
    // The boss walks in from 30 away; `T` is roughly how long that takes.
    const T = rng.range(26, 32);
    return {
      stopZ, z: stopZ + 30, hp: dps() * focus(2) * T * 0.55, drain: Math.max(2, Ng * 0.3), speed: 27.4 / T,
      minion: {
        every: rng.range(2.6, 3.4), count: clamp(2 + Math.floor(Math.sqrt(Ng) / 1.5), 2, 8),
        hp: dps() * 0.12, dmg: Math.max(1, Math.round(Ng * 0.04)), kind: f.runner && rng.chance(0.4) ? 'runner' : 'grunt',
      },
      slam: { every: rng.range(4.2, 5.2), warn: n >= 20 ? 1 : 1.15, hw: 2.2, frac: 0.2 },
      elite: { count: n >= 15 ? 3 : 2, hp: dps() * focus(0.95) * 1.3, dmg: Math.max(1, Math.round(Ng * 0.12)) },
    };
  }

  let boss$: BossDef | undefined;
  let length: number;
  if (def) {
    // Defense: everything is laid out by the squad position ("belt position")
    // at which it shows up. One row = a gate, a wave, and sometimes a drop.
    let a = 3;
    for (let i = 0; i < rows; i++) {
      const iv = rng.range(6.5, 8.5);
      z = a + 8;
      gateRow();
      waves.push(a);
      wave(i === rows - 1 ? 1.5 : 1, iv, true, a + VIEW);
      // Drops are reached a little after the row's gate.
      if (i > 0 && f.crate && (force.weapon || rng.chance(0.35))) crate(a + 14, true);
      else if (wantCage(i)) cage(a + 14);
      a += DEF_SPEED * iv;
    }
    const last = waves[waves.length - 1];
    if (boss) {
      boss$ = bossDef(last + DEF_SPEED * 9);
      length = boss$.stopZ + 12;
    } else {
      length = last + DEF_SPEED * 18;
    }
  } else {
    for (let i = 0; i < rows; i++) {
      gateRow();
      if (i > 0 && f.crate && (force.weapon || rng.chance(0.35))) {
        crate(z, true);
        z += 15 + rng.range(0, 4);
      }
      if (wantCage(i)) {
        // The cage stands at the head of the next pack.
        cage(z);
        z += 3;
      }
      z += wave(1, ATTACK_WINDOW, false, z) + 15 + rng.range(0, 5);
      if (n >= 9 && rng.chance(0.3)) z += wave(0.8, ATTACK_WINDOW, false, z) + 15 + rng.range(0, 5);
    }
    if (boss) {
      boss$ = bossDef(z + 6);
      length = boss$.stopZ + 12;
    } else {
      z += wave(1.35, ATTACK_WINDOW, false, z);
      length = z + 14;
    }
  }

  spawns.sort((p, q) => p.z - q.z);
  // Rough playing time, for sizing how long a guard stays.
  const secs = (def ? waves[waves.length - 1] / DEF_SPEED + 8 : (boss$ ? boss$.stopZ : length) / RUN_SPEED) + (boss$ ? 16 : 0);
  return {
    seed, mode, n, length, spawns, waves, boss: boss$, startTier: startTier(n), maxTier: tMax,
    hpScale: 1, bossScale: 1, par: Ng,
    guard: { secs: Math.round((secs / 3) * 10) / 10 },
    coinBase: 20 + 6 * n, biome: Math.floor((n - 1) / 10) + (def ? 2 : 0),
  };
}
