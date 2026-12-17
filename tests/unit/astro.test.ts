import { describe, expect, it } from 'vitest';
import { solveKeplerDetailed, eclipticLonLat, DEG } from '../../src/astro/kepler';
import { planetPositionEcliptic } from '../../src/astro/elements';
import { cometPositionEcliptic, COMETS } from '../../src/astro/comets';
import { compressAu, compressRate, radiusVis, SUN_RADIUS, moonOrbitRadius } from '../../src/astro/scale';
import { MOONS } from '../../src/astro/moons';
import { jdFromDate } from '../../src/astro/time';

describe('Kepler equation', () => {
  const cases: Array<[number, number]> = [];
  for (const e of [0, 0.0167, 0.2056, 0.6409, 0.847, 0.968, 0.99]) {
    for (let k = -12; k <= 12; k++) cases.push([e, (k / 12) * Math.PI * 1.9]);
  }
  it.each(cases)('e=%f M=%f converges to 1e-8 in ≤ 20 iterations', (e, M) => {
    const r = solveKeplerDetailed(M, e);
    expect(r.converged).toBe(true);
    expect(r.iterations).toBeLessThanOrEqual(20);
    // Residual of M = E − e sin E (mod 2π)
    const res = r.E - e * Math.sin(r.E) - M;
    const wrapped = Math.atan2(Math.sin(res), Math.cos(res));
    expect(Math.abs(wrapped)).toBeLessThan(1e-8);
  });
});

// Reference: JPL Horizons, heliocentric ecliptic J2000 vectors (au),
// JD 2461391.5 TDB = 2026-12-17 00:00 TDB (fetched 2026-12-17 via ssd.jpl.nasa.gov/api/horizons.api).
const HORIZONS: Array<[string, 'earth' | 'mars' | 'jupiter', [number, number, number]]> = [
  ['EM barycentre (3)', 'earth', [9.143260531569e-2, 9.798845022438341e-1, -6.181080271243162e-5]],
  ['Mars (499)', 'mars', [-8.607213454076441e-1, 1.39105660459476, 5.025592844327167e-2]],
  ['Jupiter (599)', 'jupiter', [-3.913989298300233, 3.61903907188369, 7.253694661693555e-2]],
];

describe('Planet positions vs JPL Horizons (2026-12-17)', () => {
  it.each(HORIZONS)('%s', (_name, id, ref) => {
    const p = planetPositionEcliptic(id, 2461391.5, { x: 0, y: 0, z: 0 });
    const a = eclipticLonLat(p);
    const b = eclipticLonLat({ x: ref[0], y: ref[1], z: ref[2] });
    let dLon = Math.abs(a.lon - b.lon);
    if (dLon > 180) dLon = 360 - dLon;
    // JPL quotes errors of a few arcminutes for Table 1 → 0.1° is a comfortable bound.
    expect(dLon).toBeLessThan(0.1);
    expect(Math.abs(a.lat - b.lat)).toBeLessThan(0.05);
    expect(Math.abs(a.r - b.r) / b.r).toBeLessThan(2e-3);
  });
});

describe('Comets', () => {
  it('Halley perihelion in Feb 1986 at q ≈ 0.575 au', () => {
    const halley = COMETS.find((c) => c.id === 'halley')!;
    const p = cometPositionEcliptic(halley, 2446469.973616, { x: 0, y: 0, z: 0 });
    expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(0.5749, 3);
  });
  it('Encke radius stays within [q, Q]', () => {
    const c = COMETS.find((x) => x.id === 'encke')!;
    for (let d = 0; d < 1300; d += 17) {
      const p = cometPositionEcliptic(c, c.epoch + d, { x: 0, y: 0, z: 0 });
      const r = Math.hypot(p.x, p.y, p.z);
      expect(r).toBeGreaterThan(0.339 - 1e-6);
      expect(r).toBeLessThan(4.098);
    }
  });
});

describe('Scale', () => {
  it('distance compression is monotone and planets do not collide', () => {
    let prev = 0;
    for (let r = 0.01; r < 60; r *= 1.1) {
      const v = compressAu(r);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
    // Mercury perihelion stays far outside Sun + corona (corona ≈ 3.2 R☉).
    expect(compressAu(0.3075)).toBeGreaterThan(SUN_RADIUS * 3.2 + 20);
  });
  it('Jupiter is the largest planet, Ganymede is larger than Mercury', () => {
    expect(radiusVis(69911)).toBeGreaterThan(radiusVis(58232));
    expect(radiusVis(2631.2)).toBeGreaterThan(radiusVis(2440.5));
  });
  it('Galilean moons keep order and never touch', () => {
    const jup = MOONS.filter((m) => m.parent === 'jupiter');
    const d = jup.map((m) => moonOrbitRadius(m, 69911, radiusVis(69911)));
    for (let i = 1; i < d.length; i++) {
      expect(d[i]).toBeGreaterThan(d[i - 1] + radiusVis(jup[i].radiusKm) + radiusVis(jup[i - 1].radiusKm));
    }
  });
  it('anti-stroboscope bounds and monotonicity', () => {
    expect(compressRate(0)).toBe(0);
    expect(compressRate(1000)).toBeLessThanOrEqual(0.3);
    expect(compressRate(-6)).toBeLessThan(0);
    expect(compressRate(6)).toBeGreaterThan(compressRate(3));
  });
});

describe('Time', () => {
  it('J2000 epoch', () => {
    expect(jdFromDate(new Date(Date.UTC(2000, 0, 1, 12)))).toBeCloseTo(2451545.0, 9);
    expect(DEG).toBeCloseTo(Math.PI / 180, 12);
  });
});
