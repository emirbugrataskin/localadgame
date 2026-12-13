import { describe, expect, it } from 'vitest';
import { hashStr } from '../src/core/rng';
import { GEN_VERSION, generateLevel, isBossLevel, maxTier, startTier } from '../src/gen/level';
import { buildLevel } from '../src/gen/tune';
import { botSteer, runBot } from '../src/sim/bot';
import { Sim } from '../src/sim/sim';
import { BASE_SOLDIERS, ROAD_HALF, VIEW, type GameMode, type LevelDef, type SimEvent } from '../src/sim/types';

const SEEDS = ['ALFA-1234', 'KARTAL-77'];
const MODES: GameMode[] = ['attack', 'defense'];
const cfg = { startSoldiers: BASE_SOLDIERS, dmgMul: 1, rateMul: 1, headless: true };

function play(def: LevelDef, mode: 'good' | 'bad') {
  return runBot(new Sim(def, cfg), mode);
}

describe('level generator', () => {
  it('is a pure function of seed, mode and level number', () => {
    for (const mode of MODES) {
      for (const n of [1, 7, 23, 60]) {
        expect(generateLevel('ALFA-1234', n, mode)).toEqual(generateLevel('ALFA-1234', n, mode));
      }
    }
    expect(generateLevel('ALFA-1234', 9)).not.toEqual(generateLevel('ALFA-1235', 9));
    expect(generateLevel('ALFA-1234', 9)).not.toEqual(generateLevel('ALFA-1234', 10));
    expect(generateLevel('ALFA-1234', 9, 'attack').spawns).not.toEqual(generateLevel('ALFA-1234', 9, 'defense').spawns);
  });

  it('keeps producing the same levels for existing seeds', () => {
    // A change here means players' worlds changed under them. If that is
    // intended, bump GEN_VERSION in src/gen/level.ts and update the values.
    const print = MODES.map((m) => [1, 12, 40].map((n) => hashStr(JSON.stringify(generateLevel('ALFA-1234', n, m)))));
    expect({ version: GEN_VERSION, print }).toEqual({ version: 3, print: FINGERPRINT });
  });

  it('builds well-formed levels far into the game, in both modes', () => {
    for (const mode of MODES) {
      for (const n of [1, 2, 5, 16, 50, 120, 400]) {
        const def = generateLevel('ALFA-1234', n, mode);
        expect(def.mode).toBe(mode);
        expect(def.length).toBeGreaterThan(60);
        expect(def.startTier).toBe(startTier(n));
        expect(def.maxTier).toBe(maxTier(n));
        expect(!!def.boss).toBe(isBossLevel(n));
        expect(def.waves.length > 0).toBe(mode === 'defense');
        let prev = -1e9;
        for (const s of def.spawns) {
          expect(s.z).toBeGreaterThanOrEqual(prev);
          prev = s.z;
          if (s.k === 'gate') {
            expect(s.panes).toHaveLength(2);
            for (const p of s.panes) expect(Number.isFinite(p.op.v)).toBe(true);
            // Panes sit side by side and, if they move, move together.
            const [l, r] = s.panes;
            expect(l.x + l.w / 2).toBeCloseTo(r.x - r.w / 2, 9);
            expect(l.vx).toBe(r.vx);
          } else {
            expect(Math.abs(s.x)).toBeLessThanOrEqual(ROAD_HALF);
            expect(s.hp).toBeGreaterThan(0);
          }
          if (s.k === 'enemy' && mode === 'defense') expect(s.rush).toBe(true);
        }
      }
    }
  });

  it('unlocks weapons in order and never starts above the cap', () => {
    for (let n = 1; n <= 200; n++) {
      expect(maxTier(n)).toBeGreaterThanOrEqual(maxTier(Math.max(1, n - 1)));
      expect(startTier(n)).toBeLessThanOrEqual(maxTier(n));
    }
  });
});

describe('fairness tuner', () => {
  for (const mode of MODES) {
    it(`${mode}: every level is beatable with good choices and not with bad ones`, () => {
      for (const seed of SEEDS) {
        for (let n = 1; n <= 30; n++) {
          const def = buildLevel(seed, n, mode);
          expect(play(def, 'good').won, `${seed} ${mode} ${n}: good choices should win`).toBe(true);
          if (n >= 4) expect(play(def, 'bad').won, `${seed} ${mode} ${n}: bad choices should lose`).toBe(false);
        }
      }
    }, 180_000);

    it(`${mode}: a well-played level still costs soldiers more often than not`, () => {
      let costly = 0;
      let total = 0;
      for (const seed of SEEDS) {
        for (let n = 6; n <= 30; n++) {
          const r = play(buildLevel(seed, n, mode), 'good');
          total++;
          if (r.lost > 0) costly++;
          // ...but never most of the army.
          expect(r.lost, `${seed} ${mode} ${n}`).toBeLessThan(r.peak * 0.5);
        }
      }
      expect(costly / total).toBeGreaterThan(0.6);
    }, 180_000);

    it(`${mode}: still holds deep into the game`, () => {
      for (const n of [55, 90, 150]) {
        const def = buildLevel('ALFA-1234', n, mode);
        expect(play(def, 'good').won, `${mode} ${n}`).toBe(true);
        expect(play(def, 'bad').won, `${mode} ${n}`).toBe(false);
      }
    }, 120_000);
  }
});

/** A bare road to place test props on. */
function bare(over: Partial<LevelDef> = {}): LevelDef {
  return {
    seed: 'TEST', mode: 'attack', n: 1, length: 400, spawns: [], waves: [], startTier: 1, maxTier: 1,
    hpScale: 1, bossScale: 1, par: 1, guard: { secs: 80 }, coinBase: 0, biome: 0, ...over,
  };
}
const loud = { startSoldiers: 20, dmgMul: 1, rateMul: 1 };

describe('simulation', () => {
  it('plays out identically every time', () => {
    for (const mode of MODES) {
      const def = buildLevel('ALFA-1234', 14, mode);
      expect(play(def, 'good')).toEqual(play(def, 'good'));
    }
  });

  it('ends: either the finish line or an empty squad', () => {
    for (const mode of MODES) {
      const sim = new Sim(generateLevel('ALFA-1234', 8, mode), cfg);
      // Nobody steering.
      for (let i = 0; i < 60 * 300 && sim.status === 'run'; i++) sim.step();
      expect(sim.status).not.toBe('run');
    }
  });

  it('lets no attacker slip past: whatever reaches the line costs soldiers', () => {
    // One tough enemy on the far left; the squad hugs the far right and never shoots it.
    const def = bare({ spawns: [{ k: 'enemy', kind: 'grunt', x: -4.4, z: 40, hp: 1e9, dmg: 7, speed: 2.6 }] });
    const sim = new Sim(def, loud);
    for (let i = 0; i < 60 * 20 && sim.enemies.length + (sim.z < 5 ? 1 : 0) > 0; i++) {
      sim.targetX = 4.4;
      sim.step();
    }
    expect(sim.enemies).toHaveLength(0);
    expect(sim.n).toBe(20 - 7);
  });

  it('reaches anything on screen with every weapon', () => {
    for (let tier = 1; tier <= 6; tier++) {
      const def = bare({ startTier: tier, maxTier: tier, spawns: [{ k: 'enemy', kind: 'brute', x: 0, z: VIEW - 1, hp: 1e9, dmg: 1, speed: 0.01 }] });
      const sim = new Sim(def, loud);
      sim.step();
      const first = sim.enemies[0];
      const far = first.z - sim.z;
      // Two seconds is enough for the slowest projectile to cross the screen.
      for (let i = 0; i < 120 && first.hp === first.maxHp; i++) sim.step();
      expect(far).toBeGreaterThan(45);
      expect(first.hp, `tier ${tier}`).toBeLessThan(first.maxHp);
    }
  });

  it('slides the panes of a moving gate as one piece', () => {
    const def = bare({
      spawns: [{ k: 'gate', z: 120, panes: [{ x: -1.5, w: 3, op: { t: 'add', v: 5 }, vx: 3.1 }, { x: 1.5, w: 3, op: { t: 'add', v: -5 }, vx: 3.1 }] }],
    });
    const sim = new Sim(def, loud);
    let lo = 1e9;
    let hi = -1e9;
    for (let i = 0; i < 60 * 30 && sim.gates.length === 0; i++) sim.step();
    for (let i = 0; i < 60 * 20 && sim.gates[0] && !sim.gates[0].done; i++) {
      sim.step();
      const [l, r] = sim.gates[0].panes;
      expect(r.x - l.x).toBeCloseTo(3, 9);
      expect(l.x - 1.5).toBeGreaterThanOrEqual(-ROAD_HALF - 1e-9);
      expect(r.x + 1.5).toBeLessThanOrEqual(ROAD_HALF + 1e-9);
      lo = Math.min(lo, l.x);
      hi = Math.max(hi, l.x);
    }
    // It really did travel from one side of the road to the other.
    expect(hi - lo).toBeGreaterThan(3.5);
  });

  it('has guards take losses before any soldier falls', () => {
    const def = bare({
      spawns: [
        { k: 'crate', x: 0, z: 30, hp: 1, dmg: 1, reward: { t: 'guard' } },
        { k: 'enemy', kind: 'grunt', x: 0, z: 90, hp: 1e9, dmg: 6, speed: 2.6 },
        { k: 'enemy', kind: 'grunt', x: 0, z: 130, hp: 1e9, dmg: 9, speed: 2.6 },
      ],
    });
    const sim = new Sim(def, loud);
    const seen: SimEvent['t'][] = [];
    for (let i = 0; i < 60 * 40 && sim.z < 200; i++) {
      sim.step();
      for (const e of sim.events) if (e.t === 'guard' || e.t === 'guardDown') seen.push(e.t);
      sim.events.length = 0;
      if (sim.enemies.length === 1 && sim.guards.length === 1 && sim.z > 95) {
        // First hit landed: the guard (7, a third of the squad) soaked all 6.
        expect(sim.n).toBe(20);
        expect(sim.guards[0].hp).toBe(1);
      }
    }
    // Second hit of 9: the guard's last point, then 8 soldiers.
    expect(seen).toEqual(['guard', 'guardDown']);
    expect(sim.n).toBe(12);
  });

  it('lends guards for a while: a freed one comes by itself, a bought one when called, once', () => {
    const def = bare({ guard: { secs: 12 }, spawns: [{ k: 'crate', x: 0, z: 30, hp: 1, dmg: 1, reward: { t: 'guard' } }] });
    // No upgrade: nothing to call.
    const plain = new Sim(def, loud);
    expect(plain.guardReady).toBe(false);
    expect(plain.callGuard()).toBe(false);

    const sim = new Sim(def, { ...loud, guard: 3 });
    expect(sim.guards).toHaveLength(0);
    expect(sim.firepower).toBe(20);
    expect(sim.callGuard()).toBe(true);
    expect(sim.callGuard()).toBe(false);
    expect(sim.guards.map((g) => [g.src, g.dur])).toEqual([['call', 12]]);
    // A guard fires like a quarter of the squad it stands with.
    expect(sim.firepower).toBe(25);
    let freedAt = -1;
    const left: number[] = [];
    for (let i = 0; i < 60 * 30; i++) {
      sim.step();
      for (const e of sim.events) {
        if (e.t === 'guard' && e.src === 'cage') freedAt = sim.t;
        if (e.t === 'guardLeave') left.push(sim.t);
      }
      sim.events.length = 0;
    }
    // The freed guard stays three quarters of the guard time (9 s) from when it
    // was freed; the called one its full 12 s.
    expect(freedAt).toBeGreaterThan(0);
    expect(freedAt).toBeLessThan(3);
    expect(left).toHaveLength(2);
    expect(left[0]).toBeCloseTo(freedAt + 9, 1);
    expect(left[1]).toBeCloseTo(12, 1);
    expect(sim.guards).toHaveLength(0);
    expect(sim.firepower).toBe(sim.n);
  });

  it('keeps a mystery pane secret until the squad walks through it', () => {
    const def = bare({
      spawns: [{ k: 'gate', z: 30, panes: [{ x: -2.5, w: 5, op: { t: 'add', v: 4 } }, { x: 2.5, w: 5, op: { t: 'add', v: 33 }, hidden: true }] }],
    });
    const sim = new Sim(def, loud);
    let seen: SimEvent | undefined;
    for (let i = 0; i < 60 * 8; i++) {
      sim.targetX = 2.5;
      // The bots never count on it: both go for the pane they can read.
      if (sim.gates[0] && !sim.gates[0].done && sim.gates[0].z - sim.z < 5) {
        const probe = new Sim(def, loud);
        probe.z = sim.z; probe.gates = sim.gates;
        botSteer(probe, 'bad');
        expect(probe.targetX).toBeLessThan(0);
      }
      sim.step();
      for (const e of sim.events) if (e.t === 'gate') seen = e;
      sim.events.length = 0;
    }
    expect(seen).toMatchObject({ t: 'gate', hidden: true, good: true, op: { t: 'add', v: 33 } });
    expect(sim.n).toBe(53);
  });

  it('scales enemy health with the player-side multiplier', () => {
    const def = bare({ hpScale: 1.5, spawns: [{ k: 'enemy', kind: 'grunt', x: 0, z: 20, hp: 10, dmg: 1, speed: 1 }] });
    const sim = new Sim(def, { ...loud, hpMul: 1.2 });
    sim.step();
    expect(sim.enemies[0].maxHp).toBeCloseTo(18, 9);
  });

  it('makes the boss punish a squad that stays in a marked lane', () => {
    const def = buildLevel('ALFA-1234', 5);
    const run = (dodge: boolean): { hits: number; phases: number; won: boolean } => {
      const sim = new Sim(def, { startSoldiers: BASE_SOLDIERS, dmgMul: 1, rateMul: 1 });
      let hits = 0;
      let phases = 1;
      for (let i = 0; i < 60 * 300 && sim.status === 'run'; i++) {
        botSteer(sim, 'good');
        if (!dodge && sim.hazards.length) sim.targetX = sim.x;
        sim.step();
        for (const e of sim.events) {
          if (e.t === 'slam' && e.hit) hits++;
          if (e.t === 'phase') phases = e.p;
        }
        sim.events.length = 0;
      }
      return { hits, phases, won: sim.status === 'won' };
    };
    expect(run(true)).toEqual({ hits: 0, phases: 3, won: true });
    const stood = run(false);
    expect(stood.hits).toBeGreaterThan(2);
    expect(stood.won).toBe(false);
  });
});

const FINGERPRINT: number[][] = [
  [2550299714, 3535295309, 1848980571],
  [4161258009, 2286000378, 240987549],
];
