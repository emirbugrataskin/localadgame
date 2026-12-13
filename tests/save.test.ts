import { describe, expect, it } from 'vitest';
import { UPGRADES, exportCode, freshSave, importCode, sanitize, upgradeCost } from '../src/core/save';

describe('save transfer code', () => {
  it('round-trips a save', () => {
    const s = freshSave();
    s.coins = 1234;
    s.up.dmg = 3;
    s.medals = 5;
    s.up.guard = 2;
    s.mode = 'defense';
    s.seen = ['mul', 'def', 'w2'];
    s.worlds[s.seed] = { attack: { level: 17, stars: [3, 2, 1], scores: [900, 0, 450], threat: 6, best: 9 }, defense: { level: 6, stars: [1, 3], scores: [], threat: -2, best: 1 } };
    s.worlds['ŞAHİN-1'] = { attack: { level: 4, stars: [3], scores: [120], threat: 0, best: 0 }, defense: { level: 1, stars: [], scores: [], threat: 0, best: 0 } };
    const back = importCode(exportCode(s));
    expect(back).toEqual(s);
  });

  it('rejects damaged or foreign codes', () => {
    const code = exportCode(freshSave());
    expect(importCode('')).toBeNull();
    expect(importCode('hello')).toBeNull();
    expect(importCode(code.slice(0, -1) + (code.endsWith('a') ? 'b' : 'a'))).toBeNull();
    const parts = code.split('.');
    expect(importCode(`${parts[0]}.${parts[1].slice(0, -2)}.${parts[2]}`)).toBeNull();
  });

  it('clamps values instead of trusting them', () => {
    const s = sanitize({
      v: 2, seed: 'X', coins: -50, medals: 1e12, mode: 'sideways', up: { dmg: 999, sol: 'lots', guard: 7 },
      worlds: { X: { attack: { level: 0, stars: [9, -1, 2] } } },
    });
    expect(s).not.toBeNull();
    expect(s!.coins).toBe(0);
    expect(s!.medals).toBe(1e6);
    expect(s!.mode).toBe('attack');
    expect(s!.up.dmg).toBe(UPGRADES.find((u) => u.id === 'dmg')!.max);
    expect(s!.up.guard).toBe(3);
    expect(s!.up.sol).toBe(0);
    expect(s!.worlds.X).toEqual({ attack: { level: 1, stars: [3, 0, 2], scores: [], threat: 0, best: 0 }, defense: { level: 1, stars: [], scores: [], threat: 0, best: 0 } });
    expect(sanitize({ v: 3, seed: 'X' })).toBeNull();
    expect(sanitize(null)).toBeNull();
  });

  it('carries a version 1 save over as attack-mode progress', () => {
    const s = sanitize({
      v: 1, seed: 'ESKI-1', coins: 320, up: { sol: 2, dmg: 4, rate: 1, coin: 0 }, theme: 'fantasy', sfx: false, music: true, seen: [2, 5],
      worlds: { 'ESKI-1': { level: 16, stars: [3, 3, 2] } },
    });
    expect(s).not.toBeNull();
    expect(s!.v).toBe(2);
    // Progress made before threat existed starts partway up the ladder.
    expect(s!.worlds['ESKI-1']).toEqual({ attack: { level: 16, stars: [3, 3, 2], scores: [], threat: 5, best: 5 }, defense: { level: 1, stars: [], scores: [], threat: 0, best: 0 } });
    expect(s!.coins).toBe(320);
    expect(s!.medals).toBe(0);
    expect(s!.up).toEqual({ sol: 2, dmg: 4, rate: 1, coin: 0, guard: 0, arsenal: 0 });
    expect(s!.theme).toBe('fantasy');
    expect(s!.sfx).toBe(false);
  });

  it('prices upgrades so each step costs more than the last', () => {
    for (const d of UPGRADES) {
      for (let l = 1; l < d.max; l++) expect(upgradeCost(d, l)).toBeGreaterThan(upgradeCost(d, l - 1));
    }
  });
});
