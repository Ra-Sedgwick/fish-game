import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import type { PondObstacle } from './enemy';

interface PelletItem {
  group: THREE.Group;
  orb: THREE.Mesh;
  halo: THREE.Mesh;
  x: number;
  z: number;
  phase: number;
}

export class PelletManager {
  public readonly group = new THREE.Group();
  private readonly pellets: PelletItem[] = [];

  private readonly orbGeo: THREE.BufferGeometry;
  private readonly orbMat: THREE.MeshStandardMaterial;
  private readonly haloGeo: THREE.RingGeometry;
  private readonly haloMat: THREE.MeshBasicMaterial;

  constructor(
    private readonly waterLevel: number,
    private readonly swimRadius: number,
    private readonly obstacles: readonly PondObstacle[],
    targetCount = 6
  ) {
    this.orbGeo = applyVertexGradient(
      new THREE.OctahedronGeometry(0.26, 0),
      PALETTE.pelletGlow,
      PALETTE.pelletCore,
      'y',
      0.04
    );
    this.orbMat = createLowPolyMaterial({
      vertexColors: true,
      emissive: PALETTE.pelletGlow,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });

    this.haloGeo = new THREE.RingGeometry(0.32, 0.44, 8);
    this.haloGeo.rotateX(-Math.PI / 2);
    this.haloMat = new THREE.MeshBasicMaterial({
      color: PALETTE.pelletCore,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    for (let i = 0; i < targetCount; i++) {
      this.spawnPellet(new THREE.Vector3(0, 0, 2.2));
    }
  }

  private findSafeLocation(avoidPos: THREE.Vector3): { x: number; z: number } {
    for (let attempt = 0; attempt < 40; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 1.6 + Math.random() * (this.swimRadius - 2.3);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      if (Math.hypot(x - avoidPos.x, z - avoidPos.z) < 2.6) continue;

      let blocked = false;
      for (const obs of this.obstacles) {
        if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + 0.9) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      for (const existing of this.pellets) {
        if (Math.hypot(x - existing.x, z - existing.z) < 2.1) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return { x, z };
    }
    return { x: 0, z: 0 };
  }

  private spawnPellet(avoidPos: THREE.Vector3): void {
    const { x, z } = this.findSafeLocation(avoidPos);
    const holder = new THREE.Group();
    const orb = new THREE.Mesh(this.orbGeo, this.orbMat);
    orb.castShadow = true;
    holder.add(orb);

    const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
    halo.position.y = -0.02;
    holder.add(halo);

    holder.position.set(x, this.waterLevel + 0.08, z);
    this.group.add(holder);

    this.pellets.push({
      group: holder,
      orb,
      halo,
      x,
      z,
      phase: Math.random() * Math.PI * 2,
    });
  }

  public update(
    time: number,
    playerPos: THREE.Vector3,
    pickupRadius: number,
    onCollect: (x: number, z: number) => void
  ): void {
    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const p = this.pellets[i];
      p.orb.position.y = Math.sin(time * 3.1 + p.phase) * 0.09 + 0.06;
      p.orb.rotation.y = time * 1.8 + p.phase;
      p.orb.rotation.x = Math.sin(time * 2 + p.phase) * 0.25;

      const haloPulse = 1 + Math.sin(time * 3.5 + p.phase) * 0.16;
      p.halo.scale.set(haloPulse, 1, haloPulse);

      const dist = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
      if (dist < pickupRadius) {
        this.group.remove(p.group);
        this.pellets.splice(i, 1);
        onCollect(p.x, p.z);
        this.spawnPellet(playerPos);
      }
    }
  }

  public dispose(): void {
    this.group.clear();
    this.pellets.length = 0;
    this.orbGeo.dispose();
    this.orbMat.dispose();
    this.haloGeo.dispose();
    this.haloMat.dispose();
  }
}
