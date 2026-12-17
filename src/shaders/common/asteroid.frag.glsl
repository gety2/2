uniform float uSunIntensity;
varying vec3 vN;
varying vec3 vWorldPos;
varying vec3 vTint;
void main() {
  vec3 N = normalize(vN);
  vec3 L = normalize(uSunPos - vWorldPos);
  float d = max(dot(N, L), 0.0);
  float wrap = smoothstep(-0.1, 0.4, dot(N, L));
  vec3 col = vTint * (d * 0.85 + wrap * 0.15) * uSunIntensity + vTint * 0.02;
  gl_FragColor = vec4(col, 1.0);
}
