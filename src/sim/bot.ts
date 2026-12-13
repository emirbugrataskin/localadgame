// A simple autopilot. The fairness tuner uses it to check that a level can be
// beaten with good gate choices and cannot be beaten with bad ones.

import { opValue, type Sim } from './sim';
import { DT, RANGE, ROAD_HALF } from './types';

/** sloppy: picks the worse gate one time in three. */
export type BotMode = 'good' | 'bad' | 'sloppy';

/** Seconds before a gate at which the bot stops aiming and lines up for it. */
const COMMIT = 2.1;

function aim(sim: Sim, mode: BotMode): number {
  // 1. A gate is close: commit to a pane.
  const pace = Math.max(sim.speed, 1);
  for (const g of sim.gates) {
    const d = g.z - sim.z;
    if (g.done || d <= 0) continue;
    if (d > pace * COMMIT) break;
    const good = mode === 'good' || (mode === 'sloppy' && g.id % 3 !== 0);
    let pick = 0;
    let pv = good ? -1e18 : 1e18;
    for (let i = 0; i < g.panes.length; i++) {
      // Mystery panes are a gamble the tuner does not count on.
      if (g.panes[i].hidden) continue;
      const v = opValue(g.panes[i].op, sim.n);
      if (good ? v > pv : v < pv) { pv = v; pick = i; }
    }
    return g.panes[pick].x;
  }

  // 2. Otherwise aim at whatever matters most: the nearest attacker first.
  let tx = sim.x;
  let best = 1e9;
  for (const e of sim.enemies) {
    const d = e.z - sim.z;
    if (d < 0 || d > RANGE || e.shield) continue;
    const s = d - (e.aggro ? 8 : 0);
    if (s < best) { best = s; tx = e.x; }
  }
  if (mode !== 'bad') {
    for (const c of sim.crates) {
      // Cages are a bonus for the player; the tuner does not count on them.
      if (c.reward.t === 'guard') continue;
      const d = c.z - sim.z;
      if (d < 0 || d > RANGE - 4) continue;
      const s = d + 2;
      if (s < best) { best = s; tx = c.x; }
    }
    for (const b of sim.barrels) {
      const d = b.z - sim.z;
      if (d < 0 || d > RANGE) continue;
      let near = false;
      for (const e of sim.enemies) {
        const dx = e.x - b.x;
        const dz = e.z - b.z;
        if (dx * dx + dz * dz < b.radius * b.radius) { near = true; break; }
      }
      if (near && d - 4 < best) { best = d - 4; tx = b.x; }
    }
    // Pump up the most promising growing gate while nothing else is pressing.
    for (const g of sim.gates) {
      const d = g.z - sim.z;
      if (g.done || d <= pace * COMMIT || d > RANGE - 4) continue;
      let top = -1e18;
      let gx = 0;
      let any = false;
      for (const p of g.panes) {
        if (!p.grow || p.op.v >= p.grow.max) continue;
        any = true;
        if (p.grow.max > top) { top = p.grow.max; gx = p.x; }
      }
      if (any && d + 4 < best) { best = d + 4; tx = gx; }
    }
  }
  return tx;
}

export function botSteer(sim: Sim, mode: BotMode): void {
  const hw = sim.hw;
  const lim = ROAD_HALF - Math.min(2, Math.max(0.6, hw * 0.75));
  let tx = aim(sim, mode);

  // Do not walk into a crate that is not going to break in time.
  for (const c of sim.crates) {
    const d = c.z - sim.z;
    if (d < 0 || d > 4) continue;
    const reach = Math.min(hw, 1.6) * 0.8 + c.hw + 0.4;
    if (Math.abs(c.x - tx) < reach) tx = c.x > 0 ? c.x - reach : c.x + reach;
  }

  // Get out of lanes the boss is about to strike. This beats everything else.
  const hz = sim.hazards;
  if (hz.length) {
    let soon = hz[0];
    for (const h of hz) if (h.t < soon.t) soon = h;
    const clear = (x: number, all: boolean): boolean => {
      if (Math.abs(x - soon.x) < soon.hw + 0.05) return false;
      if (all) for (const h of hz) if (Math.abs(x - h.x) < h.hw + 0.05) return false;
      return true;
    };
    if (!clear(Math.max(-lim, Math.min(lim, tx)), true)) {
      let pick = tx;
      let score = 1e9;
      for (const h of hz) {
        for (const side of [-1, 1]) {
          const c = Math.max(-lim, Math.min(lim, h.x + side * (h.hw + 0.3)));
          if (!clear(c, false)) continue;
          // Prefer spots that are safe from every pending strike, then the nearest.
          const sc = Math.abs(c - sim.x) + (clear(c, true) ? 0 : 100);
          if (sc < score) { score = sc; pick = c; }
        }
      }
      tx = pick;
    }
  }
  sim.targetX = tx;
}

export interface BotResult {
  won: boolean;
  n: number;
  peak: number;
  lost: number;
  time: number;
}

export function runBot(sim: Sim, mode: BotMode, maxSeconds = 300): BotResult {
  const maxSteps = Math.floor(maxSeconds / DT);
  for (let i = 0; i < maxSteps && sim.status === 'run'; i++) {
    botSteer(sim, mode);
    sim.step();
  }
  return { won: sim.status === 'won', n: sim.n, peak: sim.peak, lost: sim.lost, time: sim.t };
}
