varying vec3 vWorldPos;
varying float vR;
void main() {
  vR = length(position.xz);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
