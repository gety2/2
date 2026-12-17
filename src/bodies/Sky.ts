import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Group, Mesh, Points, ShaderMaterial, SphereGeometry,
  type IUniform,
} from 'three';
import { equatorialToEcliptic, eclipticToScene } from '../astro/kepler';
import type { TextureStore } from '../core/assets';
import { SHADERS } from '../shaders';

/** Panorama (NASA SVS Deep Star Maps 2020) + faint procedural nebulae + twinkling bright stars. */
export class Sky {
  readonly group = new Group();
  private readonly starU: Record<string, IUniform>;

  constructor(store: TextureStore) {
    const u: Record<string, IUniform> = {
      uSky: { value: store.get('sky') },
      uIntensity: { value: 0.42 },
      uNebula: { value: 0.022 },
    };
    store.onUpgrade('sky', (t) => (u.uSky.value = t));
    const sphere = new Mesh(
      new SphereGeometry(1, 64, 32),
      new ShaderMaterial({
        vertexShader: SHADERS.sky.vert,
        fragmentShader: SHADERS.sky.frag,
        uniforms: u,
        side: BackSide,
        depthTest: false,
        depthWrite: false,
      }),
    );
    sphere.frustumCulled = false;
    sphere.renderOrder = -100;
    sphere.name = 'sky';
    this.group.add(sphere);

    // Bright stars extracted from the panorama itself (convert-textures.mjs), so they sit exactly on it.
    const stars = store.stars;
    const n = stars.length;
    const pos = new Float32Array(n * 3);
    const mag = new Float32Array(n);
    const col = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const q = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < n; i++) {
      const [su, sv, b, r, g, bl] = stars[i];
      const ra = (0.5 - su) * Math.PI * 2;
      const dec = (0.5 - sv) * Math.PI;
      q.x = Math.cos(dec) * Math.cos(ra);
      q.y = Math.cos(dec) * Math.sin(ra);
      q.z = Math.sin(dec);
      equatorialToEcliptic(q, q);
      eclipticToScene(q, q);
      pos.set([q.x, q.y, q.z], i * 3);
      mag[i] = Math.pow(b, 0.5);
      col.set([r, g, bl], i * 3);
      phase[i] = Math.random();
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aMag', new BufferAttribute(mag, 1));
    geo.setAttribute('aColor', new BufferAttribute(col, 3));
    geo.setAttribute('aPhase', new BufferAttribute(phase, 1));
    this.starU = { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uIntensity: { value: 0.55 } };
    const pts = new Points(
      geo,
      new ShaderMaterial({
        vertexShader: SHADERS.stars.vert,
        fragmentShader: SHADERS.stars.frag,
        uniforms: this.starU,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    pts.frustumCulled = false;
    pts.renderOrder = -90;
    pts.name = 'stars';
    if (n > 0) this.group.add(pts);
  }

  update(time: number, pixelRatio: number): void {
    this.starU.uTime.value = time;
    this.starU.uPixelRatio.value = pixelRatio;
  }
}
