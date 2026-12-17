import type { BodyId } from '../astro/elements';
import { BODY_TEXT, MOON_GROUPS, PLANET_GENITIVE } from '../content/bodies.uk';

export interface DockActions {
  select(id: BodyId | null): void;
  ringFlythrough(): void;
}

const PLANETS: BodyId[] = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
const thumb = (id: BodyId) => `./textures/thumbs/${id}.webp`;

/** Bottom glass dock + the "Ще" menu (Pluto, moons grouped by planet, ring fly-through). */
export class Dock {
  private readonly el = document.getElementById('dock')!;
  private readonly menu = document.getElementById('more-menu')!;
  private readonly items = new Map<string, HTMLButtonElement>();
  private readonly menuItems = new Map<string, HTMLButtonElement>();
  private readonly moreBtn: HTMLButtonElement;

  constructor(private readonly a: DockActions) {
    this.addItem('system', 'Уся система', null, `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.6" fill="currentColor"/><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".7"/><circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".45"/></svg>`);
    this.addItem('sun', BODY_TEXT.sun.name, 'sun');
    for (const p of PLANETS) this.addItem(p, BODY_TEXT[p].name, p);
    this.moreBtn = this.addItem('more', 'Ще', null, `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18" cy="12" r="1.8" fill="currentColor"/></svg>`);
    this.moreBtn.setAttribute('aria-haspopup', 'menu');
    this.moreBtn.setAttribute('aria-expanded', 'false');
    this.buildMenu();
    document.addEventListener('pointerdown', (e) => {
      if (this.menu.hidden) return;
      const t = e.target as Node;
      if (!this.menu.contains(t) && !this.moreBtn.contains(t)) this.closeMenu();
    });
    this.menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.closeMenu();
        this.moreBtn.focus();
      }
    });
  }

  private addItem(key: string, label: string, id: BodyId | null, glyph?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = 'dock-item';
    b.type = 'button';
    b.dataset.key = key;
    b.setAttribute('aria-label', key === 'system' ? 'Уся система (Esc)' : key === 'more' ? 'Ще: Плутон, супутники, проліт' : label);
    const icon = glyph ? `<span class="glyph">${glyph}</span>` : `<span class="ball" style="background-image:url('${thumb(id!)}')"></span>`;
    b.innerHTML = `${icon}<span>${label}</span>`;
    b.addEventListener('click', () => {
      if (key === 'more') this.toggleMenu();
      else {
        this.closeMenu();
        this.a.select(key === 'system' ? null : (key as BodyId));
      }
    });
    this.el.appendChild(b);
    this.items.set(key, b);
    return b;
  }

  private buildMenu(): void {
    const add = (parent: HTMLElement, id: BodyId) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.dataset.key = id;
      b.innerHTML = `<span class="ball" style="background-image:url('${thumb(id)}')"></span>${BODY_TEXT[id].name}`;
      b.addEventListener('click', () => {
        this.closeMenu();
        this.a.select(id);
      });
      parent.appendChild(b);
      this.menuItems.set(id, b);
    };
    const h = (t: string) => {
      const e = document.createElement('h3');
      e.textContent = t;
      this.menu.appendChild(e);
    };
    h('Карликова планета');
    add(this.menu, 'pluto');
    for (const g of MOON_GROUPS) {
      h(`Супутники ${PLANET_GENITIVE[g.planet] ?? ''}`.trim());
      for (const m of g.moons) add(this.menu, m);
    }
    const sp = document.createElement('div');
    sp.className = 'special';
    const fly = document.createElement('button');
    fly.type = 'button';
    fly.setAttribute('role', 'menuitem');
    fly.dataset.key = 'flythrough';
    fly.innerHTML = `<span class="ball" style="background-image:url('${thumb('saturn')}')"></span>Проліт крізь кільця Сатурна`;
    fly.addEventListener('click', () => {
      this.closeMenu();
      this.a.ringFlythrough();
    });
    sp.appendChild(fly);
    this.menu.appendChild(sp);
  }

  toggleMenu(): void {
    if (this.menu.hidden) this.openMenu();
    else this.closeMenu();
  }

  openMenu(): void {
    this.menu.hidden = false;
    this.moreBtn.setAttribute('aria-expanded', 'true');
    (this.menu.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }

  closeMenu(): void {
    if (this.menu.hidden) return;
    this.menu.hidden = true;
    this.moreBtn.setAttribute('aria-expanded', 'false');
  }

  get menuOpen(): boolean {
    return !this.menu.hidden;
  }

  setActive(id: BodyId | null): void {
    const key = id ?? 'system';
    const inMenu = this.menuItems.has(key);
    for (const [k, b] of this.items) b.setAttribute('aria-current', String(k === key || (k === 'more' && inMenu)));
    for (const [k, b] of this.menuItems) b.setAttribute('aria-current', String(k === key));
    const active = this.items.get(inMenu ? 'more' : key);
    active?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }
}
