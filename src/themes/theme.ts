// A theme dresses the abstract game roles (unit, enemy kinds, weapon tiers,
// crate, barrel, biome) with looks, names and sound. Game logic never reads it.

import type { EnemyKind } from '../sim/types';

export interface BulletStyle {
  kind: 'tracer' | 'orb' | 'rocket' | 'beam';
  color: string;
  glow: string;
  len: number;
  w: number;
}

export interface UnitStyle {
  cloth: string;
  clothDark: string;
  pack: string;
  skin: string;
  head: 'helmet' | 'hat' | 'cap';
  headColor: string;
  headAccent: string;
  body: 'trim' | 'robe';
  weapon: 'gun' | 'staff';
}

/** Which drawing routine builds the creature; each has its own silhouette. */
export type CreatureShape = 'goblin' | 'zombie' | 'hound' | 'hulk' | 'lord';

export interface CreatureStyle {
  shape: CreatureShape;
  body: string;
  dark: string;
  belly: string;
  eye: string;
  /** Overall size multiplier; 1 is roughly soldier height. */
  size: number;
  /** Body width multiplier. */
  wide: number;
  horns?: string;
  ears?: boolean;
  spikes?: string;
  tusks?: boolean;
  crown?: string;
  bomb?: string;
  rags?: string;
  /** Clothing: a zombie's shirt, a hulk's trousers, a lord's cape. */
  cloth?: string;
  hair?: string;
  /** Zombie: wears a sealed suit; this is the visor colour. */
  mask?: string;
  /** Hound: carries a small rider of this colour. */
  rider?: string;
  glow?: string;
  club?: string;
}

/** The heavy ally. Seen from behind, like the squad. */
export interface GuardStyle {
  kind: 'heavy' | 'golem';
  body: string;
  dark: string;
  accent: string;
  glow: string;
}

export interface DecorSpec {
  t: 'pine' | 'tree' | 'rock' | 'cactus' | 'bush' | 'mushroom' | 'crystal' | 'ruin';
  c1: string;
  c2: string;
  h: number;
}

export interface Biome {
  name: string;
  skyTop: string;
  skyBot: string;
  ground: string;
  groundAlt: string;
  road: string;
  roadAlt: string;
  edge: string;
  line: string;
  decor: DecorSpec[];
}

export interface WeaponSkin {
  name: string;
  bullet: BulletStyle;
  /** Length of the weapon drawn on the unit, in world units. */
  len: number;
  color: string;
  tip: string;
}

export interface ThemeAudio {
  /** MIDI note of the scale root. */
  root: number;
  scale: number[];
  tempo: number;
  lead: OscillatorType;
  bass: OscillatorType;
  shot: 'gun' | 'zap';
}

export interface Theme {
  id: string;
  name: string;
  desc: string;
  ui: {
    accent: string;
    accent2: string;
    ink: string;
    /** CSS font families: headings and in-game numbers, and running text. */
    display: string;
    text: string;
    /** Face for figures on gates and counters; must be unmistakable at a glance. */
    num: string;
    /** Set in-game labels in capitals (blackletter is unreadable that way). */
    caps: boolean;
  };
  unitsName: string;
  guardName: string;
  enemyNames: Record<EnemyKind, string>;
  weapons: WeaponSkin[];
  unit: UnitStyle;
  enemies: Record<EnemyKind, CreatureStyle>;
  guard: GuardStyle;
  /** The wall the squad holds in defense mode. */
  barricade: { kind: 'sandbag' | 'palisade'; c1: string; c2: string; c3: string };
  crate: { kind: 'box' | 'chest'; c1: string; c2: string; c3: string };
  barrel: { kind: 'barrel' | 'potion'; c1: string; c2: string; c3: string };
  biomes: Biome[];
  audio: ThemeAudio;
}
