import { formatDateUk } from '../astro/time';

export interface TopBarActions {
  setSpeed(s: number): void;
  resetToday(): void;
  toggleLabels(): void;
  toggleOrbits(): void;
  toggleFullscreen(): void;
  openHelp(): void;
}

/** Time bar (⏸ | 0,25× | 1× | 5×), simulation date, and the top-right buttons. */
export class TopBar {
  private readonly speedBtns = [...document.querySelectorAll<HTMLButtonElement>('.timebar .tb')];
  private readonly date = document.getElementById('date') as HTMLButtonElement;
  private readonly labels = document.getElementById('btn-labels') as HTMLButtonElement;
  private readonly orbits = document.getElementById('btn-orbits') as HTMLButtonElement;
  private readonly fs = document.getElementById('btn-fullscreen') as HTMLButtonElement;
  private lastDate = '';

  constructor(a: TopBarActions) {
    for (const b of this.speedBtns) b.addEventListener('click', () => a.setSpeed(Number(b.dataset.speed)));
    this.date.addEventListener('click', () => a.resetToday());
    this.labels.addEventListener('click', () => a.toggleLabels());
    this.orbits.addEventListener('click', () => a.toggleOrbits());
    this.fs.addEventListener('click', () => a.toggleFullscreen());
    document.getElementById('btn-help')!.addEventListener('click', () => a.openHelp());
    const doc = document as Document & { webkitFullscreenEnabled?: boolean };
    const fsOk = !!(document.fullscreenEnabled || doc.webkitFullscreenEnabled);
    this.fs.hidden = !fsOk;
    const onFs = () => {
      const d = document as Document & { webkitFullscreenElement?: Element };
      const on = !!(document.fullscreenElement || d.webkitFullscreenElement);
      this.fs.setAttribute('aria-pressed', String(on));
      this.fs.setAttribute('aria-label', on ? 'Вийти з повного екрана' : 'Повний екран');
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
  }

  setSpeed(s: number): void {
    for (const b of this.speedBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === s));
  }

  setToggles(labels: boolean, orbits: boolean): void {
    this.labels.setAttribute('aria-pressed', String(labels));
    this.orbits.setAttribute('aria-pressed', String(orbits));
  }

  setDate(jd: number, isToday: boolean): void {
    const s = formatDateUk(jd);
    if (s !== this.lastDate) {
      this.lastDate = s;
      this.date.textContent = s;
    }
    this.date.classList.toggle('not-today', !isToday);
  }
}
