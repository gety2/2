// Asteroid belt: orbit and tumbling computed entirely on the GPU from per-instance
// elements; no CPU matrix updates. Distances use the same log compression as planets.
attribute vec4 aOrbit;  // a (au), e, M0 (rad), n (rad/day)
attribute vec4 aPlane;  // i, Ω, ω (rad), size
attribute vec4 aSpin;   // axis (xyz), rate
attribute vec3 aTint;
uniform float uDays;
uniform float uSpinT;
uniform float uDistA;
uniform float uDistR0;
uniform float uPixelAngle; // keeps far rocks at least ~1 px wide
varying vec3 vN;
varying vec3 vWorldPos;
varying vec3 vTint;

vec3 rotAxis(vec3 v, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

void main() {
  float a = aOrbit.x, e = aOrbit.y;
  float M = aOrbit.z + aOrbit.w * uDays;
  float E = M + e * sin(M + e * sin(M));
  float xp = a * (cos(E) - e);
  float yp = a * sqrt(1.0 - e * e) * sin(E);
  float I = aPlane.x, O = aPlane.y, w = aPlane.z;
  float cw = cos(w), sw = sin(w), cO = cos(O), sO = sin(O), cI = cos(I), sI = sin(I);
  vec3 ecl = vec3(
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp);
  vec3 scenePos = vec3(ecl.x, ecl.z, -ecl.y);
  float r = length(scenePos);
  scenePos *= uDistA * log2(1.0 + r / uDistR0) / r;
  vec3 ax = normalize(aSpin.xyz);
  float ang = aSpin.w * uSpinT + aOrbit.z * 3.0;
  vec3 centerW = (modelMatrix * vec4(scenePos, 1.0)).xyz;
  float sz = max(aPlane.w, length(cameraPosition - centerW) * uPixelAngle);
  vec3 lp = rotAxis(position, ax, ang) * sz;
  vN = rotAxis(normal, ax, ang);
  vec4 wp = modelMatrix * vec4(scenePos + lp, 1.0);
  vWorldPos = wp.xyz;
  vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
