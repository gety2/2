// Body labels (CSS2DRenderer): small tracked text with a thin leader line from the body.
// Clickable. Hidden on overlap by priority (Sun > planets > Pluto > moons) with a fade,
// hidden when the body is behind the Sun or another body, moons only near their planet.
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { BodyId } from '../astro/elements';
import type { Body } from '../bodies/Body';
import type { Satellite } from '../bodies/Satellite';
import { BODY_TEXT, labelPriority } from '../content/bodies.uk';

interface LabelItem {
  body: Body;
  obj: CSS2DObject;
  el: HTMLElement;
  txt: HTMLButtonElement;
  prio: number;
  w: number;
  shown: boolean;
  sx: number;
  sy: number;
  lift: number;
}

const v = new Vector3();
const dirTo = new Vector3();
const oc = new Vector3();

export class Labels {
  readonly renderer: CSS2DRenderer;
  private readonly items: LabelItem[] = [];
  private readonly order: LabelItem[] = [];
  private readonly rects: number[] = [];
  enabled = true;
  active: BodyId | null = null;

  constructor(bodies: Body[], private readonly all: Body[], onClick: (id: BodyId) => void) {
    const host = document.getElementById('labels')!;
    this.renderer = new CSS2DRenderer({ element: host });
    for (const b of bodies) {
      const el = document.createElement('div');
      el.className = 'label' + (b.kind === 'moon' ? ' moon' : '');
      const inner = document.createElement('div');
      inner.className = 'lbl';
      const txt = document.createElement('button');
      txt.type = 'button';
      txt.className = 'txt';
      txt.textContent = BODY_TEXT[b.id].name;
      txt.tabIndex = -1;
      txt.setAttribute('aria-label', `Перелетіти до: ${BODY_TEXT[b.id].name}`);
      txt.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick(b.id);
      });
      const line = document.createElement('div');
      line.className = 'line';
      inner.append(txt, line);
      el.appendChild(inner);
      const obj = new CSS2DObject(el);
      obj.center.set(0, 0);
      b.root.add(obj);
      const it: LabelItem = { body: b, obj, el, txt, prio: labelPriority(b.id), w: 0, shown: false, sx: 0, sy: 0, lift: 0 };
      this.items.push(it);
    }
    this.order.push(...this.items);
  }

  setSize(w: number, h: number): void {
    this.renderer.setSize(w, h);
  }

  /** Is the segment camera→p blocked by another body's sphere? */
  private occluded(cam: Vector3, b: Body): boolean {
    dirTo.copy(b.position).sub(cam);
    const dist = dirTo.length();
    dirTo.divideScalar(dist);
    for (const o of this.all) {
      if (o === b) continue;
      if (b.parent === o && b.kind === 'moon' && o.position.distanceTo(cam) > dist) continue;
      oc.copy(o.position).sub(cam);
      const t = oc.dot(dirTo);
      if (t <= 0 || t >= dist) continue;
      const d2 = oc.lengthSq() - t * t;
      if (d2 < o.radius * o.radius * 0.98) return true;
    }
    return false;
  }

  update(camera: PerspectiveCamera, scene: import('three').Scene, w: number, h: number, focusDist: number): void {
    const cam = camera.position;
    const pxPerRad = h / 2 / Math.tan(MathUtils.degToRad(camera.fov) / 2);
    // Priority order, then distance to the camera.
    this.order.sort((a, b) => a.prio - b.prio || a.body.position.distanceToSquared(cam) - b.body.position.distanceToSquared(cam));
    this.rects.length = 0;
    for (const it of this.order) {
      const b = it.body;
      let show = this.enabled;
      const dist = cam.distanceTo(b.position);
      const projR = (Math.asin(Math.min(1, b.radius / Math.max(dist, b.radius))) * pxPerRad) || 0;
      if (show && b.kind === 'moon') {
        const s = b as Satellite;
        const host = s.parent!;
        show = cam.distanceTo(host.position) < s.orbitRadius * 10;
      }
      if (show) {
        v.copy(b.position).project(camera);
        show = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
        it.sx = (v.x * 0.5 + 0.5) * w;
        it.sy = (-v.y * 0.5 + 0.5) * h;
      }
      // A body filling a good part of the screen needs no label.
      if (show && projR > h * 0.16) show = false;
      if (show && this.occluded(cam, b)) show = false;
      const lift = Math.min(projR, 220) + 8;
      if (show) {
        if (!it.w) it.w = it.txt.offsetWidth || BODY_TEXT[b.id].name.length * 8 + 12;
        const x0 = it.sx - it.w / 2 - 3, x1 = it.sx + it.w / 2 + 3;
        const y1 = it.sy - lift - 14, y0 = y1 - 18;
        for (let i = 0; i < this.rects.length; i += 4) {
          if (x0 < this.rects[i + 2] && x1 > this.rects[i] && y0 < this.rects[i + 3] && y1 > this.rects[i + 1]) {
            show = false;
            break;
          }
        }
        if (show) this.rects.push(x0, y0, x1, y1);
      }
      if (Math.abs(lift - it.lift) > 0.5) {
        it.lift = lift;
        it.el.style.setProperty('--lift', `${lift}px`);
        it.el.style.setProperty('--line', `${Math.max(10, Math.min(26, 8 + projR * 0.15))}px`);
      }
      if (show !== it.shown) {
        it.shown = show;
        it.el.classList.toggle('show', show);
      }
      const isActive = this.active === b.id;
      if (it.el.classList.contains('active') !== isActive) it.el.classList.toggle('active', isActive);
    }
    void focusDist;
    this.renderer.render(scene, camera);
  }

  isVisible(id: BodyId): boolean {
    return this.items.some((i) => i.body.id === id && i.shown);
  }
}
