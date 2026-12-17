// Equirectangular sky in J2000 equatorial coordinates (RA 0h at the centre, RA growing
// to the left) re-projected into the ecliptic scene frame (rotation by ε = 23.44°).
uniform sampler2D uSky;
uniform float uIntensity;
uniform float uNebula;
varying vec3 vDir;
const float EPS = 0.40909280; // 23.4392911°
const float TAU = 6.28318530718;

void main() {
  vec3 d = normalize(vDir);
  // scene → ecliptic (x, −z, y) → equatorial
  float xe = d.x, ye = -d.z, ze = d.y;
  float xq = xe;
  float yq = cos(EPS) * ye - sin(EPS) * ze;
  float zq = sin(EPS) * ye + cos(EPS) * ze;
  float ra = atan(yq, xq);
  float dec = asin(clamp(zq, -1.0, 1.0));
  float u = 0.5 - ra / TAU;
  float v = 0.5 + dec / 3.14159265;
  // Seam-free mip selection (Tarini): choose the u parametrisation with smaller derivatives.
  float u1 = fract(u);
  float u2 = fract(u + 0.5) - 0.5;
  float uu = fwidth(u1) <= fwidth(u2) + 1e-6 ? u1 : u2;
  vec3 col = texture2D(uSky, vec2(uu, v)).rgb * uIntensity;
  // Faint procedural nebulae.
  float n = fbm3(d * 2.2 + vec3(3.1, 1.7, 0.4), 4);
  float m = smoothstep(0.15, 0.75, n) * smoothstep(-0.2, 0.6, fbm3(d * 5.0 + 9.0, 3));
  vec3 neb = mix(vec3(0.20, 0.10, 0.42), vec3(0.45, 0.12, 0.18), smoothstep(-0.3, 0.4, snoise(d * 1.3 + 4.0)));
  col += neb * m * uNebula;
  gl_FragColor = vec4(col, 1.0);
}
