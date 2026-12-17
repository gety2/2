// Photosphere: boiling granulation (cellular + fBm), sunspots from low-frequency
// noise thresholds, faculae near the limb, limb darkening I(μ) = 1 − u(1 − μ), u = 0.6.
// HDR output (> 1) so bloom and god rays respond.
uniform float uTime;
uniform float uIntensity;
uniform sampler2D uMap;
varying vec3 vObjPos;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 p = normalize(vObjPos);
  float t = uTime;
  // Granulation: two scales of cells drifting and "boiling".
  vec3 q = p * 46.0 + vec3(0.0, t * 0.035, t * 0.02);
  float w1 = worley(q + 0.35 * snoise(p * 9.0 + t * 0.05));
  float w2 = worley(q * 2.3 + vec3(t * 0.05));
  float gran = 1.0 - (0.62 * w1 + 0.38 * w2);
  float flow = fbm3(p * 5.0 + vec3(t * 0.01, 0.0, -t * 0.008), SUN_OCTAVES);
  // Sunspots: low-frequency field, concentrated in two latitude belts.
  float belt = smoothstep(0.55, 0.2, abs(abs(p.y) - 0.28));
  float spotField = snoise(p * 3.1 + vec3(7.3, t * 0.0015, 1.1)) * 0.6 + snoise(p * 7.0 + 3.3) * 0.4;
  float spot = smoothstep(0.42, 0.62, spotField) * belt;
  float umbra = smoothstep(0.55, 0.72, spotField) * belt;

  vec3 V = normalize(cameraPosition - vWorldPos);
  float mu = clamp(dot(normalize(vNormalW), V), 0.0, 1.0);
  float limb = 1.0 - 0.6 * (1.0 - mu);

  vec3 base = texture2D(uMap, vUv).rgb;
  float lum = 0.78 + 0.32 * gran + 0.12 * flow + 0.18 * (dot(base, vec3(0.333)) - 0.5);
  vec3 hot = vec3(1.0, 0.86, 0.62);
  vec3 warm = vec3(1.0, 0.55, 0.2);
  vec3 col = mix(warm, hot, clamp(lum - 0.35, 0.0, 1.0)) * lum;
  // Faculae: bright patches visible toward the limb.
  float fac = smoothstep(0.25, 0.6, fbm3(p * 14.0 + t * 0.004, 3)) * smoothstep(0.55, 0.12, mu);
  col += vec3(1.0, 0.9, 0.7) * fac * 0.55;
  col *= mix(1.0, 0.35, spot) * mix(1.0, 0.25, umbra);
  // Limb darkening plus reddening toward the edge.
  col *= limb * mix(vec3(1.0, 0.72, 0.5), vec3(1.0), mu);
  gl_FragColor = vec4(col * uIntensity, 1.0);
}
