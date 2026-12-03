import * as THREE from 'three';
import { clamp, damp } from '../utils/math';

/**
 * Third-person orbit/follow camera. Drag with the mouse to orbit,
 * scroll to zoom. Motion is exponentially smoothed so it never snaps.
 */
export class CameraRig {
  yaw = 0;
  pitch = 0.3;
  distance = 9.5;

  private readonly target = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private initialized = false;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
  ) {
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.button !== 2) return;
    this.dragging = true;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.dom.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.yaw -= dx * 0.005;
    this.pitch = clamp(this.pitch + dy * 0.004, 0.04, 1.15);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.dragging = false;
    if (this.dom.hasPointerCapture(event.pointerId)) {
      this.dom.releasePointerCapture(event.pointerId);
    }
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.distance = clamp(this.distance + event.deltaY * 0.01, 5, 18);
  };

  private readonly onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  update(dt: number, targetPos: THREE.Vector3, velocity: THREE.Vector3): void {
    if (!this.initialized) {
      this.target.copy(targetPos);
      this.initialized = true;
    }

    this.target.x = damp(this.target.x, targetPos.x + velocity.x * 0.12, 10, dt);
    this.target.y = damp(this.target.y, targetPos.y + 1.1, 8, dt);
    this.target.z = damp(this.target.z, targetPos.z + velocity.z * 0.12, 10, dt);

    const cosPitch = Math.cos(this.pitch);
    this.offset.set(
      Math.sin(this.yaw) * this.distance * cosPitch,
      Math.sin(this.pitch) * this.distance + 1.4,
      Math.cos(this.yaw) * this.distance * cosPitch,
    );

    this.desired.copy(this.target).add(this.offset);
    this.camera.position.lerp(this.desired, 1 - Math.exp(-9 * dt));

    const speed = Math.hypot(velocity.x, velocity.z);
    const targetFov = 65 + clamp(speed * 0.35, 0, 7);
    this.camera.fov = damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    this.lookAt.copy(this.target);
    this.lookAt.y += 1.2;
    this.camera.lookAt(this.lookAt);
  }

  reset(): void {
    this.yaw = 0;
    this.pitch = 0.3;
    this.distance = 9.5;
    this.initialized = false;
  }

  dispose(): void {
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.dom.removeEventListener('wheel', this.onWheel);
    this.dom.removeEventListener('contextmenu', this.onContextMenu);
  }
}
