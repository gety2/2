attribute float aMag;
attribute vec3 aColor;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.999998, p.w);
  float tw = 0.5 + 0.5 * sin(uTime * (1.3 + 2.1 * fract(aPhase * 7.1)) + aPhase * 6.2831);
  float tw2 = 0.5 + 0.5 * sin(uTime * (3.7 + 1.9 * fract(aPhase * 3.3)) + aPhase * 2.1);
  vAlpha = aMag * (0.82 + 0.18 * (tw * 0.65 + tw2 * 0.35));
  vColor = aColor;
  gl_PointSize = (1.6 + 3.2 * aMag) * uPixelRatio;
}
