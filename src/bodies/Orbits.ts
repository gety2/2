// Orbit lines (Line2 / LineMaterial → device-independent thickness), true ellipses with
// real inclinations, radially compressed like the bodies. 720 segments per orbit.
import { Color, Group, Vector3 } from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { planetOrbitAt, type OrbitState, type PlanetId, PLANET_ORDER } from '../astro/elements';
import { orbitalToEcliptic, eclipticToScene, DEG } from '../astro/kepler';
import { compressVector } from '../astro/scale';
import { COMETS, cometSemiMajor } from '../astro/comets';
import type { Satellite } from './Satellite';

const SEGMENTS = 720;
const WHITE = new Color(1, 1, 1);
const AMBER = new Color('#F5B544');

export interface OrbitLine {
  id: string;
  line: Line2;
  mat: LineMaterial;
  base: number; // base opacity
  highlight: number; // 0..1 animated
  target: number;
  visibility: number; // 0..1 (moon orbits fade with distance)
}

function ellipsePoints(a: number, e: number, I: number, w: number, node: number, out: number[]): void {
  out.length = 0;
  const p = { x: 0, y: 0, z: 0 };
  const hyper = e >= 1;
  for (let k = 0; k <= SEGMENTS; k++) {
    // Uniform in true anomaly → smooth near perihelion even for e ≈ 0.97.
    const nu = (k / SEGMENTS) * Math.PI * 2 - Math.PI;
    if (hyper) continue;
    const r = (a * (1 - e * e)) / (1 + e * Math.cos(nu));
    orbitalToEcliptic(r * Math.cos(nu), r * Math.sin(nu), I, w, node, p);
    compressVector(p, p);
    eclipticToScene(p, p);
    out.push(p.x, p.y, p.z);
  }
}

export class Orbits {
  readonly group = new Group();
  readonly lines = new Map<string, OrbitLine>();
  private readonly moonLines: Array<{ o: OrbitLine; sat: Satellite }> = [];
  private lastBuildJd = -1e9;
  private readonly buf: number[] = [];
  visible = true;
  selected: string | null = null;

  constructor(sats: Satellite[]) {
    for (const id of PLANET_ORDER) this.add(id, 0.16);
    for (const c of COMETS) this.add('comet-' + c.id, 0.07);
    for (const s of sats) {
      const o = this.add('moon-' + s.data.id, 0.18);
      this.moonLines.push({ o, sat: s });
      // Unit circle in the satellite's orbital plane; scaled & placed every frame.
      const pts: number[] = [];
      for (let k = 0; k <= 256; k++) {
        const t = (k / 256) * Math.PI * 2;
        pts.push(Math.cos(t), 0, -Math.sin(t));
      }
      (o.line.geometry as LineGeometry).setPositions(pts);
      o.line.computeLineDistances();
    }
    this.buildComets();
  }

  private add(id: string, base: number): OrbitLine {
    const geo = new LineGeometry();
    geo.setPositions([0, 0, 0, 0, 0, 0]);
    const mat = new LineMaterial({
      color: 0xffffff,
      linewidth: 1.1,
      transparent: true,
      opacity: base,
      depthWrite: false,
      worldUnits: false,
    });
    const line = new Line2(geo, mat);
    line.frustumCulled = false;
    line.renderOrder = 1;
    line.name = 'orbit-' + id;
    this.group.add(line);
    const o: OrbitLine = { id, line, mat, base, highlight: 0, target: 0, visibility: 1 };
    this.lines.set(id, o);
    return o;
  }

  private buildComets(): void {
    for (const c of COMETS) {
      ellipsePoints(cometSemiMajor(c), c.e, c.i * DEG, c.w * DEG, c.node * DEG, this.buf);
      const o = this.lines.get('comet-' + c.id)!;
      (o.line.geometry as LineGeometry).setPositions(this.buf);
    }
  }

  /** Planet orbits drift slowly (element rates per century): rebuilt after large date changes. */
  rebuildPlanets(jd: number, force = false): void {
    if (!force && Math.abs(jd - this.lastBuildJd) < 3650) return;
    this.lastBuildJd = jd;
    const o: OrbitState = { a: 0, e: 0, I: 0, w: 0, node: 0, M: 0 };
    for (const id of PLANET_ORDER) {
      planetOrbitAt(id as PlanetId, jd, o);
      ellipsePoints(o.a, o.e, o.I, o.w, o.node, this.buf);
      const l = this.lines.get(id)!;
      const g = l.line.geometry as LineGeometry;
      g.setPositions(this.buf);
      l.line.computeLineDistances();
    }
  }

  setResolution(w: number, h: number): void {
    for (const l of this.lines.values()) l.mat.resolution.set(w, h);
  }

  select(id: string | null): void {
    this.selected = id;
    for (const l of this.lines.values()) l.target = l.id === id || l.id === 'moon-' + id ? 1 : 0;
  }

  update(dt: number, camPos: Vector3): void {
    const k = 1 - Math.exp(-dt * 6);
    for (const { o, sat } of this.moonLines) {
      const host = sat.parent!;
      // Moon orbits only near their planet.
      const d = camPos.distanceTo(host.position);
      const near = 1 - smooth(sat.orbitRadius * 6, sat.orbitRadius * 14, d);
      o.visibility = near;
      const ln = o.line;
      const hostCenter = host.id === 'pluto' ? (host as unknown as { bary: Vector3 }).bary : host.position;
      ln.position.copy(hostCenter);
      ln.quaternion.copy(sat.tilt.quaternion);
      ln.scale.setScalar(sat.orbitRadius * (1 - sat.baryShift));
    }
    for (const l of this.lines.values()) {
      l.highlight += (l.target - l.highlight) * k;
      const op = (l.base + (0.6 - l.base) * l.highlight) * l.visibility;
      l.mat.opacity = op;
      l.mat.color.copy(WHITE).lerp(AMBER, l.highlight);
      l.line.visible = this.visible && op > 0.004;
    }
  }
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
