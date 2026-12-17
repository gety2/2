// Comets — osculating elements from the JPL Small-Body Database (sbdb.api, full precision).
// Two-body propagation from the given epoch (perturbations ignored).
import { DEG, eclipticFromElements, type Vec3Like } from './kepler';

export interface CometData {
  id: string;
  name: string;
  epoch: number; // JD TDB
  e: number;
  q: number; // perihelion distance, au
  i: number; // deg
  node: number; // deg
  w: number; // deg
  M0: number; // mean anomaly at epoch, deg
  n: number; // mean motion, deg/day
}

export const COMETS: CometData[] = [
  { id: 'encke', name: '2P/Енке', epoch: 2460742.5, e: 0.8470814157065698, q: 0.3392063981316097, i: 11.34277951366412, node: 334.0135149026974, w: 187.2805815127051, M0: 149.8920700209878, n: 0.2983310275206356 },
  { id: 'cg', name: '67P/Чурюмова–Герасименко', epoch: 2457305.5, e: 0.6409081308996354, q: 1.243265640702404, i: 7.040294937543767, node: 50.13557377155012, w: 12.79824970228189, M0: 8.859927425218402, n: 0.1529912291873851 },
  { id: 'halley', name: '1P/Галлея', epoch: 2439875.5, e: 0.9679359956953211, q: 0.5748638313743413, i: 162.1905300439129, node: 59.09894720612437, w: 112.2414314637764, M0: 274.3823371366792, n: 0.01298324443268444 },
];

export function cometSemiMajor(c: CometData): number {
  return c.q / (1 - c.e);
}

export function cometPositionEcliptic(c: CometData, jd: number, out: Vec3Like): Vec3Like {
  const M = (c.M0 + c.n * (jd - c.epoch)) * DEG;
  return eclipticFromElements(cometSemiMajor(c), c.e, c.i * DEG, c.w * DEG, c.node * DEG, M, out);
}
