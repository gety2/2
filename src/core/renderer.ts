import { NoToneMapping, SRGBColorSpace, WebGLRenderer } from 'three';

export class WebGL2UnavailableError extends Error {}

export function hasWebGL2(): WebGL2RenderingContext | null {
  try {
    const c = document.createElement('canvas');
    return c.getContext('webgl2');
  } catch {
    return null;
  }
}

export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  if (!hasWebGL2()) throw new WebGL2UnavailableError('WebGL2 is not available');
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false, // SMAA in post
    alpha: false,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
    logarithmicDepthBuffer: false, // dynamic near/far instead (see DECISIONS.md)
  });
  // Tone mapping happens once, in the ToneMappingEffect of the post chain.
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 1);
  renderer.info.autoReset = false;
  return renderer;
}

/** Shows a fatal Ukrainian message instead of a blank page. */
export function showFatal(title: string, text: string): void {
  const el = document.getElementById('fatal');
  if (!el) return;
  el.innerHTML = '';
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = text;
  el.append(h, p);
  el.hidden = false;
  document.getElementById('loader')?.classList.add('gone');
}
