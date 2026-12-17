// Comet: irregular nucleus + coma + two ribbon tails.
//  • ion tail: straight, bluish, exactly anti-sunward;
//  • dust tail: curved, yellowish, between anti-sunward and −velocity, lagging along the orbit.
// Length & brightness ∝ 1/r² (capped); almost nothing far from the Sun.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, PlaneGeometry,
  ShaderMaterial, Vector3, type Camera, type IUniform,
} from 'three';
import { cometPositionEcliptic, type CometData } from '../astro/comets';
import { eclipticToScene } from '../astro/kepler';
import { compressVector } from '../astro/scale';
import { SHADERS } from '../shaders';
import { makeRock } from './rocks';

const N = 48;

class Ribbon {
  readonly mesh: Mesh;
  readonly pos = new Float32Array(N * 2 * 3);
  readonly u: Record<string, IUniform>;
  constructor(color: string, ion: boolean, time: IUniform<number>) {
    const g = new BufferGeometry();
    const tail = new Float32Array(N * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      tail.set([s, -1, s, 1], i * 4);
      if (i < N - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('aTail', new BufferAttribute(tail, 2));
    g.setIndex(idx);
    this.u = { uColor: { value: new Color(color) }, uIntensity: { value: 0 }, uTime: time, uIon: { value: ion ? 1 : 0 } };
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: SHADERS.tail.vert,
        fragmentShader: SHADERS.tail.frag,
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: 2,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }
}

const vEcl = { x: 0, y: 0, z: 0 };
const pPrev = new Vector3();
const vel = new Vector3();
const anti = new Vector3();
const tmp = new Vector3();
const tan = new Vector3();
const side = new Vector3();
const toCam = new Vector3();
const pt = new Vector3();

export class Comet {
  readonly group = new Group();
  readonly nucleus: Mesh;
  readonly coma: Mesh;
  private readonly ion: Ribbon;
  private readonly dust: Ribbon;
  private readonly comaU: Record<string, IUniform>;
  readonly position = new Vector3();
  rAu = 10;
  activity = 0;

  constructor(readonly data: CometData, time: IUniform<number>) {
    this.nucleus = new Mesh(makeRock(data.id.length * 31 + 5, 2, 0.3, 0.35), new MeshLambertMaterial({ color: 0x8a8378 }));
    this.nucleus.scale.setScalar(0.45);
    this.comaU = { uColor: { value: new Color('#bfe3ff') }, uIntensity: { value: 0 } };
    this.coma = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        vertexShader: SHADERS.coma.vert,
        fragmentShader: SHADERS.coma.frag,
        uniforms: this.comaU,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.coma.renderOrder = 4;
    this.ion = new Ribbon('#6fb6ff', true, time);
    this.dust = new Ribbon('#ffe2a6', false, time);
    this.group.add(this.nucleus, this.coma, this.ion.mesh, this.dust.mesh);
    this.group.name = 'comet-' + data.id;
  }

  private scenePos(jd: number, out: Vector3): number {
    cometPositionEcliptic(this.data, jd, vEcl);
    const r = Math.hypot(vEcl.x, vEcl.y, vEcl.z);
    compressVector(vEcl, vEcl);
    eclipticToScene(vEcl, out);
    return r;
  }

  update(jd: number, camera: Camera, dt: number): void {
    this.rAu = this.scenePos(jd, this.position);
    this.scenePos(jd - 1, pPrev);
    vel.subVectors(this.position, pPrev).normalize();
    anti.copy(this.position).normalize();
    this.nucleus.position.copy(this.position);
    this.nucleus.rotation.y += dt * 0.2;
    this.nucleus.rotation.x += dt * 0.07;

    const act = Math.min(1, 0.85 / (this.rAu * this.rAu));
    this.activity = act;
    const on = act > 0.02;
    this.ion.mesh.visible = this.dust.mesh.visible = on;
    this.coma.position.copy(this.position);
    this.coma.quaternion.copy(camera.quaternion);
    this.coma.scale.setScalar(1.2 + 9 * act);
    this.comaU.uIntensity.value = 0.25 + 2.2 * act;
    if (!on) return;

    const L = 78 * act;
    this.ion.u.uIntensity.value = 1.3 * act;
    this.dust.u.uIntensity.value = 1.0 * act;
    // Ion tail — straight from the Sun.
    this.fill(this.ion, (t, out) => out.copy(this.position).addScaledVector(anti, L * t), (t) => 0.25 + 2.2 * t * Math.sqrt(act), camera);
    // Dust tail — curved, lagging behind the motion.
    const Ld = L * 0.72;
    this.fill(this.dust, (t, out) => out.copy(this.position).addScaledVector(anti, Ld * t).addScaledVector(vel, -Ld * 0.42 * t * t), (t) => 0.4 + 6 * t * Math.sqrt(act), camera);
  }

  private fill(rb: Ribbon, at: (t: number, out: Vector3) => Vector3, width: (t: number) => number, camera: Camera): void {
    const p = rb.pos;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      at(t, pt);
      at(Math.min(1, t + 0.01), tmp);
      tan.subVectors(tmp, pt);
      if (tan.lengthSq() < 1e-10) tan.copy(anti);
      toCam.subVectors(camera.position, pt);
      side.crossVectors(tan, toCam).normalize().multiplyScalar(width(t));
      p[i * 6] = pt.x - side.x;
      p[i * 6 + 1] = pt.y - side.y;
      p[i * 6 + 2] = pt.z - side.z;
      p[i * 6 + 3] = pt.x + side.x;
      p[i * 6 + 4] = pt.y + side.y;
      p[i * 6 + 5] = pt.z + side.z;
    }
    (rb.mesh.geometry.attributes.position as BufferAttribute).needsUpdate = true;
  }
}
