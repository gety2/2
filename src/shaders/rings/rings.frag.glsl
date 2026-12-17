// Saturn's rings: radial colour + opacity texture; visible from both sides; the unlit
// side glows faintly through thin regions (forward scattering); planet shadow by a
// ray–ellipsoid test toward the Sun.
uniform sampler2D uRingTex;
uniform vec2 uRadii;        // inner, outer (world)
uniform vec3 uPlanetCenter;
uniform vec3 uPole;
uniform vec2 uPlanetR;      // equatorial, polar (world)
uniform float uSunIntensity;
uniform float uFade;
varying vec3 vWorldPos;
varying float vR;

float planetShadow(vec3 P, vec3 L) {
  vec3 d = P - uPlanetCenter;
  float dy = dot(d, uPole);
  vec3 q = (d - uPole * dy) / uPlanetR.x + uPole * (dy / uPlanetR.y);
  float ly = dot(L, uPole);
  vec3 ld = (L - uPole * ly) / uPlanetR.x + uPole * (ly / uPlanetR.y);
  float a = dot(ld, ld);
  float b = dot(q, ld);
  float tc = -b / a;
  if (tc <= 0.0) return 1.0;
  float d2 = dot(q, q) - b * b / a;
  return smoothstep(0.93, 1.02, sqrt(max(d2, 0.0)));
}

void main() {
  float u = (vR - uRadii.x) / (uRadii.y - uRadii.x);
  if (u < 0.0 || u > 1.0) discard;
  vec4 tex = texture2D(uRingTex, vec2(u, 0.5));
  float alpha = tex.a;
  if (alpha < 0.004) discard;
  vec3 L = normalize(uSunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float sl = dot(uPole, L);
  float sv = dot(uPole, V);
  float elev = abs(sl);
  float lit;
  if (sl * sv >= 0.0) {
    // Lit face: particulate layer, brightness grows slowly with solar elevation.
    lit = 0.28 + 0.72 * pow(elev, 0.35);
  } else {
    // Unlit face: light leaking through thin parts, boosted toward the Sun (forward scattering).
    float fwd = pow(max(dot(-V, L), 0.0), 3.0);
    lit = (1.0 - alpha) * alpha * 2.2 * (0.35 + 1.6 * fwd) * (0.4 + 0.6 * pow(elev, 0.35));
  }
  float sh = planetShadow(vWorldPos, L);
  vec3 col = tex.rgb * (lit * sh * uSunIntensity + 0.012);
  gl_FragColor = vec4(col, alpha * uFade);
}
