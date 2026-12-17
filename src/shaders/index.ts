// GLSL sources, composed from shared chunks.
import noise from './common/noise.glsl?raw';
import eclipse from './common/eclipse.glsl?raw';
import planetVert from './planet/planet.vert.glsl?raw';
import planetFrag from './planet/planet.frag.glsl?raw';
import earthFrag from './earth/earth.frag.glsl?raw';
import cloudsFrag from './earth/clouds.frag.glsl?raw';
import atmoVert from './atmosphere/atmosphere.vert.glsl?raw';
import atmoFrag from './atmosphere/atmosphere.frag.glsl?raw';
import sunVert from './sun/sun.vert.glsl?raw';
import sunFrag from './sun/sun.frag.glsl?raw';
import coronaVert from './sun/corona.vert.glsl?raw';
import coronaFrag from './sun/corona.frag.glsl?raw';
import promVert from './sun/prominence.vert.glsl?raw';
import promFrag from './sun/prominence.frag.glsl?raw';
import ringsVert from './rings/rings.vert.glsl?raw';
import ringsFrag from './rings/rings.frag.glsl?raw';
import debrisVert from './rings/debris.vert.glsl?raw';
import debrisFrag from './rings/debris.frag.glsl?raw';
import skyVert from './common/sky.vert.glsl?raw';
import skyFrag from './common/sky.frag.glsl?raw';
import starsVert from './common/stars.vert.glsl?raw';
import starsFrag from './common/stars.frag.glsl?raw';
import asteroidVert from './common/asteroid.vert.glsl?raw';
import asteroidFrag from './common/asteroid.frag.glsl?raw';
import tailVert from './comet/tail.vert.glsl?raw';
import tailFrag from './comet/tail.frag.glsl?raw';
import comaFrag from './comet/coma.frag.glsl?raw';

const join = (...parts: string[]) => parts.join('\n');

export const SHADERS = {
  planet: { vert: planetVert, frag: join(eclipse, planetFrag) },
  earth: { vert: planetVert, frag: join(eclipse, earthFrag) },
  clouds: { vert: planetVert, frag: join(eclipse, cloudsFrag) },
  atmosphere: { vert: atmoVert, frag: join(eclipse, atmoFrag) },
  sun: { vert: sunVert, frag: join(noise, sunFrag) },
  corona: { vert: coronaVert, frag: join(noise, coronaFrag) },
  prominence: { vert: promVert, frag: join(noise, promFrag) },
  rings: { vert: ringsVert, frag: join(eclipse, ringsFrag) },
  debris: { vert: debrisVert, frag: join(eclipse, debrisFrag) },
  sky: { vert: skyVert, frag: join(noise, skyFrag) },
  stars: { vert: starsVert, frag: starsFrag },
  asteroid: { vert: asteroidVert, frag: asteroidFrag },
  tail: { vert: tailVert, frag: join(noise, tailFrag) },
  coma: { vert: coronaVert, frag: comaFrag },
};
