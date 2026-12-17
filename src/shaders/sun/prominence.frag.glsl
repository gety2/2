uniform float uTime;
varying float vS;
varying float vLife;
varying float vSeed;
varying float vAround;
void main() {
  float n = snoise(vec3(vS * 9.0 - uTime * 0.25, vAround * 0.6, vSeed));
  float n2 = snoise(vec3(vS * 23.0 + uTime * 0.4, vAround * 1.3, vSeed * 2.0));
  float strand = smoothstep(-0.25, 0.75, n * 0.7 + n2 * 0.3);
  float ends = smoothstep(0.0, 0.08, vS) * smoothstep(1.0, 0.92, vS);
  float v = strand * ends * vLife;
  vec3 col = mix(vec3(1.0, 0.28, 0.08), vec3(1.0, 0.7, 0.4), strand);
  gl_FragColor = vec4(col * v * 3.2, 1.0);
}
