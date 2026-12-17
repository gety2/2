import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial,
  SphereGeometry, Vector3, Vector4, type IUniform, type PerspectiveCamera,
} from 'three';
import { PHYSICAL } from '../astro/elements';
import { SUN_RADIUS, compressRate } from '../astro/scale';
import { J2000 } from '../astro/time';
import type { TextureStore } from '../core/assets';
import { SHADERS } from '../shaders';
import { Body, frameQuaternion, nodeToScene, poleToScene, type FrameCtx } from './Body';

const CORONA_EXTENT = 3.2; // corona radius in solar radii — well inside Mercury's perihelion
const ARCS = 6;
const ARC_SEG = 48;
const ARC_RAD = 8;

interface Arc {
  age: number;
  life: number;
}

export class Sun extends Body {
  readonly surface: Mesh;
  /** God-rays light source: same shape, never part of the scene graph (see Post). */
  readonly raySource: Mesh;
  readonly corona: Mesh;
  readonly prominences: Mesh;
  private readonly uniforms: Record<string, IUniform>;
  private readonly coronaU: Record<string, IUniform>;
  private readonly promU: Record<string, IUniform>;
  private readonly arcs: Arc[] = [];
  private arcsPlaced = false;
  private readonly wRate = PHYSICAL.sun.Wd;
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();
  private readonly tmp3 = new Vector3();

  constructor(store: TextureStore, quality: { sunDetail: number }) {
    super('sun', 'star', SUN_RADIUS, SUN_RADIUS * 1.15, SUN_RADIUS * 1.5, ['sun']);
    const time = { value: 0 };
    this.uniforms = { uTime: time, uIntensity: { value: 5.5 }, uMap: { value: store.get('sun') } };
    store.onUpgrade('sun', (t) => (this.uniforms.uMap.value = t));
    const mat = new ShaderMaterial({
      vertexShader: SHADERS.sun.vert,
      fragmentShader: SHADERS.sun.frag,
      uniforms: this.uniforms,
      defines: { SUN_OCTAVES: String(quality.sunDetail) },
    });
    this.surface = new Mesh(new SphereGeometry(SUN_RADIUS, 128, 64), mat);
    this.surface.name = 'sun-surface';
    this.spin.add(this.surface);

    // Light source for GodRaysEffect: slightly larger so it passes the copied depth test,
    // transparent + no depth write as the effect requires. Never added to the scene.
    this.raySource = new Mesh(
      new SphereGeometry(SUN_RADIUS * 1.02, 48, 24),
      new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, depthWrite: false }),
    );
    this.raySource.matrixAutoUpdate = false;
    this.raySource.updateMatrixWorld(true);

    this.coronaU = {
      uTime: time,
      uExtent: { value: CORONA_EXTENT },
      uDiskR: { value: 1 },
      uIntensity: { value: 2.4 },
    };
    this.corona = new Mesh(
      new PlaneGeometry(SUN_RADIUS * CORONA_EXTENT * 2, SUN_RADIUS * CORONA_EXTENT * 2),
      new ShaderMaterial({
        vertexShader: SHADERS.corona.vert,
        fragmentShader: SHADERS.corona.frag,
        uniforms: this.coronaU,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.corona.name = 'sun-corona';
    this.corona.renderOrder = 5;
    this.root.add(this.corona);

    // Prominences: one merged tube geometry, shaped in the vertex shader.
    const verts = ARCS * (ARC_SEG + 1) * (ARC_RAD + 1);
    const arc = new Float32Array(verts * 3);
    const pos = new Float32Array(verts * 3);
    const idx: number[] = [];
    let v = 0;
    for (let a = 0; a < ARCS; a++) {
      const base = v;
      for (let s = 0; s <= ARC_SEG; s++)
        for (let k = 0; k <= ARC_RAD; k++) {
          arc[v * 3] = s / ARC_SEG;
          arc[v * 3 + 1] = (k / ARC_RAD) * Math.PI * 2;
          arc[v * 3 + 2] = a;
          v++;
        }
      for (let s = 0; s < ARC_SEG; s++)
        for (let k = 0; k < ARC_RAD; k++) {
          const i0 = base + s * (ARC_RAD + 1) + k;
          const i1 = i0 + ARC_RAD + 1;
          idx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
        }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aArc', new BufferAttribute(arc, 3));
    g.setIndex(idx);
    this.promU = {
      uTime: time,
      uA: { value: Array.from({ length: 8 }, () => new Vector3(1, 0, 0)) },
      uB: { value: Array.from({ length: 8 }, () => new Vector3(0, 1, 0)) },
      uP: { value: Array.from({ length: 8 }, () => new Vector4()) },
      uR: { value: SUN_RADIUS },
    };
    this.prominences = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: SHADERS.prominence.vert,
        fragmentShader: SHADERS.prominence.frag,
        uniforms: this.promU,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.prominences.frustumCulled = false;
    this.prominences.renderOrder = 6;
    this.prominences.name = 'sun-prominences';
    this.root.add(this.prominences); // world-anchored (placed on the current limb when born)
    for (let i = 0; i < ARCS; i++) this.arcs.push({ age: 0, life: 20 });

    poleToScene(PHYSICAL.sun.poleRa, PHYSICAL.sun.poleDec, this.pole);
    nodeToScene(PHYSICAL.sun.poleRa, this.node);
    frameQuaternion(this.node, this.pole, this.tilt.quaternion);
  }

  resync(jd: number): void {
    this.spinDeg = PHYSICAL.sun.W0 + this.wRate * (jd - J2000);
  }

  /** Spawns an arc on the limb as seen from the camera, so it shows above the disk edge. */
  private spawnArc(i: number, camPos: Vector3): void {
    const view = this.tmp.copy(camPos).sub(this.root.position).normalize();
    const any = Math.abs(view.y) < 0.9 ? this.tmp2.set(0, 1, 0) : this.tmp2.set(1, 0, 0);
    const u = this.tmp3.crossVectors(view, any).normalize();
    const w = any.crossVectors(view, u).normalize();
    const ang = Math.random() * Math.PI * 2;
    // Point on the limb, nudged slightly toward the viewer so the arc's foot is hidden.
    const limb = u.multiplyScalar(Math.cos(ang)).addScaledVector(w, Math.sin(ang)).addScaledVector(view, 0.12 * (Math.random() - 0.3)).normalize();
    const span = (8 + Math.random() * 10) * (Math.PI / 180);
    const tangent = this.tmp2.crossVectors(view, limb).normalize();
    const A = (this.promU.uA.value as Vector3[])[i];
    const B = (this.promU.uB.value as Vector3[])[i];
    A.copy(limb).addScaledVector(tangent, -Math.tan(span / 2)).normalize();
    B.copy(limb).addScaledVector(tangent, Math.tan(span / 2)).addScaledVector(view, (Math.random() - 0.5) * 0.1).normalize();
    const P = (this.promU.uP.value as Vector4[])[i];
    P.set(0.08 + Math.random() * 0.16, 0.012 + Math.random() * 0.012, 0, Math.random() * 100);
    this.arcs[i].age = 0;
    this.arcs[i].life = 14 + Math.random() * 12;
  }

  update(ctx: FrameCtx): void {
    this.uniforms.uTime.value = ctx.time;
    const revPerSec = (this.wRate / 360) * ctx.daysPerSec;
    this.spinDeg = (this.spinDeg + compressRate(revPerSec) * 360 * ctx.dt) % 360;
    this.spin.rotation.y = (this.spinDeg * Math.PI) / 180;

    const cam = ctx.camera as PerspectiveCamera;
    this.corona.quaternion.copy(cam.quaternion);
    const D = cam.position.distanceTo(this.root.position);
    const R = SUN_RADIUS;
    // Apparent silhouette radius projected onto the billboard plane through the centre.
    this.coronaU.uDiskR.value = D > R * 1.0001 ? 1 / Math.sqrt(1 - (R * R) / (D * D)) : 50;

    const P = this.promU.uP.value as Vector4[];
    if (!this.arcsPlaced) {
      this.arcsPlaced = true;
      for (let i = 0; i < ARCS; i++) {
        this.spawnArc(i, cam.position);
        this.arcs[i].age = Math.random() * this.arcs[i].life * 0.8;
      }
    }
    for (let i = 0; i < ARCS; i++) {
      const a = this.arcs[i];
      a.age += ctx.dt;
      if (a.age >= a.life) this.spawnArc(i, cam.position);
      const t = a.age / a.life;
      P[i].z = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 1.5; // slow rise and fade
    }
  }
}
