// ?debug=1 overlay: FPS, frame time, draw calls, triangles, quality level, sim date.
import type { WebGLRenderer } from 'three';

export class DebugPanel {
  private readonly el: HTMLElement;
  private frames = 0;
  private acc = 0;
  private lastUpdate = 0;
  fps = 0;
  frameMs = 0;
  calls = 0;
  triangles = 0;

  constructor(private readonly visible: boolean) {
    this.el = document.createElement('div');
    this.el.id = 'debug';
    this.el.setAttribute('aria-hidden', 'true');
    if (visible) document.body.appendChild(this.el);
  }

  update(renderer: WebGLRenderer, rawDtMs: number, nowMs: number, quality: string, date: string, extra = ''): void {
    this.frames++;
    this.acc += rawDtMs;
    this.calls = renderer.info.render.calls;
    this.triangles = renderer.info.render.triangles;
    if (nowMs - this.lastUpdate < 500) return;
    this.fps = (this.frames * 1000) / Math.max(1, this.acc);
    this.frameMs = this.acc / Math.max(1, this.frames);
    this.frames = 0;
    this.acc = 0;
    this.lastUpdate = nowMs;
    // Exposed for automated tests (Playwright).
    (window as unknown as { __solarDebug: object }).__solarDebug = {
      fps: this.fps, frameMs: this.frameMs, calls: this.calls, triangles: this.triangles, quality, date,
    };
    if (!this.visible) return;
    this.el.textContent =
      `FPS ${this.fps.toFixed(1)}  ·  ${this.frameMs.toFixed(1)} ms\n` +
      `draw calls ${this.calls}  ·  tris ${(this.triangles / 1000).toFixed(1)}k\n` +
      `quality ${quality}\n${date}${extra ? '\n' + extra : ''}`;
  }
}
