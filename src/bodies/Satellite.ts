import { Mesh, Quaternion, SphereGeometry, Vector3 } from 'three';
import { PHYSICAL } from '../astro/elements';
import { CHARON_PLUTO_MASS_RATIO, lunarNodeDeg, type MoonData } from '../astro/moons';
import { compressRate, moonOrbitRadius, radiusVis } from '../astro/scale';
import { J2000 } from '../astro/time';
import type { TexId, TextureStore } from '../core/assets';
import { Atmosphere } from './Atmosphere';
import { Body, frameQuaternion, type FrameCtx } from './Body';
import { makeBodyMaterial, type Planet } from './Planet';

const DEG = Math.PI / 180;
const ECL_NORTH = new Vector3(0, 1, 0);
const tmpQ = new Quaternion();
const tmpV = new Vector3();
const tmpU = new Vector3();

/**
 * A tidally locked satellite. Its frame: X = orbital node, Y = orbit normal.
 * The spin angle equals the orbital angle + 180°, so the prime meridian always
 * faces the planet ("constructive" tidal locking).
 */
export class Satellite extends Body {
  readonly mesh: Mesh;
  readonly orbitRadius: number;
  readonly orbitNormal = new Vector3();
  readonly orbitNode = new Vector3();
  /** Orbital angle from the node (deg). */
  theta = 0;
  private readonly host: Planet;
  readonly atmosphere: Atmosphere | null = null;
  /** For Pluto–Charon: fraction of the separation by which Pluto is displaced from the barycentre. */
  readonly baryShift: number = 0;

  constructor(readonly data: MoonData, host: Planet, store: TextureStore, segments: number) {
    const r = radiusVis(data.radiusKm);
    const isTitan = data.id === 'titan';
    super(data.id, 'moon', r, r * (isTitan ? 1.12 : 1), r, [data.id as TexId]);
    this.host = host;
    this.parent = host;
    const phys = PHYSICAL[host.pid];
    this.orbitRadius = moonOrbitRadius(data, phys.radiusKm, host.outerRadius);
    if (data.id === 'charon') {
      // Barycentre lies outside Pluto (2110 km from its centre, real) — keep that ratio to Pluto's radius.
      const sep = this.orbitRadius;
      const plutoOffset = host.radius * (2110 / 1188.3);
      this.baryShift = Math.min(plutoOffset / sep, 0.6);
      void CHARON_PLUTO_MASS_RATIO;
    }

    const { material, eclipse } = makeBodyMaterial(store, data.id as TexId, isTitan
      ? { hazeColor: '#d9952f', haze: 0.55 }
      : {});
    if (data.id === 'moon') material.uniforms.uBloodMoon.value = 1;
    this.eclipse.push(eclipse);
    this.mesh = new Mesh(new SphereGeometry(r, segments, Math.round(segments / 2)), material);
    this.mesh.name = data.id + '-surface';
    this.spin.add(this.mesh);
    if (isTitan) {
      this.atmosphere = new Atmosphere(r, { shell: 1.12, scaleHeight: 0.05, dayColor: '#e0a040', twilightColor: '#c0601c', intensity: 0.9 });
      this.eclipse.push(this.atmosphere.eclipse);
      this.root.add(this.atmosphere.mesh);
    }
    this.computeOrbitFrame(J2000);
  }

  /** Orbit plane: tilted from the planet's equator (or the ecliptic for the Moon). */
  private computeOrbitFrame(jd: number): void {
    const d = this.data;
    if (d.refPlane === 'ecliptic') {
      const node = lunarNodeDeg(jd - J2000) * DEG;
      // Ecliptic longitude λ → scene direction (cos λ, 0, −sin λ).
      this.orbitNode.set(Math.cos(node), 0, -Math.sin(node));
      this.orbitNormal.copy(ECL_NORTH).applyQuaternion(tmpQ.setFromAxisAngle(this.orbitNode, d.inclination * DEG));
    } else {
      this.orbitNode.copy(this.host.node);
      this.orbitNormal.copy(this.host.pole).applyQuaternion(tmpQ.setFromAxisAngle(this.orbitNode, d.inclination * DEG));
    }
    frameQuaternion(this.orbitNode, this.orbitNormal, this.tilt.quaternion);
  }

  resync(jd: number): void {
    const d = this.data;
    const days = jd - J2000;
    if (d.id === 'moon') {
      const L = 218.3164477 + 13.17639648 * days;
      this.theta = L - lunarNodeDeg(days);
    } else {
      this.theta = d.phase0 + (360 / d.periodDays) * days;
    }
    this.theta %= 360;
    this.computeOrbitFrame(jd);
  }

  /** Places the satellite at an explicit orbital angle (used by staged scenes). */
  setTheta(deg: number): void {
    this.theta = deg;
  }

  /** Orbital angle at which the satellite is closest to a world direction (from the planet). */
  thetaToward(dir: Vector3): number {
    tmpU.crossVectors(this.orbitNormal, this.orbitNode);
    return Math.atan2(dir.dot(tmpU), dir.dot(this.orbitNode)) / DEG;
  }

  update(ctx: FrameCtx): void {
    if (this.data.id === 'moon' && ctx.daysPerSec > 0) this.computeOrbitFrame(ctx.jd); // nodal regression
    const rev = ctx.daysPerSec / this.data.periodDays;
    this.theta = (this.theta + compressRate(rev) * 360 * ctx.dt) % 360;
    const th = this.theta * DEG;
    tmpU.crossVectors(this.orbitNormal, this.orbitNode); // in-plane 90° ahead of the node
    tmpV.copy(this.orbitNode).multiplyScalar(Math.cos(th)).addScaledVector(tmpU, Math.sin(th)); // unit dir

    const hostCenter = this.host.id === 'pluto' ? (this.host as Planet & { bary: Vector3 }).bary : this.host.position;
    if (this.data.id === 'charon') {
      const sep = this.orbitRadius;
      this.root.position.copy(hostCenter).addScaledVector(tmpV, sep * (1 - this.baryShift));
      // Pluto swings around the barycentre on the opposite side, also tidally locked.
      this.host.position.copy(hostCenter).addScaledVector(tmpV, -sep * this.baryShift);
      this.host.tilt.quaternion.copy(this.tilt.quaternion);
      this.host.spin.rotation.y = th; // sub-Charon meridian (lon 0) faces Charon
      this.host.atmosphere?.setCenter(this.host.position);
    } else {
      this.root.position.copy(hostCenter).addScaledVector(tmpV, this.orbitRadius);
    }
    this.spin.rotation.y = th + Math.PI;
    this.atmosphere?.setCenter(this.root.position);
  }
}
