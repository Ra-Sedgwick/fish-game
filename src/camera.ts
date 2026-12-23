import * as THREE from 'three';

/**
 * Smooth third-person follow camera with drag-to-orbit and scroll-to-zoom.
 * When the user drags the mouse, they can inspect the diorama from any angle;
 * when swimming forward after releasing drag, the camera gently drifts back behind the fish.
 */
export class PondCameraController {
  private yaw = 0; // radians around Y
  private pitch = 0.48; // elevation angle above water
  private distance = 15.2;
  private targetDistance = 15.2;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private manualOrbitCooldown = 0;

  private readonly lookTarget = new THREE.Vector3(0, -0.1, 0);
  private readonly desiredPos = new THREE.Vector3();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    domElement: HTMLElement
  ) {
    domElement.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      domElement.style.cursor = 'grabbing';
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.yaw -= dx * 0.0065;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0055, 0.24, 1.28);
      this.manualOrbitCooldown = 2.6;
    });

    const endDrag = () => {
      this.isDragging = false;
      domElement.style.cursor = 'grab';
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetDistance = THREE.MathUtils.clamp(
          this.targetDistance + e.deltaY * 0.01,
          6.8,
          24.0
        );
      },
      { passive: false }
    );

    domElement.style.cursor = 'grab';
  }

  public update(
    dt: number,
    fishPosition: THREE.Vector3,
    fishHeading: number,
    fishSpeed: number
  ): void {
    if (this.manualOrbitCooldown > 0 && !this.isDragging) {
      this.manualOrbitCooldown = Math.max(0, this.manualOrbitCooldown - dt);
    }

    // Gently swing behind the fish when swimming and not manually orbiting
    if (!this.isDragging && this.manualOrbitCooldown <= 0 && Math.abs(fishSpeed) > 0.6) {
      const behindYaw = fishHeading + Math.PI;
      const diff = normalizeAngle(behindYaw - this.yaw);
      this.yaw += diff * Math.min(1, dt * 1.45);
    }

    this.distance = THREE.MathUtils.lerp(this.distance, this.targetDistance, Math.min(1, dt * 7));

    // Blend slightly toward pond center so the diorama stays well-framed
    const focusX = fishPosition.x * 0.78;
    const focusZ = fishPosition.z * 0.78;
    const focusY = fishPosition.y + 0.35;
    this.lookTarget.lerp(new THREE.Vector3(focusX, focusY, focusZ), Math.min(1, dt * 6));

    const horizDist = Math.cos(this.pitch) * this.distance;
    const vertDist = Math.sin(this.pitch) * this.distance;

    this.desiredPos.set(
      this.lookTarget.x + Math.sin(this.yaw) * horizDist,
      this.lookTarget.y + vertDist,
      this.lookTarget.z + Math.cos(this.yaw) * horizDist
    );

    this.camera.position.lerp(this.desiredPos, Math.min(1, dt * 8));
    this.camera.lookAt(this.lookTarget);
  }
}

function normalizeAngle(a: number): number {
  let angle = a;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}
