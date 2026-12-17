// Corona + halo billboard: radial falloff with fine noisy streamers that rotate slowly.
uniform float uTime;
uniform float uExtent;   // quad half-size in solar radii
uniform float uDiskR;    // apparent disk radius on the quad plane (solar radii)
uniform float uIntensity;
varying vec2 vUv;

void main() {
  vec2 c = (vUv - 0.5) * 2.0 * uExtent;
  float r = length(c);
  if (r > uExtent) discard;
  float ang = atan(c.y, c.x);
  float x = max(r - uDiskR, 0.0);
  // Smooth halo.
  float halo = 0.55 / (1.0 + 9.0 * x * x) + 0.18 * exp(-x * 1.3);
  // Streamers: angular noise, stretched radially; slow rotation.
  float a = ang + uTime * 0.004;
  vec3 sp = vec3(cos(a) * 3.0, sin(a) * 3.0, x * 0.35 - uTime * 0.01);
  float rays = 0.5 + 0.5 * snoise(sp);
  rays = pow(rays, 2.2) + 0.35 * pow(0.5 + 0.5 * snoise(vec3(cos(a) * 11.0, sin(a) * 11.0, x * 0.8 + uTime * 0.02)), 3.0);
  float streak = rays * exp(-x * 0.95) * 0.9;
  float inner = smoothstep(uDiskR * 0.985, uDiskR * 1.02, r); // hide behind the disk edge
  float outer = smoothstep(uExtent, uExtent * 0.6, r);
  float v = (halo + streak) * inner * outer;
  vec3 col = mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.85, 0.65), exp(-x * 2.0));
  gl_FragColor = vec4(col * v * uIntensity, 1.0);
}
