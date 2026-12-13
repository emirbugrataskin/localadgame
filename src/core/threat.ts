// Threat level: the game leaning on players who are doing well.
//
// Levels are tuned for a bare squad. A player who clears them cleanly, or who
// has bought upgrades, would otherwise never lose a soldier, so enemies get a
// little tougher each time a level is won cleanly. Rewards and score grow with
// it, which is also why playing badly on purpose does not pay: a lower threat
// means fewer coins and a lower score for the same level.

/** Enemy health added per threat step. Small, because losses climb steeply. */
export const THREAT_STEP = 0.04;
export const THREAT_MIN = -8;
export const THREAT_MAX = 40;
/** A win counts as clean when losses stay within this share of the squad's peak. */
export const CLEAN = 0.08;

export function threatMul(threat: number): number {
  return 1 + THREAT_STEP * threat;
}

/** Enemies answer half of what damage and fire-rate upgrades add. */
export function upgradeMul(dmgMul: number, rateMul: number): number {
  return 1 + 0.5 * (dmgMul * rateMul - 1);
}

/** Coin multiplier. */
export function threatReward(threat: number): number {
  const m = 1 + 0.05 * threat;
  return m < 0.5 ? 0.5 : m;
}

export interface Run {
  won: boolean;
  lost: number;
  peak: number;
}

export function isClean(r: Run): boolean {
  return r.won && r.lost <= r.peak * CLEAN;
}

/**
 * Up two for a win without a single loss, up one for a clean win, unchanged
 * for a costly win, down one for a defeat.
 */
export function nextThreat(threat: number, r: Run): number {
  const d = !r.won ? -1 : r.lost === 0 ? 2 : isClean(r) ? 1 : 0;
  return Math.max(THREAT_MIN, Math.min(THREAT_MAX, threat + d));
}

/** Points for a won level: how much of the army made it, scaled by level and threat. */
export function levelScore(n: number, par: number, survivors: number, clean: boolean, threat: number): number {
  const share = Math.min(1.5, survivors / Math.max(1, par));
  const base = (400 + 20 * n) * share * (clean ? 1.25 : 1) * Math.max(0.5, 1 + 0.1 * threat);
  return Math.round(base / 10) * 10;
}
