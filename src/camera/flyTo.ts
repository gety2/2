// Camera director: cinematic flights (Bézier arcs over the ecliptic, eased), following
// the focused body, the start-up reveal and the Saturn ring fly-through.
import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Body } from '../bodies/Body';
import type { Saturn } from '../bodies/Saturn';
import { compressAu } from '../astro/scale';
import { SATURN_RINGS_KM, PHYSICAL } from '../astro/elements';

export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const UP = new Vector3(0, 1, 0);
const tmp = new Vector3();
const tmp2 = new Vector3();
const tmp3 = new Vector3();
const q = new Quaternion();

type Mode = 'free' | 'fly' | 'cine';

interface Flight {
  from: Vector3;
  fromTarget: Vector3;
  /** End camera offset relative to the target body (or absolute if body is null). */
  offset: Vector3;
  body: Body | null;
  t: number;
  duration: number;
  arc: number;
  /** Optional waypoints (relative to the body) for a Catmull-Rom path, e.g. through the Cassini gap. */
  via: Vector3[] | null;
  lookBody: boolean;
  path: Vector3[];
}

export class CameraDirector {
  mode: Mode = 'free';
  focus: Body | null = null;
  private flight: Flight | null = null;
  private readonly lastFocusPos = new Vector3();
  private cine: { pts: Vector3[]; look: Vector3[]; t: number; duration: number; onDone?: () => void } | null = null;
  reducedMotion = false;
  /** Fraction of the viewport height not covered by UI sheets (phones). */
  visibleHeight = 1;
  readonly listeners = new Set<(b: Body | null) => void>();

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly controls: OrbitControls,
    private readonly sun: Body,
    private readonly saturn: Saturn,
    private readonly overviewRadius: number,
  ) {}

  get flying(): boolean {
    return this.mode !== 'free';
  }

  /** Distance at which a sphere of radius r fills `frac` of the viewport height (and fits the width). */
  frameDistance(r: number, frac = 0.4): number {
    const vfov = MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const byH = r / Math.sin(Math.max(0.02, (vfov * frac * this.visibleHeight) / 2));
    const byW = r / Math.sin(Math.max(0.02, (hfov * 0.8) / 2));
    return Math.max(byH, byW);
  }

  overviewDistance(): number {
    const vfov = MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    // Fit Neptune's orbit (Pluto's aphelion may be cropped a little on wide screens).
    const R = this.overviewRadius;
    const byW = R / Math.tan(hfov / 2) + R * 0.15;
    const byH = (R * Math.sin(MathUtils.degToRad(25)) + R * 0.1) / Math.tan((vfov * this.visibleHeight) / 2) + R;
    return Math.max(byW, byH);
  }

  /** Camera offset (relative to the target) for the system overview: ~25° above the ecliptic. */
  overviewOffset(out: Vector3): Vector3 {
    const el = MathUtils.degToRad(25);
    const az = MathUtils.degToRad(-110);
    return out.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(this.overviewDistance());
  }

  /**
   * 3/4 view: ~65° between the directions to the camera and to the Sun, ~18° above the
   * orbital plane, so day and night sides are both visible.
   */
  framingOffset(b: Body, out: Vector3, sideHint = 1): Vector3 {
    if (b === this.sun) return out.copy(this.camera.position).sub(this.sun.position).normalize().multiplyScalar(this.frameDistance(b.frameRadius, 0.4));
    const d = this.frameDistance(b.frameRadius);
    const toSun = tmp.copy(this.sun.position).sub(b.position);
    toSun.y = 0;
    if (toSun.lengthSq() < 1e-6) toSun.set(1, 0, 0);
    toSun.normalize();
    q.setFromAxisAngle(UP, MathUtils.degToRad(65) * sideHint);
    const dir = toSun.applyQuaternion(q);
    const el = MathUtils.degToRad(18);
    out.copy(dir).multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)).normalize().multiplyScalar(d);
    return out;
  }

  minDistanceFor(b: Body | null): number {
    if (!b) return 2;
    if (b.id === 'saturn') return b.radius * 1.5;
    return Math.max(b.radius * 1.5, b.outerRadius * 1.15);
  }

  private sideHintFor(b: Body): number {
    // Keep the camera on the side it already is, to avoid crossing over the body.
    const toSun = tmp2.copy(this.sun.position).sub(b.position).setY(0).normalize();
    const toCam = tmp3.copy(this.camera.position).sub(b.position).setY(0).normalize();
    return toSun.x * toCam.z - toSun.z * toCam.x > 0 ? -1 : 1;
  }

  flyTo(b: Body | null, opts: { duration?: number; offset?: Vector3 } = {}): void {
    this.cine = null;
    const from = this.camera.position.clone();
    const fromTarget = this.controls.target.clone();
    let offset: Vector3;
    let via: Vector3[] | null = null;
    if (b === null) {
      offset = opts.offset ?? this.overviewOffset(new Vector3());
    } else if (opts.offset) {
      offset = opts.offset.clone();
    } else {
      offset = this.framingOffset(b, new Vector3(), this.sideHintFor(b));
      if (b.id === 'saturn') ({ offset, via } = this.saturnApproach(b as Saturn, offset));
    }
    const dist = from.distanceTo(tmp.copy(b ? b.position : this.sun.position).add(offset));
    const base = this.reducedMotion ? 1.0 : MathUtils.clamp(2 + dist / 900, 2, 3);
    this.flight = {
      from, fromTarget, offset, body: b, t: 0,
      duration: opts.duration ?? (via && !this.reducedMotion ? base + 0.8 : base),
      arc: this.reducedMotion ? 0.05 : 0.32,
      via: this.reducedMotion ? null : via,
      lookBody: true,
      path: [from, new Vector3(), new Vector3(), new Vector3()],
    };
    this.mode = 'fly';
    this.setFocus(b);
    this.controls.enabled = true;
  }

  /** Chooses an end position on the far side of the ring plane and a path through the Cassini gap. */
  private saturnApproach(s: Saturn, offset: Vector3): { offset: Vector3; via: Vector3[] | null } {
    const n = s.pole;
    const rel = tmp.copy(this.camera.position).sub(s.position);
    const startSide = Math.sign(rel.dot(n)) || 1;
    // Candidate end offsets: ±65° azimuth, ±18° elevation; prefer the opposite side of the rings.
    const cands: Vector3[] = [];
    for (const el of [18, -18])
      for (const side of [1, -1]) {
        const o = this.framingOffset(s, new Vector3(), side);
        if (el < 0) o.y = -o.y;
        cands.push(o);
      }
    const best = cands.find((o) => Math.sign(o.dot(n)) !== startSide) ?? offset;
    const cassini = ((SATURN_RINGS_KM.bOuter + SATURN_RINGS_KM.cassiniOuter) / 2 / PHYSICAL.saturn.eqRadiusKm) * s.eqR;
    // Gap point on the side facing the camera.
    const radial = tmp2.copy(rel).addScaledVector(n, -rel.dot(n));
    if (radial.lengthSq() < 1e-6) radial.set(1, 0, 0);
    radial.normalize();
    const W = radial.clone().multiplyScalar(cassini);
    const h = s.radius * 0.8;
    const A = W.clone().addScaledVector(n, startSide * h);
    const B = W.clone().addScaledVector(n, -startSide * h);
    return { offset: best.clone(), via: [A, B] };
  }

  /** Start-up reveal: from near the Sun out to the overview in ~4.5 s. */
  intro(): void {
    const off = this.overviewOffset(new Vector3());
    const near = off.clone().normalize().multiplyScalar(this.sun.radius * 3.2);
    near.y += this.sun.radius * 0.4;
    this.camera.position.copy(near);
    this.controls.target.set(0, 0, 0);
    this.camera.lookAt(0, 0, 0);
    if (this.reducedMotion) {
      this.camera.position.copy(off);
      this.setFocus(null);
      return;
    }
    this.flight = { from: near, fromTarget: new Vector3(), offset: off, body: null, t: 0, duration: 4.6, arc: 0.06, via: null, lookBody: true, path: [] };
    this.mode = 'fly';
    this.setFocus(null);
  }

  /** Cinematic pass through Saturn's rings (ring-local keyframes). */
  ringFlythrough(onDone?: () => void): void {
    const s = this.saturn;
    const Ro = s.ringOuter;
    const n = s.pole;
    const x = s.node;
    const z = tmp3.crossVectors(x, n).normalize().clone();
    // Start on the sunlit side when possible.
    const sunSide = Math.sign(tmp.copy(this.sun.position).sub(s.position).dot(n)) || 1;
    const key = (phiDeg: number, r: number, y: number) => {
      const p = MathUtils.degToRad(phiDeg);
      return x.clone().multiplyScalar(Math.cos(p) * r * Ro).addScaledVector(z, Math.sin(p) * r * Ro).addScaledVector(n, y * Ro * sunSide);
    };
    // Look toward the Sun-facing side of the planet so the ring particles are front-lit.
    const pts = [
      this.camera.position.clone().sub(s.position),
      key(-70, 1.9, 0.45),
      key(-38, 1.08, 0.09),
      key(-20, 0.83, 0.0035),
      key(-4, 0.8, 0.0012),
      key(12, 0.79, -0.0012),
      key(26, 0.84, -0.006),
      key(42, 1.02, -0.11),
      key(66, 1.75, -0.42),
    ];
    const look = pts.map((p, i) => (i >= 2 && i <= 6 ? key(MathUtils.radToDeg(Math.atan2(p.dot(z), p.dot(x))) + 30, 0.79, 0) : new Vector3()));
    this.cine = { pts, look, t: 0, duration: this.reducedMotion ? 6 : 15, onDone };
    this.flight = null;
    this.mode = 'cine';
    this.setFocus(s);
  }

  /** Instant placement (staged scenes, deep links). */
  jumpTo(b: Body | null, offset: Vector3): void {
    this.flight = null;
    this.cine = null;
    this.mode = 'free';
    const p = b ? b.position : this.sun.position;
    this.camera.position.copy(p).add(offset);
    this.controls.target.copy(p);
    this.camera.lookAt(p);
    this.setFocus(b);
  }

  stop(): void {
    // Interrupt: stay exactly where we are (no jump).
    this.flight = null;
    this.cine = null;
    this.mode = 'free';
  }

  setFocus(b: Body | null): void {
    this.focus = b;
    this.lastFocusPos.copy(b ? b.position : this.sun.position);
    this.controls.minDistance = this.minDistanceFor(b ?? this.sun);
    this.controls.maxDistance = Math.max(compressAu(49.5) * 1.15, this.overviewDistance() * 1.15);
    for (const l of this.listeners) l(b);
  }

  update(dt: number): void {
    const target = this.focus ?? this.sun;
    if (this.mode === 'fly' && this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      const e = easeInOutCubic(f.t);
      const bp = f.body ? f.body.position : this.sun.position;
      const end = tmp.copy(bp).add(f.offset);
      if (f.via) {
        f.path[1].copy(bp).add(f.via[0]);
        f.path[2].copy(bp).add(f.via[1]);
        f.path[3].copy(end);
        catmull(f.path, e, this.camera.position);
      } else {
        // Quadratic Bézier with the control point raised above the ecliptic.
        const span = f.from.distanceTo(end);
        const c = tmp2.copy(f.from).add(end).multiplyScalar(0.5).addScaledVector(UP, span * f.arc);
        const u = 1 - e;
        this.camera.position.copy(f.from).multiplyScalar(u * u).addScaledVector(c, 2 * u * e).addScaledVector(end, e * e);
      }
      // Target glides from the old target to the body, in sync with the camera.
      const te = easeInOutCubic(Math.min(1, f.t * 1.25));
      this.controls.target.copy(f.fromTarget).lerp(bp, te);
      this.lastFocusPos.copy(bp);
      if (f.t >= 1) {
        this.flight = null;
        this.mode = 'free';
      }
      this.camera.lookAt(this.controls.target);
      return;
    }
    if (this.mode === 'cine' && this.cine) {
      const c = this.cine;
      c.t = Math.min(1, c.t + dt / c.duration);
      const e = c.t < 0.5 ? 2 * c.t * c.t : 1 - Math.pow(-2 * c.t + 2, 2) / 2;
      catmull(c.pts, e, this.camera.position);
      this.camera.position.add(this.saturn.position);
      // Look direction: blend between the path tangent region and Saturn.
      const k = (c.pts.length - 1) * e;
      const i = Math.min(c.look.length - 2, Math.floor(k));
      const a = c.look[i], b = c.look[i + 1];
      const lk = tmp.copy(a).lerp(b, k - i).add(this.saturn.position);
      const toPlanet = smoothPulse(e, 0.18, 0.72);
      this.controls.target.copy(this.saturn.position).lerp(lk, toPlanet);
      this.camera.lookAt(this.controls.target);
      this.lastFocusPos.copy(this.saturn.position);
      if (c.t >= 1) {
        this.cine = null;
        this.mode = 'free';
        this.controls.target.copy(this.saturn.position);
        c.onDone?.();
      }
      return;
    }
    // Follow: camera and target move together with the focused body.
    const p = target.position;
    tmp.copy(p).sub(this.lastFocusPos);
    if (tmp.lengthSq() > 0) {
      this.camera.position.add(tmp);
      this.controls.target.add(tmp);
    }
    this.controls.target.copy(p);
    this.lastFocusPos.copy(p);
  }
}

/** Centripetal-free uniform Catmull-Rom through all points, t ∈ [0,1]. */
function catmull(pts: Vector3[], t: number, out: Vector3): Vector3 {
  const n = pts.length - 1;
  const x = Math.min(n - 1e-6, Math.max(0, t * n));
  const i = Math.floor(x);
  const u = x - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[Math.min(n, i + 1)], p3 = pts[Math.min(n, i + 2)];
  const u2 = u * u, u3 = u2 * u;
  out.set(0, 0, 0)
    .addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u)
    .addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1)
    .addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u)
    .addScaledVector(p3, 0.5 * u3 - 0.5 * u2);
  return out;
}

function smoothPulse(x: number, a: number, b: number): number {
  const s = (t: number) => t * t * (3 - 2 * t);
  const up = s(Math.min(1, Math.max(0, (x - a) / 0.12)));
  const down = 1 - s(Math.min(1, Math.max(0, (x - b) / 0.15)));
  return up * down;
}
