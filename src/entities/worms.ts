import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import type { PondObstacle } from './enemy';

interface GummyWormItem {
  group: THREE.Group;
  segments: THREE.Mesh[];
  halo: THREE.Mesh;
  vel: THREE.Vector3;
  airborne: boolean;
  phase: number;
  baseYaw: number;
  colorA: number;
}

interface WormComboAssets {
  colorA: number;
  segGeos: THREE.BufferGeometry[];
  segMats: THREE.MeshStandardMaterial[];
  haloMat: THREE.MeshBasicMaterial;
}

const WORM_COMBOS: readonly [number, number][] = [
  [PALETTE.gummyPink, PALETTE.gummyLime],
  [PALETTE.gummyBlue, PALETTE.gummyYellow],
  [PALETTE.gummyOrange, PALETTE.gummyPink],
];

/**
 * Collectible low-poly bi-color Gummy Worms dropped whenever an enemy is defeated.
 * Shares pre-built geometries & materials across all spawned worms (zero per-drop allocation).
 */
export class GummyWormManager {
  public readonly group = new THREE.Group();
  private readonly worms: GummyWormItem[] = [];
  private readonly haloGeo: THREE.RingGeometry;
  private readonly comboAssets: WormComboAssets[];

  constructor(
    private readonly waterLevel: number,
    private readonly swimRadius: number,
    private readonly obstacles: readonly PondObstacle[]
  ) {
    const baseSeg = new THREE.OctahedronGeometry(0.115, 0);
    baseSeg.scale(0.88, 0.88, 1.28);

    this.haloGeo = new THREE.RingGeometry(0.32, 0.46, 10);
    this.haloGeo.rotateX(-Math.PI / 2);

    // Pre-build shared segment geometries & materials for each bi-color gummy combo
    this.comboAssets = WORM_COMBOS.map(([colorA, colorB]) => {
      const segGeos: THREE.BufferGeometry[] = [];
      const segMats: THREE.MeshStandardMaterial[] = [];
      for (let s = 0; s < 5; s++) {
        const isFirstHalf = s < 2;
        const cStart = isFirstHalf ? colorA : colorB;
        const cEnd = s === 2 ? colorB : cStart;
        segGeos.push(applyVertexGradient(baseSeg.clone(), cStart, cEnd, 'z', 0.03));
        segMats.push(
          createLowPolyMaterial({
            vertexColors: true,
            emissive: cStart,
            emissiveIntensity: 0.28,
            roughness: 0.24,
          })
        );
      }
      const haloMat = new THREE.MeshBasicMaterial({
        color: colorA,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      return { colorA, segGeos, segMats, haloMat };
    });

    baseSeg.dispose();
  }

  public spawnBurst(
    originX: number,
    originZ: number,
    count: number,
    onSplash?: (x: number, z: number) => void
  ): void {
    for (let i = 0; i < count; i++) {
      const combo = this.comboAssets[i % this.comboAssets.length];
      const holder = new THREE.Group();
      const segments: THREE.Mesh[] = [];

      const segCount = combo.segGeos.length;
      for (let s = 0; s < segCount; s++) {
        const seg = new THREE.Mesh(combo.segGeos[s], combo.segMats[s]);
        const taper = s === 0 || s === segCount - 1 ? 0.82 : 1.04;
        seg.scale.setScalar(taper);
        seg.position.z = (s - (segCount - 1) * 0.5) * 0.16;
        seg.castShadow = true;
        holder.add(seg);
        segments.push(seg);
      }

      const halo = new THREE.Mesh(this.haloGeo, combo.haloMat);
      halo.position.y = -0.04;
      halo.visible = false;
      holder.add(halo);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const spreadSpeed = 2.1 + Math.random() * 1.4;
      holder.position.set(originX, this.waterLevel + 0.55, originZ);
      holder.rotation.y = angle;
      this.group.add(holder);

      this.worms.push({
        group: holder,
        segments,
        halo,
        vel: new THREE.Vector3(
          Math.cos(angle) * spreadSpeed,
          4.2 + Math.random() * 1.4,
          Math.sin(angle) * spreadSpeed
        ),
        airborne: true,
        phase: Math.random() * Math.PI * 2,
        baseYaw: angle,
        colorA: combo.colorA,
      });

      onSplash?.(originX, originZ);
    }
  }

  public update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    pickupRadius: number,
    onCollect: (x: number, z: number, color: number) => void,
    onLandRipple: (x: number, z: number) => void
  ): void {
    const magnetRadius = pickupRadius + 2.35;

    for (let i = this.worms.length - 1; i >= 0; i--) {
      const w = this.worms[i];
      const pos = w.group.position;

      if (w.airborne) {
        w.vel.y -= 12.5 * dt;
        pos.addScaledVector(w.vel, dt);
        w.group.rotation.y += dt * 4.5;
        w.group.rotation.x += dt * 3.2;

        if (pos.y <= this.waterLevel + 0.08) {
          pos.y = this.waterLevel + 0.08;
          w.airborne = false;
          w.vel.set(0, 0, 0);
          w.group.rotation.x = 0;
          w.halo.visible = true;
          onLandRipple(pos.x, pos.z);
        }
      } else {
        pos.y = this.waterLevel + 0.09 + Math.sin(time * 3.8 + w.phase) * 0.045;
        w.group.rotation.y = w.baseYaw + Math.sin(time * 1.7 + w.phase) * 0.35;

        const haloPulse = 1 + Math.sin(time * 4.2 + w.phase) * 0.16;
        w.halo.scale.set(haloPulse, 1, haloPulse);

        if (playerAlive) {
          const dx = playerPos.x - pos.x;
          const dz = playerPos.z - pos.z;
          const dist = Math.hypot(dx, dz);

          if (dist < pickupRadius + 0.25) {
            this.group.remove(w.group);
            this.worms.splice(i, 1);
            onCollect(pos.x, pos.z, w.colorA);
            continue;
          }

          if (dist < magnetRadius && dist > 0.001) {
            const pull = (1 - dist / magnetRadius) * 5.8;
            pos.x += (dx / dist) * pull * dt;
            pos.z += (dz / dist) * pull * dt;
          }
        }
      }

      const r = Math.hypot(pos.x, pos.z);
      const maxR = this.swimRadius - 0.85;
      if (r > maxR && r > 0.001) {
        pos.x = (pos.x / r) * maxR;
        pos.z = (pos.z / r) * maxR;
      }
      for (const obs of this.obstacles) {
        const ox = pos.x - obs.x;
        const oz = pos.z - obs.z;
        const d = Math.hypot(ox, oz);
        const minD = obs.radius + 0.45;
        if (d < minD && d > 0.001) {
          pos.x = obs.x + (ox / d) * minD;
          pos.z = obs.z + (oz / d) * minD;
        }
      }

      for (let s = 0; s < w.segments.length; s++) {
        const seg = w.segments[s];
        const wave = Math.sin(time * 7.2 + w.phase + s * 0.85);
        seg.position.x = wave * 0.085;
        seg.position.y = Math.cos(time * 5.4 + w.phase + s * 0.7) * 0.04;
      }
    }
  }

  public dispose(): void {
    this.group.clear();
    this.worms.length = 0;
    this.haloGeo.dispose();
    for (const combo of this.comboAssets) {
      for (const g of combo.segGeos) g.dispose();
      for (const m of combo.segMats) m.dispose();
      combo.haloMat.dispose();
    }
  }
}
