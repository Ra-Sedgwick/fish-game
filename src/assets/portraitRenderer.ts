import * as THREE from 'three';

export interface PortraitSession {
  container: HTMLElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvasClassName?: string;
  onUpdate: (dt: number) => void;
}

/**
 * Shared singleton WebGLRenderer used by all modal 3D portraits (death trophy,
 * shop NPC, future fish/enemy previews) so the app never leaks or hits browser
 * WebGL context limits as new UI screens are added.
 */
class SharedPortraitRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private active: PortraitSession | null = null;
  private rafId: number | null = null;
  private lastTime = 0;

  private ensureRenderer(): THREE.WebGLRenderer {
    if (!this.renderer) {
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      this.renderer = renderer;
    }
    return this.renderer;
  }

  public attach(session: PortraitSession): void {
    const renderer = this.ensureRenderer();
    this.active = session;

    const canvas = renderer.domElement;
    canvas.className = session.canvasClassName ?? 'portrait-canvas';
    if (canvas.parentElement !== session.container) {
      session.container.appendChild(canvas);
    }

    this.resizeActive();

    if (this.rafId === null) {
      this.lastTime = performance.now();
      const tick = (now: number) => {
        if (!this.active || !this.renderer) {
          this.rafId = null;
          return;
        }
        this.rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;
        this.active.onUpdate(dt);
        this.renderer.render(this.active.scene, this.active.camera);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  public resizeActive(): void {
    if (!this.active || !this.renderer) return;
    const { container, camera } = this.active;
    const width = Math.max(240, container.clientWidth || 320);
    const height = Math.max(150, container.clientHeight || 200);
    this.renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  public detach(container: HTMLElement): void {
    if (!this.active || this.active.container !== container) return;
    this.active = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

export const sharedPortraitRenderer = new SharedPortraitRenderer();
