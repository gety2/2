uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec2 c = (vUv - 0.5) * 2.0;
  float r2 = dot(c, c);
  float g = exp(-r2 * 7.0) * 0.8 + exp(-r2 * 40.0) * 1.6;
  g *= smoothstep(1.0, 0.7, r2);
  gl_FragColor = vec4(uColor * g * uIntensity, 1.0);
}
