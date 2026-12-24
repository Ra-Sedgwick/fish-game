import * as THREE from 'three';

/**
 * Smooth third-person follow camera with drag-to-orbit and scroll-to-zoom.
 * Reuses scratch vectors (zero per-frame allocations) and exposes dispose() for cleanup.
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
  private readonly desiredLookTarget = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();

  private readonly onPointerDown: (e: PointerEvent) => void;
  private readonly onPointerMove: (e: PointerEvent) => void;
  private readonly onPointerEnd: () => void;
  private readonly onWheel: (e: WheelEvent) => void;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly domElement: HTMLElement
  ) {
    this.onPointerDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.domElement.style.cursor = 'grabbing';
    };

    this.onPointerMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.yaw -= dx * 0.0065;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0055, 0.24, 1.28);
      this.manualOrbitCooldown = 2.6;
    };

    this.onPointerEnd = () => {
      this.isDragging = false;
      this.domElement.style.cursor = 'grab';
    };

    this.onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.targetDistance = THREE.MathUtils.clamp(
        this.targetDistance + e.deltaY * 0.01,
        6.8,
        24.0
      );
    };

    domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerEnd);
    window.addEventListener('pointercancel', this.onPointerEnd);
    domElement.addEventListener('wheel', this.onWheel, { passive: false });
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

    if (!this.isDragging && this.manualOrbitCooldown <= 0 && Math.abs(fishSpeed) > 0.6) {
      const behindYaw = fishHeading + Math.PI;
      const diff = normalizeAngle(behindYaw - this.yaw);
      this.yaw += diff * Math.min(1, dt * 1.45);
    }

    this.distance = THREE.MathUtils.lerp(this.distance, this.targetDistance, Math.min(1, dt * 7));

    const lookY = fishPosition.y > 0 ? fishPosition.y * 0.42 + 0.35 : fishPosition.y + 0.35;
    this.desiredLookTarget.set(
      fishPosition.x * 0.78,
      lookY,
      fishPosition.z * 0.78
    );
    this.lookTarget.lerp(this.desiredLookTarget, Math.min(1, dt * 6));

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

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerEnd);
    window.removeEventListener('pointercancel', this.onPointerEnd);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }
}

function normalizeAngle(a: number): number {
  let angle = a;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}
