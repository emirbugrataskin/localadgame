// Shared data shapes for level definitions and the running simulation.
// Nothing in here knows about themes or drawing: a "tier 3 weapon" is a rifle
// in one theme and a fire staff in another.

export const ROAD_HALF = 5;
export const VIEW = 48; // how far ahead things come into existence
export const AGGRO = 32; // distance at which idle enemies start charging
export const RUN_SPEED = 7;
export const HOLD_SPEED = 1.2;
export const DT = 1 / 60;
export const BASE_SOLDIERS = 5;
export const MAX_SOLDIERS = 9999;

export type EnemyKind = 'grunt' | 'runner' | 'brute' | 'bomber' | 'boss';

/** add: v may be negative. rate/dmg: v is a percentage. */
export interface Op {
  t: 'add' | 'mul' | 'div' | 'rate' | 'dmg';
  v: number;
}

export interface PaneDef {
  x: number;
  w: number;
  op: Op;
  /** Lateral speed; the pane bounces between the road edges. */
  vx?: number;
  /** Shooting the pane raises its value: every `per` damage adds `step`, up to `max`. */
  grow?: { per: number; step: number; max: number };
}

export type Reward = { t: 'weapon' } | { t: 'soldiers'; v: number } | { t: 'coins'; v: number } | { t: 'rate'; v: number };

export interface GateSpawn {
  k: 'gate';
  z: number;
  panes: PaneDef[];
}
export interface EnemySpawn {
  k: 'enemy';
  z: number;
  x: number;
  kind: EnemyKind;
  hp: number;
  /** Soldiers lost if it reaches the squad at full health. */
  dmg: number;
  speed: number;
  /** Charges as soon as it appears instead of waiting for the squad. */
  rush?: boolean;
  /** Bombers: damage dealt to nearby enemies when they die. */
  blast?: number;
}
export interface CrateSpawn {
  k: 'crate';
  z: number;
  x: number;
  hp: number;
  dmg: number;
  reward: Reward;
}
export interface BarrelSpawn {
  k: 'barrel';
  z: number;
  x: number;
  hp: number;
  blast: number;
  radius: number;
}
export type Spawn = GateSpawn | EnemySpawn | CrateSpawn | BarrelSpawn;

export interface BossDef {
  stopZ: number;
  z: number;
  hp: number;
  /** Soldiers lost per second while the boss is on top of the squad. */
  drain: number;
  speed: number;
  minion: { every: number; count: number; hp: number; dmg: number; kind: EnemyKind };
}

export interface SpeedSeg {
  z0: number;
  z1: number;
  speed: number;
}

export interface LevelDef {
  seed: string;
  n: number;
  length: number;
  spawns: Spawn[];
  segs: SpeedSeg[];
  boss?: BossDef;
  startTier: number;
  maxTier: number;
  /** Multiplier on all enemy health, set by the fairness tuner. */
  hpScale: number;
  /** Soldiers a strong run ends with; used for star ratings. */
  par: number;
  coinBase: number;
  biome: number;
}

export interface SimCfg {
  startSoldiers: number;
  dmgMul: number;
  rateMul: number;
  /** Skip event bookkeeping (used by the tuner's bot runs). */
  headless?: boolean;
}

export type SimEvent =
  | { t: 'shot'; x: number; z: number }
  | { t: 'hit'; x: number; z: number; big?: boolean }
  | { t: 'kill'; x: number; z: number; kind: EnemyKind }
  | { t: 'gate'; x: number; z: number; op: Op; good: boolean }
  | { t: 'grow'; x: number; z: number }
  | { t: 'loss'; x: number; z: number; v: number }
  | { t: 'crate'; x: number; z: number; reward: Reward | null }
  | { t: 'boom'; x: number; z: number; radius: number }
  | { t: 'weapon'; tier: number }
  | { t: 'hold' }
  | { t: 'bossIn' }
  | { t: 'bossDead'; x: number; z: number };
