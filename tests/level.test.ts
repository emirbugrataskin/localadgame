import { describe, expect, it } from 'vitest';
import { hashStr } from '../src/core/rng';
import { GEN_VERSION, generateLevel, isBossLevel, maxTier, startTier } from '../src/gen/level';
import { buildLevel } from '../src/gen/tune';
import { runBot } from '../src/sim/bot';
import { Sim } from '../src/sim/sim';
import { BASE_SOLDIERS, ROAD_HALF, type LevelDef } from '../src/sim/types';

const SEEDS = ['ALFA-1234', 'KARTAL-77'];
const cfg = { startSoldiers: BASE_SOLDIERS, dmgMul: 1, rateMul: 1, headless: true };

function play(def: LevelDef, mode: 'good' | 'bad') {
  return runBot(new Sim(def, cfg), mode);
}

describe('level generator', () => {
  it('is a pure function of seed and level number', () => {
    for (const n of [1, 7, 23, 60]) {
      expect(generateLevel('ALFA-1234', n)).toEqual(generateLevel('ALFA-1234', n));
    }
    expect(generateLevel('ALFA-1234', 9)).not.toEqual(generateLevel('ALFA-1235', 9));
    expect(generateLevel('ALFA-1234', 9)).not.toEqual(generateLevel('ALFA-1234', 10));
  });

  it('keeps producing the same levels for existing seeds', () => {
    // A change here means players' worlds changed under them. If that is
    // intended, bump GEN_VERSION in src/gen/level.ts and update the values.
    const print = [1, 12, 40].map((n) => hashStr(JSON.stringify(generateLevel('ALFA-1234', n))));
    expect({ version: GEN_VERSION, print }).toEqual({ version: 1, print: FINGERPRINT });
  });

  it('builds well-formed levels far into the game', () => {
    for (const n of [1, 2, 5, 16, 50, 120, 400]) {
      const def = generateLevel('ALFA-1234', n);
      expect(def.length).toBeGreaterThan(100);
      expect(def.startTier).toBe(startTier(n));
      expect(def.maxTier).toBe(maxTier(n));
      expect(!!def.boss).toBe(isBossLevel(n));
      let prev = -1;
      for (const s of def.spawns) {
        expect(s.z).toBeGreaterThanOrEqual(prev);
        prev = s.z;
        if (s.k === 'gate') {
          expect(s.panes).toHaveLength(2);
          for (const p of s.panes) expect(Number.isFinite(p.op.v)).toBe(true);
        } else {
          expect(Math.abs(s.x)).toBeLessThanOrEqual(ROAD_HALF);
          expect(s.hp).toBeGreaterThan(0);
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
  it('makes every level beatable with good choices and not with bad ones', () => {
    for (const seed of SEEDS) {
      for (let n = 1; n <= 30; n++) {
        const def = buildLevel(seed, n);
        expect(play(def, 'good').won, `${seed} level ${n}: good choices should win`).toBe(true);
        if (n >= 4) expect(play(def, 'bad').won, `${seed} level ${n}: bad choices should lose`).toBe(false);
      }
    }
  }, 120_000);

  it('still holds deep into the game', () => {
    for (const n of [55, 90, 150]) {
      const def = buildLevel('ALFA-1234', n);
      expect(play(def, 'good').won, `level ${n}`).toBe(true);
      expect(play(def, 'bad').won, `level ${n}`).toBe(false);
    }
  }, 60_000);
});

describe('simulation', () => {
  it('plays out identically every time', () => {
    const def = buildLevel('ALFA-1234', 14);
    const a = play(def, 'good');
    const b = play(def, 'good');
    expect(a).toEqual(b);
  });

  it('ends: either the finish line or an empty squad', () => {
    const def = generateLevel('ALFA-1234', 8);
    const sim = new Sim(def, cfg);
    // Nobody steering.
    for (let i = 0; i < 60 * 300 && sim.status === 'run'; i++) sim.step();
    expect(sim.status).not.toBe('run');
  });
});

const FINGERPRINT: number[] = [2163825483, 286587262, 3925024386];
