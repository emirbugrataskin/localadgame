// Everything the player owns lives in localStorage on the device. There is no
// server: moving progress between devices is done with a copy-paste code.

import { randomSeed, hashStr } from './rng';

export type UpgradeId = 'sol' | 'dmg' | 'rate' | 'coin';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  max: number;
  base: number;
  /** Human-readable effect at a given level. */
  effect: (lvl: number) => string;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'sol', name: 'Takviye', desc: 'Bölüme daha kalabalık başla', max: 5, base: 80, effect: (l) => `+${l} başlangıç` },
  { id: 'dmg', name: 'Hasar', desc: 'Her atış daha sert vurur', max: 10, base: 50, effect: (l) => `+%${l * 4} hasar` },
  { id: 'rate', name: 'Atış Hızı', desc: 'Daha sık ateş et', max: 10, base: 50, effect: (l) => `+%${l * 3} hız` },
  { id: 'coin', name: 'Ganimet', desc: 'Bölümlerden daha çok altın', max: 10, base: 40, effect: (l) => `+%${l * 10} altın` },
];

export function upgradeCost(def: UpgradeDef, lvl: number): number {
  return Math.round((def.base * (1 + lvl) * (1 + 0.35 * lvl)) / 5) * 5;
}

export interface World {
  /** Highest level unlocked (the next one to beat). */
  level: number;
  /** Stars per level; index 0 is level 1. */
  stars: number[];
}

export interface Save {
  v: 1;
  seed: string;
  worlds: Record<string, World>;
  coins: number;
  up: Record<UpgradeId, number>;
  theme: string;
  sfx: boolean;
  music: boolean;
  /** Feature intro levels already shown. */
  seen: number[];
}

const KEY = 'lag-save-v1';

export function freshSave(): Save {
  const seed = randomSeed();
  return {
    v: 1, seed, worlds: { [seed]: { level: 1, stars: [] } }, coins: 0,
    up: { sol: 0, dmg: 0, rate: 0, coin: 0 }, theme: 'soldier', sfx: true, music: true, seen: [],
  };
}

function int(v: unknown, lo: number, hi: number, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : dflt;
}

/** Accepts anything and returns a well-formed save, or null if it is not one. */
export function sanitize(raw: unknown): Save | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || typeof r.seed !== 'string' || !r.seed || r.seed.length > 40) return null;
  const out = freshSave();
  out.seed = r.seed;
  out.worlds = {};
  const worlds = (r.worlds && typeof r.worlds === 'object' ? r.worlds : {}) as Record<string, unknown>;
  for (const k of Object.keys(worlds).slice(0, 50)) {
    if (k.length > 40) continue;
    const w = worlds[k] as Record<string, unknown> | null;
    if (!w || typeof w !== 'object') continue;
    const stars = Array.isArray(w.stars) ? w.stars.slice(0, 5000).map((s) => int(s, 0, 3, 0)) : [];
    out.worlds[k] = { level: int(w.level, 1, 100000, 1), stars };
  }
  if (!out.worlds[out.seed]) out.worlds[out.seed] = { level: 1, stars: [] };
  out.coins = int(r.coins, 0, 1e9, 0);
  const up = (r.up && typeof r.up === 'object' ? r.up : {}) as Record<string, unknown>;
  for (const d of UPGRADES) out.up[d.id] = int(up[d.id], 0, d.max, 0);
  if (typeof r.theme === 'string' && r.theme.length < 30) out.theme = r.theme;
  out.sfx = r.sfx !== false;
  out.music = r.music !== false;
  out.seen = Array.isArray(r.seen) ? r.seen.slice(0, 100).map((s) => int(s, 0, 1000, 0)) : [];
  return out;
}

export function loadSave(): Save {
  try {
    const txt = localStorage.getItem(KEY);
    if (txt) {
      const s = sanitize(JSON.parse(txt));
      if (s) return s;
    }
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return freshSave();
}

export function storeSave(s: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage full or unavailable; the game still runs for this session.
  }
}

export function world(s: Save): World {
  let w = s.worlds[s.seed];
  if (!w) w = s.worlds[s.seed] = { level: 1, stars: [] };
  return w;
}

// --- Transfer code: "LAG1.<payload>.<check>"

function b64encode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64decode(code: string): string {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportCode(s: Save): string {
  const payload = b64encode(JSON.stringify(s));
  return `LAG1.${payload}.${hashStr(payload).toString(36)}`;
}

export function importCode(code: string): Save | null {
  const parts = code.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'LAG1') return null;
  if (hashStr(parts[1]).toString(36) !== parts[2]) return null;
  try {
    return sanitize(JSON.parse(b64decode(parts[1])));
  } catch {
    return null;
  }
}
