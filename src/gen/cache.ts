// Tuning a level takes a few bot playthroughs, so its result is remembered.
// Only the tuned numbers are stored; the level itself is regenerated from the
// seed every time.

import type { GameMode, LevelDef } from '../sim/types';
import { GEN_VERSION, generateLevel } from './level';
import { tuneLevel } from './tune';

type Tuned = [number, number, number];
const mem = new Map<string, Tuned>();

function key(seed: string, n: number, mode: GameMode): string {
  return `lag-tune-${GEN_VERSION}-${mode[0]}-${seed}-${n}`;
}

export function getLevel(seed: string, n: number, mode: GameMode): LevelDef {
  const k = key(seed, n, mode);
  let hit = mem.get(k);
  if (!hit) {
    try {
      const txt = localStorage.getItem(k);
      if (txt) {
        const v = JSON.parse(txt) as unknown;
        if (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) hit = v as Tuned;
      }
    } catch {
      // ignore
    }
  }
  if (hit) {
    mem.set(k, hit);
    return { ...generateLevel(seed, n, mode), hpScale: hit[0], bossScale: hit[1], par: hit[2] };
  }
  const def = tuneLevel(generateLevel(seed, n, mode));
  hit = [def.hpScale, def.bossScale, def.par];
  mem.set(k, hit);
  try {
    localStorage.setItem(k, JSON.stringify(hit));
  } catch {
    // ignore
  }
  return def;
}
