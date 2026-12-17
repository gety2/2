uniform sampler2D uClouds;
uniform float uSunIntensity;
uniform float uAmbient;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec2 vUv;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uSunPos - vWorldPos);
  float ndl = dot(N, L);
  float c = texture2D(uClouds, vUv).r;
  float a = smoothstep(0.08, 0.9, c);
  float vis = sunVisibility(vWorldPos);
  float lit = smoothstep(-0.12, 0.25, ndl) * (0.35 + 0.65 * max(ndl, 0.0));
  // Warm tint at the terminator.
  vec3 tint = mix(vec3(1.0, 0.62, 0.38), vec3(1.0), smoothstep(-0.02, 0.25, ndl));
  vec3 col = tint * (lit * vis * uSunIntensity * 0.95 + uAmbient);
  gl_FragColor = vec4(col, a * (0.25 + 0.75 * smoothstep(-0.25, 0.05, ndl)));
}
