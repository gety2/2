// requestAnimationFrame loop; pauses rendering and simulation while the tab is hidden.

export type FrameFn = (dt: number, nowMs: number, rawDtMs: number) => void;

export class Loop {
  private raf = 0;
  private last = 0;
  private running = false;
  hidden = typeof document !== 'undefined' && document.hidden;
  readonly visibilityListeners = new Set<(hidden: boolean) => void>();

  constructor(private readonly frame: FrameFn) {
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.hidden;
      for (const l of this.visibilityListeners) l(this.hidden);
      if (this.hidden) this.stopRaf();
      else if (this.running) this.kick();
    });
  }

  start(): void {
    this.running = true;
    if (!this.hidden) this.kick();
  }

  stop(): void {
    this.running = false;
    this.stopRaf();
  }

  private kick(): void {
    this.last = 0;
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  private stopRaf(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private readonly tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const raw = this.last ? now - this.last : 16.7;
    this.last = now;
    // Clamp long frames so a hitch never teleports the simulation.
    const dt = Math.min(raw, 100) / 1000;
    this.frame(dt, now, raw);
  };
}
