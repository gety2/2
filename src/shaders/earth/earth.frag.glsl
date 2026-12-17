// Earth: day map, city lights on the night side (smooth ~10° twilight), cloud shadows,
// clouds dimming city lights, ocean-only sun glint, surface-side atmospheric haze.
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uClouds;
uniform sampler2D uSpec;
uniform float uSunIntensity;
uniform float uAmbient;
uniform float uCloudOffset;   // u offset of the cloud layer relative to the surface
uniform float uCityIntensity;
uniform vec3 uPole;           // world-space north pole
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec2 vUv;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uSunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndl = dot(N, L);
  float vis = sunVisibility(vWorldPos);
  // ~10° twilight band (sin 5° ≈ 0.087 on each side).
  float dayMix = smoothstep(-0.09, 0.09, ndl);
  float diff = clamp(ndl, 0.0, 1.0) * 0.8 + dayMix * 0.2 * clamp(ndl + 0.09, 0.0, 1.0);

  vec3 day = texture2D(uDay, vUv).rgb;
  vec2 cuv = vec2(vUv.x + uCloudOffset, vUv.y);
  float cloud = texture2D(uClouds, cuv).r;

  // Cloud shadow: sample the cloud layer displaced toward the Sun.
  vec3 east = normalize(cross(uPole, N) + 1e-5);
  vec3 north = cross(N, east);
  vec2 lt = vec2(dot(L, east), dot(L, north));
  float coslat = max(0.15, length(cross(uPole, N)));
  vec2 shift = lt / max(ndl, 0.2) * 0.0035;
  float cShadow = texture2D(uClouds, cuv + vec2(shift.x / coslat * 0.5, shift.y)).r;
  float shadow = 1.0 - 0.38 * cShadow * dayMix;

  vec3 col = day * (diff * vis * uSunIntensity * shadow + uAmbient);

  // Ocean glint: specular mask = water only, attenuated by clouds.
  float water = texture2D(uSpec, vUv).r;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 90.0) * 2.4 + pow(max(dot(N, H), 0.0), 12.0) * 0.08;
  col += vec3(1.0, 0.93, 0.82) * spec * water * (1.0 - cloud) * dayMix * vis * uSunIntensity;

  // City lights: on the night side (and inside eclipse shadows), dimmed by clouds.
  float nightF = 1.0 - smoothstep(-0.09, 0.09, ndl) * vis;
  vec3 lights = texture2D(uNight, vUv).rgb;
  lights = pow(lights, vec3(1.25)) * vec3(1.0, 0.86, 0.62);
  col += lights * nightF * (1.0 - 0.8 * cloud) * uCityIntensity;

  // Surface-side haze near the limb on the day side.
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
  col = mix(col, vec3(0.32, 0.55, 1.0) * uSunIntensity * 0.55, fres * 0.55 * dayMix * vis);

  gl_FragColor = vec4(col, 1.0);
}
