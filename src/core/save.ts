// Everything the player owns lives in localStorage on the device. There is no
// server: moving progress between devices is done with a copy-paste code.

import type { GameMode } from '../sim/types';
import { randomSeed, hashStr } from './rng';
import { THREAT_MAX, THREAT_MIN } from './threat';

export type UpgradeId = 'sol' | 'dmg' | 'rate' | 'coin' | 'guard' | 'arsenal';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  max: number;
  /** Coins: scales with level. Medals: one fixed price per level. */
  cur: 'coin' | 'medal';
  base: number;
  prices?: number[];
  /** Human-readable effect at a given level. */
  effect: (lvl: number) => string;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'sol', name: 'Takviye', desc: 'Bölüme daha kalabalık başla', max: 5, cur: 'coin', base: 80, effect: (l) => `+${l} başlangıç` },
  { id: 'dmg', name: 'Hasar', desc: 'Her atış daha sert vurur', max: 10, cur: 'coin', base: 50, effect: (l) => `+%${l * 4} hasar` },
  { id: 'rate', name: 'Atış Hızı', desc: 'Daha sık ateş et', max: 10, cur: 'coin', base: 50, effect: (l) => `+%${l * 3} hız` },
  { id: 'coin', name: 'Ganimet', desc: 'Bölümlerden daha çok altın', max: 10, cur: 'coin', base: 40, effect: (l) => `+%${l * 10} altın` },
  {
    id: 'guard', name: 'Muhafız', desc: 'Bölümde bir kez, butonla çağır', max: 3, cur: 'medal', base: 0, prices: [2, 4, 6],
    effect: (l) => ['yok', 'bölümün 1/5’i kadar kalır', 'bölümün 1/4’ü kadar kalır', 'bölümün 1/3’ü kadar kalır'][l],
  },
  {
    id: 'arsenal', name: 'Cephanelik', desc: 'Bölüme bir üst silahla başla', max: 2, cur: 'medal', base: 0, prices: [3, 5],
    effect: (l) => (l ? `+${l} silah kademesi` : 'yok'),
  },
];

export function upgradeCost(def: UpgradeDef, lvl: number): number {
  if (def.prices) return def.prices[Math.min(lvl, def.prices.length - 1)];
  return Math.round((def.base * (1 + lvl) * (1 + 0.35 * lvl)) / 5) * 5;
}

/** Progress in one game mode. */
export interface Track {
  /** Highest level unlocked (the next one to beat). */
  level: number;
  /** Stars per level; index 0 is level 1. */
  stars: number[];
  /** Best score per level. */
  scores: number[];
  /** Threat level: rises with clean wins, see core/threat.ts. */
  threat: number;
  /** Highest threat level reached. */
  best: number;
}

/** One seed's progress: the two modes advance separately. */
export interface World {
  attack: Track;
  defense: Track;
}

export interface Save {
  v: 2;
  seed: string;
  worlds: Record<string, World>;
  mode: GameMode;
  coins: number;
  /** Earned from bosses; pays for the heavy upgrades. Shared by both modes. */
  medals: number;
  up: Record<UpgradeId, number>;
  theme: string;
  sfx: boolean;
  music: boolean;
  /** Intro cards already shown. */
  seen: string[];
}

const KEY = 'lag-save-v1';

const freshTrack = (): Track => ({ level: 1, stars: [], scores: [], threat: 0, best: 0 });
const freshWorld = (): World => ({ attack: freshTrack(), defense: freshTrack() });

export function freshSave(): Save {
  const seed = randomSeed();
  return {
    v: 2, seed, worlds: { [seed]: freshWorld() }, mode: 'attack', coins: 0, medals: 0,
    up: { sol: 0, dmg: 0, rate: 0, coin: 0, guard: 0, arsenal: 0 }, theme: 'soldier', sfx: true, music: true, seen: [],
  };
}

function int(v: unknown, lo: number, hi: number, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : dflt;
}

function track(raw: unknown): Track {
  if (!raw || typeof raw !== 'object') return freshTrack();
  const w = raw as Record<string, unknown>;
  const stars = Array.isArray(w.stars) ? w.stars.slice(0, 5000).map((s) => int(s, 0, 3, 0)) : [];
  const scores = Array.isArray(w.scores) ? w.scores.slice(0, 5000).map((s) => int(s, 0, 1e7, 0)) : [];
  const level = int(w.level, 1, 100000, 1);
  // Saves from before threat existed: a player who got this far was not being
  // pushed, so start them partway up instead of at zero.
  const threat = int(w.threat, THREAT_MIN, THREAT_MAX, Math.min(8, Math.floor((level - 1) / 3)));
  return { level, stars, scores, threat, best: int(w.best, Math.max(0, threat), THREAT_MAX, Math.max(0, threat)) };
}

/** Accepts anything and returns a well-formed save, or null if it is not one. */
export function sanitize(raw: unknown): Save | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if ((r.v !== 1 && r.v !== 2) || typeof r.seed !== 'string' || !r.seed || r.seed.length > 40) return null;
  const out = freshSave();
  out.seed = r.seed;
  out.worlds = {};
  const worlds = (r.worlds && typeof r.worlds === 'object' ? r.worlds : {}) as Record<string, unknown>;
  for (const k of Object.keys(worlds).slice(0, 50)) {
    if (k.length > 40) continue;
    const w = worlds[k] as Record<string, unknown> | null;
    if (!w || typeof w !== 'object') continue;
    // Version 1 had a single track per seed; that progress is attack-mode progress.
    out.worlds[k] = r.v === 1 ? { attack: track(w), defense: freshTrack() } : { attack: track(w.attack), defense: track(w.defense) };
  }
  if (!out.worlds[out.seed]) out.worlds[out.seed] = freshWorld();
  out.mode = r.mode === 'defense' ? 'defense' : 'attack';
  out.coins = int(r.coins, 0, 1e9, 0);
  out.medals = int(r.medals, 0, 1e6, 0);
  const up = (r.up && typeof r.up === 'object' ? r.up : {}) as Record<string, unknown>;
  for (const d of UPGRADES) out.up[d.id] = int(up[d.id], 0, d.max, 0);
  if (typeof r.theme === 'string' && r.theme.length < 30) out.theme = r.theme;
  out.sfx = r.sfx !== false;
  out.music = r.music !== false;
  // Version 1 kept level numbers here; they were all attack-mode intros.
  out.seen = Array.isArray(r.seen)
    ? r.seen.slice(0, 300).map((s) => (typeof s === 'number' ? `a${int(s, 0, 1000, 0)}` : typeof s === 'string' ? s.slice(0, 8) : '')).filter(Boolean)
    : [];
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

/** Progress for the current seed in the given mode (the save's own by default). */
export function trackOf(s: Save, mode: GameMode = s.mode): Track {
  let w = s.worlds[s.seed];
  if (!w) w = s.worlds[s.seed] = freshWorld();
  return w[mode];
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
