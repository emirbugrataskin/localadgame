// Shared data shapes for level definitions and the running simulation.
// Nothing in here knows about themes or drawing: a "tier 3 weapon" is a rifle
// in one theme and a fire staff in another.

export const ROAD_HALF = 5;
export const VIEW = 48; // how far ahead things come into existence
export const AGGRO = 32; // distance at which idle enemies start charging
export const RUN_SPEED = 7;
/** Defense: the squad stands still and the road carries things toward it. */
export const DEF_SPEED = 3;
/** Every weapon reaches everything on screen. */
export const RANGE = 50;
export const DT = 1 / 60;
export const BASE_SOLDIERS = 5;
export const MAX_SOLDIERS = 9999;
export const MAX_GUARDS = 3;

/** attack: the squad runs up the road. defense: it holds a barricade. */
export type GameMode = 'attack' | 'defense';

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
  /** Lateral speed. Panes of one gate share it and slide as one piece. */
  vx?: number;
  /** Shooting the pane raises its value: every `per` damage adds `step`, up to `max`. */
  grow?: { per: number; step: number; max: number };
  /** A mystery pane: shown as "?" until the squad walks through it. */
  hidden?: boolean;
}

export type Reward =
  | { t: 'weapon' }
  | { t: 'soldiers'; v: number }
  | { t: 'coins'; v: number }
  | { t: 'rate'; v: number }
  /** A cage: breaking it frees a heavy ally. */
  | { t: 'guard' };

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
  /** Telegraphed strike on a lane: `warn` seconds to get out, costs `frac` of the squad. */
  slam: { every: number; warn: number; hw: number; frac: number };
  /** Escort summoned at each new phase; the boss is shielded while it lives. */
  elite: { count: number; hp: number; dmg: number };
}

export interface LevelDef {
  seed: string;
  mode: GameMode;
  n: number;
  length: number;
  spawns: Spawn[];
  /** Defense: squad position at which each wave appears. */
  waves: number[];
  boss?: BossDef;
  startTier: number;
  maxTier: number;
  /** Multiplier on all enemy health, set by the fairness tuner. */
  hpScale: number;
  /** Multiplier on the boss's own health, tuned separately. */
  bossScale: number;
  /** Soldiers a strong run ends with; used for star ratings. */
  par: number;
  /** How long a guard stays at most: a third of the time the level takes. */
  guard: { secs: number };
  coinBase: number;
  biome: number;
}

export interface SimCfg {
  startSoldiers: number;
  dmgMul: number;
  rateMul: number;
  /** Guard upgrade level (0 = none): one guard per level, called in by the player. */
  guard?: number;
  /** Extra enemy health on top of the level's own tuning (threat level, upgrades). */
  hpMul?: number;
  /** Weapon tiers above the level's own starting tier. */
  tierBonus?: number;
  /** Skip event bookkeeping (used by the tuner's bot runs). */
  headless?: boolean;
}

export type SimEvent =
  | { t: 'shot'; x: number; z: number }
  | { t: 'hit'; x: number; z: number; big?: boolean; shield?: boolean }
  | { t: 'kill'; x: number; z: number; kind: EnemyKind }
  | { t: 'gate'; x: number; z: number; op: Op; good: boolean; hidden: boolean }
  | { t: 'grow'; x: number; z: number }
  | { t: 'loss'; x: number; z: number; v: number }
  | { t: 'crate'; x: number; z: number; reward: Reward | null }
  | { t: 'boom'; x: number; z: number; radius: number }
  | { t: 'weapon'; tier: number }
  | { t: 'wave'; i: number; total: number }
  | { t: 'guard'; x: number; z: number; src: 'cage' | 'call' }
  | { t: 'guardHit'; x: number; z: number; v: number }
  | { t: 'guardDown'; x: number; z: number }
  | { t: 'guardLeave'; x: number; z: number }
  | { t: 'warn'; x: number; hw: number }
  | { t: 'slam'; x: number; z: number; hw: number; hit: boolean }
  | { t: 'phase'; p: number }
  | { t: 'shield'; on: boolean }
  | { t: 'bossIn' }
  | { t: 'bossDead'; x: number; z: number };
