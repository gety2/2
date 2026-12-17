// Ice debris around the camera inside the ring plane. Instances live in a box that wraps
// around the camera (ring-local frame), drift with the ring's orbital motion, and are
// culled where the ring texture is transparent (gaps).
attribute vec4 aSeed;   // xyz ∈ [0,1)^3, w = size factor
attribute vec4 aSpin;   // axis (xyz), phase
uniform vec3 uCamLocal;
uniform float uBox;
uniform float uThickness;
uniform float uDrift;
uniform float uSpinT;
uniform vec2 uRadii;
uniform sampler2D uRingTex;
uniform float uFade;
uniform mat4 uRingMatrix;
varying vec3 vN;
varying vec3 vWorldPos;
varying float vShade;

vec3 rotAxis(vec3 v, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

void main() {
  vec3 tangent = normalize(vec3(uCamLocal.z, 0.0, -uCamLocal.x) + 1e-6);
  vec3 rel = (aSeed.xyz - 0.5) * vec3(uBox, 0.0, uBox) + tangent * uDrift;
  rel.xz = mod(rel.xz - uCamLocal.xz + 0.5 * uBox, uBox) - 0.5 * uBox; // wrap around the camera
  vec3 p = vec3(uCamLocal.x + rel.x, (aSeed.y - 0.5) * uThickness, uCamLocal.z + rel.z);
  float r = length(p.xz);
  float u = (r - uRadii.x) / (uRadii.y - uRadii.x);
  float dens = (u > 0.0 && u < 1.0) ? texture2D(uRingTex, vec2(u, 0.5)).a : 0.0;
  float keep = step(fract(aSeed.w * 13.37), dens * 1.15);
  float dist = length(p - uCamLocal);
  float edge = smoothstep(0.5 * uBox, 0.32 * uBox, dist);
  float size = mix(0.003, 0.03, pow(aSeed.w, 3.0)) * keep * edge * uFade;
  vec3 ax = normalize(aSpin.xyz);
  float ang = aSpin.w + uSpinT * (0.2 + aSeed.w);
  vec3 lp = rotAxis(position, ax, ang) * size;
  vN = normalize(mat3(uRingMatrix) * rotAxis(normal, ax, ang));
  vec4 wp = uRingMatrix * vec4(p + lp, 1.0);
  vWorldPos = wp.xyz;
  vShade = 0.75 + 0.25 * fract(aSeed.x * 91.7);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
