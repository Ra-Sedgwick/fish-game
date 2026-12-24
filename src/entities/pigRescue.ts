import * as THREE from 'three';
import { PALETTE } from '../palette';
import { buildSwimmingDaleRig, type SwimmingDaleRig } from '../assets/daleModel';
import {
  buildGrapplingClawRig,
  buildPigChopperRig,
  type GrapplingClawRig,
  type PigChopperRig,
} from '../assets/pigChopperModel';
import { disposeObject3D } from '../utils/dispose';

type RescuePhase =
  | 'idle'
  | 'delay'
  | 'resurface'
  | 'approach'
  | 'drop_claw'
  | 'hoist'
  | 'fly_off';

export interface PigRescueCallbacks {
  onRipple: (x: number, z: number, strong: boolean) => void;
  onSplash: (x: number, z: number, color: number, count: number) => void;
  onResurface: () => void;
  onChopperPulse: (proximity: number) => void;
  onClawGrab: () => void;
  onHoistStart: () => void;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function easeInQuad(t: number): number {
  return t * t;
}

/**
 * Experimental post-sink fisherman rescue sequence:
 * Dale resurfaces and treads water frantically, a pig-piloted tactical utility
 * helicopter swoops in overhead, drops a 3-prong grappling claw to snag him,
 * hoists him dangling from the pond, and flies him off-screen.
 */
export class PigHelicopterRescue {
  public readonly group = new THREE.Group();

  private readonly daleRig: SwimmingDaleRig;
  private readonly chopperRig: PigChopperRig;
  private readonly clawRig: GrapplingClawRig;
  private readonly cableMesh: THREE.Mesh;

  private phase: RescuePhase = 'idle';
  private phaseTimer = 0;

  // Spatial trajectory points
  private readonly rescueOrigin = new THREE.Vector3();
  private readonly approachStart = new THREE.Vector3();
  private readonly hoverPos = new THREE.Vector3();
  private readonly exitPos = new THREE.Vector3();
  private flightYaw = 1.32;

  // Periodic VFX/SFX accumulators
  private splashAcc = 0;
  private washAcc = 0;
  private rotorPulseAcc = 0;
  private dripAcc = 0;
  private clawOpenAmount = 0.68;

  // Scratch vectors (zero per-frame allocations)
  private readonly tmpWinchWorld = new THREE.Vector3();
  private readonly tmpClawPos = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  constructor(private readonly waterLevel: number) {
    this.daleRig = buildSwimmingDaleRig();
    this.chopperRig = buildPigChopperRig();
    this.clawRig = buildGrapplingClawRig();

    // Scale chopper slightly larger than boat so the pig pilot & claw silhouette read clearly
    this.chopperRig.root.scale.setScalar(1.08);

    const cableGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 5);
    const cableMat = new THREE.MeshStandardMaterial({
      color: PALETTE.chopperDarkMetal,
      roughness: 0.45,
      metalness: 0.45,
      flatShading: true,
    });
    this.cableMesh = new THREE.Mesh(cableGeo, cableMat);

    this.group.add(
      this.daleRig.root,
      this.chopperRig.root,
      this.clawRig.root,
      this.cableMesh
    );
    this.hideAll();
  }

  public get isActive(): boolean {
    return this.phase !== 'idle';
  }

  public trigger(x: number, z: number, cameraPos?: THREE.Vector3): void {
    this.rescueOrigin.set(x, this.waterLevel, z);

    // Orient flight left-to-right across the viewer's screen angled slightly toward
    // the camera so the deadpan pig pilot behind the windshield and the open winch
    // bay are always showcased clearly regardless of camera orbit angle.
    let dirX = 0.92;
    let dirZ = 0.39;
    if (cameraPos) {
      const toCamX = cameraPos.x - x;
      const toCamZ = cameraPos.z - z;
      const toCamLen = Math.hypot(toCamX, toCamZ);
      if (toCamLen > 0.01) {
        const cX = toCamX / toCamLen;
        const cZ = toCamZ / toCamLen;
        // Screen-right is (cZ, -cX); blend slightly toward camera for a 3/4 cockpit view
        const rawX = cZ * 0.9 + cX * 0.43;
        const rawZ = -cX * 0.9 + cZ * 0.43;
        const rawLen = Math.max(0.001, Math.hypot(rawX, rawZ));
        dirX = rawX / rawLen;
        dirZ = rawZ / rawLen;
      }
    }
    this.flightYaw = Math.atan2(dirX, dirZ);

    this.hoverPos.set(x, this.waterLevel + 4.85, z);
    this.approachStart.set(x - dirX * 26, this.waterLevel + 10.6, z - dirZ * 26);
    this.exitPos.set(x + dirX * 30, this.waterLevel + 12.2, z + dirZ * 30);

    this.phase = 'delay';
    this.phaseTimer = 0;
    this.splashAcc = 0;
    this.washAcc = 0;
    this.rotorPulseAcc = 0;
    this.dripAcc = 0;
    this.clawOpenAmount = 0.68;
    this.hideAll();
  }

  public cancel(): void {
    this.phase = 'idle';
    this.phaseTimer = 0;
    this.hideAll();
  }

  private hideAll(): void {
    this.daleRig.root.visible = false;
    this.chopperRig.root.visible = false;
    this.clawRig.root.visible = false;
    this.cableMesh.visible = false;
  }

  private setClawProngs(openRad: number): void {
    for (const prong of this.clawRig.prongs) {
      prong.rotation.x = openRad;
    }
  }

  private syncCable(winchPos: THREE.Vector3, clawPos: THREE.Vector3): void {
    this.tmpDir.subVectors(clawPos, winchPos);
    const len = this.tmpDir.length();
    if (len < 0.05) {
      this.cableMesh.visible = false;
      return;
    }
    this.cableMesh.visible = true;
    this.cableMesh.position.addVectors(winchPos, clawPos).multiplyScalar(0.5);
    this.cableMesh.scale.set(1, len, 1);
    this.tmpDir.divideScalar(len);
    this.cableMesh.quaternion.setFromUnitVectors(Y_AXIS, this.tmpDir);
  }

  private animateSwimmingDale(time: number, lookUpAmount: number): void {
    const r = this.daleRig;
    const kick = Math.sin(time * 16);
    const paddle = Math.sin(time * 13);

    r.bodyPivot.rotation.set(0.18, Math.sin(time * 3.8) * 0.25, Math.sin(time * 8.5) * 0.14);
    r.headPivot.rotation.set(-0.35 * lookUpAmount + Math.sin(time * 6) * 0.08, Math.sin(time * 4.5) * 0.35, 0);
    r.capPivot.rotation.z = Math.sin(time * 13) * 0.12;

    // Frantic dog-paddle arms
    r.leftArmPivot.rotation.set(-1.35 + paddle * 0.72, 0.2, -0.55 - Math.abs(paddle) * 0.35);
    r.rightArmPivot.rotation.set(-1.35 - paddle * 0.72, -0.2, 0.55 + Math.abs(paddle) * 0.35);

    // Kicking legs under water
    r.leftLegPivot.rotation.set(kick * 0.65, 0, -0.1);
    r.rightLegPivot.rotation.set(-kick * 0.65, 0, 0.1);
  }

  private animateDanglingDale(time: number, trailPitch: number, swingAmp: number): void {
    const r = this.daleRig;
    const flail = Math.sin(time * 19);
    const kick = Math.sin(time * 22);

    r.bodyPivot.rotation.set(
      trailPitch + Math.sin(time * 5.2) * 0.12 * swingAmp,
      Math.sin(time * 3.2) * 0.25,
      Math.cos(time * 4.4) * 0.18 * swingAmp
    );
    r.headPivot.rotation.set(0.28 + Math.sin(time * 9) * 0.1, Math.sin(time * 5.5) * 0.28, 0);
    r.capPivot.rotation.x = -0.14 + Math.sin(time * 14) * 0.1;

    // Arms flailing outward, legs pedaling helplessly mid-air
    r.leftArmPivot.rotation.set(-0.4 + flail * 0.55, 0.25, -1.25 - Math.abs(flail) * 0.35);
    r.rightArmPivot.rotation.set(-0.4 - flail * 0.55, -0.25, 1.25 + Math.abs(flail) * 0.35);
    r.leftLegPivot.rotation.set(0.25 + kick * 0.68, 0, -0.14);
    r.rightLegPivot.rotation.set(0.25 - kick * 0.68, 0, 0.14);
  }

  public update(dt: number, time: number, cb: PigRescueCallbacks): void {
    if (this.phase === 'idle') return;
    this.phaseTimer += dt;

    // Spin helicopter rotors & give deadpan pig pilot a subtle cool nod whenever airborne
    if (this.chopperRig.root.visible) {
      this.chopperRig.mainRotorPivot.rotation.y += dt * 36;
      this.chopperRig.tailRotorPivot.rotation.x += dt * 44;
      this.chopperRig.pigHeadPivot.rotation.y = Math.sin(time * 1.8) * 0.14;
      this.chopperRig.pigHeadPivot.rotation.x = 0.06 + Math.sin(time * 3.2) * 0.04;

      // Rhythmic rotor thump audio scaled by proximity to pond center
      this.rotorPulseAcc += dt;
      if (this.rotorPulseAcc >= 0.105) {
        this.rotorPulseAcc -= 0.105;
        const dist = Math.hypot(this.chopperRig.root.position.x, this.chopperRig.root.position.z);
        const proximity = THREE.MathUtils.clamp(1 - dist / 28, 0.08, 1);
        cb.onChopperPulse(proximity);
      }

      // Rotor-wash water ripples when hovering low over the pond
      const hoverDist = Math.hypot(
        this.chopperRig.root.position.x - this.rescueOrigin.x,
        this.chopperRig.root.position.z - this.rescueOrigin.z
      );
      if (hoverDist < 7.5) {
        this.washAcc += dt;
        if (this.washAcc >= 0.24) {
          this.washAcc = 0;
          cb.onRipple(
            this.chopperRig.root.position.x + (Math.random() - 0.5) * 0.8,
            this.chopperRig.root.position.z + (Math.random() - 0.5) * 0.8,
            true
          );
        }
      }
    }

    if (this.phase === 'delay') {
      if (this.phaseTimer >= 0.55) {
        this.phase = 'resurface';
        this.phaseTimer = 0;
        this.daleRig.root.visible = true;
        this.daleRig.root.position.set(
          this.rescueOrigin.x,
          this.waterLevel - 0.85,
          this.rescueOrigin.z
        );
        this.daleRig.root.rotation.y = this.flightYaw - Math.PI * 0.35;
        cb.onRipple(this.rescueOrigin.x, this.rescueOrigin.z, true);
        cb.onSplash(this.rescueOrigin.x, this.rescueOrigin.z, PALETTE.foam, 12);
        cb.onResurface();
      }
      return;
    }

    if (this.phase === 'resurface') {
      const dur = 0.72;
      const t = Math.min(1, this.phaseTimer / dur);
      const pop = easeOutCubic(t);
      const bob = Math.sin(time * 9.5) * 0.07;

      this.daleRig.root.position.set(
        this.rescueOrigin.x,
        THREE.MathUtils.lerp(this.waterLevel - 0.85, this.waterLevel - 0.06, pop) + bob,
        this.rescueOrigin.z
      );
      this.animateSwimmingDale(time, 0.3);

      this.splashAcc += dt;
      if (this.splashAcc >= 0.24) {
        this.splashAcc = 0;
        cb.onSplash(this.rescueOrigin.x, this.rescueOrigin.z, PALETTE.foam, 5);
        cb.onRipple(this.rescueOrigin.x, this.rescueOrigin.z, false);
      }

      if (this.phaseTimer >= dur) {
        this.phase = 'approach';
        this.phaseTimer = 0;
        this.chopperRig.root.visible = true;
        this.chopperRig.root.position.copy(this.approachStart);
        this.chopperRig.root.rotation.y = this.flightYaw;
      }
      return;
    }

    if (this.phase === 'approach') {
      const dur = 1.45;
      const t = Math.min(1, this.phaseTimer / dur);
      const moveEase = easeOutCubic(t);

      this.chopperRig.root.position.lerpVectors(this.approachStart, this.hoverPos, moveEase);
      this.chopperRig.root.position.y += Math.sin(t * Math.PI) * 0.65;
      this.chopperRig.root.rotation.y = this.flightYaw;

      // Pitch nose-down while inbound, then flare nose-up sharply to brake into hover
      const pitch =
        t < 0.65
          ? THREE.MathUtils.lerp(0.26, 0.14, t / 0.65)
          : THREE.MathUtils.lerp(0.14, -0.18, Math.sin(((t - 0.65) / 0.35) * Math.PI));
      const bank = Math.sin(t * Math.PI) * -0.16;
      this.chopperRig.bodyPivot.rotation.set(pitch, 0, bank);

      // Dale keeps treading water and starts craning his head up toward the chopper
      this.daleRig.root.position.set(
        this.rescueOrigin.x + Math.sin(time * 3.1) * 0.1,
        this.waterLevel - 0.06 + Math.sin(time * 10) * 0.075,
        this.rescueOrigin.z + Math.cos(time * 2.8) * 0.1
      );
      this.animateSwimmingDale(time, Math.min(1, t * 1.4));

      this.splashAcc += dt;
      if (this.splashAcc >= 0.22) {
        this.splashAcc = 0;
        cb.onSplash(this.daleRig.root.position.x, this.daleRig.root.position.z, PALETTE.foam, 4);
      }

      if (this.phaseTimer >= dur) {
        this.phase = 'drop_claw';
        this.phaseTimer = 0;
        this.clawRig.root.visible = true;
        this.clawOpenAmount = 0.68;
        this.setClawProngs(this.clawOpenAmount);
      }
      return;
    }

    if (this.phase === 'drop_claw') {
      const dur = 0.85;
      const t = Math.min(1, this.phaseTimer / dur);
      const dropEase = easeInOutQuad(t);

      // Gentle hovering wobble
      this.chopperRig.root.position.set(
        this.hoverPos.x + Math.sin(time * 2.1) * 0.12,
        this.hoverPos.y + Math.sin(time * 3.4) * 0.11,
        this.hoverPos.z + Math.cos(time * 1.9) * 0.1
      );
      this.chopperRig.bodyPivot.rotation.set(
        Math.sin(time * 2.5) * 0.04,
        0,
        Math.cos(time * 2.1) * 0.05
      );
      this.chopperRig.winchDrumPivot.rotation.z += dt * 16;

      this.daleRig.root.position.set(
        this.rescueOrigin.x,
        this.waterLevel - 0.06 + Math.sin(time * 10.5) * 0.06,
        this.rescueOrigin.z
      );
      this.animateSwimmingDale(time, 1.0);

      this.chopperRig.root.updateMatrixWorld(true);
      this.chopperRig.winchAnchor.getWorldPosition(this.tmpWinchWorld);

      // Lower open 3-prong claw straight onto Dale's shoulders/collar
      const grabY = this.daleRig.root.position.y + 0.62;
      this.tmpClawPos.set(
        THREE.MathUtils.lerp(this.tmpWinchWorld.x, this.daleRig.root.position.x, dropEase),
        THREE.MathUtils.lerp(this.tmpWinchWorld.y - 0.35, grabY, dropEase),
        THREE.MathUtils.lerp(this.tmpWinchWorld.z, this.daleRig.root.position.z, dropEase)
      );
      this.clawRig.root.position.copy(this.tmpClawPos);
      this.clawRig.root.rotation.y = this.flightYaw + (1 - dropEase) * 1.6;
      this.setClawProngs(0.68);
      this.syncCable(this.tmpWinchWorld, this.tmpClawPos);

      if (this.phaseTimer >= dur) {
        // CLACK! Snap 3 prongs shut around Dale!
        this.phase = 'hoist';
        this.phaseTimer = 0;
        this.clawOpenAmount = -0.14;
        this.setClawProngs(this.clawOpenAmount);
        cb.onClawGrab();
        cb.onHoistStart();
        cb.onRipple(this.daleRig.root.position.x, this.daleRig.root.position.z, true);
        cb.onSplash(this.daleRig.root.position.x, this.daleRig.root.position.z, PALETTE.foam, 12);
      }
      return;
    }

    if (this.phase === 'hoist') {
      const dur = 0.95;
      const t = Math.min(1, this.phaseTimer / dur);
      const liftEase = easeInOutQuad(t);

      this.chopperRig.root.position.set(
        this.hoverPos.x + Math.sin(time * 2.3) * 0.1,
        this.hoverPos.y + Math.sin(time * 3.4) * 0.1 + liftEase * 0.45,
        this.hoverPos.z + Math.cos(time * 2.0) * 0.08
      );
      this.chopperRig.bodyPivot.rotation.set(
        Math.sin(time * 2.7) * 0.04,
        0,
        Math.cos(time * 2.3) * 0.05
      );
      this.chopperRig.winchDrumPivot.rotation.z -= dt * 18;

      this.chopperRig.root.updateMatrixWorld(true);
      this.chopperRig.winchAnchor.getWorldPosition(this.tmpWinchWorld);

      // Reel cable upward from ~4.5 units down to ~1.95 units below winch
      const startCableLen = Math.max(2.2, this.tmpWinchWorld.y - (this.waterLevel + 0.55));
      const cableLen = THREE.MathUtils.lerp(startCableLen, 1.85, liftEase);
      const swingX = Math.sin(time * 5.8) * 0.18;
      const swingZ = Math.cos(time * 4.9) * 0.14;

      this.tmpClawPos.set(
        this.tmpWinchWorld.x + swingX,
        this.tmpWinchWorld.y - cableLen,
        this.tmpWinchWorld.z + swingZ
      );
      this.clawRig.root.position.copy(this.tmpClawPos);
      this.clawRig.root.rotation.set(swingZ * 0.4, this.flightYaw, -swingX * 0.4);
      this.setClawProngs(-0.14);
      this.syncCable(this.tmpWinchWorld, this.tmpClawPos);

      // Dale hangs directly from the claw's closed prongs
      this.daleRig.root.position.set(
        this.tmpClawPos.x,
        this.tmpClawPos.y - 0.58,
        this.tmpClawPos.z
      );
      this.daleRig.root.rotation.y = this.flightYaw + Math.sin(time * 3.6) * 0.35;
      this.animateDanglingDale(time, 0.12, 1.0);

      // Water drips splashing down into the pond while being hoisted out
      this.dripAcc += dt;
      if (this.dripAcc >= 0.22 && t < 0.78) {
        this.dripAcc = 0;
        cb.onSplash(this.daleRig.root.position.x, this.daleRig.root.position.z, PALETTE.foam, 3);
      }

      if (this.phaseTimer >= dur) {
        this.phase = 'fly_off';
        this.phaseTimer = 0;
      }
      return;
    }

    if (this.phase === 'fly_off') {
      const dur = 2.15;
      const t = Math.min(1, this.phaseTimer / dur);
      const accel = easeInQuad(t);

      const startY = this.hoverPos.y + 0.45;
      this.chopperRig.root.position.set(
        THREE.MathUtils.lerp(this.hoverPos.x, this.exitPos.x, accel),
        THREE.MathUtils.lerp(startY, this.exitPos.y, accel),
        THREE.MathUtils.lerp(this.hoverPos.z, this.exitPos.z, accel)
      );
      this.chopperRig.root.rotation.y = this.flightYaw;

      // Pitch nose forward to accelerate away cleanly off-screen
      const pitch = THREE.MathUtils.lerp(0.04, 0.28, Math.min(1, t * 2.2));
      const bank = Math.sin(t * Math.PI) * 0.14;
      this.chopperRig.bodyPivot.rotation.set(pitch, 0, bank);

      this.chopperRig.root.updateMatrixWorld(true);
      this.chopperRig.winchAnchor.getWorldPosition(this.tmpWinchWorld);

      // Trailing pendulum lag behind the accelerating helicopter
      const fwdX = Math.sin(this.flightYaw);
      const fwdZ = Math.cos(this.flightYaw);
      const trail = 0.25 + Math.min(1, t * 1.9) * 0.85;
      const cableLen = 1.85;
      const dropY = Math.sqrt(Math.max(0.5, cableLen * cableLen - trail * trail));
      const sway = Math.sin(time * 6.5) * 0.14;

      this.tmpClawPos.set(
        this.tmpWinchWorld.x - fwdX * trail + -fwdZ * sway,
        this.tmpWinchWorld.y - dropY,
        this.tmpWinchWorld.z - fwdZ * trail + fwdX * sway
      );
      this.clawRig.root.position.copy(this.tmpClawPos);
      this.clawRig.root.rotation.set(-trail * 0.48, this.flightYaw, sway * 0.5);
      this.syncCable(this.tmpWinchWorld, this.tmpClawPos);

      this.daleRig.root.position.set(
        this.tmpClawPos.x - fwdX * 0.16,
        this.tmpClawPos.y - 0.56,
        this.tmpClawPos.z - fwdZ * 0.16
      );
      this.daleRig.root.rotation.y = this.flightYaw;
      this.animateDanglingDale(time, -trail * 0.42, 0.85);

      if (this.phaseTimer >= dur) {
        this.cancel();
      }
    }
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}
