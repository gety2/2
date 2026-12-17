import { isTouchDevice } from '../core/quality';

const KEY = 'solar.hint.dismissed';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
function write(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* private mode etc. */
  }
}

/** One-time hint above the dock; disappears after the first interaction, never shown again. */
export class Hint {
  private readonly el = document.getElementById('hint')!;
  private done = read();

  constructor() {
    const parts = isTouchDevice()
      ? ['Проведи пальцем', 'Розведи пальці', 'Торкнися планети']
      : ['Обертай сцену', 'Наближай', 'Обери планету'];
    this.el.innerHTML = parts.join('<b>·</b>');
    this.el.classList.add('hide');
  }

  show(): void {
    if (this.done) return;
    this.el.classList.remove('hide');
  }

  dismiss(): void {
    if (this.done) return;
    this.done = true;
    write();
    this.el.classList.add('hide');
  }
}
