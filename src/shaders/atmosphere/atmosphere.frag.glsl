// Atmospheric halo, drawn on the back faces of a slightly larger shell.
// For each pixel the view ray's closest approach b to the planet centre gives an
// exponential density profile; the colour depends on the local sun angle there:
// blue on the day side, a warm band at the terminator, fading out at night.
uniform vec3 uCenter;
uniform float uRadius;      // planet radius
uniform float uShell;       // shell radius
uniform float uScaleHeight; // density scale height (world units)
uniform vec3 uDayColor;
uniform vec3 uTwilightColor;
uniform float uIntensity;
uniform float uSunIntensity;
varying vec3 vWorldPos;

void main() {
  vec3 rd = normalize(vWorldPos - cameraPosition);
  vec3 oc = uCenter - cameraPosition;
  float tca = dot(oc, rd);
  vec3 closest = cameraPosition + rd * max(tca, 0.0);
  float b = length(closest - uCenter);
  if (b > uShell) discard;
  // Optical depth along a chord at impact parameter b (approximation).
  float h = max(b - uRadius, 0.0);
  float density = exp(-h / uScaleHeight);
  // Fade to exactly zero at the shell so there is no hard edge.
  density *= smoothstep(uShell, mix(uRadius, uShell, 0.55), b);
  vec3 P = uCenter + normalize(closest - uCenter) * max(b, uRadius);
  vec3 n = normalize(P - uCenter);
  vec3 L = normalize(uSunPos - P);
  float ndl = dot(n, L);
  float vis = sunVisibility(P);
  float day = smoothstep(-0.18, 0.35, ndl);
  float twilight = exp(-pow((ndl + 0.02) / 0.13, 2.0));
  vec3 col = uDayColor * day + uTwilightColor * twilight * 0.9;
  // Forward scattering when looking toward the Sun through the limb.
  float mu = max(dot(rd, L), 0.0);
  col *= 1.0 + 1.6 * pow(mu, 8.0);
  float a = density * uIntensity * vis * uSunIntensity;
  gl_FragColor = vec4(col * a, 1.0);
}
