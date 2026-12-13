// The game simulation. Fixed timestep, no rendering, and no Math.sin/cos/pow,
// so a level plays out identically on every device. The fairness tuner runs
// this same code with a bot at the controls.

import { Rng, hashStr, mix } from '../core/rng';
import {
  AGGRO, DEF_SPEED, DT, MAX_GUARDS, MAX_SOLDIERS, RANGE, ROAD_HALF, RUN_SPEED, VIEW,
  type EnemyKind, type LevelDef, type Op, type Reward, type SimCfg, type SimEvent,
} from './types';
import { FIRE_HALF, MAX_BULLET_RATE, WEAPONS } from './weapons';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  r: number;
  aggro: boolean;
  off: number;
  hitT: number;
  blast: number;
  dead: boolean;
  /** Boss escort: the boss stays shielded while any of these is alive. */
  elite: boolean;
  // boss only
  minionT: number;
  sway: number;
  drainAcc: number;
  phase: number;
  slamT: number;
  slam2T: number;
  shield: boolean;
  shieldT: number;
}
/**
 * A heavy ally on loan: soaks up losses before any soldier falls and adds
 * fire, then leaves when its time is up.
 */
export interface Guard {
  hp: number;
  max: number;
  hitT: number;
  /** Seconds until it leaves. */
  left: number;
  dur: number;
  /** Freed from a cage, or called in by the player. */
  src: 'cage' | 'call';
}
/** A lane the boss is about to strike. */
export interface Hazard {
  x: number;
  hw: number;
  t: number;
  dur: number;
  frac: number;
}
export interface Bullet {
  x: number;
  z: number;
  vx: number;
  vz: number;
  dmg: number;
  left: number;
  splash: number;
  pierce: number;
  lastHit: number;
  tier: number;
}
export interface Pane {
  x: number;
  w: number;
  op: Op;
  vx: number;
  grow?: { per: number; step: number; max: number };
  hidden: boolean;
  prog: number;
  hitT: number;
}
export interface Gate {
  id: number;
  z: number;
  panes: Pane[];
  done: boolean;
  chosen: number;
}
export interface Crate {
  id: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  dmg: number;
  reward: Reward;
  hw: number;
  hitT: number;
  dead: boolean;
}
export interface Barrel {
  id: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  blast: number;
  radius: number;
  hitT: number;
  dead: boolean;
}

const RADIUS: Record<EnemyKind, number> = { grunt: 0.45, runner: 0.4, brute: 0.95, bomber: 0.55, boss: 2.0 };
const LAT_SPEED = 16;
const ACCEL = 14;
/** Share of the level's guard time each upgrade level buys; a freed guard gets CAGE_TIME. */
export const GUARD_TIME = [0.6, 0.75, 1];
export const CAGE_TIME = 0.75;
/** A guard fires like this share of the squad it stands with, and can take this share in losses. */
const GUARD_FIRE = 0.25;
const GUARD_HP = 0.35;
const SWAY = [1.6, 2.3, 3.1];
const SLAM_PACE = [1, 0.82, 0.66];
const MINION_PACE = [1, 0.85, 0.7];
const SHIELD_MAX = 7;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** What a gate does to an army of n, as a single comparable number. */
export function opValue(op: Op, n: number): number {
  switch (op.t) {
    case 'add': return n + op.v;
    case 'mul': return n * op.v;
    case 'div': return n / op.v;
    default: return n * (1 + op.v / 100);
  }
}

export class Sim {
  t = 0;
  z = 0;
  x = 0;
  targetX = 0;
  speed = RUN_SPEED;
  n: number;
  peak: number;
  tier: number;
  rateBuff = 1;
  dmgBuff = 1;
  coins = 0;
  kills = 0;
  lost = 0;
  status: 'run' | 'won' | 'lost' = 'run';
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  gates: Gate[] = [];
  crates: Crate[] = [];
  barrels: Barrel[] = [];
  guards: Guard[] = [];
  hazards: Hazard[] = [];
  events: SimEvent[] = [];
  boss: Enemy | null = null;
  bossDead = false;
  /** Defense: waves that have appeared so far. */
  wave = 0;
  /** The guard bought with medals can be called in once per level. */
  guardCalled = false;

  private si = 0;
  private shotAcc = 0;
  private rng: Rng;
  private nextId = 1;
  private booms: { x: number; z: number; dmg: number; radius: number }[] = [];
  private readonly headless: boolean;
  /** Level tuning times whatever the player's threat level adds. */
  private readonly hpMul: number;

  constructor(readonly def: LevelDef, readonly cfg: SimCfg) {
    this.n = this.peak = cfg.startSoldiers;
    this.tier = Math.min(def.maxTier, def.startTier + (cfg.tierBonus ?? 0));
    this.hpMul = def.hpScale * (cfg.hpMul ?? 1);
    this.rng = new Rng(mix(hashStr(def.seed), def.n + 7919));
    this.headless = !!cfg.headless;
  }

  /** Half-width of the squad on the road. */
  get hw(): number {
    return 0.55 + 0.17 * Math.sqrt(Math.min(this.n, 150));
  }

  /** What one guard adds, in soldiers' worth of fire. It scales with the squad it joins. */
  get guardPow(): number {
    return Math.max(2, Math.ceil(this.n * GUARD_FIRE));
  }

  /** Soldiers' worth of fire, guards included. */
  get firepower(): number {
    return this.n + this.guards.length * this.guardPow;
  }

  /** True while the bought guard is still waiting to be called. */
  get guardReady(): boolean {
    return !!this.cfg.guard && !this.guardCalled && this.status === 'run';
  }

  /** Player input: bring in the bought guard. Works once per level. */
  callGuard(): boolean {
    if (!this.guardReady) return false;
    this.guardCalled = true;
    const lvl = Math.min(this.cfg.guard!, GUARD_TIME.length);
    this.addGuard(this.def.guard.secs * GUARD_TIME[lvl - 1], 'call');
    this.emit({ t: 'guard', x: this.x, z: this.z + 2, src: 'call' });
    return true;
  }

  private emit(e: SimEvent): void {
    if (!this.headless) this.events.push(e);
  }

  private addGuard(secs: number, src: Guard['src']): void {
    if (this.guards.length >= MAX_GUARDS) return;
    const hp = Math.max(4, Math.round(this.n * GUARD_HP));
    this.guards.push({ hp, max: hp, hitT: -9, left: secs, dur: secs, src });
  }

  private stepGuards(): void {
    for (let i = this.guards.length - 1; i >= 0; i--) {
      const g = this.guards[i];
      g.left -= DT;
      if (g.left > 0) continue;
      this.guards.splice(i, 1);
      this.emit({ t: 'guardLeave', x: this.x, z: this.z + 1 });
    }
  }

  step(): void {
    if (this.status !== 'run') return;
    this.t += DT;
    this.move();
    this.spawn();
    this.stepGates();
    this.fire();
    this.stepBullets();
    this.stepEnemies();
    this.stepHazards();
    this.stepGuards();
    this.stepProps();
    this.flushBooms();
    this.sweep();
    if (this.n <= 0) {
      this.n = 0;
      this.status = 'lost';
    } else if (this.z >= this.def.length || this.cleared()) {
      this.status = 'won';
    }
    if (this.n > this.peak) this.peak = this.n;
  }

  /** Defense ends the moment the last attacker falls. */
  private cleared(): boolean {
    const d = this.def;
    return d.mode === 'defense' && this.si >= d.spawns.length && this.enemies.length === 0 && (!d.boss || this.bossDead);
  }

  private move(): void {
    let target = this.def.mode === 'defense' ? DEF_SPEED : RUN_SPEED;
    const b = this.def.boss;
    if (b && !this.bossDead && this.z >= b.stopZ) target = 0;
    this.speed += clamp(target - this.speed, -ACCEL * DT, ACCEL * DT);
    this.z += this.speed * DT;
    // A big squad keeps its centre further from the edge so it stays on the road.
    const lim = ROAD_HALF - clamp(this.hw * 0.75, 0.6, 2);
    this.targetX = clamp(this.targetX, -lim, lim);
    this.x += clamp(this.targetX - this.x, -LAT_SPEED * DT, LAT_SPEED * DT);
  }

  private spawn(): void {
    const sp = this.def.spawns;
    const k = this.hpMul;
    while (this.si < sp.length && sp[this.si].z <= this.z + VIEW) {
      const s = sp[this.si++];
      const id = this.nextId++;
      if (s.k === 'gate') {
        this.gates.push({
          id, z: s.z, done: false, chosen: -1,
          panes: s.panes.map((p) => ({
            x: p.x, w: p.w, op: { ...p.op }, vx: p.vx ?? 0,
            grow: p.grow ? { ...p.grow } : undefined, hidden: !!p.hidden, prog: 0, hitT: -9,
          })),
        });
      } else if (s.k === 'enemy') {
        this.addEnemy(s.kind, s.x, s.z, s.hp * k, s.dmg, s.speed, !!s.rush, (s.blast ?? 0) * k);
      } else if (s.k === 'crate') {
        this.crates.push({ id, x: s.x, z: s.z, hp: s.hp, maxHp: s.hp, dmg: s.dmg, reward: s.reward, hw: s.reward.t === 'guard' ? 1.1 : 0.9, hitT: -9, dead: false });
      } else {
        this.barrels.push({ id, x: s.x, z: s.z, hp: s.hp, maxHp: s.hp, blast: s.blast * k, radius: s.radius, hitT: -9, dead: false });
      }
    }
    const w = this.def.waves;
    while (this.wave < w.length && this.z >= w[this.wave]) {
      this.wave++;
      this.emit({ t: 'wave', i: this.wave, total: w.length });
    }
    const b = this.def.boss;
    if (b && !this.boss && !this.bossDead && b.z <= this.z + VIEW) {
      this.boss = this.addEnemy('boss', 0, b.z, b.hp * this.def.bossScale * (this.cfg.hpMul ?? 1), 0, b.speed, false, 0);
      this.boss.minionT = 1.5;
      this.boss.slamT = b.slam.every * 0.45;
    }
  }

  private addEnemy(kind: EnemyKind, x: number, z: number, hp: number, dmg: number, speed: number, rush: boolean, blast: number): Enemy {
    const e: Enemy = {
      id: this.nextId++, kind, x, z, hp, maxHp: hp, dmg, speed, r: RADIUS[kind],
      aggro: rush, off: x * 0.5, hitT: -9, blast, dead: false, elite: false,
      minionT: 0, sway: 1, drainAcc: 0, phase: 1, slamT: 0, slam2T: 0, shield: false, shieldT: 0,
    };
    this.enemies.push(e);
    return e;
  }

  private stepGates(): void {
    for (const g of this.gates) {
      if (g.done) continue;
      const vx = g.panes[0].vx;
      if (vx !== 0) {
        // The panes slide as one rigid piece, so they can never overlap.
        let lo = 1e9;
        let hi = -1e9;
        for (const p of g.panes) {
          lo = Math.min(lo, p.x - p.w / 2);
          hi = Math.max(hi, p.x + p.w / 2);
        }
        let dx = vx * DT;
        let flip = false;
        if (hi + dx > ROAD_HALF) { dx = ROAD_HALF - hi; flip = true; }
        else if (lo + dx < -ROAD_HALF) { dx = -ROAD_HALF - lo; flip = true; }
        for (const p of g.panes) {
          p.x += dx;
          p.vx = flip ? -vx : vx;
        }
      }
      if (this.z >= g.z) this.passGate(g);
    }
  }

  private passGate(g: Gate): void {
    g.done = true;
    let best = -1;
    let bd = 1e9;
    for (let i = 0; i < g.panes.length; i++) {
      const d = Math.abs(this.x - g.panes[i].x);
      if (d <= g.panes[i].w / 2 && d < bd) { bd = d; best = i; }
    }
    if (best < 0) return;
    g.chosen = best;
    const pane = g.panes[best];
    const op = pane.op;
    const before = opValue({ t: 'add', v: 0 }, this.n);
    const after = opValue(op, this.n);
    switch (op.t) {
      case 'add': this.n = Math.max(0, this.n + op.v); break;
      case 'mul': this.n = this.n * op.v; break;
      case 'div': this.n = Math.max(1, Math.ceil(this.n / op.v)); break;
      case 'rate': this.rateBuff *= 1 + op.v / 100; break;
      case 'dmg': this.dmgBuff *= 1 + op.v / 100; break;
    }
    if (this.n > MAX_SOLDIERS) this.n = MAX_SOLDIERS;
    this.emit({ t: 'gate', x: this.x, z: g.z, op: { ...op }, good: after >= before, hidden: pane.hidden });
    pane.hidden = false;
  }

  private fire(): void {
    const w = WEAPONS[this.tier - 1];
    const mul = this.cfg.rateMul * this.rateBuff;
    const n = this.firepower;
    const rate = Math.min(MAX_BULLET_RATE, n * w.rate * mul);
    if (rate <= 0) return;
    const dmg = (n * w.dps * this.cfg.dmgMul * this.dmgBuff * mul) / rate / w.pellets;
    this.shotAcc += rate * DT;
    const hw = Math.min(FIRE_HALF, this.hw * 0.85);
    while (this.shotAcc >= 1) {
      this.shotAcc -= 1;
      const x = this.x + (this.rng.next() * 2 - 1) * hw;
      for (let i = 0; i < w.pellets; i++) {
        this.bullets.push({
          x, z: this.z + 0.6,
          vx: w.spread > 0 ? (this.rng.next() * 2 - 1) * w.spread : 0,
          vz: w.speed, dmg, left: RANGE, splash: w.splash, pierce: w.pierce, lastHit: 0, tier: this.tier,
        });
      }
      this.emit({ t: 'shot', x, z: this.z });
    }
  }

  private stepBullets(): void {
    const bs = this.bullets;
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i];
      const z0 = b.z;
      const dz = b.vz * DT;
      b.z += dz;
      b.x += b.vx * DT;
      b.left -= dz;
      if (b.left <= 0 || b.x > ROAD_HALF + 0.5 || b.x < -ROAD_HALF - 0.5 || this.collide(b, z0)) {
        bs[i] = bs[bs.length - 1];
        bs.pop();
      }
    }
  }

  /** Returns true when the bullet is used up. */
  private collide(b: Bullet, z0: number): boolean {
    for (const g of this.gates) {
      if (g.done || g.z <= z0 || g.z > b.z) continue;
      for (const p of g.panes) {
        if (!p.grow || Math.abs(b.x - p.x) > p.w / 2) continue;
        p.prog += b.dmg;
        p.hitT = this.t;
        let grew = false;
        while (p.prog >= p.grow.per && p.op.v < p.grow.max) {
          p.prog -= p.grow.per;
          p.op.v = Math.min(p.grow.max, p.op.v + p.grow.step);
          grew = true;
        }
        if (grew) this.emit({ t: 'grow', x: p.x, z: g.z });
        return true;
      }
    }
    for (const c of this.crates) {
      if (c.dead || c.z + 0.5 < z0 || c.z - 0.5 > b.z || Math.abs(b.x - c.x) > c.hw) continue;
      if (b.splash > 0) return this.detonate(b);
      const d = Math.min(b.dmg, c.hp);
      this.hurtCrate(c, d);
      b.dmg -= d;
      if (b.dmg <= 1e-6) return true;
    }
    for (const br of this.barrels) {
      if (br.dead || br.z + 0.5 < z0 || br.z - 0.5 > b.z || Math.abs(b.x - br.x) > 0.6) continue;
      if (b.splash > 0) return this.detonate(b);
      const d = Math.min(b.dmg, br.hp);
      this.hurtBarrel(br, d);
      b.dmg -= d;
      if (b.dmg <= 1e-6) return true;
    }
    for (const e of this.enemies) {
      if (e.dead || e.id === b.lastHit || e.z + e.r < z0 || e.z - e.r > b.z || Math.abs(b.x - e.x) > e.r + 0.12) continue;
      if (b.splash > 0) return this.detonate(b);
      if (e.shield) {
        e.hitT = this.t;
        this.emit({ t: 'hit', x: e.x, z: e.z, big: true, shield: true });
        return true;
      }
      const d = Math.min(b.dmg, e.hp);
      this.hurt(e, d);
      if (b.pierce > 0) {
        b.pierce--;
        b.lastHit = e.id;
      } else {
        b.dmg -= d;
        if (b.dmg <= 1e-6) return true;
      }
    }
    return false;
  }

  private detonate(b: Bullet): boolean {
    this.booms.push({ x: b.x, z: b.z, dmg: b.dmg, radius: b.splash });
    return true;
  }

  private wake(e: Enemy): void {
    if (e.aggro) return;
    e.aggro = true;
    if (e.kind === 'boss') this.emit({ t: 'bossIn' });
  }

  private hurt(e: Enemy, d: number): void {
    if (e.dead) return;
    this.wake(e);
    if (e.shield) return;
    e.hp -= d;
    e.hitT = this.t;
    if (e.hp > 1e-6) {
      this.emit({ t: 'hit', x: e.x, z: e.z, big: e.kind === 'boss' });
      return;
    }
    e.dead = true;
    this.kills++;
    this.emit({ t: 'kill', x: e.x, z: e.z, kind: e.kind });
    if (e.blast > 0) this.booms.push({ x: e.x, z: e.z, dmg: e.blast, radius: 2.8 });
    if (e.kind === 'boss') {
      this.bossDead = true;
      this.boss = null;
      this.hazards.length = 0;
      this.emit({ t: 'bossDead', x: e.x, z: e.z });
      // The boss takes its escort down with it.
      for (const o of this.enemies) {
        if (!o.dead) {
          o.dead = true;
          this.emit({ t: 'kill', x: o.x, z: o.z, kind: o.kind });
        }
      }
    }
  }

  private hurtCrate(c: Crate, d: number): void {
    if (c.dead) return;
    c.hp -= d;
    c.hitT = this.t;
    if (c.hp > 1e-6) return;
    c.dead = true;
    const r = c.reward;
    if (r.t === 'weapon') {
      if (this.tier < this.def.maxTier) {
        this.tier++;
        this.emit({ t: 'weapon', tier: this.tier });
      } else {
        this.dmgBuff *= 1.2;
      }
    } else if (r.t === 'soldiers') {
      this.n = Math.min(MAX_SOLDIERS, this.n + r.v);
    } else if (r.t === 'rate') {
      this.rateBuff *= 1 + r.v / 100;
    } else if (r.t === 'guard') {
      this.addGuard(this.def.guard.secs * CAGE_TIME, 'cage');
      this.emit({ t: 'guard', x: c.x, z: c.z, src: 'cage' });
    } else {
      this.coins += r.v;
    }
    this.emit({ t: 'crate', x: c.x, z: c.z, reward: r });
  }

  private hurtBarrel(b: Barrel, d: number): void {
    if (b.dead) return;
    b.hp -= d;
    b.hitT = this.t;
    if (b.hp > 1e-6) return;
    b.dead = true;
    this.booms.push({ x: b.x, z: b.z, dmg: b.blast, radius: b.radius });
  }

  private flushBooms(): void {
    // Explosions can set off barrels and bombers, which queue more explosions.
    for (let i = 0; i < this.booms.length && i < 64; i++) {
      const bm = this.booms[i];
      const r2 = bm.radius * bm.radius;
      this.emit({ t: 'boom', x: bm.x, z: bm.z, radius: bm.radius });
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - bm.x;
        const dz = e.z - bm.z;
        const reach = bm.radius + e.r;
        if (dx * dx + dz * dz <= reach * reach) this.hurt(e, bm.dmg);
      }
      for (const br of this.barrels) {
        if (br.dead) continue;
        const dx = br.x - bm.x;
        const dz = br.z - bm.z;
        if (dx * dx + dz * dz <= r2) this.hurtBarrel(br, br.hp);
      }
      for (const c of this.crates) {
        if (c.dead) continue;
        const dx = c.x - bm.x;
        const dz = c.z - bm.z;
        if (dx * dx + dz * dz <= r2) this.hurtCrate(c, Math.min(c.hp, bm.dmg));
      }
    }
    this.booms.length = 0;
  }

  private lose(v: number, x: number, z: number): void {
    // Guards take the blow first.
    while (v > 0 && this.guards.length) {
      const g = this.guards[0];
      const a = Math.min(g.hp, v);
      g.hp -= a;
      v -= a;
      g.hitT = this.t;
      this.emit({ t: 'guardHit', x: this.x, z: this.z + 1, v: a });
      if (g.hp <= 1e-9) {
        this.guards.shift();
        this.emit({ t: 'guardDown', x: this.x, z: this.z + 1 });
      }
    }
    const real = Math.min(this.n, v);
    if (real <= 0) return;
    this.n -= real;
    this.lost += real;
    this.emit({ t: 'loss', x, z, v: real });
  }

  private stepEnemies(): void {
    const reach = Math.min(this.hw, 2.2);
    // Index loop: bosses add minions to the array while we walk it.
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead) continue;
      if (!e.aggro && e.z - this.z < AGGRO) this.wake(e);
      if (!e.aggro) continue;
      if (e.kind === 'boss') {
        this.stepBoss(e);
        continue;
      }
      e.z -= e.speed * DT;
      const d = e.z - this.z;
      // Attackers close in on the squad as they get near: there is no slipping
      // past them. Whatever reaches the line costs soldiers.
      const spread = clamp(e.off, -reach, reach) * (d > 10 ? 1 : 0.3 + 0.07 * d);
      const tx = clamp(this.x + spread, -ROAD_HALF + e.r, ROAD_HALF - e.r);
      const lat = (e.speed * 0.55 + (d < 8 ? (8 - d) * 1.5 : 0)) * DT;
      e.x += clamp(tx - e.x, -lat, lat);
      if (d <= 0.7) {
        this.lose(Math.max(1, Math.round((e.dmg * e.hp) / e.maxHp)), e.x, e.z);
        e.dead = true;
      }
    }
  }

  private stepBoss(e: Enemy): void {
    const b = this.def.boss!;
    const k = this.hpMul;
    const frac = e.hp / e.maxHp;
    const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (phase > e.phase) {
      // New phase: an escort arrives and the boss cannot be hurt while it lives.
      e.phase = phase;
      this.emit({ t: 'phase', p: phase });
      const c = b.elite.count;
      for (let i = 0; i < c; i++) {
        const x = clamp(e.x + (i - (c - 1) / 2) * 2.4, -ROAD_HALF + 1, ROAD_HALF - 1);
        this.addEnemy('brute', x, e.z - 2.5, b.elite.hp * k, b.elite.dmg, 2.1, true, 0).elite = true;
      }
      e.shield = true;
      e.shieldT = SHIELD_MAX;
      this.emit({ t: 'shield', on: true });
    }
    if (e.shield) {
      e.shieldT -= DT;
      let escort = false;
      for (const o of this.enemies) if (o.elite && !o.dead) { escort = true; break; }
      if (!escort || e.shieldT <= 0) {
        e.shield = false;
        this.emit({ t: 'shield', on: false });
      }
    }
    e.x += e.sway * SWAY[e.phase - 1] * DT;
    if (e.x > 3) e.sway = -1;
    else if (e.x < -3) e.sway = 1;
    if (e.z - this.z > 2.6) {
      e.z -= e.speed * (e.phase === 3 ? 1.25 : 1) * DT;
    } else {
      e.drainAcc += b.drain * DT;
      if (e.drainAcc >= 1) {
        const v = Math.floor(e.drainAcc);
        e.drainAcc -= v;
        this.lose(v, this.x, this.z + 1);
      }
    }
    e.minionT -= DT;
    if (e.minionT <= 0) {
      e.minionT = b.minion.every * MINION_PACE[e.phase - 1];
      const c = b.minion.count;
      for (let i = 0; i < c; i++) {
        const x = clamp(e.x + (i - (c - 1) / 2) * 1.2, -ROAD_HALF + 0.5, ROAD_HALF - 0.5);
        const speed = b.minion.kind === 'runner' ? 5 : 2.8;
        this.addEnemy(b.minion.kind, x, e.z - 2.2, b.minion.hp * k, b.minion.dmg, speed, true, 0);
      }
    }
    // Lane strikes. Phase 1 aims at the squad, phase 2 takes the squad's whole
    // side of the road, phase 3 does that and follows up on wherever it fled.
    e.slamT -= DT;
    if (e.slamT <= 0) {
      e.slamT = b.slam.every * SLAM_PACE[e.phase - 1];
      if (e.phase === 1) {
        this.warn(this.x, b.slam.hw);
      } else {
        const side = this.x > 0 || (this.x === 0 && this.rng.chance(0.5)) ? 1 : -1;
        this.warn(side * 2.6, 2.9);
        if (e.phase === 3) e.slam2T = 0.7;
      }
    }
    if (e.slam2T > 0) {
      e.slam2T -= DT;
      if (e.slam2T <= 0) this.warn(this.x, b.slam.hw);
    }
  }

  private warn(x: number, hw: number): void {
    const s = this.def.boss!.slam;
    this.hazards.push({ x, hw, t: s.warn, dur: s.warn, frac: s.frac });
    this.emit({ t: 'warn', x, hw });
  }

  private stepHazards(): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.t -= DT;
      if (h.t > 0) continue;
      this.hazards.splice(i, 1);
      const hit = Math.abs(this.x - h.x) < h.hw;
      this.emit({ t: 'slam', x: h.x, z: this.z, hw: h.hw, hit });
      if (hit) this.lose(Math.max(1, Math.ceil(this.n * h.frac)), this.x, this.z);
    }
  }

  private stepProps(): void {
    const hw = this.hw;
    for (const c of this.crates) {
      if (c.dead) continue;
      const d = c.z - this.z;
      if (d > 0.7) continue;
      if (d > -1 && Math.abs(c.x - this.x) <= Math.min(hw, 1.6) * 0.8 + c.hw) {
        this.lose(Math.max(1, Math.round((c.dmg * c.hp) / c.maxHp)), c.x, c.z);
        c.dead = true;
        this.emit({ t: 'crate', x: c.x, z: c.z, reward: null });
      } else if (d < -3) {
        c.dead = true;
      }
    }
    for (const b of this.barrels) {
      if (!b.dead && b.z - this.z < -3) b.dead = true;
    }
  }

  private sweep(): void {
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.crates.some((c) => c.dead)) this.crates = this.crates.filter((c) => !c.dead);
    if (this.barrels.some((b) => b.dead)) this.barrels = this.barrels.filter((b) => !b.dead);
    if (this.gates.length && this.gates[0].z < this.z - 6) this.gates.shift();
  }
}
