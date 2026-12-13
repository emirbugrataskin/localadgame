import { describe, expect, it } from 'vitest';
import { UPGRADES, exportCode, freshSave, importCode, sanitize, upgradeCost } from '../src/core/save';

describe('save transfer code', () => {
  it('round-trips a save', () => {
    const s = freshSave();
    s.coins = 1234;
    s.up.dmg = 3;
    s.worlds[s.seed] = { level: 17, stars: [3, 2, 1] };
    s.worlds['ŞAHİN-1'] = { level: 4, stars: [3] };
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
    const s = sanitize({ v: 1, seed: 'X', coins: -50, up: { dmg: 999, sol: 'lots' }, worlds: { X: { level: 0, stars: [9, -1, 2] } } });
    expect(s).not.toBeNull();
    expect(s!.coins).toBe(0);
    expect(s!.up.dmg).toBe(UPGRADES.find((u) => u.id === 'dmg')!.max);
    expect(s!.up.sol).toBe(0);
    expect(s!.worlds.X).toEqual({ level: 1, stars: [3, 0, 2] });
    expect(sanitize({ v: 2, seed: 'X' })).toBeNull();
    expect(sanitize(null)).toBeNull();
  });

  it('prices upgrades so each step costs more than the last', () => {
    for (const d of UPGRADES) {
      for (let l = 1; l < d.max; l++) expect(upgradeCost(d, l)).toBeGreaterThan(upgradeCost(d, l - 1));
    }
  });
});
