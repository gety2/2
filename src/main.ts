import '@fontsource-variable/inter';
import './style.css';
import { MathUtils, PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { BodyId } from './astro/elements';
import { compressAu } from './astro/scale';
import { SimClock, SPEEDS, jdFromDate, formatDateUk } from './astro/time';
import type { Body, FrameCtx } from './bodies/Body';
import { SolarSystem } from './bodies/System';
import { createControls } from './camera/controls';
import { CameraDirector } from './camera/flyTo';
import { TextureStore } from './core/assets';
import { DebugPanel } from './core/debug';
import { Loop } from './core/loop';
import { Post } from './core/post';
import { QualityManager, detectQuality, isMobile, type QualityLevel } from './core/quality';
import { createRenderer, showFatal, WebGL2UnavailableError } from './core/renderer';
import { BODY_TEXT } from './content/bodies.uk';
import { SCENES, sceneDate, stageScene, type SceneName } from './scenes';
import { Dock } from './ui/Dock';
import { Help } from './ui/Help';
import { Hint } from './ui/Hint';
import { InfoPanel } from './ui/InfoPanel';
import { Labels } from './ui/Labels';
import { Loader } from './ui/Loader';
import { TopBar } from './ui/TopBar';

const KEY_BODIES: BodyId[] = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

function parseParams() {
  const p = new URLSearchParams(location.search);
  const date = p.get('date');
  const dateJd = date && !Number.isNaN(Date.parse(date)) ? jdFromDate(new Date(date)) : null;
  const q = p.get('quality');
  const quality = q === 'high' || q === 'medium' || q === 'low' ? (q as QualityLevel) : null;
  const sp = p.get('speed');
  const speed = sp !== null && SPEEDS.includes(Number(sp) as (typeof SPEEDS)[number]) ? Number(sp) : null;
  const focus = (p.get('focus') ?? '').toLowerCase();
  const scene = p.get('scene');
  return {
    debug: p.get('debug') === '1',
    dateJd,
    quality,
    speed,
    focus: focus && focus in BODY_TEXT ? (focus as BodyId) : null,
    scene: scene && (SCENES as readonly string[]).includes(scene) ? (scene as SceneName) : null,
  };
}

export class App {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly director: CameraDirector;
  readonly clock: SimClock;
  readonly labels: Labels;
  readonly post: Post;
  readonly loop: Loop;
  readonly topbar: TopBar;
  readonly info: InfoPanel;
  readonly dock: Dock;
  readonly help: Help;
  readonly hint: Hint;
  readonly debug: DebugPanel;
  labelsOn = true;
  orbitsOn = true;
  private time = 0;
  private width = 1;
  private height = 1;
  private readonly ctx: FrameCtx;
  private pixelRatio = 1;
  private pointerDown: { x: number; y: number; t: number } | null = null;
  private hoverCheck = 0;

  constructor(
    readonly renderer: WebGLRenderer,
    readonly store: TextureStore,
    readonly system: SolarSystem,
    readonly quality: QualityManager,
    startJd: number,
    params: ReturnType<typeof parseParams>,
  ) {
    const canvas = renderer.domElement;
    this.camera = new PerspectiveCamera(45, 1, 0.1, 5000);
    this.camera.position.set(0, 400, 1200);
    this.clock = new SimClock(startJd, params.speed ?? 1);
    this.controls = createControls(this.camera, canvas);
    this.director = new CameraDirector(this.camera, this.controls, system.sun, system.saturn, compressAu(30.5));
    this.director.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.post = new Post(renderer, this.scene, this.camera, system.sun.raySource, quality.settings);
    this.debug = new DebugPanel(params.debug);
    this.ctx = { jd: startJd, dt: 0, daysPerSec: 0, time: 0, camera: this.camera };

    // ----- UI -----
    this.info = new InfoPanel();
    this.labels = new Labels(system.focusables(), system.focusables(), (id) => this.select(id));
    this.topbar = new TopBar({
      setSpeed: (s) => this.setSpeed(s),
      resetToday: () => this.resetToday(),
      toggleLabels: () => this.toggleLabels(),
      toggleOrbits: () => this.toggleOrbits(),
      toggleFullscreen: () => this.toggleFullscreen(),
      openHelp: () => this.help.toggle(),
    });
    this.dock = new Dock({ select: (id) => this.select(id), ringFlythrough: () => this.ringFlythrough() });
    this.help = new Help();
    this.hint = new Hint();
    this.topbar.setSpeed(this.clock.speed);
    this.topbar.setToggles(true, true);
    this.director.listeners.add((b) => this.onFocus(b));
    this.info.listeners.add(() => this.applyViewOffset());
    this.clock.listeners.add(() => this.system.resync(this.clock.jd));

    // ----- quality -----
    quality.listeners.add((q) => {
      this.applyPixelRatio();
      this.post.applyQuality(q);
      this.system.applyQuality(q);
      this.store.setLimits(q.maxTexK, q.skyK);
      this.quality.resetWindow(performance.now());
    });

    // ----- input -----
    canvas.addEventListener('pointerdown', (e) => {
      this.pointerDown = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.hint.dismiss();
      if (this.director.flying && this.director.mode === 'fly') {
        // Grabbing the scene mid-flight: stop smoothly where we are.
        this.director.stop();
      }
      canvas.classList.add('grabbing');
    });
    canvas.addEventListener('pointerup', (e) => {
      canvas.classList.remove('grabbing');
      const d = this.pointerDown;
      this.pointerDown = null;
      if (!d) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7 && performance.now() - d.t < 600) {
        const b = this.pick(e.clientX, e.clientY);
        if (b) this.select(b.id);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || this.pointerDown) return;
      const now = performance.now();
      if (now - this.hoverCheck < 80) return;
      this.hoverCheck = now;
      canvas.classList.toggle('pointer', !!this.pick(e.clientX, e.clientY));
    });
    canvas.addEventListener('wheel', () => this.hint.dismiss(), { passive: true });
    this.controls.addEventListener('start', () => {
      this.hint.dismiss();
      if (this.director.mode === 'cine') this.director.stop();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
    });
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());

    // ----- loop -----
    this.loop = new Loop((dt, now, raw) => this.frame(dt, now, raw));
    this.loop.visibilityListeners.add((hidden) => this.clock.setVisibilityPaused(hidden));
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.loop.stop();
      showFatal('Графіка тимчасово недоступна', 'Браузер скинув WebGL-контекст (так буває після сну або перевантаження відеокарти). Відновлюємо сцену…');
    });
    canvas.addEventListener('webglcontextrestored', () => location.reload());

    this.resize();
    (window as unknown as { __solar: unknown }).__solar = this.testApi();
  }

  frameCtx(): FrameCtx {
    return this.ctx;
  }

  // ---------- actions ----------
  select(id: BodyId | null): void {
    this.hint.dismiss();
    if (id === null) {
      this.director.flyTo(null);
      return;
    }
    const b = this.system.get(id);
    if (b) this.director.flyTo(b);
  }

  ringFlythrough(): void {
    if (this.clock.speed === 0) this.setSpeed(0.25);
    const s = this.system.saturn;
    if (this.director.focus !== s || this.camera.position.distanceTo(s.position) > s.ringOuter * 6) {
      // Get close first, then start the cinematic pass.
      this.director.flyTo(s);
      const wait = () => {
        if (this.director.mode === 'free') this.director.ringFlythrough();
        else requestAnimationFrame(wait);
      };
      requestAnimationFrame(wait);
    } else this.director.ringFlythrough();
  }

  setSpeed(s: number): void {
    if (s !== 0) this.lastSpeed = s;
    this.clock.setSpeed(s);
    this.topbar.setSpeed(s);
  }

  togglePause(): void {
    this.setSpeed(this.clock.speed === 0 ? (this.lastSpeed || 1) : 0);
  }
  private lastSpeed = 1;

  resetToday(): void {
    this.clock.setJd(jdFromDate(new Date()));
  }

  toggleLabels(): void {
    this.labelsOn = !this.labelsOn;
    this.labels.enabled = this.labelsOn;
    this.topbar.setToggles(this.labelsOn, this.orbitsOn);
  }

  toggleOrbits(): void {
    this.orbitsOn = !this.orbitsOn;
    this.system.orbits.visible = this.orbitsOn;
    this.topbar.setToggles(this.labelsOn, this.orbitsOn);
  }

  toggleFullscreen(): void {
    const d = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if (document.fullscreenElement || d.webkitFullscreenElement) {
      (document.exitFullscreen?.bind(document) ?? d.webkitExitFullscreen?.bind(d))?.();
    } else {
      (el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el))?.();
    }
  }

  private onFocus(b: Body | null): void {
    const id = b ? b.id : null;
    this.info.show(id === 'sun' && !b ? null : id);
    this.dock.setActive(id);
    this.system.orbits.select(id);
    this.labels.active = id;
    if (b) this.store.prioritize(b.textures);
    this.applyViewOffset();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (this.help.open && e.key !== '?') return; // the dialog handles Esc itself
    const code = e.code;
    let handled = true;
    if (code === 'Space') {
      if (!e.repeat) {
        if (this.clock.speed !== 0) this.lastSpeed = this.clock.speed;
        this.togglePause();
      }
    } else if (code === 'Escape') {
      if (this.dock.menuOpen) this.dock.closeMenu();
      else this.select(null);
    } else if (code === 'KeyL') this.toggleLabels();
    else if (code === 'KeyO') this.toggleOrbits();
    else if (e.key === '?' || (code === 'Slash' && e.shiftKey)) this.help.toggle();
    else if (/^(Digit|Numpad)[0-9]$/.test(code)) this.select(KEY_BODIES[Number(code.slice(-1))]);
    else handled = false;
    if (handled) {
      e.preventDefault(); // no page scroll, no click on the focused button
      this.hint.dismiss();
    }
  }

  // ---------- picking ----------
  private readonly pv = new Vector3();
  pick(x: number, y: number): Body | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pxPerRad = this.height / 2 / Math.tan(MathUtils.degToRad(this.camera.fov) / 2);
    let best: Body | null = null;
    let bestScore = Infinity;
    for (const b of this.system.focusables()) {
      if (b.kind === 'moon' && this.camera.position.distanceTo(b.parent!.position) > (b as unknown as { orbitRadius: number }).orbitRadius * 10) continue;
      this.pv.copy(b.position).project(this.camera);
      if (this.pv.z > 1) continue;
      const sx = rect.left + (this.pv.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-this.pv.y * 0.5 + 0.5) * rect.height;
      const dist = this.camera.position.distanceTo(b.position);
      const r = Math.asin(Math.min(1, b.radius / Math.max(dist, b.radius))) * pxPerRad;
      const hitR = Math.max(r * 1.08, b.kind === 'moon' ? 14 : 18); // enlarged zone for small bodies
      const d = Math.hypot(x - sx, y - sy);
      if (d > hitR) continue;
      const score = d / hitR + dist * 1e-6 + (b.kind === 'moon' ? 0.05 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  }

  // ---------- layout ----------
  private applyPixelRatio(): void {
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.quality.settings.pixelRatio);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.labels.setSize(w, h);
    this.system.orbits.setResolution(w * this.pixelRatio, h * this.pixelRatio);
    this.applyViewOffset();
  }

  /** On phones the info sheet covers the bottom: shift the view so the body sits above it. */
  private applyViewOffset(): void {
    const frac = this.info.sheetFraction();
    this.director.visibleHeight = frac;
    if (frac < 0.999 && this.director.focus) {
      const shift = ((1 - frac) * this.height) / 2;
      this.camera.setViewOffset(this.width, this.height, 0, shift * 0.85, this.width, this.height);
    } else this.camera.clearViewOffset();
  }

  // ---------- frame ----------
  start(params: ReturnType<typeof parseParams>): void {
    this.applyPixelRatio();
    this.store.setLimits(this.quality.settings.maxTexK, this.quality.settings.skyK);
    this.system.resync(this.clock.jd);
    this.stepSimulation(0);
    if (params.scene) {
      stageScene(params.scene, this);
      this.onFocus(this.director.focus);
    } else if (params.focus) {
      this.director.jumpTo(null, this.director.overviewOffset(new Vector3()));
      this.select(params.focus);
    } else {
      this.director.intro();
    }
    this.store.startStreaming();
    this.loop.start();
  }

  private stepSimulation(dt: number): void {
    this.ctx.jd = this.clock.jd;
    this.ctx.dt = dt;
    this.ctx.daysPerSec = this.clock.daysPerSec;
    this.ctx.time = this.time;
    const pixelAngle = ((2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2)) / this.height) * 0.75;
    this.system.update(this.ctx, this.pixelRatio, pixelAngle, this.loop?.hidden ? 0 : this.clock.speed);
  }

  private updateNearFar(): void {
    let nearest = Infinity;
    const cp = this.camera.position;
    for (const b of this.system.list) {
      const d = cp.distanceTo(b.position) - b.outerRadius;
      if (d < nearest) nearest = d;
    }
    let near = MathUtils.clamp(nearest * 0.35, 0.02, 60);
    if (this.system.debris.immersion > 0.01) near = 0.004;
    else if (nearest < 0.5) near = 0.004;
    const far = cp.length() + 1300;
    if (Math.abs(near - this.camera.near) / this.camera.near > 0.05 || Math.abs(far - this.camera.far) > 20) {
      this.camera.near = near;
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
  }

  private frame(dt: number, now: number, raw: number): void {
    this.time += dt;
    this.clock.tick(dt);
    this.stepSimulation(dt);
    this.director.update(dt);
    if (this.director.mode === 'free') this.controls.update(dt);
    this.updateNearFar();
    this.renderer.info.reset();
    this.post.render(dt);
    this.labels.update(this.camera, this.scene, this.width, this.height, 0);
    const isToday = Math.abs(this.clock.jd - jdFromDate(new Date())) < 0.5;
    this.topbar.setDate(this.clock.jd, isToday);
    this.debug.update(this.renderer, raw, now, this.quality.level, formatDateUk(this.clock.jd), this.store ? `focus ${this.director.focus?.id ?? 'system'}` : '');
    this.quality.sample(raw, now);
  }

  private testApi() {
    return {
      state: () => ({
        focus: this.director.focus?.id ?? null,
        mode: this.director.mode,
        speed: this.clock.speed,
        jd: this.clock.jd,
        date: formatDateUk(this.clock.jd),
        labels: this.labelsOn,
        orbits: this.orbitsOn,
        quality: this.quality.level,
        help: this.help.open,
        menu: this.dock.menuOpen,
        camera: this.camera.position.toArray(),
        target: this.controls.target.toArray(),
        ringImmersion: this.system.debris.immersion,
      }),
      screen: (id: BodyId) => {
        const b = this.system.get(id)!;
        const p = b.position.clone().project(this.camera);
        return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height, z: p.z };
      },
      select: (id: BodyId | null) => this.select(id),
      setQuality: (l: QualityLevel) => this.quality.setLevel(l),
    };
  }
}

async function main(): Promise<void> {
  const params = parseParams();
  const loader = new Loader();
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  let renderer: WebGLRenderer;
  try {
    renderer = createRenderer(canvas);
  } catch (e) {
    if (e instanceof WebGL2UnavailableError) {
      showFatal('Потрібен WebGL2', 'Твій браузер або відеокарта не підтримують WebGL2, тож 3D-модель не може запуститися. Спробуй свіжу версію Chrome, Edge, Firefox чи Safari або ввімкни апаратне прискорення в налаштуваннях браузера.');
    } else {
      showFatal('Не вдалося запустити графіку', 'Під час ініціалізації WebGL сталася помилка. Онови сторінку або спробуй інший браузер.');
    }
    return;
  }
  const detected = detectQuality(renderer.getContext() as WebGL2RenderingContext);
  const quality = new QualityManager(params.quality ?? detected, params.quality !== null);
  if (isMobile() && !params.quality) quality.settings.pixelRatio = Math.min(quality.settings.pixelRatio, 2);

  const store = new TextureStore(renderer);
  const fontReady = document.fonts?.load ? document.fonts.load('500 16px "Inter Variable"').catch(() => undefined) : Promise.resolve();
  let texP = 0;
  let fontP = 0;
  const report = () => loader.set(texP * 0.92 + fontP * 0.08);
  void fontReady.then(() => {
    fontP = 1;
    report();
  });
  await Promise.all([store.loadCritical((f) => {
    texP = f;
    report();
  }), fontReady]);

  let startJd = params.dateJd ?? jdFromDate(new Date());
  if (params.scene) startJd = sceneDate(params.scene) ?? startJd;
  const system = new SolarSystem(new Scene(), store, quality.settings);
  const app = new App(renderer, store, system, quality, startJd, params);
  app.scene.add(system.group, system.sky.group);
  // Warm up shaders before revealing (avoids a hitch in the intro).
  app.start(params);
  renderer.compile(app.scene, app.camera);
  document.getElementById('ui')!.hidden = false;
  await loader.hide();
  app.hint.show();
  app.info.show(app.director.focus?.id ?? null);
}

void main();
