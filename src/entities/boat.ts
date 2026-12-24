import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import {
  buildCoolerGroup,
  buildSeatedDaleRig,
  createTruckerCapGroup,
  type SeatedDaleRig,
} from '../assets/daleModel';
import { disposeObject3D } from '../utils/dispose';
import type { Waypoint2D } from '../data/levelCatalog';
import type {
  Enemy,
  EnemyDamageResult,
  EnemyJumpResponse,
  EnemyUpdateContext,
  PondObstacle,
} from './enemy';

export type BoatState = 'patrolling' | 'sinking' | 'respawning';

type AttackPhase = 'idle' | 'windup' | 'strike' | 'recovery' | 'cooldown';

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  vel: THREE.Vector3;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const LINE_SEGMENTS = 6;

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Territorial Fisherman Boat enemy implementing the generic Enemy interface.
 * Uses shared daleModel.ts assets, level-provided waypoints, smooth look-ahead
 * obstacle avoidance, stern outboard motor, and 4-phase lure slam casting.
 */
export class FishermanBoat implements Enemy {
  public readonly id: string;
  public readonly displayName = "Fisherman's Boat";
  public readonly group = new THREE.Group();
  public state: BoatState = 'patrolling';
  public readonly maxHp = 3;
  public hp = 3;
  public readonly collisionRadius = 1.55;
  public readonly wormReward = 3;
  public readonly pelletReward = 3;

  private readonly navRadius = 1.18;

  private readonly hullGroup = new THREE.Group();
  private readonly daleRig: SeatedDaleRig;
  private readonly outboardPivot = new THREE.Group();
  private readonly motorHeadGroup = new THREE.Group();
  private readonly propellerPivot = new THREE.Group();
  private readonly propWakeMesh: THREE.Mesh;

  private readonly bobberMesh: THREE.Mesh;
  private readonly lineSegments: THREE.Mesh[] = [];
  private readonly foamRing: THREE.Mesh;
  private readonly capFloatGroup: THREE.Group;
  private readonly telegraphGroup = new THREE.Group();
  private readonly telegraphRing: THREE.Mesh;
  private readonly telegraphFill: THREE.Mesh;
  private readonly telegraphRingMat: THREE.MeshBasicMaterial;
  private readonly telegraphFillMat: THREE.MeshBasicMaterial;
  private readonly smokePuffs: SmokePuff[] = [];

  private readonly flashMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly patrolWaypoints: readonly Waypoint2D[];
  private readonly startWaypointIndex: number;
  private waypointIndex = 0;

  // Smooth motor steering state
  private heading = 0;
  private angularVel = 0;
  private speed = 1.3;
  private hitCooldown = 0;
  private hitFlashTimer = 0;
  private recoilVel = new THREE.Vector3();
  private rockImpulse = 0;
  private pitchImpulse = 0;
  private hitJolt = 0;
  private sinkProgress = 0;
  private respawnTimer = 0;
  private rippleTimer = 0;
  private smokeTimer = 0;
  private finisherStunTimer = 0;

  // Territorial close-range lure slam state
  private attackPhase: AttackPhase = 'idle';
  private attackTimer = 0;
  private readonly attackTriggerRange = 4.7;
  private readonly strikeRadius = 1.45;
  private readonly windupDuration = 0.72;
  private readonly strikeDuration = 0.28;
  private readonly recoveryDuration = 0.44;
  private readonly cooldownDuration = 1.05;
  private readonly strikeTarget = new THREE.Vector3();
  private strikeDelivered = false;
  private strikeAimYaw = 0;

  // Smoothed animation states
  private curTorsoYaw = 0;
  private curHeadYaw = 0;
  private curHeadPitch = 0;
  private readonly bobberLocal = new THREE.Vector3(1.18, 0.04, 2.35);
  private readonly bobberPhaseStart = new THREE.Vector3();
  private readonly bobberApexLocal = new THREE.Vector3();

  // Reusable scratch vectors
  private readonly tmpRodTip = new THREE.Vector3();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  constructor(
    id: string,
    private readonly waterLevel: number,
    waypoints: readonly Waypoint2D[],
    startWaypointIndex = 0
  ) {
    this.id = id;
    this.patrolWaypoints =
      waypoints.length >= 2
        ? waypoints
        : [
            { x: 0.4, z: -5.4 },
            { x: 1.7, z: 5.7 },
          ];
    this.startWaypointIndex = startWaypointIndex % this.patrolWaypoints.length;

    const makeFlashMat = (
      options: THREE.MeshStandardMaterialParameters = {}
    ): THREE.MeshStandardMaterial => {
      const mat = createLowPolyMaterial(options);
      this.flashMaterials.push(mat);
      return mat;
    };

    this.buildHull(makeFlashMat);
    this.daleRig = buildSeatedDaleRig(makeFlashMat);
    this.daleRig.root.position.set(0, 0.7, -0.05);
    this.hullGroup.add(this.daleRig.root);

    this.bobberMesh = this.buildBobber();
    this.buildFishingLineSegments();
    this.buildSmokePuffs();

    const foamGeo = new THREE.RingGeometry(1.25, 1.58, 10);
    foamGeo.rotateX(-Math.PI / 2);
    foamGeo.scale(0.76, 1, 1.25);
    this.foamRing = new THREE.Mesh(
      foamGeo,
      new THREE.MeshBasicMaterial({
        color: PALETTE.foam,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    this.foamRing.position.y = 0.03;

    const wakeGeo = new THREE.CircleGeometry(0.36, 7);
    wakeGeo.rotateX(-Math.PI / 2);
    wakeGeo.scale(0.85, 1, 1.6);
    this.propWakeMesh = new THREE.Mesh(
      wakeGeo,
      new THREE.MeshBasicMaterial({
        color: PALETTE.foam,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    this.propWakeMesh.position.y = 0.035;

    this.capFloatGroup = createTruckerCapGroup(makeFlashMat);
    this.capFloatGroup.visible = false;

    const ringGeo = new THREE.RingGeometry(this.strikeRadius - 0.14, this.strikeRadius, 16);
    ringGeo.rotateX(-Math.PI / 2);
    this.telegraphRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.dangerTelegraph,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.telegraphRing = new THREE.Mesh(ringGeo, this.telegraphRingMat);

    const fillGeo = new THREE.CircleGeometry(this.strikeRadius - 0.12, 16);
    fillGeo.rotateX(-Math.PI / 2);
    this.telegraphFillMat = new THREE.MeshBasicMaterial({
      color: PALETTE.dangerCore,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.telegraphFill = new THREE.Mesh(fillGeo, this.telegraphFillMat);
    this.telegraphGroup.add(this.telegraphFill, this.telegraphRing);
    this.telegraphGroup.visible = false;

    this.group.add(this.hullGroup);
    this.group.add(this.foamRing);
    this.group.add(this.propWakeMesh);
    this.group.add(this.bobberMesh);
    for (const seg of this.lineSegments) {
      this.group.add(seg);
    }
    for (const puff of this.smokePuffs) {
      this.group.add(puff.mesh);
    }
    this.group.add(this.capFloatGroup);
    this.group.add(this.telegraphGroup);

    this.placeAtWaypoint(this.startWaypointIndex);
  }

  private buildHull(
    makeMat: (opts?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial
  ): void {
    const outerGeo = new THREE.CylinderGeometry(1.1, 0.72, 0.72, 8);
    const pos = outerGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const stretchedZ = z * 1.62;
      const pinch = Math.max(0.18, 1 - Math.pow(Math.abs(z) / 1.15, 2) * 0.65);
      const bowLift = Math.abs(z) > 0.7 && y > 0 ? 0.14 : 0;
      pos.setXYZ(i, x * 0.78 * pinch, y + bowLift, stretchedZ);
    }

    const hullMat = makeMat({ vertexColors: true, roughness: 0.78 });
    const outerHull = new THREE.Mesh(
      applyVertexGradient(outerGeo, PALETTE.boatWoodDark, PALETTE.boatWoodLight, 'y', 0.05),
      hullMat
    );
    outerHull.position.y = 0.22;
    outerHull.castShadow = true;
    outerHull.receiveShadow = true;
    this.hullGroup.add(outerHull);

    const deckGeo = new THREE.CylinderGeometry(0.86, 0.78, 0.12, 8);
    deckGeo.scale(0.68, 1, 1.38);
    const deck = new THREE.Mesh(
      applyVertexGradient(deckGeo, PALETTE.boatWoodDark, PALETTE.boatWoodMid, 'y', 0.03),
      hullMat
    );
    deck.position.y = 0.56;
    deck.receiveShadow = true;
    this.hullGroup.add(deck);

    const bench = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(1.18, 0.1, 0.42),
        PALETTE.boatWoodMid,
        PALETTE.boatWoodLight,
        'y',
        0.03
      ),
      hullMat
    );
    bench.position.set(0, 0.66, -0.05);
    bench.castShadow = true;
    this.hullGroup.add(bench);

    const cooler = buildCoolerGroup(makeMat);
    cooler.position.set(0, 0.78, 0.92);
    this.hullGroup.add(cooler);

    this.buildOutboardMotor(makeMat);
  }

  private buildOutboardMotor(
    makeMat: (opts?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial
  ): void {
    this.outboardPivot.position.set(0, 0.64, -1.7);
    this.hullGroup.add(this.outboardPivot);

    const metalMat = makeMat({
      color: PALETTE.motorMetal,
      roughness: 0.55,
      metalness: 0.25,
    });
    const cowlingMat = makeMat({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0.15,
    });
    const stripeMat = makeMat({ color: PALETTE.undershirtWhite, roughness: 0.5 });
    const accentMat = makeMat({ color: PALETTE.coolerRed, roughness: 0.55 });

    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.18), metalMat);
    clamp.position.set(0, -0.02, 0.04);
    clamp.castShadow = true;
    this.outboardPivot.add(clamp);

    this.outboardPivot.add(this.motorHeadGroup);

    const cowling = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.36, 0.32, 0.44),
        PALETTE.motorMetal,
        PALETTE.motorCowling,
        'y',
        0.04
      ),
      cowlingMat
    );
    cowling.position.set(0, 0.24, -0.1);
    cowling.castShadow = true;
    this.motorHeadGroup.add(cowling);

    const whiteStripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.45), stripeMat);
    whiteStripe.position.set(0, 0.25, -0.1);
    this.motorHeadGroup.add(whiteStripe);

    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(0.385, 0.032, 0.455), accentMat);
    redStripe.position.set(0, 0.21, -0.1);
    this.motorHeadGroup.add(redStripe);

    const capDome = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.06, 6), metalMat);
    capDome.position.set(0, 0.42, -0.1);
    capDome.castShadow = true;
    this.motorHeadGroup.add(capDome);

    const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.52, 5), metalMat);
    tiller.rotation.x = Math.PI / 2 - 0.18;
    tiller.rotation.z = -0.18;
    tiller.position.set(-0.1, 0.19, 0.25);
    tiller.castShadow = true;
    this.motorHeadGroup.add(tiller);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.032, 0.18, 5), accentMat);
    grip.rotation.x = Math.PI / 2 - 0.18;
    grip.rotation.z = -0.18;
    grip.position.set(-0.14, 0.23, 0.46);
    this.motorHeadGroup.add(grip);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.14), metalMat);
    shaft.position.set(0, -0.2, -0.12);
    shaft.castShadow = true;
    this.outboardPivot.add(shaft);

    const cavPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.24), metalMat);
    cavPlate.position.set(0, -0.34, -0.14);
    this.outboardPivot.add(cavPlate);

    const torpedo = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.038, 0.24, 6), metalMat);
    torpedo.rotation.x = Math.PI / 2;
    torpedo.position.set(0, -0.47, -0.12);
    this.outboardPivot.add(torpedo);

    const skeg = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.14), metalMat);
    skeg.position.set(0, -0.56, -0.12);
    this.outboardPivot.add(skeg);

    this.propellerPivot.position.set(0, -0.47, -0.25);
    this.outboardPivot.add(this.propellerPivot);

    const propMat = makeMat({
      color: PALETTE.rockLight,
      roughness: 0.4,
      metalness: 0.35,
    });
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.08, 6), propMat);
    hub.rotation.x = Math.PI / 2;
    this.propellerPivot.add(hub);

    for (let i = 0; i < 3; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (i / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.17, 0.018), propMat);
      blade.position.y = 0.1;
      blade.rotation.y = 0.45;
      bladeWrap.add(blade);
      this.propellerPivot.add(bladeWrap);
    }
  }

  private buildBobber(): THREE.Mesh {
    const bobberGeo = applyVertexGradient(
      new THREE.OctahedronGeometry(0.13, 0),
      PALETTE.foam,
      PALETTE.bobberRed,
      'y',
      0.02
    );
    return new THREE.Mesh(
      bobberGeo,
      createLowPolyMaterial({ vertexColors: true, roughness: 0.35 })
    );
  }

  private buildFishingLineSegments(): void {
    const lineGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 4);
    const lineMat = new THREE.MeshBasicMaterial({
      color: PALETTE.foam,
      transparent: true,
      opacity: 0.7,
    });
    for (let i = 0; i < LINE_SEGMENTS; i++) {
      this.lineSegments.push(new THREE.Mesh(lineGeo, lineMat));
    }
  }

  private buildSmokePuffs(): void {
    const puffGeo = new THREE.OctahedronGeometry(0.068, 0);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: PALETTE.smokePuff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      this.smokePuffs.push({
        mesh,
        mat,
        age: 99,
        maxAge: 1.6,
        vel: new THREE.Vector3(),
      });
    }
  }

  private setLineVisible(visible: boolean): void {
    for (const seg of this.lineSegments) {
      seg.visible = visible;
    }
  }

  private placeAtWaypoint(index: number): void {
    const len = this.patrolWaypoints.length;
    const wp = this.patrolWaypoints[index % len];
    const next = this.patrolWaypoints[(index + 1) % len];
    this.waypointIndex = (index + 1) % len;
    this.group.position.set(wp.x, this.waterLevel, wp.z);
    this.heading = Math.atan2(next.x - wp.x, next.z - wp.z);
    this.angularVel = 0;
    this.speed = 1.3;
    this.hullGroup.rotation.set(0, this.heading, 0);
    this.foamRing.rotation.y = this.heading;
    this.bobberLocal.set(1.18, 0.04, 2.35).applyAxisAngle(Y_AXIS, this.heading);
    this.bobberMesh.position.copy(this.bobberLocal);
  }

  public get isTargetable(): boolean {
    return this.state === 'patrolling' && this.hp > 0;
  }

  public get isFinishable(): boolean {
    return this.isTargetable && this.hp <= Math.max(1, Math.floor(this.maxHp * 0.35));
  }

  public getWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.group.position);
  }

  public isInAttackZone(playerPos: THREE.Vector3): boolean {
    if (!this.isTargetable) return false;
    const distToBoat = Math.hypot(
      playerPos.x - this.group.position.x,
      playerPos.z - this.group.position.z
    );
    if (distToBoat <= this.attackTriggerRange) return true;
    if (this.attackPhase === 'windup' || this.attackPhase === 'strike') {
      const distToTelegraph = Math.hypot(
        playerPos.x - this.strikeTarget.x,
        playerPos.z - this.strikeTarget.z
      );
      if (distToTelegraph <= this.strikeRadius + 0.75) return true;
    }
    return false;
  }

  public onPlayerJumpInZone(playerPos: THREE.Vector3): EnemyJumpResponse {
    if (!this.isInAttackZone(playerPos)) {
      return { inZone: false, interrupted: false, wobbled: false };
    }

    // Heavy wave wobble & fisherman balance jolt
    this.rockImpulse = Math.max(this.rockImpulse, 0.88);
    this.pitchImpulse = 0.24;
    this.hitJolt = Math.max(this.hitJolt, 1.15);

    const pushX = this.group.position.x - playerPos.x;
    const pushZ = this.group.position.z - playerPos.z;
    const pushLen = Math.max(0.01, Math.hypot(pushX, pushZ));
    this.recoilVel.x += (pushX / pushLen) * 2.1;
    this.recoilVel.z += (pushZ / pushLen) * 2.1;

    let interrupted = false;
    if (
      this.attackPhase === 'windup' ||
      (this.attackPhase === 'strike' && !this.strikeDelivered)
    ) {
      interrupted = true;
      this.attackPhase = 'cooldown';
      this.attackTimer = 1.6;
      this.strikeDelivered = false;
      this.telegraphGroup.visible = false;
    } else if (this.attackPhase === 'idle') {
      // Briefly throw off Dale's footing so he can't immediately start a cast mid-wobble
      this.attackPhase = 'cooldown';
      this.attackTimer = 0.75;
    }

    return { inZone: true, interrupted, wobbled: true };
  }

  public prepareForFinisher(): void {
    if (!this.isTargetable) return;
    this.finisherStunTimer = 1.1;
    this.attackPhase = 'idle';
    this.attackTimer = 0;
    this.strikeDelivered = false;
    this.telegraphGroup.visible = false;
    this.rockImpulse = Math.max(this.rockImpulse, 0.55);
    this.hitJolt = Math.max(this.hitJolt, 1.0);
  }

  public triggerFinisherSink(): EnemyDamageResult {
    const impactX = this.group.position.x;
    const impactZ = this.group.position.z;
    if (!this.isTargetable) {
      return { hit: false, sunk: false, impactX, impactZ };
    }
    this.hp = 0;
    this.finisherStunTimer = 0;
    this.hitFlashTimer = 0.28;
    this.rockImpulse = 1.15;
    this.pitchImpulse = -0.35;
    this.hitJolt = 1.4;
    this.beginSinking();
    return { hit: true, sunk: true, impactX, impactZ };
  }

  public suppressDeathProp(): void {
    this.capFloatGroup.visible = false;
  }

  private beginSinking(): void {
    this.state = 'sinking';
    this.attackPhase = 'idle';
    this.telegraphGroup.visible = false;
    this.sinkProgress = 0;
    this.bobberMesh.visible = false;
    this.setLineVisible(false);
    for (const puff of this.smokePuffs) {
      puff.mesh.visible = false;
    }
    this.capFloatGroup.visible = true;
    this.capFloatGroup.position.set(0.15, 0.12, 0.1);
    this.capFloatGroup.rotation.set(0.08, this.heading, 0.1);
  }

  public resetForNewRun(): void {
    this.hp = this.maxHp;
    this.state = 'patrolling';
    this.attackPhase = 'idle';
    this.attackTimer = 0;
    this.strikeDelivered = false;
    this.hitCooldown = 0;
    this.hitFlashTimer = 0;
    this.finisherStunTimer = 0;
    this.rockImpulse = 0;
    this.pitchImpulse = 0;
    this.hitJolt = 0;
    this.curTorsoYaw = 0;
    this.curHeadYaw = 0;
    this.curHeadPitch = 0;
    this.recoilVel.set(0, 0, 0);
    this.placeAtWaypoint(this.startWaypointIndex);
    this.hullGroup.visible = true;
    this.hullGroup.position.y = 0;
    this.hullGroup.rotation.set(0, this.heading, 0);
    this.bobberMesh.visible = true;
    this.setLineVisible(true);
    this.capFloatGroup.visible = false;
    this.capFloatGroup.scale.setScalar(1);
    this.telegraphGroup.visible = false;
    this.foamRing.visible = true;
    (this.foamRing.material as THREE.MeshBasicMaterial).opacity = 0.62;
    this.propWakeMesh.visible = true;
    for (const puff of this.smokePuffs) {
      puff.age = 99;
      puff.mesh.visible = false;
    }
  }

  public tryDamage(
    attackerPos: THREE.Vector3,
    attackHeading: number,
    reachRadius: number,
    damage = 1
  ): EnemyDamageResult {
    const noHit: EnemyDamageResult = { hit: false, sunk: false, impactX: 0, impactZ: 0 };
    if (!this.isTargetable || this.hitCooldown > 0) return noHit;

    const snoutX = attackerPos.x + Math.sin(attackHeading) * 0.85;
    const snoutZ = attackerPos.z + Math.cos(attackHeading) * 0.85;
    const dist = Math.hypot(snoutX - this.group.position.x, snoutZ - this.group.position.z);
    const hitDist = this.collisionRadius + reachRadius;

    if (dist > hitDist) return noHit;

    this.hp = Math.max(0, this.hp - damage);
    this.hitCooldown = 0.52;
    this.hitFlashTimer = 0.22;
    this.rockImpulse = damage > 1 ? 0.58 : 0.42;
    this.hitJolt = damage > 1 ? 1.25 : 1.0;

    const pushX = this.group.position.x - attackerPos.x;
    const pushZ = this.group.position.z - attackerPos.z;
    const pushLen = Math.max(0.01, Math.hypot(pushX, pushZ));
    const pushMag = damage > 1 ? 4.4 : 3.6;
    this.recoilVel.set((pushX / pushLen) * pushMag, 0, (pushZ / pushLen) * pushMag);

    const impactX = THREE.MathUtils.lerp(this.group.position.x, snoutX, 0.5);
    const impactZ = THREE.MathUtils.lerp(this.group.position.z, snoutZ, 0.5);

    if (this.hp <= 0) {
      this.beginSinking();
      return { hit: true, sunk: true, impactX, impactZ };
    }

    return { hit: true, sunk: false, impactX, impactZ };
  }

  private updateNavigation(
    dt: number,
    swimRadius: number,
    obstacles: readonly PondObstacle[]
  ): void {
    const posX = this.group.position.x;
    const posZ = this.group.position.z;

    let wp = this.patrolWaypoints[this.waypointIndex];
    if (Math.hypot(wp.x - posX, wp.z - posZ) < 1.85) {
      this.waypointIndex = (this.waypointIndex + 1) % this.patrolWaypoints.length;
      wp = this.patrolWaypoints[this.waypointIndex];
    }

    const goalX = wp.x - posX;
    const goalZ = wp.z - posZ;
    const goalLen = Math.max(0.001, Math.hypot(goalX, goalZ));
    let steerX = goalX / goalLen;
    let steerZ = goalZ / goalLen;

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);

    const aheadX = posX + fwdX * 2.2;
    const aheadZ = posZ + fwdZ * 2.2;
    const avoidMargin = 2.4;

    for (const obs of obstacles) {
      const clearDist = obs.radius + this.navRadius;
      const ox = posX - obs.x;
      const oz = posZ - obs.z;
      const dist = Math.hypot(ox, oz);
      const aheadDist = Math.hypot(aheadX - obs.x, aheadZ - obs.z);
      const closestDist = Math.min(dist, aheadDist);

      if (closestDist < clearDist + avoidMargin && dist > 0.001) {
        const nx = ox / dist;
        const nz = oz / dist;
        const urgency = THREE.MathUtils.clamp(
          1 - (closestDist - clearDist) / avoidMargin,
          0,
          1.35
        );
        const strength = urgency * urgency * 2.8;

        steerX += nx * strength;
        steerZ += nz * strength;

        const tx1 = -nz;
        const tz1 = nx;
        const prefX = fwdX * 0.7 + (goalX / goalLen) * 0.3;
        const prefZ = fwdZ * 0.7 + (goalZ / goalLen) * 0.3;
        const sideSign = tx1 * prefX + tz1 * prefZ >= 0 ? 1 : -1;
        steerX += tx1 * sideSign * strength * 1.2;
        steerZ += tz1 * sideSign * strength * 1.2;
      }
    }

    const maxR = swimRadius - 1.5;
    const r = Math.hypot(posX, posZ);
    const shoreMargin = 2.0;
    if (r > maxR - shoreMargin && r > 0.001) {
      const inwardX = -posX / r;
      const inwardZ = -posZ / r;
      const u = THREE.MathUtils.clamp((r - (maxR - shoreMargin)) / shoreMargin, 0, 1.3);
      const s = u * u * 2.5;
      steerX += inwardX * s;
      steerZ += inwardZ * s;
    }

    const steerLen = Math.hypot(steerX, steerZ);
    let angleDiff = 0;
    if (steerLen > 0.001) {
      const desiredHeading = Math.atan2(steerX, steerZ);
      angleDiff = normalizeAngle(desiredHeading - this.heading);
      const targetAngVel = THREE.MathUtils.clamp(angleDiff * 2.15, -1.35, 1.35);
      this.angularVel = THREE.MathUtils.lerp(
        this.angularVel,
        targetAngVel,
        1 - Math.exp(-5.2 * dt)
      );
      this.heading = normalizeAngle(this.heading + this.angularVel * dt);
    }

    const isCasting =
      this.attackPhase === 'windup' ||
      this.attackPhase === 'strike' ||
      this.attackPhase === 'recovery';

    const turnSlowdown = 1 - Math.min(0.4, Math.abs(angleDiff) * 0.3);
    const baseCruise = isCasting ? 0.62 : 1.56;
    const targetSpeed = baseCruise * turnSlowdown;
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, 1 - Math.exp(-3.6 * dt));

    this.group.position.x += Math.sin(this.heading) * this.speed * dt;
    this.group.position.z += Math.cos(this.heading) * this.speed * dt;
    this.group.position.addScaledVector(this.recoilVel, dt);
    this.recoilVel.multiplyScalar(Math.exp(-5.5 * dt));

    const newR = Math.hypot(this.group.position.x, this.group.position.z);
    if (newR > maxR && newR > 0.001) {
      const nx = this.group.position.x / newR;
      const nz = this.group.position.z / newR;
      this.group.position.x = nx * maxR;
      this.group.position.z = nz * maxR;
      const outDot = this.recoilVel.x * nx + this.recoilVel.z * nz;
      if (outDot > 0) {
        this.recoilVel.x -= nx * outDot;
        this.recoilVel.z -= nz * outDot;
      }
    }

    for (const obs of obstacles) {
      const ox = this.group.position.x - obs.x;
      const oz = this.group.position.z - obs.z;
      const d = Math.hypot(ox, oz);
      const minD = obs.radius + this.navRadius;
      if (d < minD && d > 0.001) {
        const nx = ox / d;
        const nz = oz / d;
        this.group.position.x = obs.x + nx * minD;
        this.group.position.z = obs.z + nz * minD;
        const inDot = this.recoilVel.x * nx + this.recoilVel.z * nz;
        if (inDot < 0) {
          this.recoilVel.x -= nx * inDot;
          this.recoilVel.z -= nz * inDot;
        }
      }
    }
  }

  private updateOutboardMotor(dt: number, time: number): void {
    const targetMotorYaw = THREE.MathUtils.clamp(-this.angularVel * 0.32, -0.45, 0.45);
    this.outboardPivot.rotation.y = THREE.MathUtils.lerp(
      this.outboardPivot.rotation.y,
      targetMotorYaw,
      1 - Math.exp(-8.0 * dt)
    );

    const vib = Math.sin(time * 46) * 0.008 * (0.4 + this.speed * 0.45);
    this.motorHeadGroup.rotation.z = vib;
    this.motorHeadGroup.position.y = Math.abs(vib) * 0.4;

    this.propellerPivot.rotation.z += dt * (8 + this.speed * 13);

    const sternDist = 2.08;
    this.propWakeMesh.visible = true;
    this.propWakeMesh.position.set(
      -Math.sin(this.heading) * sternDist,
      0.035,
      -Math.cos(this.heading) * sternDist
    );
    this.propWakeMesh.rotation.y = this.heading + this.outboardPivot.rotation.y * 0.5;
    const speedRatio = THREE.MathUtils.clamp(this.speed / 1.55, 0.3, 1.15);
    const churn = 1 + Math.sin(time * 16) * 0.1;
    this.propWakeMesh.scale.set(
      (0.75 + speedRatio * 0.35) * churn,
      1,
      (0.8 + speedRatio * 0.55) * churn
    );
    (this.propWakeMesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + speedRatio * 0.35;
  }

  private updateFishermanAndCast(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    playerTargetable: boolean
  ): void {
    const idleSway = Math.sin(time * 1.9) * 0.025;
    let targetTorsoYaw = 0;
    let torsoPitch = idleSway;
    let torsoRoll = -this.angularVel * 0.06;

    let rodArmPitch = -0.18 + Math.sin(time * 2.1) * 0.03;
    let rodArmYaw = -0.14;
    let rodArmRoll = -0.06;
    let rodForearmPitch = -0.16;
    let rodWristPitch = 0.84 + Math.sin(time * 2.4) * 0.035;
    let rodWristRoll = -0.24;
    let rodBend = 0.06 + Math.sin(time * 2.4) * 0.015;

    let freeArmPitch = 0.22 + idleSway;
    let freeArmYaw = 0.16;
    let freeArmRoll = 0.08;
    let freeForearmPitch = -0.32;

    const distToPlayer = Math.hypot(
      playerPos.x - this.group.position.x,
      playerPos.z - this.group.position.z
    );
    let desiredHeadYaw = 0;
    let desiredHeadPitch = 0.06;
    if (playerTargetable && distToPlayer < 7.4) {
      const worldAngle = Math.atan2(
        playerPos.x - this.group.position.x,
        playerPos.z - this.group.position.z
      );
      const localAngle = normalizeAngle(worldAngle - this.heading - this.curTorsoYaw);
      desiredHeadYaw = THREE.MathUtils.clamp(localAngle, -0.78, 0.78);
      desiredHeadPitch = 0.22;
    }

    let lineSag = 0.34;

    if (this.attackPhase === 'windup') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.windupDuration, 0, 1);
      const ease = easeInOutCubic(rawP);
      const holdPulse = rawP > 0.78 ? Math.sin((rawP - 0.78) * 32) * 0.035 : 0;

      targetTorsoYaw = this.strikeAimYaw;
      torsoPitch = THREE.MathUtils.lerp(0.04, -0.24, ease) + holdPulse;
      torsoRoll = -0.1 * ease;

      rodArmPitch = THREE.MathUtils.lerp(-0.18, -0.85, ease) - holdPulse;
      rodArmYaw = THREE.MathUtils.lerp(-0.14, 0.08, ease);
      rodArmRoll = THREE.MathUtils.lerp(-0.06, -0.2, ease);
      rodForearmPitch = THREE.MathUtils.lerp(-0.16, -0.55, ease);
      rodWristPitch = THREE.MathUtils.lerp(0.84, 0.55, ease);
      rodWristRoll = THREE.MathUtils.lerp(-0.24, -0.1, ease);
      rodBend = THREE.MathUtils.lerp(0.06, -0.26, ease) - holdPulse * 0.8;

      freeArmPitch = THREE.MathUtils.lerp(0.22, -0.58, ease);
      freeArmYaw = THREE.MathUtils.lerp(0.16, 0.4, ease);
      freeArmRoll = THREE.MathUtils.lerp(0.08, 0.38, ease);
      freeForearmPitch = THREE.MathUtils.lerp(-0.32, -0.52, ease);

      desiredHeadPitch = THREE.MathUtils.lerp(0.15, -0.06, ease);
      lineSag = THREE.MathUtils.lerp(0.32, 0.06, ease);
    } else if (this.attackPhase === 'strike') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.strikeDuration, 0, 1);
      const whip = easeOutCubic(Math.min(1, rawP / 0.56));
      const rebound =
        rawP > 0.56 ? Math.sin((rawP - 0.56) * Math.PI * 5) * (1 - rawP) * 0.18 : 0;

      targetTorsoYaw = this.strikeAimYaw;
      torsoPitch = THREE.MathUtils.lerp(-0.24, 0.28, whip) + rebound * 0.3;
      torsoRoll = THREE.MathUtils.lerp(-0.1, 0.14, whip);

      rodArmPitch = THREE.MathUtils.lerp(-0.85, 0.18, whip) + rebound * 0.4;
      rodArmYaw = THREE.MathUtils.lerp(0.08, -0.06, whip);
      rodArmRoll = THREE.MathUtils.lerp(-0.2, -0.08, whip);
      rodForearmPitch = THREE.MathUtils.lerp(-0.55, -0.05, whip);
      rodWristPitch = THREE.MathUtils.lerp(0.55, 1.18, whip) + rebound * 0.35;
      rodWristRoll = -0.1;

      rodBend =
        rawP < 0.35
          ? THREE.MathUtils.lerp(-0.26, -0.42, rawP / 0.35)
          : THREE.MathUtils.lerp(-0.42, 0.32, Math.min(1, (rawP - 0.35) / 0.25)) + rebound * 0.65;

      freeArmPitch = THREE.MathUtils.lerp(-0.58, 0.42, whip);
      freeArmYaw = THREE.MathUtils.lerp(0.4, -0.1, whip);
      freeArmRoll = THREE.MathUtils.lerp(0.38, 0.24, whip);
      freeForearmPitch = THREE.MathUtils.lerp(-0.52, -0.22, whip);

      desiredHeadPitch = 0.26;
      lineSag = rawP < 0.5 ? -0.22 * (1 - rawP * 2) : 0.08;
    } else if (this.attackPhase === 'recovery') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.recoveryDuration, 0, 1);
      const ease = easeInOutQuad(rawP);
      const spring = Math.sin(rawP * Math.PI * 3.5) * (1 - rawP);

      targetTorsoYaw = THREE.MathUtils.lerp(this.strikeAimYaw, 0, ease);
      torsoPitch = THREE.MathUtils.lerp(0.28, idleSway, ease);
      torsoRoll = THREE.MathUtils.lerp(0.14, -this.angularVel * 0.06, ease);

      rodArmPitch = THREE.MathUtils.lerp(0.18, -0.18, ease);
      rodArmYaw = THREE.MathUtils.lerp(-0.06, -0.14, ease);
      rodArmRoll = THREE.MathUtils.lerp(-0.08, -0.06, ease);
      rodForearmPitch = THREE.MathUtils.lerp(-0.05, -0.16, ease);
      rodWristPitch = THREE.MathUtils.lerp(1.18, 0.84, ease) + spring * 0.14;
      rodWristRoll = THREE.MathUtils.lerp(-0.1, -0.24, ease);
      rodBend = THREE.MathUtils.lerp(0.32, 0.06, ease) + spring * 0.18;

      freeArmPitch = THREE.MathUtils.lerp(0.42, 0.22, ease);
      freeArmYaw = THREE.MathUtils.lerp(-0.1, 0.16, ease);
      freeArmRoll = THREE.MathUtils.lerp(0.24, 0.08, ease);
      freeForearmPitch = THREE.MathUtils.lerp(-0.22, -0.32, ease);

      lineSag = THREE.MathUtils.lerp(0.08, 0.34, ease);
    }

    this.hitJolt *= Math.exp(-6.5 * dt);
    const joltWave = Math.sin(time * 26) * this.hitJolt;
    torsoPitch -= this.hitJolt * 0.24;
    torsoRoll += joltWave * 0.18;
    freeArmPitch -= this.hitJolt * 0.55;
    freeArmRoll += this.hitJolt * 0.38;

    const rig = this.daleRig;
    rig.capPivot.rotation.x = -this.hitJolt * 0.28;
    rig.capPivot.rotation.z = joltWave * 0.22;

    const yawRate = this.attackPhase === 'windup' || this.attackPhase === 'strike' ? 11 : 5.5;
    this.curTorsoYaw = THREE.MathUtils.lerp(
      this.curTorsoYaw,
      targetTorsoYaw,
      1 - Math.exp(-yawRate * dt)
    );
    this.curHeadYaw = THREE.MathUtils.lerp(
      this.curHeadYaw,
      desiredHeadYaw,
      1 - Math.exp(-6.5 * dt)
    );
    this.curHeadPitch = THREE.MathUtils.lerp(
      this.curHeadPitch,
      desiredHeadPitch,
      1 - Math.exp(-6.5 * dt)
    );

    rig.torsoPivot.rotation.set(torsoPitch, this.curTorsoYaw, torsoRoll);
    rig.headPivot.rotation.set(this.curHeadPitch - this.hitJolt * 0.2, this.curHeadYaw, 0);

    rig.rodArmPivot.rotation.set(rodArmPitch, rodArmYaw, rodArmRoll);
    rig.rodForearmPivot.rotation.set(rodForearmPitch, 0, 0);
    rig.rodPivot.rotation.set(rodWristPitch, 0, rodWristRoll);
    rig.rodMidPivot.rotation.set(rodBend * 0.55, 0, 0);
    rig.rodTipPivot.rotation.set(rodBend * 0.9, 0, 0);

    rig.freeArmPivot.rotation.set(freeArmPitch, freeArmYaw, freeArmRoll);
    rig.freeForearmPivot.rotation.set(freeForearmPitch, 0, 0);

    this.group.updateMatrixWorld(true);
    rig.rodTipAnchor.getWorldPosition(this.tmpRodTip);
    this.tmpRodTip.sub(this.group.position);

    const idleBobber = this.tmpVecA
      .set(1.18, 0.04 + Math.sin(time * 3.8) * 0.045, 2.35)
      .applyAxisAngle(Y_AXIS, this.heading);

    if (this.attackPhase === 'windup') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.windupDuration, 0, 1);
      const ease = easeInOutCubic(rawP);
      this.bobberApexLocal.set(
        this.tmpRodTip.x - Math.sin(this.heading + this.curTorsoYaw) * 0.35,
        Math.max(1.25, this.tmpRodTip.y - 0.55),
        this.tmpRodTip.z - Math.cos(this.heading + this.curTorsoYaw) * 0.35
      );
      const liftArc = Math.sin(ease * Math.PI) * 0.45;
      this.bobberLocal.lerpVectors(this.bobberPhaseStart, this.bobberApexLocal, ease);
      this.bobberLocal.y += liftArc;
    } else if (this.attackPhase === 'strike') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.strikeDuration, 0, 1);
      const targetLocal = this.tmpVecB.set(
        this.strikeTarget.x - this.group.position.x,
        0.02,
        this.strikeTarget.z - this.group.position.z
      );

      if (rawP < 0.48) {
        const arcT = easeOutCubic(rawP / 0.48);
        const ctrl = this.tmpVecC
          .addVectors(this.bobberPhaseStart, targetLocal)
          .multiplyScalar(0.5);
        ctrl.y = Math.max(this.bobberPhaseStart.y, 2.2) + 0.45;

        const inv = 1 - arcT;
        this.bobberLocal.set(
          inv * inv * this.bobberPhaseStart.x +
            2 * inv * arcT * ctrl.x +
            arcT * arcT * targetLocal.x,
          inv * inv * this.bobberPhaseStart.y +
            2 * inv * arcT * ctrl.y +
            arcT * arcT * targetLocal.y,
          inv * inv * this.bobberPhaseStart.z +
            2 * inv * arcT * ctrl.z +
            arcT * arcT * targetLocal.z
        );
      } else {
        const subT = (rawP - 0.48) / 0.52;
        this.bobberLocal.copy(targetLocal);
        this.bobberLocal.y = 0.02 - Math.sin(subT * Math.PI * 2.5) * (1 - subT) * 0.1;
      }
    } else if (this.attackPhase === 'recovery') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.recoveryDuration, 0, 1);
      const ease = easeInOutQuad(rawP);
      this.bobberLocal.lerpVectors(this.bobberPhaseStart, idleBobber, ease);
      this.bobberLocal.y = 0.04 + Math.sin(ease * Math.PI) * 0.08;
    } else {
      this.bobberLocal.lerp(idleBobber, 1 - Math.exp(-5.0 * dt));
      this.bobberLocal.y = idleBobber.y;
    }

    this.bobberMesh.position.copy(this.bobberLocal);
    this.bobberMesh.rotation.y = time * 1.4;
    this.bobberMesh.rotation.z = Math.sin(time * 3.8) * 0.14;

    this.updateFishingLine(this.tmpRodTip, this.bobberLocal, lineSag);
  }

  private updateFishingLine(start: THREE.Vector3, end: THREE.Vector3, sag: number): void {
    this.tmpMid.addVectors(start, end).multiplyScalar(0.5);
    this.tmpMid.y = Math.max(0.06, this.tmpMid.y - sag);

    let prevX = start.x;
    let prevY = start.y;
    let prevZ = start.z;

    for (let i = 0; i < LINE_SEGMENTS; i++) {
      const t = (i + 1) / LINE_SEGMENTS;
      const inv = 1 - t;
      const nx = inv * inv * start.x + 2 * inv * t * this.tmpMid.x + t * t * end.x;
      const ny = inv * inv * start.y + 2 * inv * t * this.tmpMid.y + t * t * end.y;
      const nz = inv * inv * start.z + 2 * inv * t * this.tmpMid.z + t * t * end.z;

      this.tmpDir.set(nx - prevX, ny - prevY, nz - prevZ);
      const len = this.tmpDir.length();
      const seg = this.lineSegments[i];
      seg.position.set((prevX + nx) * 0.5, (prevY + ny) * 0.5, (prevZ + nz) * 0.5);
      seg.scale.set(1, Math.max(0.01, len + 0.012), 1);
      if (len > 0.0001) {
        this.tmpDir.divideScalar(len);
        seg.quaternion.setFromUnitVectors(Y_AXIS, this.tmpDir);
      }

      prevX = nx;
      prevY = ny;
      prevZ = nz;
    }
  }

  private updateSmokePuffs(dt: number): void {
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.48;
      const puff = this.smokePuffs.find((p) => p.age >= p.maxAge);
      if (puff) {
        this.daleRig.cigEmberAnchor.getWorldPosition(this.tmpVecA);
        this.tmpVecA.sub(this.group.position);
        puff.mesh.position.copy(this.tmpVecA);
        puff.mesh.visible = true;
        puff.mesh.scale.setScalar(0.6);
        puff.age = 0;
        puff.maxAge = 1.6;
        puff.vel.set(
          -Math.sin(this.heading) * 0.25 + (Math.random() - 0.5) * 0.14,
          0.55 + Math.random() * 0.16,
          -Math.cos(this.heading) * 0.25 + (Math.random() - 0.5) * 0.14
        );
      }
    }

    for (const puff of this.smokePuffs) {
      if (puff.age >= puff.maxAge) continue;
      puff.age += dt;
      const t = puff.age / puff.maxAge;
      if (t >= 1) {
        puff.mesh.visible = false;
        continue;
      }
      puff.mesh.position.addScaledVector(puff.vel, dt);
      puff.mesh.rotation.y += dt * 1.2;
      puff.mesh.rotation.x += dt * 0.8;
      puff.mesh.scale.setScalar(0.6 + t * 1.6);
      puff.mat.opacity = Math.sin(t * Math.PI) * 0.62;
    }
  }

  public update(ctx: EnemyUpdateContext): void {
    const {
      dt,
      time,
      swimRadius,
      obstacles,
      playerPos,
      playerTargetable,
      onRipple,
      onWindupStart,
      onStrike,
    } = ctx;

    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (this.finisherStunTimer > 0) {
      this.finisherStunTimer = Math.max(0, this.finisherStunTimer - dt);
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const intensity = this.hitFlashTimer > 0 ? 0.65 : 0;
      for (const m of this.flashMaterials) {
        if (m.emissive.getHex() !== PALETTE.pelletGlow) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = intensity;
        }
      }
    }

    if (this.state === 'patrolling') {
      this.updateNavigation(dt, swimRadius, obstacles);

      const damageRatio = (this.maxHp - this.hp) / this.maxHp;
      const draftOffset = -damageRatio * 0.22;
      this.rockImpulse *= Math.exp(-3.6 * dt);
      this.pitchImpulse *= Math.exp(-5.0 * dt);

      const bob = Math.sin(time * 2.2) * 0.055;
      const turnBank = -this.angularVel * 0.06;
      const throttleTrim = -THREE.MathUtils.clamp(this.speed * 0.032, 0, 0.06);
      this.hullGroup.position.y = draftOffset + bob;
      this.hullGroup.rotation.y = this.heading;
      this.hullGroup.rotation.z =
        damageRatio * 0.2 +
        turnBank +
        Math.sin(time * 1.9) * (0.04 + damageRatio * 0.06) +
        Math.sin(time * 14) * this.rockImpulse;
      this.hullGroup.rotation.x =
        -damageRatio * 0.08 +
        throttleTrim +
        this.pitchImpulse +
        Math.cos(time * 1.6) * 0.035;

      const distToPlayer = Math.hypot(
        playerPos.x - this.group.position.x,
        playerPos.z - this.group.position.z
      );

      const canAttack = playerTargetable && this.finisherStunTimer <= 0;

      if (!canAttack && this.attackPhase !== 'idle') {
        this.attackPhase = 'idle';
        this.telegraphGroup.visible = false;
      } else if (this.attackPhase === 'idle') {
        this.telegraphGroup.visible = false;
        if (canAttack && distToPlayer <= this.attackTriggerRange) {
          this.attackPhase = 'windup';
          this.attackTimer = this.windupDuration;
          this.strikeDelivered = false;
          this.bobberPhaseStart.copy(this.bobberLocal);

          const dxP = playerPos.x - this.group.position.x;
          const dzP = playerPos.z - this.group.position.z;
          const clampedD = Math.min(distToPlayer, this.attackTriggerRange - 0.35);
          const norm = Math.max(0.001, distToPlayer);
          this.strikeTarget.set(
            this.group.position.x + (dxP / norm) * clampedD,
            this.waterLevel + 0.055,
            this.group.position.z + (dzP / norm) * clampedD
          );
          const aimWorldAngle = Math.atan2(dxP, dzP);
          this.strikeAimYaw = THREE.MathUtils.clamp(
            normalizeAngle(aimWorldAngle - this.heading),
            -1.15,
            1.15
          );

          this.telegraphGroup.visible = true;
          onWindupStart();
        }
      } else if (this.attackPhase === 'windup') {
        this.attackTimer -= dt;
        const p = THREE.MathUtils.clamp(1 - this.attackTimer / this.windupDuration, 0, 1);
        const ease = easeInOutQuad(p);

        const aimWorld = Math.atan2(
          this.strikeTarget.x - this.group.position.x,
          this.strikeTarget.z - this.group.position.z
        );
        this.strikeAimYaw = THREE.MathUtils.clamp(
          normalizeAngle(aimWorld - this.heading),
          -1.2,
          1.2
        );

        this.telegraphGroup.position.set(
          this.strikeTarget.x - this.group.position.x,
          0.055,
          this.strikeTarget.z - this.group.position.z
        );
        this.telegraphRingMat.opacity = 0.45 + ease * 0.52;
        this.telegraphFillMat.opacity = 0.14 + ease * 0.3;
        this.telegraphFill.scale.setScalar(0.2 + ease * 0.8);
        this.telegraphRing.scale.setScalar(1.12 - ease * 0.12);

        if (this.attackTimer <= 0) {
          this.attackPhase = 'strike';
          this.attackTimer = this.strikeDuration;
          this.bobberPhaseStart.copy(this.bobberLocal);
        }
      } else if (this.attackPhase === 'strike') {
        this.attackTimer -= dt;
        const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.strikeDuration, 0, 1);

        if (!this.strikeDelivered && rawP >= 0.46) {
          this.strikeDelivered = true;
          this.pitchImpulse = 0.14;
          onRipple(this.strikeTarget.x, this.strikeTarget.z, true);
          onStrike({
            x: this.strikeTarget.x,
            z: this.strikeTarget.z,
            radius: this.strikeRadius,
            damage: 1,
          });
        }

        const fade = rawP < 0.46 ? 1 : THREE.MathUtils.clamp(1 - (rawP - 0.46) / 0.54, 0, 1);
        this.telegraphGroup.position.set(
          this.strikeTarget.x - this.group.position.x,
          0.055,
          this.strikeTarget.z - this.group.position.z
        );
        this.telegraphRingMat.opacity = fade * 0.92;
        this.telegraphFillMat.opacity = fade * 0.42;

        if (this.attackTimer <= 0) {
          this.attackPhase = 'recovery';
          this.attackTimer = this.recoveryDuration;
          this.bobberPhaseStart.copy(this.bobberLocal);
          this.telegraphGroup.visible = false;
        }
      } else if (this.attackPhase === 'recovery') {
        this.attackTimer -= dt;
        if (this.attackTimer <= 0) {
          this.attackPhase = 'cooldown';
          this.attackTimer = this.cooldownDuration;
        }
      } else if (this.attackPhase === 'cooldown') {
        this.attackTimer -= dt;
        if (this.attackTimer <= 0) {
          this.attackPhase = 'idle';
        }
      }

      this.updateOutboardMotor(dt, time);
      this.updateFishermanAndCast(dt, time, playerPos, playerTargetable);
      this.updateSmokePuffs(dt);

      this.foamRing.visible = true;
      this.foamRing.rotation.y = this.heading;
      const foamPulse = 1 + Math.sin(time * 2.3) * 0.04;
      this.foamRing.scale.set(foamPulse, 1, foamPulse);

      this.rippleTimer += dt;
      if (this.rippleTimer > (this.hp === 1 ? 0.55 : 0.85)) {
        this.rippleTimer = 0;
        const wakeX = this.group.position.x - Math.sin(this.heading) * 1.85;
        const wakeZ = this.group.position.z - Math.cos(this.heading) * 1.85;
        onRipple(wakeX, wakeZ, this.hp === 1);
      }
      return;
    }

    if (this.state === 'sinking') {
      this.propWakeMesh.visible = false;
      this.sinkProgress += dt * 0.42;
      const t = Math.min(1, this.sinkProgress);
      const easeIn = t * t;

      this.hullGroup.position.y = THREE.MathUtils.lerp(-0.15, -3.1, easeIn);
      this.hullGroup.rotation.x = THREE.MathUtils.lerp(-0.1, -0.78, t);
      this.hullGroup.rotation.z = THREE.MathUtils.lerp(0.2, 0.65, t) + Math.sin(time * 9) * 0.05;
      this.foamRing.scale.setScalar(1 + t * 1.1);
      (this.foamRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.62 * (1 - t));

      this.capFloatGroup.position.y = 0.06 + Math.sin(time * 3.5) * 0.04;
      this.capFloatGroup.rotation.y += dt * 0.6;
      if (t > 0.75) {
        this.capFloatGroup.scale.setScalar(Math.max(0.01, 1 - (t - 0.75) * 4));
      }

      this.rippleTimer += dt;
      if (this.rippleTimer > 0.3 && t < 0.85) {
        this.rippleTimer = 0;
        onRipple(this.group.position.x, this.group.position.z, true);
      }

      if (t >= 1) {
        this.state = 'respawning';
        this.respawnTimer = 6.0;
        this.hullGroup.visible = false;
        this.foamRing.visible = false;
        this.capFloatGroup.visible = false;
      }
      return;
    }

    this.respawnTimer -= dt;
    if (this.respawnTimer <= 0) {
      this.hp = this.maxHp;
      this.state = 'patrolling';
      this.attackPhase = 'idle';
      this.attackTimer = 0;
      this.strikeDelivered = false;
      this.curTorsoYaw = 0;
      this.recoilVel.set(0, 0, 0);
      const respawnIdx = (this.waypointIndex + 3) % this.patrolWaypoints.length;
      this.placeAtWaypoint(respawnIdx);
      this.hullGroup.visible = true;
      this.hullGroup.position.y = -0.35;
      this.hullGroup.rotation.set(0, this.heading, 0);
      this.bobberMesh.visible = true;
      this.setLineVisible(true);
      this.capFloatGroup.visible = false;
      this.capFloatGroup.scale.setScalar(1);
      this.foamRing.visible = true;
      (this.foamRing.material as THREE.MeshBasicMaterial).opacity = 0.62;
      this.propWakeMesh.visible = true;
    }
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}
