// Artistic compression of distances, sizes and fast angular motions.
// See DECISIONS.md for the reasoning behind the constants.
import type { Vec3Like } from './kepler';
import { MOONS, type MoonData } from './moons';

/** r_vis = A · log2(1 + r_au / r0). */
export const DIST_A = 120;
export const DIST_R0 = 0.25;

export function compressAu(rAu: number): number {
  return DIST_A * Math.log2(1 + rAu / DIST_R0);
}

/** Scales a heliocentric vector (au) radially; the direction is unchanged. */
export function compressVector(v: Vec3Like, out: Vec3Like): Vec3Like {
  const r = Math.hypot(v.x, v.y, v.z);
  const k = r > 0 ? compressAu(r) / r : 0;
  out.x = v.x * k;
  out.y = v.y * k;
  out.z = v.z * k;
  return out;
}

/** R_vis = K · R_km^0.4, normalised so that Earth has radius 4 scene units. */
export const SIZE_EXP = 0.4;
export const SIZE_K = 4 / Math.pow(6371, SIZE_EXP);

export function radiusVis(km: number): number {
  return SIZE_K * Math.pow(km, SIZE_EXP);
}

/** The Sun is scaled separately so that it plus corona stays well inside Mercury's perihelion (~139 units). */
export const SUN_RADIUS = 22;

/**
 * Satellite distances: d = clear_p + R_moon + K_m · ln(x / x_in),
 * x = a / R_planet (real), x_in = x of the innermost listed moon of that planet,
 * clear_p = 1.35 · (outer visual radius of the planet incl. atmosphere / rings) + 2.
 * Monotone in x → order by distance preserved; all moons clear atmospheres and rings.
 * K_m is chosen so neighbouring Galilean moons never touch (spacing > sum of radii).
 */
export const MOON_LOG_K = 14;

export function moonOrbitRadius(m: MoonData, planetRadiusKm: number, planetOuterVis: number): number {
  const siblings = MOONS.filter((s) => s.parent === m.parent);
  const xIn = Math.min(...siblings.map((s) => s.aKm / planetRadiusKm));
  const x = m.aKm / planetRadiusKm;
  const clear = 1.35 * planetOuterVis + 2;
  return clear + radiusVis(m.radiusKm) + MOON_LOG_K * Math.log(x / xIn);
}

/**
 * Anti-stroboscope: maps a true angular speed (revolutions per real second at the
 * current time multiplier) to a displayed one. Monotone, odd (keeps direction),
 * bounded by W_MAX = 0.3 rev/s, zero when paused.
 */
export const W_MAX = 0.3;
export const W_HALF = 0.5;

export function compressRate(revPerSec: number): number {
  const a = Math.abs(revPerSec);
  return (Math.sign(revPerSec) * W_MAX * a) / (a + W_HALF);
}
