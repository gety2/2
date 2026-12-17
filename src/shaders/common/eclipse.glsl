// Analytic shadows: the Sun is treated as a disk; the fraction of that disk hidden
// by up to 4 spherical occluders gives soft penumbrae and dark umbrae.
uniform vec3 uSunPos;
uniform float uSunRadius;
uniform vec4 uOcc[4];   // xyz = centre (world), w = radius
uniform int uOccCount;

const float PI_E = 3.14159265359;

// Area of the intersection of two circles (radii r1, r2, centre distance d).
float circleOverlap(float r1, float r2, float d) {
  if (d >= r1 + r2) return 0.0;
  float rmin = min(r1, r2);
  if (d <= abs(r1 - r2)) return PI_E * rmin * rmin;
  float a = clamp((d * d + r1 * r1 - r2 * r2) / (2.0 * d * r1), -1.0, 1.0);
  float b = clamp((d * d + r2 * r2 - r1 * r1) / (2.0 * d * r2), -1.0, 1.0);
  float k = max(0.0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
  return r1 * r1 * acos(a) + r2 * r2 * acos(b) - 0.5 * sqrt(k);
}

float sunVisibility(vec3 P) {
  vec3 toS = uSunPos - P;
  float dS = length(toS);
  vec3 s = toS / dS;
  float aS = asin(clamp(uSunRadius / dS, 0.0, 1.0));
  float vis = 1.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uOccCount) break;
    vec3 toO = uOcc[i].xyz - P;
    float dO = length(toO);
    float c = dot(toO, s);
    if (c <= 0.0 || dO >= dS) continue;
    float aO = asin(clamp(uOcc[i].w / dO, 0.0, 1.0));
    float sep = atan(length(cross(toO, s)), c);
    float f = circleOverlap(aS, aO, sep) / (PI_E * aS * aS);
    vis *= 1.0 - clamp(f, 0.0, 1.0);
  }
  return vis;
}
