// Ice debris field shown when the camera is inside Saturn's ring plane.
import { InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector2, Vector3, type IUniform, type Texture } from 'three';
import type { TextureStore } from '../core/assets';
import { SHADERS } from '../shaders';
import { SHARED, makeEclipseUniforms } from './Body';
import { makeRock, rng } from './rocks';
import type { Saturn } from './Saturn';

const ONE = new Vector3(1, 1, 1);
const BOX = 2.4; // world units around the camera
const THICKNESS = 0.16;

export class RingDebris {
  readonly mesh: InstancedMesh;
  private readonly u: Record<string, IUniform>;
  private readonly inv = new Matrix4();
  private readonly camLocal = new Vector3();
  private readonly ringMatrix = new Matrix4();
  private readonly q = new Quaternion();
  private drift = 0;
  private spinT = 0;
  /** 0..1 — how much the camera is "inside" the rings (drives fades). */
  immersion = 0;
  private readonly maxCount: number;

  constructor(private readonly saturn: Saturn, store: TextureStore, maxCount: number) {
    this.maxCount = maxCount;
    const geo = makeRock(77, 1, 0.38, 0.4);
    const seed = new Float32Array(maxCount * 4);
    const spin = new Float32Array(maxCount * 4);
    const r = rng(4242);
    for (let i = 0; i < maxCount; i++) {
      seed.set([r(), r(), r(), r()], i * 4);
      spin.set([r() - 0.5, r() - 0.5, r() - 0.5, r() * 6.28], i * 4);
    }
    geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    geo.setAttribute('aSpin', new InstancedBufferAttribute(spin, 4));
    this.u = {
      ...SHARED,
      ...makeEclipseUniforms(),
      uCamLocal: { value: this.camLocal },
      uBox: { value: BOX },
      uThickness: { value: THICKNESS },
      uDrift: { value: 0 },
      uSpinT: { value: 0 },
      uRadii: { value: new Vector2(saturn.ringInner, saturn.ringOuter) },
      uRingTex: { value: store.get('saturn_rings') },
      uFade: { value: 0 },
      uRingMatrix: { value: this.ringMatrix },
    };
    store.onUpgrade('saturn_rings', (t: Texture) => (this.u.uRingTex.value = t));
    const mat = new ShaderMaterial({ vertexShader: SHADERS.debris.vert, fragmentShader: SHADERS.debris.frag, uniforms: this.u });
    this.mesh = new InstancedMesh(geo, mat, maxCount);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'ring-debris';
  }

  setCount(n: number): void {
    this.mesh.count = Math.min(n, this.maxCount);
  }

  update(camPos: Vector3, dt: number, daysPerSec: number): void {
    const s = this.saturn;
    // Ring-local frame = Saturn's equatorial frame (no spin), origin at the planet centre.
    s.tilt.getWorldQuaternion(this.q);
    this.ringMatrix.compose(s.position, this.q, ONE);
    this.inv.copy(this.ringMatrix).invert();
    this.camLocal.copy(camPos).applyMatrix4(this.inv);
    const rr = Math.hypot(this.camLocal.x, this.camLocal.z);
    const inRadius = rr > s.ringInner * 0.97 && rr < s.ringOuter * 1.03 ? 1 : 0;
    const h = Math.abs(this.camLocal.y);
    const target = inRadius * (1 - smooth(0.25, 1.6, h));
    this.immersion += (target - this.immersion) * (1 - Math.exp(-dt * 5));
    this.mesh.visible = this.immersion > 0.01;
    // The textured plane fades out as the debris fades in.
    s.ringFade = 1 - smooth(0.15, 0.85, this.immersion);
    if (!this.mesh.visible) return;
    // Keplerian drift at the camera's radius (compressed like other motions, stops on pause).
    const vis = daysPerSec > 0 ? 0.25 + 0.75 * Math.min(1, daysPerSec / 6) : 0;
    this.drift = (this.drift + dt * 0.35 * vis * Math.sqrt(s.ringOuter / Math.max(rr, 1))) % 1000;
    this.spinT += dt * vis;
    this.u.uDrift.value = this.drift;
    this.u.uSpinT.value = this.spinT;
    this.u.uFade.value = this.immersion;
  }
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
