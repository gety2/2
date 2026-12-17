// Generic planet / moon shading: soft terminator, analytic eclipses,
// optional ring shadow (Saturn), limb glow (ice giants), haze (Titan, Venus).
uniform sampler2D uMap;
uniform float uSunIntensity;
uniform float uAmbient;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform vec3 uHazeColor;
uniform float uHaze;
uniform float uBloodMoon;
uniform float uSpecular;
#ifdef RING_SHADOW
uniform sampler2D uRingTex;
uniform vec2 uRingRadii;     // inner, outer (world units)
uniform vec3 uRingNormal;    // world
uniform vec3 uPlanetCenter;  // world
#endif
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec2 vUv;

#ifdef RING_SHADOW
float ringShadow(vec3 P, vec3 L) {
  float denom = dot(L, uRingNormal);
  if (abs(denom) < 1e-4) return 1.0;
  float t = dot(uPlanetCenter - P, uRingNormal) / denom;
  if (t <= 0.0) return 1.0;
  vec3 X = P + L * t;
  float u = (length(X - uPlanetCenter) - uRingRadii.x) / (uRingRadii.y - uRingRadii.x);
  if (u < 0.0 || u > 1.0) return 1.0;
  float a = texture2D(uRingTex, vec2(u, 0.5)).a;
  return 1.0 - 0.92 * a;
}
#endif

float softLambert(float ndl) {
  // Lambert with a slightly widened, smooth terminator.
  float w = 0.06;
  float d = clamp((ndl + w) / (1.0 + w), 0.0, 1.0);
  return d * d * (3.0 - 2.0 * d) * 0.35 + d * 0.65;
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uSunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 albedo = texture2D(uMap, vUv).rgb;
  float ndl = dot(N, L);
  float diff = softLambert(ndl);
  float vis = sunVisibility(vWorldPos);
#ifdef RING_SHADOW
  vis *= ringShadow(vWorldPos, L);
#endif
  float light = diff * vis * uSunIntensity;
  vec3 col = albedo * (light + uAmbient);

  // Blood-moon: sunlight refracted by Earth's atmosphere reddens the umbra.
  if (uBloodMoon > 0.0) {
    float umbra = (1.0 - vis) * smoothstep(-0.2, 0.3, ndl);
    col += albedo * vec3(0.42, 0.1, 0.03) * umbra * uBloodMoon * uSunIntensity;
  }

  float nv = max(dot(N, V), 0.0);
  float fres = pow(1.0 - nv, 3.0);
  float day = smoothstep(-0.2, 0.35, ndl) * vis;
  col += uRimColor * fres * uRimStrength * day * uSunIntensity;
  if (uHaze > 0.0) {
    vec3 haze = uHazeColor * (smoothstep(-0.25, 0.5, ndl) * vis * uSunIntensity + uAmbient);
    col = mix(col, haze, uHaze * (0.3 + 0.7 * fres));
  }
  if (uSpecular > 0.0) {
    vec3 H = normalize(L + V);
    col += vec3(1.0) * pow(max(dot(N, H), 0.0), 40.0) * uSpecular * day;
  }
  gl_FragColor = vec4(col, 1.0);
}
