// Tuning a level takes a few bot playthroughs, so its result is remembered.
// Only the two tuned numbers are stored; the level itself is regenerated from
// the seed every time.

import type { LevelDef } from '../sim/types';
import { GEN_VERSION, generateLevel } from './level';
import { tuneLevel } from './tune';

const mem = new Map<string, [number, number]>();

function key(seed: string, n: number): string {
  return `lag-tune-${GEN_VERSION}-${seed}-${n}`;
}

export function getLevel(seed: string, n: number): LevelDef {
  const k = key(seed, n);
  let hit = mem.get(k);
  if (!hit) {
    try {
      const txt = localStorage.getItem(k);
      if (txt) {
        const v = JSON.parse(txt) as unknown;
        if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number') hit = [v[0], v[1]];
      }
    } catch {
      // ignore
    }
  }
  if (hit) {
    mem.set(k, hit);
    return { ...generateLevel(seed, n), hpScale: hit[0], par: hit[1] };
  }
  const def = tuneLevel(generateLevel(seed, n));
  mem.set(k, [def.hpScale, def.par]);
  try {
    localStorage.setItem(k, JSON.stringify([def.hpScale, def.par]));
  } catch {
    // ignore
  }
  return def;
}
