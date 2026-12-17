import type { BodyId } from '../astro/elements';
import { BODY_TEXT, SYSTEM_TEXT } from '../content/bodies.uk';

/**
 * Selected body's name + one-line fact (top-left). On phones it becomes a bottom sheet
 * above the dock that collapses with a downward swipe (or a tap on its handle).
 */
export class InfoPanel {
  private readonly el = document.getElementById('info')!;
  private readonly name = document.getElementById('info-name')!;
  private readonly fact = document.getElementById('info-fact')!;
  private startY = 0;
  private dragging = false;
  readonly listeners = new Set<(collapsed: boolean) => void>();

  constructor() {
    this.el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.startY = e.clientY;
    });
    window.addEventListener('pointerup', (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      const dy = e.clientY - this.startY;
      if (dy > 24) this.setCollapsed(true);
      else if (dy < -24 || Math.abs(dy) < 6) this.setCollapsed(Math.abs(dy) < 6 ? !this.collapsed : false);
    });
  }

  get collapsed(): boolean {
    return this.el.classList.contains('collapsed');
  }

  setCollapsed(c: boolean): void {
    this.el.classList.toggle('collapsed', c);
    for (const l of this.listeners) l(c);
  }

  show(id: BodyId | null): void {
    const t = id ? BODY_TEXT[id] : SYSTEM_TEXT;
    this.name.textContent = t.name;
    this.fact.textContent = t.fact;
    this.el.classList.remove('enter');
    void this.el.offsetWidth; // restart the entrance animation
    this.el.classList.add('enter');
    if (this.collapsed) this.setCollapsed(false);
  }

  /** Visible height fraction left for the 3D view above the sheet (phones only). */
  sheetFraction(): number {
    if (!matchMedia('(max-width: 600px)').matches) return 1;
    const r = this.el.getBoundingClientRect();
    const top = this.collapsed ? window.innerHeight - 140 : r.top;
    return Math.max(0.45, Math.min(1, top / window.innerHeight));
  }
}
