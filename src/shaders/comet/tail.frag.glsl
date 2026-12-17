uniform vec3 uColor;
uniform float uIntensity;
uniform float uTime;
uniform float uIon;
varying vec2 vTail;
void main() {
  float s = vTail.x;
  float across = 1.0 - vTail.y * vTail.y;
  float n = snoise(vec3(s * 6.0 - uTime * 0.3, vTail.y * 2.0, uIon * 5.0));
  float streak = uIon > 0.5 ? 0.65 + 0.35 * n : 0.85 + 0.15 * n;
  float f = pow(1.0 - s, 1.6) * pow(across, uIon > 0.5 ? 2.5 : 1.3) * smoothstep(0.0, 0.04, s) * streak;
  gl_FragColor = vec4(uColor * f * uIntensity, 1.0);
}
