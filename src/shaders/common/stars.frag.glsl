uniform float uIntensity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  float g = exp(-r2 * 4.0);
  gl_FragColor = vec4(vColor * g * vAlpha * uIntensity, 1.0);
}
