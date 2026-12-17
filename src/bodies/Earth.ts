import { Mesh, ShaderMaterial, SphereGeometry, Vector3, type IUniform, type Texture } from 'three';
import type { TextureStore } from '../core/assets';
import { SHADERS } from '../shaders';
import { SHARED, makeEclipseUniforms, type FrameCtx, type EclipseUniforms } from './Body';
import { Planet, type PlanetOptions } from './Planet';
import { compressRate } from '../astro/scale';

/** Clouds drift eastward relative to the surface: +4 % of the spin rate (artistic). */
const CLOUD_EXTRA = 0.04;

export class Earth extends Planet {
  readonly clouds: Mesh;
  private cloudExtraDeg = 0;
  private readonly cloudEclipse: EclipseUniforms;
  declare private earthUniforms: Record<string, IUniform>;

  constructor(store: TextureStore, segments: number) {
    super('earth', store, segments, {
      tex: 'earth_day',
      atmosphere: { shell: 1.045, scaleHeight: 0.012, dayColor: '#4d8dff', twilightColor: '#ff7a33', intensity: 1.15 },
      frameFactor: 1.0,
    }, ['earth_night', 'earth_clouds', 'earth_specular']);

    this.cloudEclipse = makeEclipseUniforms();
    this.eclipse.push(this.cloudEclipse);
    const cu: Record<string, IUniform> = {
      ...SHARED,
      ...this.cloudEclipse,
      uClouds: { value: store.get('earth_clouds') },
      uAmbient: { value: 0.01 },
      uInvScale2: { value: new Vector3(1, 1, 1) },
    };
    store.onUpgrade('earth_clouds', (t: Texture) => (cu.uClouds.value = t));
    const cm = new ShaderMaterial({
      vertexShader: SHADERS.clouds.vert,
      fragmentShader: SHADERS.clouds.frag,
      uniforms: cu,
      transparent: true,
      depthWrite: false,
    });
    this.clouds = new Mesh(new SphereGeometry(this.eqRadius * 1.006, segments, Math.round(segments / 2)), cm);
    this.clouds.renderOrder = 1;
    this.clouds.name = 'earth-clouds';
    this.tilt.add(this.clouds);
  }

  protected override createMaterial(store: TextureStore, _o: PlanetOptions) {
    const eclipse = makeEclipseUniforms();
    const uniforms: Record<string, IUniform> = {
      ...SHARED,
      ...eclipse,
      uDay: { value: store.get('earth_day') },
      uNight: { value: store.get('earth_night') },
      uClouds: { value: store.get('earth_clouds') },
      uSpec: { value: store.get('earth_specular') },
      uAmbient: { value: 0.008 },
      uCloudOffset: { value: 0 },
      uCityIntensity: { value: 1.6 },
      uPole: { value: new Vector3(0, 1, 0) },
      uInvScale2: { value: new Vector3(1, 1, 1) },
    };
    store.onUpgrade('earth_day', (t) => (uniforms.uDay.value = t));
    store.onUpgrade('earth_night', (t) => (uniforms.uNight.value = t));
    store.onUpgrade('earth_clouds', (t) => (uniforms.uClouds.value = t));
    store.onUpgrade('earth_specular', (t) => (uniforms.uSpec.value = t));
    this.earthUniforms = uniforms;
    const material = new ShaderMaterial({
      vertexShader: SHADERS.earth.vert,
      fragmentShader: SHADERS.earth.frag,
      uniforms,
    });
    return { material, eclipse, uniforms };
  }

  override update(ctx: FrameCtx): void {
    super.update(ctx);
    // Clouds rotate a little faster than the ground (compressed like everything else).
    const rev = (360.9856235 / 360) * ctx.daysPerSec;
    this.cloudExtraDeg += compressRate(rev) * 360 * ctx.dt * CLOUD_EXTRA;
    this.cloudExtraDeg %= 360;
    this.clouds.rotation.y = ((this.spinDeg + this.cloudExtraDeg) * Math.PI) / 180;
    this.earthUniforms.uCloudOffset.value = -this.cloudExtraDeg / 360;
    (this.earthUniforms.uPole.value as Vector3).copy(this.pole);
  }

  override setQualitySegments(segments: number): void {
    super.setQualitySegments(segments);
  }
}
