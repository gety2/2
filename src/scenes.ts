// Staged scenes (?scene=…): a date + camera that guarantee the event is on screen.
import { MathUtils, Vector3 } from 'three';
import { jdFromDate } from './astro/time';
import type { Satellite } from './bodies/Satellite';
import type { App } from './main';

export const SCENES = ['mercury-transit', 'io-shadow', 'lunar-eclipse', 'rings-flythrough', 'night-earth'] as const;
export type SceneName = (typeof SCENES)[number];

/** Date to apply before the first frame (or null to keep the current one). */
export function sceneDate(name: SceneName): number | null {
  switch (name) {
    case 'mercury-transit':
      // Transit of Mercury, 13 Nov 2032 (greatest transit ≈ 08:54 UT).
      return jdFromDate(new Date('2032-11-13T09:00:00Z'));
    case 'night-earth':
      // Late evening over Europe; Earth's rotation phase comes from the IAU prime meridian.
      return jdFromDate(new Date('2026-12-17T21:30:00Z'));
    default:
      return null;
  }
}

const v = new Vector3();
const w = new Vector3();

/** Called after one simulation update so that all positions are current. */
export function stageScene(name: SceneName, app: App): void {
  const { system, director } = app;
  const sun = system.sun;
  switch (name) {
    case 'mercury-transit': {
      app.setSpeed(0);
      const earth = system.get('earth')!;
      const towardSun = v.copy(sun.position).sub(earth.position).normalize();
      // Standing just sunward of Earth, looking at the Sun: Mercury crosses the disk.
      director.jumpTo(sun, w.copy(earth.position).addScaledVector(towardSun, 30).sub(sun.position));
      break;
    }
    case 'io-shadow': {
      app.setSpeed(0);
      const jup = system.get('jupiter')!;
      const io = system.get('io') as Satellite;
      const toSun = v.copy(sun.position).sub(jup.position).normalize();
      io.setTheta(io.thetaToward(toSun) + 6); // just past the sub-solar point: Io and its shadow both on the disk
      io.update({ ...app.frameCtx(), daysPerSec: 0, dt: 0 });
      director.jumpTo(jup, director.framingOffset(jup, w, 1));
      break;
    }
    case 'lunar-eclipse': {
      app.setSpeed(0);
      const earth = system.get('earth')!;
      const moon = system.get('moon') as Satellite;
      const away = v.copy(earth.position).sub(sun.position).normalize(); // anti-solar direction
      moon.setTheta(moon.thetaToward(away));
      moon.update({ ...app.frameCtx(), daysPerSec: 0, dt: 0 });
      // Side view: the reddened Moon in front, Earth's lit crescent behind.
      const side = w.crossVectors(away, new Vector3(0, 1, 0)).normalize();
      const off = side.multiplyScalar(Math.cos(MathUtils.degToRad(35))).addScaledVector(away, Math.sin(MathUtils.degToRad(35))).add(new Vector3(0, 0.25, 0)).normalize();
      director.jumpTo(moon, off.multiplyScalar(director.frameDistance(moon.radius * 2.2)));
      break;
    }
    case 'night-earth': {
      app.setSpeed(0);
      const earth = system.get('earth')!;
      earth.root.updateMatrixWorld(true);
      // Europe (50°N, 15°E) in Earth's body frame → world.
      const lat = MathUtils.degToRad(50), lon = MathUtils.degToRad(15);
      const eu = v.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).transformDirection(earth.spin.matrixWorld);
      const toSun = w.copy(sun.position).sub(earth.position).normalize();
      const dir = eu.clone().addScaledVector(toSun, 0.45).normalize();
      director.jumpTo(earth, dir.multiplyScalar(director.frameDistance(earth.radius) * 0.8));
      break;
    }
    case 'rings-flythrough': {
      if (app.clock.speed === 0) app.setSpeed(0.25);
      const s = system.saturn;
      director.jumpTo(s, director.framingOffset(s, w, 1).multiplyScalar(1.6));
      director.ringFlythrough();
      break;
    }
  }
}
