// Natural satellites. Radii, semi-major axes, periods and inclinations:
// NASA/JPL Planetary Satellite Physical & Mean Orbital Parameters
// (https://ssd.jpl.nasa.gov/sats/) and NASA fact sheets.
// All of these satellites are tidally locked — implemented constructively
// (the body's prime meridian always points at its planet).
import type { BodyId, PlanetId } from './elements';

export type MoonId = 'moon' | 'io' | 'europa' | 'ganymede' | 'callisto' | 'titan' | 'triton' | 'charon';

export interface MoonData {
  id: MoonId;
  parent: PlanetId;
  radiusKm: number;
  /** Semi-major axis, km. */
  aKm: number;
  /** Sidereal orbital period, days (always positive; retrograde comes from inclination > 90°). */
  periodDays: number;
  /** Inclination (deg) to the parent's equator (Moon: to the ecliptic, see `refPlane`). */
  inclination: number;
  refPlane: 'equator' | 'ecliptic';
  /** Orbital phase at J2000 (deg). Exact for the Moon (mean longitude), approximate otherwise. */
  phase0: number;
}

export const MOONS: MoonData[] = [
  // Moon: mean longitude L = 218.3164477 + 13.17639648·d (Meeus, Astronomical Algorithms, ch. 47).
  { id: 'moon', parent: 'earth', radiusKm: 1737.4, aKm: 384400, periodDays: 27.321661, inclination: 5.145, refPlane: 'ecliptic', phase0: 218.3164477 },
  { id: 'io', parent: 'jupiter', radiusKm: 1821.6, aKm: 421800, periodDays: 1.769138, inclination: 0.036, refPlane: 'equator', phase0: 106.1 },
  { id: 'europa', parent: 'jupiter', radiusKm: 1560.8, aKm: 671100, periodDays: 3.551181, inclination: 0.466, refPlane: 'equator', phase0: 175.7 },
  { id: 'ganymede', parent: 'jupiter', radiusKm: 2631.2, aKm: 1070400, periodDays: 7.154553, inclination: 0.177, refPlane: 'equator', phase0: 120.6 },
  { id: 'callisto', parent: 'jupiter', radiusKm: 2410.3, aKm: 1882700, periodDays: 16.689017, inclination: 0.192, refPlane: 'equator', phase0: 84.4 },
  { id: 'titan', parent: 'saturn', radiusKm: 2574.73, aKm: 1221870, periodDays: 15.945421, inclination: 0.34854, refPlane: 'equator', phase0: 30 },
  // Triton: i = 156.865° → retrograde.
  { id: 'triton', parent: 'neptune', radiusKm: 1353.4, aKm: 354759, periodDays: 5.876854, inclination: 156.865, refPlane: 'equator', phase0: 200 },
  { id: 'charon', parent: 'pluto', radiusKm: 606.0, aKm: 19591, periodDays: 6.3872304, inclination: 0.0, refPlane: 'equator', phase0: 0 },
];

/** Moon ascending node on the ecliptic: Ω = 125.04452 − 0.0529538083·d (Meeus ch. 47). */
export function lunarNodeDeg(daysSinceJ2000: number): number {
  return 125.04452 - 0.0529538083 * daysSinceJ2000;
}

/** Pluto–Charon mass ratio (Charon / Pluto) ≈ 0.122 (Brozović et al. 2015). */
export const CHARON_PLUTO_MASS_RATIO = 0.1218;

export function moonsOf(p: BodyId): MoonData[] {
  return MOONS.filter((m) => m.parent === p);
}
