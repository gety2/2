attribute vec2 aTail; // s ∈ [0,1] along, v ∈ [-1,1] across
varying vec2 vTail;
void main() {
  vTail = aTail;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
