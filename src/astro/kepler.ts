// Kepler's equation and Keplerian elements → heliocentric ecliptic J2000 position.
// Scene convention: ecliptic plane = XZ, +Y = north ecliptic pole.
//   scene.x =  x_ecl,  scene.y = z_ecl,  scene.z = -y_ecl   (proper rotation, right-handed)

export const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Wraps an angle in radians to (-π, π]. */
export function wrapPi(a: number): number {
  a = (a + Math.PI) % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a - Math.PI;
}

export interface KeplerResult {
  E: number;
  iterations: number;
  converged: boolean;
}

/**
 * Solves M = E − e·sin E with Newton's method (tolerance 1e-8, ≤ 20 iterations).
 * Starting guess E0 = M for moderate e and π for high eccentricity (comets),
 * which keeps Newton monotone and convergent for e up to ~0.99.
 */
export function solveKeplerDetailed(M: number, e: number, tol = 1e-8, maxIter = 20): KeplerResult {
  const m = wrapPi(M);
  let E = e < 0.8 ? m : m >= 0 ? Math.PI : -Math.PI;
  for (let i = 1; i <= maxIter; i++) {
    const f = E - e * Math.sin(E) - m;
    const dE = f / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < tol) return { E, iterations: i, converged: true };
  }
  return { E, iterations: maxIter, converged: false };
}

export function solveKepler(M: number, e: number): number {
  return solveKeplerDetailed(M, e).E;
}

/**
 * Position in the ecliptic J2000 frame (au) from classical elements (radians).
 * a: semi-major axis, e: eccentricity, I: inclination, w: argument of perihelion,
 * node: longitude of ascending node, M: mean anomaly.
 */
export function eclipticFromElements(
  a: number, e: number, I: number, w: number, node: number, M: number, out: Vec3Like,
): Vec3Like {
  const E = solveKepler(M, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return orbitalToEcliptic(xp, yp, I, w, node, out);
}

/** Rotates a point in the orbital plane (perihelion along +x') into the ecliptic frame. */
export function orbitalToEcliptic(
  xp: number, yp: number, I: number, w: number, node: number, out: Vec3Like,
): Vec3Like {
  const cw = Math.cos(w), sw = Math.sin(w);
  const cO = Math.cos(node), sO = Math.sin(node);
  const cI = Math.cos(I), sI = Math.sin(I);
  out.x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  out.y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  out.z = sw * sI * xp + cw * sI * yp;
  return out;
}

/** Ecliptic (x,y,z) → scene (x, z, −y), in place on `out`. */
export function eclipticToScene(e: Vec3Like, out: Vec3Like): Vec3Like {
  const x = e.x, y = e.y, z = e.z;
  out.x = x;
  out.y = z;
  out.z = -y;
  return out;
}

/** Heliocentric ecliptic longitude (deg, 0..360) and latitude of an ecliptic vector. */
export function eclipticLonLat(e: Vec3Like): { lon: number; lat: number; r: number } {
  const r = Math.hypot(e.x, e.y, e.z);
  let lon = Math.atan2(e.y, e.x) / DEG;
  if (lon < 0) lon += 360;
  return { lon, lat: Math.asin(e.z / r) / DEG, r };
}

/** Obliquity of the ecliptic at J2000 (IAU 2006), degrees. */
export const OBLIQUITY_J2000 = 23.4392911;

/** Equatorial (ICRF/J2000) unit vector → ecliptic J2000. */
export function equatorialToEcliptic(q: Vec3Like, out: Vec3Like): Vec3Like {
  const eps = OBLIQUITY_J2000 * DEG;
  const c = Math.cos(eps), s = Math.sin(eps);
  const x = q.x, y = q.y, z = q.z;
  out.x = x;
  out.y = c * y + s * z;
  out.z = -s * y + c * z;
  return out;
}

/** RA/Dec (deg) → equatorial unit vector. */
export function raDecToVector(raDeg: number, decDeg: number, out: Vec3Like): Vec3Like {
  const ra = raDeg * DEG, dec = decDeg * DEG;
  out.x = Math.cos(dec) * Math.cos(ra);
  out.y = Math.cos(dec) * Math.sin(ra);
  out.z = Math.sin(dec);
  return out;
}
