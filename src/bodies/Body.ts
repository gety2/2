import { Group, Matrix4, Quaternion, Vector3, Vector4, type Camera, type IUniform } from 'three';
import type { BodyId } from '../astro/elements';
import { equatorialToEcliptic, eclipticToScene, raDecToVector } from '../astro/kepler';
import { SUN_RADIUS } from '../astro/scale';
import type { TexId } from '../core/assets';

export type BodyKind = 'star' | 'planet' | 'dwarf' | 'moon';

export interface FrameCtx {
  jd: number;
  /** Real seconds since the previous frame. */
  dt: number;
  /** Simulation days per real second (0 when paused). */
  daysPerSec: number;
  /** Real seconds since start (for shader animation; stops when the tab is hidden). */
  time: number;
  camera: Camera;
}

/** Uniforms shared by every lit material (the Sun is at the origin). */
export const SHARED = {
  uSunPos: { value: new Vector3(0, 0, 0) },
  uSunRadius: { value: SUN_RADIUS },
  uSunIntensity: { value: 1.55 },
};

export interface EclipseUniforms {
  uOcc: IUniform<Vector4[]>;
  uOccCount: IUniform<number>;
}

export function makeEclipseUniforms(): EclipseUniforms {
  return {
    uOcc: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
    uOccCount: { value: 0 },
  };
}

const tmpA = { x: 0, y: 0, z: 0 };

/** IAU pole (RA/Dec, J2000 equatorial) → unit vector in the scene frame. */
export function poleToScene(raDeg: number, decDeg: number, out: Vector3): Vector3 {
  raDecToVector(raDeg, decDeg, tmpA);
  equatorialToEcliptic(tmpA, tmpA);
  eclipticToScene(tmpA, out);
  return out.normalize();
}

/** The ICRF equator's ascending node of a body's equator, Q = (−sin α, cos α, 0), in scene coords. */
export function nodeToScene(raDeg: number, out: Vector3): Vector3 {
  const a = (raDeg * Math.PI) / 180;
  tmpA.x = -Math.sin(a);
  tmpA.y = Math.cos(a);
  tmpA.z = 0;
  equatorialToEcliptic(tmpA, tmpA);
  eclipticToScene(tmpA, out);
  return out.normalize();
}

const mBasis = new Matrix4();
const vZ = new Vector3();
/** Orientation with local X = node, local Y = pole (Z completes a right-handed frame). */
export function frameQuaternion(node: Vector3, pole: Vector3, out: Quaternion): Quaternion {
  vZ.crossVectors(node, pole).normalize();
  mBasis.makeBasis(node, pole, vZ);
  return out.setFromRotationMatrix(mBasis);
}

export abstract class Body {
  readonly root = new Group();
  /** Equatorial frame: +Y = north pole; rings live here (no spin). */
  readonly tilt = new Group();
  /** Rotates about the tilt frame's Y by the prime-meridian angle W. */
  readonly spin = new Group();
  moons: Body[] = [];
  parent: Body | null = null;
  /** Surfaces that receive analytic eclipse shadows. */
  readonly eclipse: EclipseUniforms[] = [];
  /** Spin angle W in degrees. */
  spinDeg = 0;
  readonly pole = new Vector3(0, 1, 0);
  readonly node = new Vector3(1, 0, 0);
  /** World position (alias of root.position). */
  get position(): Vector3 {
    return this.root.position;
  }

  constructor(
    readonly id: BodyId,
    readonly kind: BodyKind,
    /** Mean visual radius. */
    readonly radius: number,
    /** Visual radius incl. atmosphere / rings (camera limits, picking, moon clearance). */
    readonly outerRadius: number,
    /** Radius to frame at ~40 % of the viewport height. */
    readonly frameRadius: number,
    readonly textures: TexId[],
  ) {
    this.root.name = id;
    this.root.add(this.tilt);
    this.tilt.add(this.spin);
  }

  abstract update(ctx: FrameCtx): void;
  /** Re-derive time-dependent angles after a date jump. */
  abstract resync(jd: number): void;
  setQualitySegments(_segments: number): void {}
}
