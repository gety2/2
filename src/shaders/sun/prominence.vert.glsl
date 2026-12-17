// Prominence arcs are built in the vertex shader from a unit tube:
//   aArc.x = s ∈ [0,1] along the arc, aArc.y = angle around the tube, aArc.z = arc index.
// Uniforms per arc: endpoints A, B (unit vectors, Sun-local), height, width, life.
attribute vec3 aArc;
uniform vec3 uA[8];
uniform vec3 uB[8];
uniform vec4 uP[8];    // x = height, y = width, z = life (0..1..0), w = seed
uniform float uR;      // solar radius
varying float vS;
varying float vLife;
varying float vSeed;
varying float vAround;

vec3 arcPoint(int i, float s) {
  vec3 A = uA[i], B = uB[i];
  float om = acos(clamp(dot(A, B), -1.0, 1.0));
  vec3 d = (sin((1.0 - s) * om) * A + sin(s * om) * B) / max(sin(om), 1e-4);
  float h = uP[i].x * sin(3.14159265 * s) * (0.92 + 0.08 * sin(s * 9.0 + uP[i].w));
  return normalize(d) * uR * (1.0 + h);
}

void main() {
  int i = int(aArc.z + 0.5);
  float s = aArc.x;
  vec3 c = arcPoint(i, s);
  vec3 tng = normalize(arcPoint(i, min(s + 0.01, 1.0)) - arcPoint(i, max(s - 0.01, 0.0)));
  vec3 up = normalize(c);
  vec3 side = normalize(cross(tng, up));
  vec3 nrm = normalize(cross(side, tng));
  float w = uP[i].y * uR * (0.55 + 0.45 * sin(3.14159265 * s)) * (0.8 + 0.4 * uP[i].z);
  vec3 pos = c + (cos(aArc.y) * side + sin(aArc.y) * nrm) * w;
  vS = s;
  vLife = uP[i].z;
  vSeed = uP[i].w;
  vAround = aArc.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
