import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import {
  FISH_STAGE_THRESHOLDS,
  getFishDefinition,
  type FishId,
} from '../data/fishCatalog';
import {
  buildFishModelRig,
  buildIronJawsRig,
  buildTeslaCoilRig,
  type FishModelRig,
  type IronJawsRig,
  type TeslaCoilRig,
} from '../assets/fishModels';
import { disposeObject3D } from '../utils/dispose';
import type { PondObstacle } from './enemy';

export type FishAttackStyle = 'basic' | 'iron_jaws' | 'tesla_coil';

export interface SwimInput {
  forward: number; // -1..1
  turn: number; // -1..1 (left positive)
  jumpPressed: boolean;
  attackPressed: boolean;
}

interface FinisherMoveState {
  elapsed: number;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  landingPos: THREE.Vector3;
  impactDelivered: boolean;
  onImpact: () => void;
  getLiveTargetPos?: (out: THREE.Vector3) => void;
}

/**
 * Player fish controller: handles swimming physics, pond leap/jump, boat-slam finisher,
 * attack lunge, health/death, and dynamically swaps articulated fish models & equipment
 * from src/assets/fishModels.ts.
 */
export class PlayerFish {
  public readonly group = new THREE.Group();
  public heading = Math.PI;
  public speed = 0;
  public readonly maxHp = 5;
  public hp = 5;
  public fishId: FishId = 'koi';
  public hasIronJaws = false;
  public hasTeslaCoil = false;
  public jumpCooldown = 0;
  public readonly jumpDuration = 0.72;
  public readonly jumpMaxCooldown = 1.45;

  private readonly modelRoot = new THREE.Group();
  private readonly attackArcMesh: THREE.Mesh;
  private readonly attackArcMat: THREE.MeshBasicMaterial;
  private readonly flashMaterials: THREE.MeshStandardMaterial[] = [];

  private activeRig: FishModelRig | null = null;
  private readonly ironJawsRig: IronJawsRig;
  private readonly jawsFlashMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly teslaCoilRig: TeslaCoilRig;
  private readonly teslaFlashMaterials: THREE.MeshStandardMaterial[] = [];

  private ironDamageBonus = 1;
  private ironReachBonus = 0.33;
  private teslaDamageBonus = 1;
  private teslaReachBonus = 0.33;
  private speedMult = 1.0;

  private swimPhase = 0;
  private jumpTimer = 0;
  private finisher: FinisherMoveState | null = null;
  private attackTimer = 0;
  private attackCooldown = 0;
  private hurtInvulnTimer = 0;
  private hitFlashTimer = 0;
  private knockbackVel = new THREE.Vector3();
  private readonly attackDuration = 0.28;
  private readonly attackMaxCooldown = 0.52;
  private currentScale = FISH_STAGE_THRESHOLDS[0].scale;
  private targetScale = FISH_STAGE_THRESHOLDS[0].scale;
  private bankAngle = 0;
  private rippleAccumulator = 0;
  private spawnPos = new THREE.Vector3(0, -0.32, 2.2);
  private spawnHeading = Math.PI;

  constructor() {
    const arcGeo = new THREE.RingGeometry(0.45, 0.86, 10, 1, -Math.PI * 0.42, Math.PI * 0.84);
    arcGeo.rotateX(-Math.PI / 2);
    arcGeo.rotateY(-Math.PI / 2);
    this.attackArcMat = new THREE.MeshBasicMaterial({
      color: PALETTE.attackArc,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.attackArcMesh = new THREE.Mesh(arcGeo, this.attackArcMat);
    this.attackArcMesh.position.set(0, 0.08, 0.65);
    this.attackArcMesh.visible = false;

    this.ironJawsRig = buildIronJawsRig(this.jawsFlashMaterials);
    this.ironJawsRig.root.visible = false;

    this.teslaCoilRig = buildTeslaCoilRig(this.teslaFlashMaterials);
    this.teslaCoilRig.root.visible = false;

    this.modelRoot.add(this.attackArcMesh);
    this.modelRoot.add(this.ironJawsRig.root);
    this.modelRoot.add(this.teslaCoilRig.root);
    this.group.add(this.modelRoot);

    this.setFishType('koi');
    this.setIronJaws(false);
    this.setTeslaCoil(false);
    this.setSpawnPoint(0, 2.2, Math.PI);
    this.group.position.copy(this.spawnPos);
    this.heading = this.spawnHeading;
    this.group.rotation.y = this.heading;
    this.modelRoot.scale.setScalar(this.currentScale);
  }

  public setSpawnPoint(x: number, z: number, heading: number): void {
    this.spawnPos.set(x, -0.32, z);
    this.spawnHeading = heading;
  }

  public setFishType(fishId: FishId): void {
    if (this.activeRig && this.fishId === fishId) return;
    this.fishId = fishId;
    const def = getFishDefinition(fishId);
    this.speedMult = def.speedMult;

    if (this.activeRig) {
      this.modelRoot.remove(this.activeRig.root);
      disposeObject3D(this.activeRig.root);
    }

    this.flashMaterials.length = 0;
    this.activeRig = buildFishModelRig(fishId, this.flashMaterials);
    this.modelRoot.add(this.activeRig.root);
    for (const m of this.jawsFlashMaterials) {
      this.flashMaterials.push(m);
    }
    for (const m of this.teslaFlashMaterials) {
      this.flashMaterials.push(m);
    }

    // Snap Iron Jaws onto this species' snout socket (shown only when Koi has Iron Jaws)
    const [jx, jy, jz] = def.jawSocketPos;
    const [sx, sy, sz] = def.jawSocketScale;
    this.ironJawsRig.root.position.set(jx, jy, jz);
    this.ironJawsRig.root.scale.set(sx, sy, sz);
    this.syncEquipmentVisibility();
  }

  public setIronJaws(enabled: boolean, damageBonus = 1, reachBonus = 0.33): void {
    this.hasIronJaws = enabled;
    this.ironDamageBonus = damageBonus;
    this.ironReachBonus = reachBonus;
    this.syncEquipmentVisibility();
  }

  public setTeslaCoil(enabled: boolean, damageBonus = 1, reachBonus = 0.33): void {
    this.hasTeslaCoil = enabled;
    this.teslaDamageBonus = damageBonus;
    this.teslaReachBonus = reachBonus;
    this.syncEquipmentVisibility();
  }

  private syncEquipmentVisibility(): void {
    const jawsOn = this.isIronJawsActive;
    const teslaOn = this.isTeslaCoilActive;
    this.ironJawsRig.root.visible = jawsOn;
    this.teslaCoilRig.root.visible = teslaOn;
    if (!teslaOn) {
      this.teslaCoilRig.attackBolts.visible = false;
    }
    this.attackArcMat.color.setHex(jawsOn ? PALETTE.ironArc : PALETTE.attackArc);
  }

  public get isIronJawsActive(): boolean {
    return this.fishId === 'koi' && this.hasIronJaws;
  }

  public get isTeslaCoilActive(): boolean {
    return this.fishId === 'catfish' && this.hasTeslaCoil;
  }

  public get activeAttackStyle(): FishAttackStyle {
    if (this.isTeslaCoilActive) return 'tesla_coil';
    if (this.isIronJawsActive) return 'iron_jaws';
    return 'basic';
  }

  public setTargetScale(scale: number): void {
    this.targetScale = scale;
  }

  public get isAlive(): boolean {
    return this.hp > 0;
  }

  public get isJumping(): boolean {
    return this.jumpTimer > 0;
  }

  public get isInFinisher(): boolean {
    return this.finisher !== null;
  }

  public get isAirborne(): boolean {
    return this.jumpTimer > 0 || this.finisher !== null;
  }

  public get canJump(): boolean {
    return this.isAlive && this.jumpCooldown <= 0 && !this.isJumping && !this.isInFinisher;
  }

  public get isAttacking(): boolean {
    return this.attackTimer > 0;
  }

  public get attackReach(): number {
    const reachBonus = this.isTeslaCoilActive
      ? this.teslaReachBonus
      : this.isIronJawsActive
        ? this.ironReachBonus
        : 0;
    return 1.15 + reachBonus + this.currentScale * 0.4;
  }

  public get attackDamage(): number {
    const damageBonus = this.isTeslaCoilActive
      ? this.teslaDamageBonus
      : this.isIronJawsActive
        ? this.ironDamageBonus
        : 0;
    return 1 + damageBonus;
  }

  public get jumpReadyRatio(): number {
    if (this.jumpCooldown <= 0) return 1;
    return THREE.MathUtils.clamp(1 - this.jumpCooldown / this.jumpMaxCooldown, 0, 1);
  }

  /**
   * Launches the default boat-slam finisher move (works for all fish types):
   * vaults high out of the pond, slams directly onto the target boat to sink it,
   * then springs back into clear water.
   */
  public startBoatSlamFinisher(
    targetPos: THREE.Vector3,
    swimRadius: number,
    onImpact: () => void,
    getLiveTargetPos?: (out: THREE.Vector3) => void
  ): void {
    const startPos = this.group.position.clone();
    const dx = targetPos.x - startPos.x;
    const dz = targetPos.z - startPos.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    const dirX = dx / dist;
    const dirZ = dz / dist;

    this.heading = Math.atan2(dirX, dirZ);
    this.group.rotation.y = this.heading;
    this.jumpTimer = 0;
    this.attackTimer = 0;
    this.jumpCooldown = this.jumpMaxCooldown;
    this.hurtInvulnTimer = Math.max(this.hurtInvulnTimer, 1.65);
    this.knockbackVel.set(0, 0, 0);
    this.speed = 6.2 * this.speedMult;

    // Choose a clean splashdown point past the boat (clamped safely inside swimRadius)
    let landX = targetPos.x + dirX * 2.25;
    let landZ = targetPos.z + dirZ * 2.25;
    const landR = Math.hypot(landX, landZ);
    const maxR = swimRadius - 1.0;
    if (landR > maxR && landR > 0.01) {
      // Bounce back toward pond center if boat is right against the bank
      landX = targetPos.x - dirX * 2.15;
      landZ = targetPos.z - dirZ * 2.15;
      const altR = Math.hypot(landX, landZ);
      if (altR > maxR && altR > 0.01) {
        landX = (landX / altR) * maxR;
        landZ = (landZ / altR) * maxR;
      }
    }

    this.finisher = {
      elapsed: 0,
      startPos,
      targetPos: targetPos.clone(),
      landingPos: new THREE.Vector3(landX, -0.34, landZ),
      impactDelivered: false,
      onImpact,
      getLiveTargetPos,
    };
  }

  public cancelFinisher(): void {
    this.finisher = null;
    this.jumpTimer = 0;
  }

  public takeDamage(
    amount: number,
    sourceX: number,
    sourceZ: number
  ): { damaged: boolean; died: boolean } {
    if (!this.isAlive || this.hurtInvulnTimer > 0) {
      return { damaged: false, died: false };
    }
    this.hp = Math.max(0, this.hp - amount);
    this.hurtInvulnTimer = 1.05;
    this.hitFlashTimer = 0.26;

    const dx = this.group.position.x - sourceX;
    const dz = this.group.position.z - sourceZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    this.knockbackVel.set((dx / len) * 6.4, 0, (dz / len) * 6.4);
    this.speed *= 0.25;

    return { damaged: true, died: this.hp <= 0 };
  }

  public heal(amount: number): void {
    if (!this.isAlive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  public respawn(): void {
    this.hp = this.maxHp;
    this.speed = 0;
    this.heading = this.spawnHeading;
    this.jumpCooldown = 0;
    this.jumpTimer = 0;
    this.finisher = null;
    this.attackCooldown = 0;
    this.attackTimer = 0;
    this.hurtInvulnTimer = 1.5;
    this.hitFlashTimer = 0;
    this.knockbackVel.set(0, 0, 0);
    this.bankAngle = 0;
    this.currentScale = FISH_STAGE_THRESHOLDS[0].scale;
    this.targetScale = FISH_STAGE_THRESHOLDS[0].scale;
    this.group.position.set(this.spawnPos.x, -0.32, Math.min(this.spawnPos.z + 3.0, 5.2));
    this.group.rotation.y = this.heading;
    this.modelRoot.rotation.set(0, 0, 0);
    this.modelRoot.scale.setScalar(this.currentScale);
    this.attackArcMesh.visible = false;
    this.teslaCoilRig.attackBolts.visible = false;
    for (const m of this.flashMaterials) {
      m.emissiveIntensity = 0;
    }
  }

  public update(
    dt: number,
    time: number,
    input: SwimInput,
    swimRadius: number,
    obstacles: readonly PondObstacle[],
    onRipple: (x: number, z: number, strong: boolean) => void,
    onJumpStart: () => void,
    onJumpLand: () => void,
    onAttackStart: () => void
  ): void {
    if (this.hurtInvulnTimer > 0) this.hurtInvulnTimer = Math.max(0, this.hurtInvulnTimer - dt);
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const intensity = this.hitFlashTimer > 0 ? 0.72 : 0;
      for (const m of this.flashMaterials) {
        m.emissive.setHex(PALETTE.dangerTelegraph);
        m.emissiveIntensity = intensity;
      }
    }

    // Belly-up floating animation while dead
    if (!this.isAlive) {
      this.finisher = null;
      this.jumpTimer = 0;
      this.attackArcMesh.visible = false;
      this.teslaCoilRig.attackBolts.visible = false;
      this.group.position.addScaledVector(this.knockbackVel, dt);
      this.knockbackVel.multiplyScalar(Math.exp(-5.0 * dt));
      this.group.position.y = THREE.MathUtils.lerp(
        this.group.position.y,
        -0.06 + Math.sin(time * 2.1) * 0.035,
        Math.min(1, 3.5 * dt)
      );
      this.modelRoot.rotation.z = THREE.MathUtils.lerp(
        this.modelRoot.rotation.z,
        Math.PI,
        Math.min(1, 4.5 * dt)
      );
      this.modelRoot.rotation.x = THREE.MathUtils.lerp(
        this.modelRoot.rotation.x,
        0.08,
        Math.min(1, 3 * dt)
      );
      if (this.activeRig) {
        this.activeRig.tailPivot.rotation.y = Math.sin(time * 1.4) * 0.08;
      }
      return;
    }

    // Handle jump & attack timers
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);

    // Choreographed boat-slam finisher move (takes priority until splashdown)
    if (this.finisher) {
      this.updateFinisher(dt, time, onRipple, onJumpLand);
      return;
    }

    const wasJumping = this.jumpTimer > 0;
    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      if (wasJumping && this.jumpTimer <= 0) {
        onRipple(this.group.position.x, this.group.position.z, true);
        onJumpLand();
      }
    }

    if (input.attackPressed && this.attackCooldown <= 0 && !this.isJumping) {
      this.attackTimer = this.attackDuration;
      this.attackCooldown = this.attackMaxCooldown;
      this.speed = Math.max(this.speed, 7.6 * this.speedMult);
      onRipple(this.group.position.x, this.group.position.z, true);
      onAttackStart();
    }

    if (input.jumpPressed && this.canJump) {
      this.jumpTimer = this.jumpDuration;
      this.jumpCooldown = this.jumpMaxCooldown;
      this.attackTimer = 0;
      this.speed = Math.max(this.speed, 6.8 * this.speedMult);
      onRipple(this.group.position.x, this.group.position.z, true);
      onJumpStart();
    }

    // Animate attack VFX: Iron Jaws chomp (Koi), Tesla lightning discharge (Catfish), or basic arc
    const jawsActive = this.isIronJawsActive;
    const teslaActive = this.isTeslaCoilActive;

    if (this.attackTimer > 0) {
      const progress = 1 - this.attackTimer / this.attackDuration;

      if (teslaActive) {
        this.attackArcMesh.visible = false;
        this.teslaCoilRig.attackBolts.visible = true;
        const pulse = 1 - progress;
        const flick = Math.floor(time * 32);
        const mirrorX = flick % 2 === 0 ? 1 : -1;
        this.teslaCoilRig.attackBolts.scale.set(
          mirrorX * (0.92 + progress * 0.34),
          0.95 + Math.sin(time * 55) * 0.14,
          0.72 + progress * 0.52
        );
        this.teslaCoilRig.attackBolts.rotation.z = Math.sin(time * 48) * 0.14;
        for (const mat of this.teslaCoilRig.attackBoltMats) {
          mat.opacity = Math.min(1, pulse * 1.35);
        }
      } else {
        this.teslaCoilRig.attackBolts.visible = false;
        this.attackArcMesh.visible = true;
        const arcBoost = jawsActive ? 1.24 : 1.0;
        const scale = (0.75 + progress * 1.15) * arcBoost;
        this.attackArcMesh.scale.set(scale, 1, scale);
        this.attackArcMesh.position.z = 0.55 + progress * 0.48;
        this.attackArcMat.opacity = (1 - progress) * 0.92;
      }

      if (jawsActive) {
        const chompAngle =
          progress < 0.36
            ? THREE.MathUtils.lerp(0.08, 0.62, progress / 0.36)
            : THREE.MathUtils.lerp(0.62, 0.03, Math.min(1, (progress - 0.36) / 0.24));
        this.ironJawsRig.upperJawPivot.rotation.x = -chompAngle;
        this.ironJawsRig.lowerJawPivot.rotation.x = chompAngle;
      }
    } else {
      this.attackArcMesh.visible = false;
      this.teslaCoilRig.attackBolts.visible = false;
      if (jawsActive) {
        const idleGap = 0.06 + Math.sin(time * 3.4) * 0.025;
        this.ironJawsRig.upperJawPivot.rotation.x = THREE.MathUtils.lerp(
          this.ironJawsRig.upperJawPivot.rotation.x,
          -idleGap,
          Math.min(1, 10 * dt)
        );
        this.ironJawsRig.lowerJawPivot.rotation.x = THREE.MathUtils.lerp(
          this.ironJawsRig.lowerJawPivot.rotation.x,
          idleGap,
          Math.min(1, 10 * dt)
        );
      }
    }

    if (teslaActive) {
      this.animateTeslaCoil(time, this.attackTimer > 0 ? 1 : 0);
    }

    // Smooth steering & acceleration
    const maxSpeed = (this.isJumping ? 7.2 : this.isAttacking ? 8.6 : 4.9) * this.speedMult;
    const accel = this.isJumping ? 6.5 : this.isAttacking ? 18.0 : 10.5;
    const drag = this.isJumping ? 1.1 : 4.2;

    if (input.forward !== 0 && !this.isJumping) {
      const targetVel = input.forward > 0 ? maxSpeed * input.forward : -1.9 * this.speedMult;
      this.speed = THREE.MathUtils.lerp(this.speed, targetVel, Math.min(1, accel * dt));
    } else if (this.isAttacking) {
      this.speed = THREE.MathUtils.lerp(this.speed, maxSpeed, Math.min(1, 10 * dt));
    } else if (this.isJumping) {
      this.speed *= Math.exp(-drag * dt);
    } else {
      this.speed *= Math.exp(-drag * dt);
      if (Math.abs(this.speed) < 0.02) this.speed = 0;
    }

    const turnScale = this.isJumping ? 0.45 : 1.0;
    const turnRate = 2.95 * turnScale * (0.62 + 0.38 * Math.min(1, Math.abs(this.speed) / 4.0));
    this.heading += input.turn * turnRate * dt;

    const dx = Math.sin(this.heading) * this.speed * dt;
    const dz = Math.cos(this.heading) * this.speed * dt;
    this.group.position.x += dx + this.knockbackVel.x * dt;
    this.group.position.z += dz + this.knockbackVel.z * dt;
    this.knockbackVel.multiplyScalar(Math.exp(-6.5 * dt));

    // Softly keep inside circular pond swim basin
    const distFromCenter = Math.hypot(this.group.position.x, this.group.position.z);
    const effectiveMaxR = swimRadius - this.currentScale * 0.45;
    if (distFromCenter > effectiveMaxR) {
      const nx = this.group.position.x / distFromCenter;
      const nz = this.group.position.z / distFromCenter;
      this.group.position.x = nx * effectiveMaxR;
      this.group.position.z = nz * effectiveMaxR;
      this.speed *= 0.92;
    }

    // Slide smoothly around obstacles
    const fishRadius = 0.48 * this.currentScale;
    for (const obs of obstacles) {
      const ox = this.group.position.x - obs.x;
      const oz = this.group.position.z - obs.z;
      const dist = Math.hypot(ox, oz);
      const minDist = obs.radius + fishRadius;
      if (dist < minDist && dist > 0.0001) {
        const push = minDist - dist;
        this.group.position.x += (ox / dist) * push;
        this.group.position.z += (oz / dist) * push;
      }
    }

    // Vertical height: dramatic out-of-pond parabolic leap when jumping, otherwise bobbing
    const jumpProgress = this.isJumping ? 1 - this.jumpTimer / this.jumpDuration : 0;
    if (this.isJumping) {
      this.group.position.y = -0.34 + Math.sin(jumpProgress * Math.PI) * 2.55;
    } else {
      const baseDepth = this.isAttacking ? -0.14 : -0.34;
      const targetY = baseDepth + Math.sin(time * 2.6) * 0.055;
      this.group.position.y = THREE.MathUtils.lerp(
        this.group.position.y,
        targetY,
        Math.min(1, 7 * dt)
      );
    }

    // Smooth scale growth
    this.currentScale = THREE.MathUtils.lerp(
      this.currentScale,
      this.targetScale,
      Math.min(1, 4.5 * dt)
    );
    const lungeStretch = this.isAttacking ? 1.12 : this.isJumping ? 1.07 : 1.0;
    this.modelRoot.scale.set(
      this.currentScale,
      this.currentScale,
      this.currentScale * lungeStretch
    );

    // Expressive swimming & airborne leap animation
    const speedRatio = Math.min(1.8, Math.abs(this.speed) / 4.5);
    const wagFreq =
      5.2 + speedRatio * 9.5 + (this.isAttacking ? 10 : 0) + (this.isJumping ? 11 : 0);
    this.swimPhase += dt * wagFreq;

    const wagAmp =
      0.24 + speedRatio * 0.34 + (this.isAttacking ? 0.25 : 0) + (this.isJumping ? 0.22 : 0);
    const finFlutter = Math.sin(this.swimPhase * 0.85) * (0.15 + speedRatio * 0.18);

    if (this.activeRig) {
      this.activeRig.tailPivot.rotation.y = Math.sin(this.swimPhase) * wagAmp - input.turn * 0.22;
      this.activeRig.leftFinPivot.rotation.y = finFlutter + (this.isJumping ? 0.28 : 0);
      this.activeRig.rightFinPivot.rotation.y = -finFlutter - (this.isJumping ? 0.28 : 0);

      for (const b of this.activeRig.barbels) {
        const sweepBack = b.side * Math.min(0.42, speedRatio * 0.26 + (this.isJumping ? 0.18 : 0));
        const turnSweep = -input.turn * 0.22;
        const wiggle = Math.sin(this.swimPhase * 0.75 + b.side) * b.amp * (0.5 + speedRatio * 0.5);
        b.pivot.rotation.y = b.baseYaw + sweepBack + turnSweep + wiggle;
        b.pivot.rotation.z = Math.cos(this.swimPhase * 0.6 + b.side) * 0.08;
      }
    }

    this.modelRoot.rotation.y = -Math.sin(this.swimPhase) * (0.04 + speedRatio * 0.06);
    const targetBank = this.isJumping
      ? Math.sin(jumpProgress * Math.PI * 2) * 0.22
      : -input.turn * (0.16 + speedRatio * 0.14);
    this.bankAngle = THREE.MathUtils.lerp(this.bankAngle, targetBank, Math.min(1, 8 * dt));
    this.modelRoot.rotation.z = this.bankAngle;
    this.modelRoot.rotation.x = this.isJumping
      ? -Math.cos(jumpProgress * Math.PI) * 0.72
      : this.isAttacking
        ? -0.16
        : Math.sin(time * 2.6) * 0.03;

    this.group.rotation.y = this.heading;

    if (!this.isJumping && Math.abs(this.speed) > 0.65) {
      this.rippleAccumulator += dt * (2.6 + speedRatio * 1.4);
      if (this.rippleAccumulator >= 1) {
        this.rippleAccumulator = 0;
        const wakeX = this.group.position.x - Math.sin(this.heading) * 0.5 * this.currentScale;
        const wakeZ = this.group.position.z - Math.cos(this.heading) * 0.5 * this.currentScale;
        onRipple(wakeX, wakeZ, false);
      }
    }
  }

  private updateFinisher(
    dt: number,
    time: number,
    onRipple: (x: number, z: number, strong: boolean) => void,
    onJumpLand: () => void
  ): void {
    const f = this.finisher;
    if (!f) return;

    const launchDur = 0.48;
    const slamHoldDur = 0.24;
    const bounceDur = 0.34;
    const totalDur = launchDur + slamHoldDur + bounceDur;

    f.elapsed += dt;
    this.attackArcMesh.visible = false;

    if (f.elapsed < launchDur && f.getLiveTargetPos) {
      f.getLiveTargetPos(f.targetPos);
    }

    this.swimPhase += dt * 22;
    const wagAmp = 0.55;

    if (f.elapsed < launchDur) {
      // Phase 1: High vault straight onto the boat deck
      const t = THREE.MathUtils.clamp(f.elapsed / launchDur, 0, 1);
      const horizT = 1 - Math.pow(1 - t, 2);
      const x = THREE.MathUtils.lerp(f.startPos.x, f.targetPos.x, horizT);
      const z = THREE.MathUtils.lerp(f.startPos.z, f.targetPos.z, horizT);
      // Parabola from -0.34 up to ~3.05 peak and down onto the boat deck at +0.86
      const linearY = THREE.MathUtils.lerp(-0.34, 0.86, t);
      const y = linearY + Math.sin(t * Math.PI) * 2.85;

      this.group.position.set(x, y, z);
      this.heading = Math.atan2(f.targetPos.x - f.startPos.x, f.targetPos.z - f.startPos.z);
      this.group.rotation.y = this.heading;
      this.modelRoot.rotation.x = -Math.cos(t * Math.PI) * 0.82;
      this.modelRoot.rotation.z = Math.sin(t * Math.PI * 2) * 0.32;
      this.modelRoot.scale.set(
        this.currentScale * 1.06,
        this.currentScale * 1.06,
        this.currentScale * 1.15
      );

      if (this.isIronJawsActive) {
        const jawOpen = Math.sin(t * Math.PI) * 0.65;
        this.ironJawsRig.upperJawPivot.rotation.x = -jawOpen;
        this.ironJawsRig.lowerJawPivot.rotation.x = jawOpen;
      }
      if (this.isTeslaCoilActive) {
        this.animateTeslaCoil(time, 0.9);
      }
    } else if (f.elapsed < launchDur + slamHoldDur) {
      // Phase 2: Impact & drive the boat under the water!
      if (!f.impactDelivered) {
        f.impactDelivered = true;
        f.onImpact();
      }
      const subT = (f.elapsed - launchDur) / slamHoldDur;
      const deckY = THREE.MathUtils.lerp(0.84, 0.22, subT);
      this.group.position.set(f.targetPos.x, deckY, f.targetPos.z);
      this.modelRoot.rotation.x = THREE.MathUtils.lerp(0.45, 0.08, subT);
      this.modelRoot.rotation.z = Math.sin(time * 36) * 0.42;
      this.modelRoot.scale.set(
        this.currentScale * (1.16 - subT * 0.1),
        this.currentScale * (0.86 + subT * 0.12),
        this.currentScale * 1.08
      );

      if (this.isIronJawsActive) {
        this.ironJawsRig.upperJawPivot.rotation.x = -0.04;
        this.ironJawsRig.lowerJawPivot.rotation.x = 0.04;
      }
      if (this.isTeslaCoilActive) {
        this.animateTeslaCoil(time, 1.0);
      }
    } else if (f.elapsed < totalDur) {
      // Phase 3: Celebratory spring off the sinking wreck back into the pond
      const subT = THREE.MathUtils.clamp((f.elapsed - launchDur - slamHoldDur) / bounceDur, 0, 1);
      const x = THREE.MathUtils.lerp(f.targetPos.x, f.landingPos.x, subT);
      const z = THREE.MathUtils.lerp(f.targetPos.z, f.landingPos.z, subT);
      const linearY = THREE.MathUtils.lerp(0.22, -0.34, subT);
      const y = linearY + Math.sin(subT * Math.PI) * 1.35;

      this.group.position.set(x, y, z);
      this.heading = Math.atan2(f.landingPos.x - f.targetPos.x, f.landingPos.z - f.targetPos.z);
      this.group.rotation.y = this.heading;
      this.modelRoot.rotation.x = -Math.cos(subT * Math.PI) * 0.62;
      this.modelRoot.rotation.z = 0;
      this.modelRoot.scale.setScalar(this.currentScale);
    } else {
      // Splashdown back in pond
      this.group.position.copy(f.landingPos);
      this.modelRoot.rotation.set(0, 0, 0);
      this.modelRoot.scale.setScalar(this.currentScale);
      this.speed = 3.2 * this.speedMult;
      this.finisher = null;
      onRipple(this.group.position.x, this.group.position.z, true);
      onJumpLand();
      return;
    }

    if (this.activeRig) {
      this.activeRig.tailPivot.rotation.y = Math.sin(this.swimPhase) * wagAmp;
      this.activeRig.leftFinPivot.rotation.y = 0.34;
      this.activeRig.rightFinPivot.rotation.y = -0.34;
      for (const b of this.activeRig.barbels) {
        b.pivot.rotation.y =
          b.baseYaw + b.side * 0.38 + Math.sin(this.swimPhase * 0.8 + b.side) * b.amp;
      }
    }
  }

  private animateTeslaCoil(time: number, charge: number): void {
    const { crownPivot, energyRings, energyRingMats, idleArcs } = this.teslaCoilRig;
    crownPivot.rotation.y = time * (1.8 + charge * 8.0);

    for (let i = 0; i < energyRings.length; i++) {
      const phase = time * (4.2 + charge * 6.5) + i * Math.PI;
      energyRings[i].position.y = 0.22 + i * 0.16 + Math.sin(phase) * 0.035;
      energyRings[i].rotation.y = time * (i === 0 ? 3.2 : -3.8);
      const pulseScale = 1 + Math.sin(phase * 1.3) * (0.06 + charge * 0.12);
      energyRings[i].scale.set(pulseScale, 1, pulseScale);
      energyRingMats[i].emissiveIntensity = 0.85 + Math.sin(phase) * 0.25 + charge * 1.45;
    }

    // Crisp sporadic electric crackle around the brass electrode crown
    const tick = Math.floor(time * 18);
    for (let i = 0; i < idleArcs.length; i++) {
      const show = charge > 0.2 || (tick + i * 5) % 9 === 0;
      idleArcs[i].visible = show;
      if (show) {
        idleArcs[i].rotation.y = ((tick + i * 3) % 6) * 0.55;
      }
    }
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}

/**
 * Small ambient companion minnows that dart peacefully around the pond.
 */
export class AmbientMinnow {
  public readonly group = new THREE.Group();
  private readonly tailPivot = new THREE.Group();
  private angle: number;
  private radius: number;
  private speed: number;
  private depth: number;
  private phase: number;

  constructor(seedAngle: number, radius: number, speed: number) {
    this.angle = seedAngle;
    this.radius = radius;
    this.speed = speed;
    this.depth = -0.55 - (seedAngle % 0.45);
    this.phase = seedAngle * 3.1;

    const bodyGeo = applyVertexGradient(
      new THREE.OctahedronGeometry(0.22, 0),
      PALETTE.minnowBody,
      PALETTE.minnowHead,
      'z',
      0.04
    );
    bodyGeo.scale(0.55, 0.7, 1.5);
    const body = new THREE.Mesh(
      bodyGeo,
      createLowPolyMaterial({ vertexColors: true, roughness: 0.45 })
    );
    this.group.add(body);

    const tailGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.14, 0.28, 3),
      PALETTE.minnowBody,
      PALETTE.minnowTail,
      'y',
      0.03
    );
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.scale(0.25, 1, 1);
    const tail = new THREE.Mesh(
      tailGeo,
      createLowPolyMaterial({ vertexColors: true, side: THREE.DoubleSide })
    );
    tail.position.z = -0.14;
    this.tailPivot.position.z = -0.26;
    this.tailPivot.add(tail);
    this.group.add(this.tailPivot);
  }

  public update(dt: number, time: number, playerPos: THREE.Vector3): void {
    this.angle += this.speed * dt;
    const wobbleR = this.radius + Math.sin(time * 0.7 + this.phase) * 0.9;
    let tx = Math.cos(this.angle) * wobbleR;
    let tz = Math.sin(this.angle) * wobbleR;

    const dx = tx - playerPos.x;
    const dz = tz - playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.2 && dist > 0.01) {
      tx += (dx / dist) * (2.2 - dist) * 0.65;
      tz += (dz / dist) * (2.2 - dist) * 0.65;
    }

    const prevX = this.group.position.x;
    const prevZ = this.group.position.z;
    this.group.position.x = THREE.MathUtils.lerp(prevX, tx, Math.min(1, 2.5 * dt));
    this.group.position.z = THREE.MathUtils.lerp(prevZ, tz, Math.min(1, 2.5 * dt));
    this.group.position.y = this.depth + Math.sin(time * 2.4 + this.phase) * 0.06;

    const moveX = this.group.position.x - prevX;
    const moveZ = this.group.position.z - prevZ;
    if (Math.hypot(moveX, moveZ) > 0.0005) {
      this.group.rotation.y = Math.atan2(moveX, moveZ);
    }

    this.tailPivot.rotation.y = Math.sin(time * 12 + this.phase) * 0.4;
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}
