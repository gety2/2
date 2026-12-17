// Quality tiers, initial heuristic and dynamic down-scaling with hysteresis.

export type QualityLevel = 'high' | 'medium' | 'low';
export const LEVELS: QualityLevel[] = ['low', 'medium', 'high'];

export interface QualitySettings {
  level: QualityLevel;
  pixelRatio: number;
  /** Largest texture tier to stream (k = 1024 px). */
  maxTexK: number;
  skyK: number;
  godRays: boolean;
  godRaysScale: number;
  bloomScale: number;
  asteroids: number;
  sphereSegments: number;
  debris: number;
  sunDetail: number; // noise octaves
}

export const PRESETS: Record<QualityLevel, QualitySettings> = {
  high: { level: 'high', pixelRatio: 2, maxTexK: 8, skyK: 8, godRays: true, godRaysScale: 0.6, bloomScale: 1, asteroids: 5200, sphereSegments: 128, debris: 3000, sunDetail: 5 },
  medium: { level: 'medium', pixelRatio: 1.5, maxTexK: 4, skyK: 4, godRays: true, godRaysScale: 0.5, bloomScale: 1, asteroids: 3200, sphereSegments: 96, debris: 1800, sunDetail: 4 },
  low: { level: 'low', pixelRatio: 1, maxTexK: 2, skyK: 4, godRays: false, godRaysScale: 0.5, bloomScale: 0.5, asteroids: 1200, sphereSegments: 64, debris: 800, sunDetail: 3 },
};

export const isTouchDevice = (): boolean =>
  typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1);

export function isMobile(): boolean {
  const ua = navigator.userAgent;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (isTouchDevice() && Math.min(screen.width, screen.height) < 820);
}

/** Heuristic from device class, memory, cores and GPU renderer string. */
export function detectQuality(gl: WebGL2RenderingContext | null): QualityLevel {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 4;
  let gpu = '';
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
  }
  const g = gpu.toLowerCase();
  const software = /swiftshader|llvmpipe|software|basic render/.test(g);
  const weakGpu = /intel\(r\) (hd|uhd) graphics [0-9]{3}\b|mali-[gt][0-9]{2}\b|adreno.*\b[3-5][0-9]{2}\b|powervr|apple a(9|10|11)\b/.test(g);
  const strongGpu = /nvidia|geforce|rtx|radeon rx|apple m[0-9]|apple gpu|adreno.*\b(7[3-9]|8)[0-9]{2}/.test(g);
  if (software) return 'low';
  if (isMobile()) {
    if (mem >= 6 && !weakGpu && cores >= 6) return 'medium';
    return 'low';
  }
  if (weakGpu || mem <= 4 || cores <= 2) return 'medium';
  if (strongGpu || (mem >= 8 && cores >= 8)) return 'high';
  return 'medium';
}

/**
 * Watches the mean frame time over 2-second windows. Two consecutive windows slower
 * than 1.25× the target step the level down; a cool-down prevents oscillation.
 * Levels are only lowered automatically (never raised), so quality cannot "blink".
 */
export class QualityManager {
  settings: QualitySettings;
  readonly targetMs: number;
  locked: boolean;
  private acc = 0;
  private frames = 0;
  private windowStart = 0;
  private badWindows = 0;
  private cooldownUntil = 0;
  lastAvgMs = 0;
  readonly listeners = new Set<(s: QualitySettings) => void>();

  constructor(level: QualityLevel, locked: boolean) {
    this.settings = { ...PRESETS[level] };
    this.locked = locked;
    this.targetMs = isMobile() ? 1000 / 30 : 1000 / 60;
  }

  get level(): QualityLevel {
    return this.settings.level;
  }

  setLevel(level: QualityLevel): void {
    if (level === this.settings.level) return;
    this.settings = { ...PRESETS[level] };
    for (const l of this.listeners) l(this.settings);
  }

  /** Feed with real frame durations (ms). Call only while the scene is animating. */
  sample(frameMs: number, nowMs: number): void {
    if (frameMs > 250) return; // tab switch / hitch
    if (this.windowStart === 0) this.windowStart = nowMs;
    this.acc += frameMs;
    this.frames++;
    if (nowMs - this.windowStart < 2000) return;
    const avg = this.acc / Math.max(1, this.frames);
    this.lastAvgMs = avg;
    this.acc = 0;
    this.frames = 0;
    this.windowStart = nowMs;
    if (this.locked || nowMs < this.cooldownUntil) return;
    if (avg > this.targetMs * 1.25) this.badWindows++;
    else this.badWindows = 0;
    if (this.badWindows >= 2) {
      this.badWindows = 0;
      const i = LEVELS.indexOf(this.settings.level);
      if (i > 0) {
        this.setLevel(LEVELS[i - 1]);
        this.cooldownUntil = nowMs + 6000;
      }
    }
  }

  /** Ignore the next window (e.g. after a texture upload or a resize). */
  resetWindow(nowMs: number): void {
    this.acc = 0;
    this.frames = 0;
    this.windowStart = nowMs;
  }
}
