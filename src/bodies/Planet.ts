import { Color, Mesh, ShaderMaterial, SphereGeometry, Vector3, type IUniform, type Texture } from 'three';
import { PHYSICAL, planetPositionEcliptic, type PlanetId } from '../astro/elements';
import { eclipticToScene } from '../astro/kepler';
import { compressRate, compressVector, radiusVis } from '../astro/scale';
import { J2000 } from '../astro/time';
import type { TexId, TextureStore } from '../core/assets';
import { SHADERS } from '../shaders';
import { Atmosphere, type AtmosphereOptions } from './Atmosphere';
import { Body, SHARED, frameQuaternion, makeEclipseUniforms, nodeToScene, poleToScene, type FrameCtx } from './Body';

export interface PlanetOptions {
  tex: TexId;
  rimColor?: string;
  rimStrength?: number;
  hazeColor?: string;
  haze?: number;
  specular?: number;
  atmosphere?: AtmosphereOptions;
  /** Extra visual radius beyond the atmosphere (e.g. rings), in planet radii. */
  outerFactor?: number;
  frameFactor?: number;
  defines?: Record<string, string>;
  kind?: 'planet' | 'dwarf';
}

const ecl = { x: 0, y: 0, z: 0 };

export function makeBodyMaterial(store: TextureStore, tex: TexId, o: Partial<PlanetOptions>, extra: Record<string, IUniform> = {}) {
  const eclipse = makeEclipseUniforms();
  const uniforms: Record<string, IUniform> = {
    ...SHARED,
    ...eclipse,
    uMap: { value: store.get(tex) },
    uAmbient: { value: 0.012 },
    uInvScale2: { value: new Vector3(1, 1, 1) },
    uRimColor: { value: new Color(o.rimColor ?? '#000000') },
    uRimStrength: { value: o.rimStrength ?? 0 },
    uHazeColor: { value: new Color(o.hazeColor ?? '#000000') },
    uHaze: { value: o.haze ?? 0 },
    uBloodMoon: { value: 0 },
    uSpecular: { value: o.specular ?? 0 },
    ...extra,
  };
  store.onUpgrade(tex, (t: Texture) => (uniforms.uMap.value = t));
  const material = new ShaderMaterial({
    vertexShader: SHADERS.planet.vert,
    fragmentShader: SHADERS.planet.frag,
    uniforms,
    defines: o.defines ?? {},
  });
  return { material, eclipse, uniforms };
}

export class Planet extends Body {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  readonly atmosphere: Atmosphere | null = null;
  protected readonly eqRadius: number;
  protected readonly polRadius: number;
  get eqR(): number {
    return this.eqRadius;
  }
  private readonly wRateDegPerDay: number;

  constructor(readonly pid: PlanetId, store: TextureStore, segments: number, o: PlanetOptions, extraTex: TexId[] = []) {
    const phys = PHYSICAL[pid];
    const r = radiusVis(phys.radiusKm);
    const atmoOuter = o.atmosphere ? o.atmosphere.shell : 1;
    const outer = r * Math.max(atmoOuter, o.outerFactor ?? 1);
    super(pid, o.kind ?? 'planet', r, outer, r * (o.frameFactor ?? 1), [o.tex, ...extraTex]);
    // Oblate spheroid: keep the volumetric mean radius, split into equatorial / polar.
    const f = phys.flattening;
    this.eqRadius = r / Math.cbrt(1 - f);
    this.polRadius = this.eqRadius * (1 - f);
    const { material, eclipse } = this.createMaterial(store, o);
    this.material = material;
    this.eclipse.push(eclipse);
    const geo = new SphereGeometry(1, segments, Math.round(segments / 2));
    this.mesh = new Mesh(geo, material);
    this.mesh.scale.set(this.eqRadius, this.polRadius, this.eqRadius);
    (material.uniforms.uInvScale2.value as Vector3).set(1, (this.eqRadius / this.polRadius) ** 2, 1);
    this.mesh.name = pid + '-surface';
    this.spin.add(this.mesh);

    if (o.atmosphere) {
      this.atmosphere = new Atmosphere(this.eqRadius, o.atmosphere);
      this.eclipse.push(this.atmosphere.eclipse);
      this.root.add(this.atmosphere.mesh);
    }

    poleToScene(phys.poleRa, phys.poleDec, this.pole);
    nodeToScene(phys.poleRa, this.node);
    frameQuaternion(this.node, this.pole, this.tilt.quaternion);
    this.wRateDegPerDay = phys.Wd;
  }

  protected createMaterial(store: TextureStore, o: PlanetOptions) {
    return makeBodyMaterial(store, o.tex, o);
  }

  resync(jd: number): void {
    const p = PHYSICAL[this.pid];
    this.spinDeg = p.W0 + p.Wd * (jd - J2000);
  }

  override setQualitySegments(segments: number): void {
    const g = this.mesh.geometry as SphereGeometry;
    if (g.parameters.widthSegments === segments) return;
    this.mesh.geometry = new SphereGeometry(1, segments, Math.round(segments / 2));
    g.dispose();
  }

  update(ctx: FrameCtx): void {
    planetPositionEcliptic(this.pid, ctx.jd, ecl);
    compressVector(ecl, ecl);
    eclipticToScene(ecl, this.root.position);
    // Anti-stroboscope: displayed spin speed is a compressed version of the true one.
    const revPerSec = (this.wRateDegPerDay / 360) * ctx.daysPerSec;
    this.spinDeg += compressRate(revPerSec) * 360 * ctx.dt;
    this.spinDeg %= 360;
    this.spin.rotation.y = (this.spinDeg * Math.PI) / 180;
    this.atmosphere?.setCenter(this.root.position);
  }
}

export const tmpWorld = new Vector3();
