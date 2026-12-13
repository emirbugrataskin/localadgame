// Abstract weapon ladder. Themes give each tier a name and a look.

export interface WeaponDef {
  /** Damage per second contributed by one soldier. */
  dps: number;
  /** Shots per second per soldier, before the on-screen cap. */
  rate: number;
  pellets: number;
  /** Lateral speed spread of pellets, units per second. */
  spread: number;
  speed: number;
  range: number;
  /** Area damage radius on impact (0 = none). */
  splash: number;
  /** Hits this many targets at full damage before the bullet starts wearing out. */
  pierce: number;
}

export const WEAPONS: WeaponDef[] = [
  { dps: 2.0, rate: 2.2, pellets: 1, spread: 0, speed: 40, range: 26, splash: 0, pierce: 0 },
  { dps: 3.2, rate: 3.5, pellets: 1, spread: 0, speed: 46, range: 30, splash: 0, pierce: 0 },
  { dps: 4.8, rate: 1.4, pellets: 4, spread: 5, speed: 40, range: 22, splash: 0, pierce: 0 },
  { dps: 7.0, rate: 9.0, pellets: 1, spread: 1.4, speed: 50, range: 30, splash: 0, pierce: 0 },
  { dps: 8.0, rate: 0.9, pellets: 1, spread: 0, speed: 30, range: 32, splash: 2.4, pierce: 0 },
  { dps: 14.0, rate: 6.0, pellets: 1, spread: 0, speed: 70, range: 36, splash: 0, pierce: 2 },
];

/** Rough effective damage per soldier, used by the generator to size threats. */
export const WEAPON_EST = [2.0, 3.2, 4.6, 6.8, 10.0, 17.0];

/** Bullets on screen are pooled: each carries the damage of many shots. */
export const MAX_BULLET_RATE = 42;

/** Bullets leave from a column at most this wide, however big the squad is. */
export const FIRE_HALF = 1.5;
