// A simple autopilot. The fairness tuner uses it to check that a level can be
// beaten with good gate choices and cannot be beaten with bad ones.

import { opValue, type Sim } from './sim';
import { DT, ROAD_HALF } from './types';
import { WEAPONS } from './weapons';

/** sloppy: picks the worse gate one time in three. */
export type BotMode = 'good' | 'bad' | 'sloppy';

export function botSteer(sim: Sim, mode: BotMode): void {
  const hw = sim.hw;

  // 1. A gate is close: commit to a pane.
  for (const g of sim.gates) {
    const d = g.z - sim.z;
    if (g.done || d <= 0) continue;
    if (d > 15) break;
    const good = mode === 'good' || (mode === 'sloppy' && g.id % 3 !== 0);
    let pick = 0;
    let pv = good ? -1e18 : 1e18;
    for (let i = 0; i < g.panes.length; i++) {
      const v = opValue(g.panes[i].op, sim.n);
      if (good ? v > pv : v < pv) { pv = v; pick = i; }
    }
    sim.targetX = g.panes[pick].x;
    return;
  }

  // 2. Otherwise aim at whatever matters most.
  const range = WEAPONS[sim.tier - 1].range;
  let tx = sim.x;
  let best = 1e9;
  for (const e of sim.enemies) {
    const d = e.z - sim.z;
    if (d < 0 || d > range + 6) continue;
    const s = d - (e.aggro ? 8 : 0);
    if (s < best) { best = s; tx = e.x; }
  }
  if (mode !== 'bad') {
    for (const c of sim.crates) {
      const d = c.z - sim.z;
      if (d < 0 || d > range + 4) continue;
      const s = d + 2;
      if (s < best) { best = s; tx = c.x; }
    }
    for (const b of sim.barrels) {
      const d = b.z - sim.z;
      if (d < 0 || d > range) continue;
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
      if (g.done || d <= 15 || d > range + 4) continue;
      let top = -1e18;
      let gx = 0;
      let any = false;
      for (const p of g.panes) {
        if (!p.grow) continue;
        any = true;
        if (p.grow.max > top) { top = p.grow.max; gx = p.x; }
      }
      if (any && d + 4 < best) { best = d + 4; tx = gx; }
    }
  }

  // 3. Do not walk into a crate that is not going to break in time.
  for (const c of sim.crates) {
    const d = c.z - sim.z;
    if (d < 0 || d > 4) continue;
    const reach = Math.min(hw, 1.6) * 0.8 + c.hw + 0.4;
    if (Math.abs(c.x - tx) < reach) {
      tx = c.x > 0 ? c.x - reach : c.x + reach;
      if (tx < -ROAD_HALF + 0.6 || tx > ROAD_HALF - 0.6) tx = c.x > 0 ? c.x - reach : c.x + reach;
    }
  }
  sim.targetX = tx;
}

export interface BotResult {
  won: boolean;
  n: number;
  peak: number;
  time: number;
}

export function runBot(sim: Sim, mode: BotMode, maxSeconds = 240): BotResult {
  const maxSteps = Math.floor(maxSeconds / DT);
  for (let i = 0; i < maxSteps && sim.status === 'run'; i++) {
    botSteer(sim, mode);
    sim.step();
  }
  return { won: sim.status === 'won', n: sim.n, peak: sim.peak, time: sim.t };
}
