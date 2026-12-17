import { DoubleSide, Mesh, RingGeometry, ShaderMaterial, Vector2, Vector3, type IUniform } from 'three';
import type { TextureStore } from '../core/assets';
import { SHADERS } from '../shaders';
import { SHARED, makeEclipseUniforms, type FrameCtx } from './Body';
import { Planet, makeBodyMaterial, type PlanetOptions } from './Planet';

export class Saturn extends Planet {
  readonly rings: Mesh;
  readonly ringInner: number;
  readonly ringOuter: number;
  private readonly ringUniforms: Record<string, IUniform>;
  declare private planetRingUniforms: Record<string, IUniform>;
  /** 0..1 — the textured ring plane fades out during the fly-through. */
  ringFade = 1;

  constructor(store: TextureStore, segments: number) {
    const { inner, outer } = store.ringRadii;
    super('saturn', store, segments, {
      tex: 'saturn',
      outerFactor: outer * 1.04,
      frameFactor: 1.45,
      defines: { RING_SHADOW: '' },
    }, ['saturn_rings']);
    this.ringInner = inner * this.eqRadius;
    this.ringOuter = outer * this.eqRadius;

    const eclipse = makeEclipseUniforms();
    this.eclipse.push(eclipse);
    this.ringUniforms = {
      ...SHARED,
      ...eclipse,
      uRingTex: { value: store.get('saturn_rings') },
      uRadii: { value: new Vector2(this.ringInner, this.ringOuter) },
      uPlanetCenter: { value: new Vector3() },
      uPole: { value: new Vector3() },
      uPlanetR: { value: new Vector2(this.eqRadius, this.polRadius) },
      uFade: { value: 1 },
    };
    store.onUpgrade('saturn_rings', (t) => {
      this.ringUniforms.uRingTex.value = t;
      this.planetRingUniforms.uRingTex.value = t;
    });
    const geo = new RingGeometry(this.ringInner, this.ringOuter, 384, 6);
    geo.rotateX(-Math.PI / 2); // into the equatorial (XZ) plane
    const mat = new ShaderMaterial({
      vertexShader: SHADERS.rings.vert,
      fragmentShader: SHADERS.rings.frag,
      uniforms: this.ringUniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    this.rings = new Mesh(geo, mat);
    this.rings.name = 'saturn-rings';
    this.rings.renderOrder = 3;
    this.tilt.add(this.rings);
  }

  protected override createMaterial(store: TextureStore, o: PlanetOptions) {
    const { inner, outer } = store.ringRadii;
    const r = makeBodyMaterial(store, o.tex, o, {
      uRingTex: { value: store.get('saturn_rings') },
      uRingRadii: { value: new Vector2(inner, outer) }, // rescaled in update (radius unknown here)
      uRingNormal: { value: new Vector3() },
      uPlanetCenter: { value: new Vector3() },
    });
    this.planetRingUniforms = r.uniforms;
    return r;
  }

  override update(ctx: FrameCtx): void {
    super.update(ctx);
    (this.planetRingUniforms.uRingRadii.value as Vector2).set(this.ringInner, this.ringOuter);
    (this.planetRingUniforms.uRingNormal.value as Vector3).copy(this.pole);
    (this.planetRingUniforms.uPlanetCenter.value as Vector3).copy(this.root.position);
    (this.ringUniforms.uPlanetCenter.value as Vector3).copy(this.root.position);
    (this.ringUniforms.uPole.value as Vector3).copy(this.pole);
    this.ringUniforms.uFade.value = this.ringFade;
    this.rings.visible = this.ringFade > 0.002;
  }
}
