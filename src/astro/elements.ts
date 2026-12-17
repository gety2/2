// Planetary data.
//  • Orbits: JPL "Approximate Positions of the Planets", Table 1 (1800–2050 AD),
//    mean ecliptic & equinox J2000. https://ssd.jpl.nasa.gov/planets/approx_pos.html
//    Pluto was removed from the current page; its row is taken from the archived
//    JPL file p_elem_t1.txt (same table, Standish 1992).
//  • Radii, flattening: NASA Planetary Fact Sheets (volumetric mean radius).
//  • Pole orientation & prime meridian: IAU WGCCRE (Archinal et al. 2011/2018).
import { centuriesSinceJ2000, J2000 } from './time';
import { DEG, eclipticFromElements, type Vec3Like } from './kepler';

export type BodyId =
  | 'sun' | 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto'
  | 'moon' | 'io' | 'europa' | 'ganymede' | 'callisto' | 'titan' | 'triton' | 'charon';

export type PlanetId = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto';

/** [a (au), e, I (deg), L (deg), ϖ long.peri (deg), Ω long.node (deg)] and their rates per Julian century. */
export interface JplElements {
  el: [number, number, number, number, number, number];
  rate: [number, number, number, number, number, number];
}

export const PLANET_ELEMENTS: Record<PlanetId, JplElements> = {
  mercury: {
    el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  },
  venus: {
    el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  },
  // EM Bary — the Earth–Moon barycentre (the table gives no separate Earth row).
  earth: {
    el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
    rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  },
  mars: {
    el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  },
  jupiter: {
    el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  },
  saturn: {
    el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  },
  uranus: {
    el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  },
  neptune: {
    el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
  },
  pluto: {
    el: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
    rate: [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
  },
};

export interface OrbitState {
  a: number;
  e: number;
  I: number; // rad
  w: number; // argument of perihelion, rad
  node: number; // rad
  M: number; // rad
}

/** Elements at a Julian date (TDB ≈ UTC here). */
export function planetOrbitAt(id: PlanetId, jd: number, out: OrbitState): OrbitState {
  const T = centuriesSinceJ2000(jd);
  const { el, rate } = PLANET_ELEMENTS[id];
  const a = el[0] + rate[0] * T;
  const e = el[1] + rate[1] * T;
  const I = el[2] + rate[2] * T;
  const L = el[3] + rate[3] * T;
  const peri = el[4] + rate[4] * T;
  const node = el[5] + rate[5] * T;
  out.a = a;
  out.e = e;
  out.I = I * DEG;
  out.w = (peri - node) * DEG;
  out.node = node * DEG;
  out.M = (L - peri) * DEG;
  return out;
}

const tmpOrbit: OrbitState = { a: 0, e: 0, I: 0, w: 0, node: 0, M: 0 };

/** Heliocentric ecliptic J2000 position in au. */
export function planetPositionEcliptic(id: PlanetId, jd: number, out: Vec3Like): Vec3Like {
  const o = planetOrbitAt(id, jd, tmpOrbit);
  return eclipticFromElements(o.a, o.e, o.I, o.w, o.node, o.M, out);
}

export interface PhysicalData {
  /** Volumetric mean radius, km (NASA fact sheets; Sun: IAU nominal). */
  radiusKm: number;
  /** Equatorial radius, km (for ring geometry). */
  eqRadiusKm: number;
  /** Polar flattening (a−c)/a. */
  flattening: number;
  /** IAU north/positive pole, J2000 equatorial (deg). */
  poleRa: number;
  poleDec: number;
  /** Prime meridian W = W0 + Wd·d (deg, d = days since J2000). Negative Wd = retrograde. */
  W0: number;
  Wd: number;
  /** Obliquity to orbit (deg) — informational (fact sheets). */
  obliquity: number;
}

export const PHYSICAL: Record<'sun' | PlanetId, PhysicalData> = {
  sun: { radiusKm: 695700, eqRadiusKm: 695700, flattening: 0, poleRa: 286.13, poleDec: 63.87, W0: 84.176, Wd: 14.1844, obliquity: 7.25 },
  mercury: { radiusKm: 2440.5, eqRadiusKm: 2440.5, flattening: 0, poleRa: 281.0103, poleDec: 61.4155, W0: 329.5988, Wd: 6.1385108, obliquity: 0.034 },
  venus: { radiusKm: 6051.8, eqRadiusKm: 6051.8, flattening: 0, poleRa: 272.76, poleDec: 67.16, W0: 160.2, Wd: -1.4813688, obliquity: 177.36 },
  earth: { radiusKm: 6371.0, eqRadiusKm: 6378.137, flattening: 0.003353, poleRa: 0, poleDec: 90, W0: 190.147, Wd: 360.9856235, obliquity: 23.44 },
  mars: { radiusKm: 3389.5, eqRadiusKm: 3396.2, flattening: 0.00589, poleRa: 317.68143, poleDec: 52.8865, W0: 176.63, Wd: 350.89198226, obliquity: 25.19 },
  jupiter: { radiusKm: 69911, eqRadiusKm: 71492, flattening: 0.06487, poleRa: 268.056595, poleDec: 64.495303, W0: 284.95, Wd: 870.536, obliquity: 3.13 },
  saturn: { radiusKm: 58232, eqRadiusKm: 60268, flattening: 0.09796, poleRa: 40.589, poleDec: 83.537, W0: 38.9, Wd: 810.7939024, obliquity: 26.73 },
  uranus: { radiusKm: 25362, eqRadiusKm: 25559, flattening: 0.02293, poleRa: 257.311, poleDec: -15.175, W0: 203.81, Wd: -501.1600928, obliquity: 97.77 },
  neptune: { radiusKm: 24622, eqRadiusKm: 24764, flattening: 0.01708, poleRa: 299.36, poleDec: 43.46, W0: 249.978, Wd: 541.1397757, obliquity: 28.32 },
  pluto: { radiusKm: 1188.3, eqRadiusKm: 1188.3, flattening: 0, poleRa: 132.993, poleDec: -6.163, W0: 302.695, Wd: 56.3625225, obliquity: 122.53 },
};

/** Saturn ring radii, km (NASA Saturnian Rings Fact Sheet). */
export const SATURN_RINGS_KM = {
  cInner: 74658,
  bOuter: 117580,
  cassiniOuter: 122170,
  aOuter: 136775,
};

export const PLANET_ORDER: PlanetId[] = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

export { J2000 };
