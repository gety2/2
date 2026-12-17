import { AdditiveBlending, BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { SHADERS } from '../shaders';
import { SHARED, makeEclipseUniforms, type EclipseUniforms } from './Body';

export interface AtmosphereOptions {
  /** Shell radius as a multiple of the planet radius. */
  shell: number;
  /** Density scale height as a fraction of the planet radius. */
  scaleHeight: number;
  dayColor: string;
  twilightColor: string;
  intensity: number;
}

export class Atmosphere {
  readonly mesh: Mesh;
  readonly eclipse: EclipseUniforms;
  private readonly center: Vector3;

  constructor(radius: number, o: AtmosphereOptions) {
    this.eclipse = makeEclipseUniforms();
    this.center = new Vector3();
    const mat = new ShaderMaterial({
      vertexShader: SHADERS.atmosphere.vert,
      fragmentShader: SHADERS.atmosphere.frag,
      uniforms: {
        ...SHARED,
        ...this.eclipse,
        uCenter: { value: this.center },
        uRadius: { value: radius },
        uShell: { value: radius * o.shell },
        uScaleHeight: { value: radius * o.scaleHeight },
        uDayColor: { value: new Color(o.dayColor) },
        uTwilightColor: { value: new Color(o.twilightColor) },
        uIntensity: { value: o.intensity },
      },
      side: BackSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(new SphereGeometry(radius * o.shell, 96, 48), mat);
    this.mesh.renderOrder = 2;
    this.mesh.name = 'atmosphere';
  }

  setCenter(v: Vector3): void {
    this.center.copy(v);
  }
}
