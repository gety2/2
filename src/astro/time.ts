// Simulation time. Internally everything is a Julian Date (days).
// Note: the clock is UTC; JPL elements use TDB (ΔT ≈ 69 s) — negligible at the
// 1° accuracy target and documented in DECISIONS.md.

export const J2000 = 2451545.0;
export const MS_PER_DAY = 86_400_000;
/** 1× speed: one sidereal year (365.25 d) per 60 s of real time. */
export const BASE_DAYS_PER_SEC = 365.25 / 60;
export const SPEEDS = [0, 0.25, 1, 5] as const;
export type Speed = (typeof SPEEDS)[number];

export function jdFromDate(d: Date): number {
  return d.getTime() / MS_PER_DAY + 2440587.5;
}

export function dateFromJd(jd: number): Date {
  return new Date((jd - 2440587.5) * MS_PER_DAY);
}

/** Julian centuries since J2000. */
export function centuriesSinceJ2000(jd: number): number {
  return (jd - J2000) / 36525;
}

export class SimClock {
  jd: number;
  speed: number;
  private pausedByVisibility = false;
  /** Sim days advanced in the last tick (for honest orbital motion). */
  lastDeltaDays = 0;
  /** Sim days per real second at the current speed (0 when paused). */
  daysPerSec = 0;
  readonly listeners = new Set<() => void>();

  constructor(jd: number, speed = 1) {
    this.jd = jd;
    this.speed = speed;
  }

  get paused(): boolean {
    return this.speed === 0;
  }

  setSpeed(s: number): void {
    this.speed = s;
    this.emit();
  }

  /** Jump to a date. Listeners resync compressed angles to the true values. */
  setJd(jd: number): void {
    this.jd = jd;
    this.emit();
  }

  setVisibilityPaused(p: boolean): void {
    this.pausedByVisibility = p;
  }

  tick(dtSec: number): void {
    const mult = this.pausedByVisibility ? 0 : this.speed;
    this.daysPerSec = BASE_DAYS_PER_SEC * mult;
    this.lastDeltaDays = this.daysPerSec * dtSec;
    this.jd += this.lastDeltaDays;
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}

const MONTHS_UK = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня',
];

/** «17 грудня 2026» (UTC date). */
export function formatDateUk(jd: number): string {
  const d = dateFromJd(jd);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getUTCDate()} ${MONTHS_UK[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
