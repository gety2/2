// Post chain: HDR (HalfFloat) → God rays → Bloom (mipmap) → ACES Filmic + Vignette → SMAA → sRGB.
import { HalfFloatType, type Camera, type Mesh, type Scene, type WebGLRenderer } from 'three';
import {
  BloomEffect, EffectComposer, EffectPass, GodRaysEffect, KernelSize, RenderPass,
  SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import type { QualitySettings } from './quality';

export class Post {
  readonly composer: EffectComposer;
  readonly renderPass: RenderPass;
  readonly godRays: GodRaysEffect;
  readonly bloom: BloomEffect;
  private readonly godPass: EffectPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, sunProxy: Mesh, q: QualitySettings) {
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: 0, stencilBuffer: false });
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.godRays = new GodRaysEffect(camera, sunProxy, {
      resolutionScale: q.godRaysScale,
      density: 0.94,
      decay: 0.925,
      weight: 0.42,
      exposure: 0.62,
      samples: 64,
      clampMax: 1.0,
      blur: true,
      kernelSize: KernelSize.SMALL,
    });
    this.godPass = new EffectPass(camera, this.godRays);
    this.godPass.enabled = q.godRays;
    this.composer.addPass(this.godPass);

    this.bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 0.95,
      luminanceSmoothing: 0.25,
      intensity: 1.15,
      radius: 0.72,
      levels: 8,
      resolutionScale: q.bloomScale,
    });
    this.composer.addPass(new EffectPass(camera, this.bloom));

    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.5 });
    this.composer.addPass(new EffectPass(camera, tone, vignette));
    this.composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.HIGH })));
  }

  applyQuality(q: QualitySettings): void {
    this.godPass.enabled = q.godRays;
    this.godRays.resolution.scale = q.godRaysScale;
    this.bloom.resolution.scale = q.bloomScale;
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false);
  }

  render(dt: number): void {
    this.composer.render(dt);
  }
}
