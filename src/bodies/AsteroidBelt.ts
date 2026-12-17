// Main belt, 2.1–3.3 au (before compression) with the main Kirkwood gaps.
// 8 base rock geometries → 8 InstancedMesh draw calls; motion and tumbling in the vertex shader.
import { Group, InstancedBufferAttribute, InstancedMesh, ShaderMaterial, type IUniform } from 'three';
import { DIST_A, DIST_R0, radiusVis } from '../astro/scale';
import { SHADERS } from '../shaders';
import { SHARED } from './Body';
import { gauss, makeRock, rng } from './rocks';

const KINDS = 8;
const GAPS = [2.5, 2.825, 2.958, 3.279]; // 3:1, 5:2, 7:3, 2:1 resonances with Jupiter

export class AsteroidBelt {
  readonly group = new Group();
  readonly meshes: InstancedMesh[] = [];
  private readonly maxCounts: number[] = [];
  readonly uniforms: Record<string, IUniform>;

  constructor(maxCount: number, count: number) {
    this.uniforms = {
      ...SHARED,
      uDays: { value: 0 },
      uSpinT: { value: 0 },
      uDistA: { value: DIST_A },
      uDistR0: { value: DIST_R0 },
      uPixelAngle: { value: 0.001 },
    };
    const mat = new ShaderMaterial({
      vertexShader: SHADERS.asteroid.vert,
      fragmentShader: SHADERS.asteroid.frag,
      uniforms: this.uniforms,
    });
    const r = rng(20261217);
    const per = Math.ceil(maxCount / KINDS);
    for (let k = 0; k < KINDS; k++) {
      // The two most detailed shapes are reserved for the biggest boulders.
      const big = k >= KINDS - 2;
      const geo = makeRock(k + 1, big ? 2 : 1, big ? 0.22 : 0.34, big ? 0.15 : 0.35);
      const orbit = new Float32Array(per * 4);
      const plane = new Float32Array(per * 4);
      const spin = new Float32Array(per * 4);
      const tint = new Float32Array(per * 3);
      for (let i = 0; i < per; i++) {
        let a = 2.1 + r() * 1.2;
        while (GAPS.some((g) => Math.abs(a - g) < 0.025)) a = 2.1 + r() * 1.2;
        const e = Math.min(0.3, Math.abs(gauss(r)) * 0.08);
        const inc = (Math.abs(gauss(r)) * 7 * Math.PI) / 180;
        // Log-normal diameters in km (many small, a few large), sized with the global R^0.4 law.
        let km = Math.exp(1.2 + gauss(r) * 0.9);
        if (big) km = 40 + r() * 230;
        const size = radiusVis(Math.min(km, 300) / 2) * 0.9;
        orbit.set([a, e, r() * Math.PI * 2, (0.9856076686 * Math.PI) / 180 / Math.pow(a, 1.5)], i * 4);
        plane.set([inc, r() * Math.PI * 2, r() * Math.PI * 2, size], i * 4);
        const ax = [gauss(r), gauss(r), gauss(r)];
        spin.set([ax[0], ax[1], ax[2], (0.2 + r() * 1.4) * (r() < 0.5 ? -1 : 1)], i * 4);
        // C-type (dark, neutral) vs S-type (brighter, reddish) mix.
        const s = r() < 0.4;
        const b = s ? 0.34 + r() * 0.12 : 0.16 + r() * 0.08;
        tint.set(s ? [b * 1.12, b, b * 0.86] : [b, b * 0.98, b * 0.95], i * 3);
      }
      geo.setAttribute('aOrbit', new InstancedBufferAttribute(orbit, 4));
      geo.setAttribute('aPlane', new InstancedBufferAttribute(plane, 4));
      geo.setAttribute('aSpin', new InstancedBufferAttribute(spin, 4));
      geo.setAttribute('aTint', new InstancedBufferAttribute(tint, 3));
      const mesh = new InstancedMesh(geo, mat, per);
      mesh.frustumCulled = false; // positions come from the shader
      mesh.name = 'asteroids-' + k;
      this.meshes.push(mesh);
      this.maxCounts.push(per);
      this.group.add(mesh);
    }
    this.setCount(count);
  }

  setCount(n: number): void {
    const per = Math.ceil(n / KINDS);
    this.meshes.forEach((m, i) => (m.count = Math.min(per, this.maxCounts[i])));
  }

  update(daysSinceEpoch: number, spinT: number): void {
    this.uniforms.uDays.value = daysSinceEpoch;
    this.uniforms.uSpinT.value = spinT;
  }
}
