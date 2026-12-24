import * as THREE from 'three';
import { PALETTE } from '../palette';

interface Ripple {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

interface SplashParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

export class PondEffects {
  public readonly group = new THREE.Group();
  private readonly ripples: Ripple[] = [];
  private readonly droplets: SplashParticle[] = [];
  private readonly rippleGeo: THREE.RingGeometry;
  private readonly dropletGeo: THREE.OctahedronGeometry;
  private readonly splinterGeo: THREE.BoxGeometry;
  private readonly sparkGeo: THREE.BoxGeometry;

  constructor(private readonly waterLevel: number) {
    this.rippleGeo = new THREE.RingGeometry(0.24, 0.34, 12);
    this.rippleGeo.rotateX(-Math.PI / 2);
    this.dropletGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.splinterGeo = new THREE.BoxGeometry(0.32, 0.07, 0.11);
    this.sparkGeo = new THREE.BoxGeometry(0.065, 0.065, 0.34);
  }

  public spawnRipple(x: number, z: number, strong = false): void {
    const material = new THREE.MeshBasicMaterial({
      color: PALETTE.foam,
      transparent: true,
      opacity: strong ? 0.85 : 0.55,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.rippleGeo, material);
    mesh.position.set(x, this.waterLevel + 0.045, z);
    mesh.rotation.y = Math.random() * Math.PI;
    this.group.add(mesh);

    this.ripples.push({
      mesh,
      material,
      age: 0,
      maxAge: strong ? 1.15 : 0.85,
      startScale: strong ? 0.9 : 0.55,
      endScale: strong ? 4.4 : 2.5,
    });
  }

  public spawnSplash(x: number, z: number, color: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.dropletGeo, mat);
      mesh.position.set(x, this.waterLevel + 0.08, z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const horizSpeed = 1.4 + Math.random() * 1.9;
      const vel = new THREE.Vector3(
        Math.cos(angle) * horizSpeed,
        2.6 + Math.random() * 1.8,
        Math.sin(angle) * horizSpeed
      );
      this.group.add(mesh);
      this.droplets.push({
        mesh,
        vel,
        age: 0,
        maxAge: 0.55 + Math.random() * 0.25,
      });
    }
  }

  public spawnSplinters(x: number, z: number, count = 10): void {
    const colors = [PALETTE.boatWoodLight, PALETTE.boatWoodMid, PALETTE.boatWoodDark];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.splinterGeo, mat);
      mesh.position.set(x, this.waterLevel + 0.35, z);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const horizSpeed = 1.8 + Math.random() * 2.6;
      const vel = new THREE.Vector3(
        Math.cos(angle) * horizSpeed,
        3.2 + Math.random() * 2.4,
        Math.sin(angle) * horizSpeed
      );
      this.group.add(mesh);
      this.droplets.push({
        mesh,
        vel,
        age: 0,
        maxAge: 0.75 + Math.random() * 0.35,
      });
    }
  }

  public spawnElectricBurst(x: number, z: number, count = 12): void {
    const colors = [PALETTE.electricCyan, PALETTE.electricYellow, PALETTE.electricCore];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x, this.waterLevel + 0.35 + Math.random() * 0.25, z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.55;
      mesh.rotation.set(Math.random() * Math.PI, angle, Math.random() * Math.PI);
      const horizSpeed = 2.6 + Math.random() * 2.8;
      const vel = new THREE.Vector3(
        Math.cos(angle) * horizSpeed,
        2.2 + Math.random() * 2.6,
        Math.sin(angle) * horizSpeed
      );
      this.group.add(mesh);
      this.droplets.push({
        mesh,
        vel,
        age: 0,
        maxAge: 0.32 + Math.random() * 0.18,
      });
    }
  }

  public update(dt: number): void {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        this.group.remove(r.mesh);
        r.material.dispose();
        this.ripples.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 2);
      const s = THREE.MathUtils.lerp(r.startScale, r.endScale, easeOut);
      r.mesh.scale.set(s, 1, s);
      r.material.opacity = (1 - t) * 0.65;
    }

    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const p = this.droplets[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.droplets.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 4;
      const sc = 1 - t * 0.75;
      p.mesh.scale.setScalar(sc);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }
  }

  public dispose(): void {
    for (const r of this.ripples) {
      this.group.remove(r.mesh);
      r.material.dispose();
    }
    this.ripples.length = 0;
    for (const p of this.droplets) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.droplets.length = 0;
    this.rippleGeo.dispose();
    this.dropletGeo.dispose();
    this.splinterGeo.dispose();
    this.sparkGeo.dispose();
  }
}
