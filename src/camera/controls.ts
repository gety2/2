import { MOUSE, TOUCH, type PerspectiveCamera } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** Orbit controls with inertia; panning disabled (the target is always the focused body or the Sun). */
export function createControls(camera: PerspectiveCamera, dom: HTMLElement): OrbitControls {
  const c = new OrbitControls(camera, dom);
  c.enableDamping = true;
  c.dampingFactor = 0.065;
  c.enablePan = false;
  c.rotateSpeed = 0.55;
  c.zoomSpeed = 0.9;
  c.minPolarAngle = 0.02;
  c.maxPolarAngle = Math.PI - 0.02;
  c.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE };
  // One finger rotates, pinch zooms (pan part of DOLLY_PAN is disabled by enablePan = false).
  c.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
  return c;
}
