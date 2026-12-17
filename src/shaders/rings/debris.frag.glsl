uniform float uSunIntensity;
varying vec3 vN;
varying vec3 vWorldPos;
varying float vShade;
void main() {
  vec3 N = normalize(vN);
  vec3 L = normalize(uSunPos - vWorldPos);
  float vis = sunVisibility(vWorldPos);
  float d = max(dot(N, L), 0.0);
  vec3 ice = vec3(0.86, 0.83, 0.78) * vShade;
  vec3 col = ice * (d * vis * uSunIntensity + 0.03);
  gl_FragColor = vec4(col, 1.0);
}
