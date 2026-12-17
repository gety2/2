// Generic body vertex shader. Handles oblate spheroids correctly:
// world normal = R·S⁻¹·n computed as mat3(model)·(n·S⁻²).
uniform vec3 uInvScale2;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vObjNormal;
varying vec2 vUv;

void main() {
  vUv = uv;
  vObjNormal = normal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * (normal * uInvScale2));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
