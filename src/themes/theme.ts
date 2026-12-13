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

export interface CreatureStyle {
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
  ui: { accent: string; accent2: string; ink: string };
  unitsName: string;
  enemyNames: Record<EnemyKind, string>;
  weapons: WeaponSkin[];
  unit: UnitStyle;
  enemies: Record<EnemyKind, CreatureStyle>;
  crate: { kind: 'box' | 'chest'; c1: string; c2: string; c3: string };
  barrel: { kind: 'barrel' | 'potion'; c1: string; c2: string; c3: string };
  biomes: Biome[];
  audio: ThemeAudio;
}
