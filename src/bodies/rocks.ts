import { BufferGeometry, IcosahedronGeometry, Vector3 } from 'three';

/** Deterministic pseudo-random generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample (Box–Muller). */
export function gauss(r: () => number): number {
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

function hashNoise(p: Vector3, seed: number): number {
  // Smooth-ish noise from a few random sinusoids — deterministic per position (keeps shared vertices welded).
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const f = 1.3 + i * 1.7;
    s += Math.sin(p.x * f + seed * (i + 1.1)) * Math.sin(p.y * f * 1.1 + seed * 0.7 * (i + 2)) * Math.sin(p.z * f * 0.9 + seed * 1.3) / (i + 1);
  }
  return s;
}

/** Irregular rock: icosphere with noise-displaced vertices and faceted normals. */
export function makeRock(seed: number, detail: number, roughness = 0.32, squash = 0.25): BufferGeometry {
  const g = new IcosahedronGeometry(1, detail);
  const pos = g.attributes.position;
  const v = new Vector3();
  const r = rng(seed * 7919 + 13);
  const sx = 1 - squash * r(), sy = 1 - squash * r(), sz = 1 - squash * r();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n = hashNoise(v, seed);
    const k = 1 + roughness * n;
    pos.setXYZ(i, v.x * k * sx, v.y * k * sy, v.z * k * sz);
  }
  g.computeVertexNormals();
  return g;
}
