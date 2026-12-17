import { AmbientLight, Group, PointLight, Vector3, type IUniform, type Scene } from 'three';
import type { BodyId, PlanetId } from '../astro/elements';
import { MOONS } from '../astro/moons';
import { COMETS } from '../astro/comets';
import type { TextureStore } from '../core/assets';
import type { QualitySettings } from '../core/quality';
import { AsteroidBelt } from './AsteroidBelt';
import type { Body, FrameCtx } from './Body';
import { Comet } from './Comet';
import { Earth } from './Earth';
import { Orbits } from './Orbits';
import { Planet, type PlanetOptions } from './Planet';
import { RingDebris } from './RingDebris';
import { Satellite } from './Satellite';
import { Saturn } from './Saturn';
import { Sky } from './Sky';
import { Sun } from './Sun';

const PRESETS_MAX_ASTEROIDS = 5200;
const PRESETS_MAX_DEBRIS = 3000;

export class Pluto extends Planet {
  readonly bary = new Vector3();
  override update(ctx: FrameCtx): void {
    super.update(ctx);
    this.bary.copy(this.root.position); // JPL elements describe the Pluto-system barycentre
  }
}

const PLANET_OPTS: Record<Exclude<PlanetId, 'earth' | 'saturn'>, PlanetOptions> = {
  mercury: { tex: 'mercury' },
  venus: { tex: 'venus', hazeColor: '#f4dcae', haze: 0.12, atmosphere: { shell: 1.035, scaleHeight: 0.015, dayColor: '#f3d9a4', twilightColor: '#ff9a4d', intensity: 0.75 } },
  mars: { tex: 'mars', atmosphere: { shell: 1.022, scaleHeight: 0.008, dayColor: '#e9a17a', twilightColor: '#7f97d6', intensity: 0.32 } },
  jupiter: { tex: 'jupiter', frameFactor: 1.0 },
  uranus: { tex: 'uranus', rimColor: '#a8f0ff', rimStrength: 0.3, atmosphere: { shell: 1.03, scaleHeight: 0.012, dayColor: '#93e6f1', twilightColor: '#5a9cb0', intensity: 0.42 } },
  neptune: { tex: 'neptune', rimColor: '#7aa6ff', rimStrength: 0.38, atmosphere: { shell: 1.03, scaleHeight: 0.012, dayColor: '#6f9dff', twilightColor: '#4a62b8', intensity: 0.45 } },
  pluto: { tex: 'pluto', kind: 'dwarf' },
};

export class SolarSystem {
  readonly group = new Group();
  readonly sun: Sun;
  readonly planets = new Map<PlanetId, Planet>();
  readonly saturn: Saturn;
  readonly moons: Satellite[] = [];
  readonly bodies = new Map<BodyId, Body>();
  readonly list: Body[] = [];
  readonly sky: Sky;
  readonly orbits: Orbits;
  readonly belt: AsteroidBelt;
  readonly comets: Comet[] = [];
  readonly debris: RingDebris;
  private epochJd = 0;
  private spinT = 0;
  readonly time: IUniform<number> = { value: 0 };

  constructor(scene: Scene, store: TextureStore, q: QualitySettings) {
    scene.add(this.group);
    // The Sun is the only significant light: decay = 0 keeps far planets lit in the compressed scene.
    const light = new PointLight(0xffffff, 2.2, 0, 0);
    this.group.add(light, new AmbientLight(0xffffff, 0.02));

    this.sky = new Sky(store);
    scene.add(this.sky.group);

    this.sun = new Sun(store, q);
    this.add(this.sun);
    const seg = q.sphereSegments;
    for (const id of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as PlanetId[]) {
      let p: Planet;
      if (id === 'earth') p = new Earth(store, seg);
      else if (id === 'saturn') p = new Saturn(store, seg);
      else if (id === 'pluto') p = new Pluto(id, store, Math.round(seg * 0.75), PLANET_OPTS.pluto);
      else p = new Planet(id, store, seg, PLANET_OPTS[id]);
      this.planets.set(id, p);
      this.add(p);
    }
    this.saturn = this.planets.get('saturn') as Saturn;
    for (const m of MOONS) {
      const host = this.planets.get(m.parent)!;
      const s = new Satellite(m, host, store, Math.round(seg * 0.6));
      host.moons.push(s);
      this.moons.push(s);
      this.add(s);
    }
    this.orbits = new Orbits(this.moons);
    this.group.add(this.orbits.group);
    this.belt = new AsteroidBelt(PRESETS_MAX_ASTEROIDS, q.asteroids);
    this.group.add(this.belt.group);
    for (const c of COMETS) {
      const comet = new Comet(c, this.time);
      this.comets.push(comet);
      this.group.add(comet.group);
    }
    this.debris = new RingDebris(this.saturn, store, PRESETS_MAX_DEBRIS);
    this.debris.setCount(q.debris);
    this.group.add(this.debris.mesh);
    for (const b of this.list) this.family.set(b, b.parent ? [b.parent, ...b.parent.moons] : [...b.moons]);
  }

  private add(b: Body): void {
    this.bodies.set(b.id, b);
    this.list.push(b);
    this.group.add(b.root);
  }

  get(id: BodyId): Body | undefined {
    return this.bodies.get(id);
  }

  applyQuality(q: QualitySettings): void {
    this.belt.setCount(q.asteroids);
    this.debris.setCount(q.debris);
  }

  resync(jd: number): void {
    this.epochJd = jd;
    for (const b of this.list) b.resync(jd);
    this.orbits.rebuildPlanets(jd, true);
  }

  update(ctx: FrameCtx, pixelRatio: number, pixelAngle: number, speedMult: number): void {
    this.time.value = ctx.time;
    for (const b of this.list) if (b.kind !== 'moon') b.update(ctx);
    for (const m of this.moons) m.update(ctx);
    this.assignOccluders();
    this.sky.update(ctx.time, pixelRatio);
    this.orbits.rebuildPlanets(ctx.jd);
    this.orbits.update(ctx.dt, ctx.camera.position);
    const k = speedMult <= 0 ? 0 : Math.min(1.3, 0.6 + 0.4 * Math.log2(1 + speedMult));
    this.spinT += ctx.dt * k;
    this.belt.uniforms.uPixelAngle.value = pixelAngle;
    this.belt.update(ctx.jd - this.epochJd, this.spinT);
    for (const c of this.comets) c.update(ctx.jd, ctx.camera, ctx.dt);
    this.debris.update(ctx.camera.position, ctx.dt, ctx.daysPerSec);
  }

  private readonly family = new Map<Body, Body[]>();

  /** Up to 4 nearest bodies of the same family (parent / moons / siblings) that sit sunward. */
  private readonly cand: Body[] = [];
  private assignOccluders(): void {
    for (const b of this.list) {
      if (b.kind === 'star' || b.eclipse.length === 0) continue;
      const c = this.cand;
      c.length = 0;
      const fam = this.family.get(b) ?? [];
      const dSun = b.position.length();
      for (const o of fam) {
        if (o === b) continue;
        if (o.position.length() - o.radius > dSun + b.outerRadius) continue; // behind us → cannot shadow
        c.push(o);
      }
      c.sort((x, y) => x.position.distanceToSquared(b.position) - y.position.distanceToSquared(b.position));
      const n = Math.min(4, c.length);
      for (const e of b.eclipse) {
        e.uOccCount.value = n;
        for (let i = 0; i < n; i++) e.uOcc.value[i].set(c[i].position.x, c[i].position.y, c[i].position.z, c[i].radius);
      }
    }
  }

  /** Bodies that can be picked / labelled (Sun, planets, Pluto, moons). */
  focusables(): Body[] {
    return this.list;
  }
}
