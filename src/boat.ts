import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from './palette';
import type { PondObstacle } from './pond';

export type BoatState = 'patrolling' | 'sinking' | 'respawning';

export interface BoatDamageResult {
  hit: boolean;
  sunk: boolean;
  impactX: number;
  impactZ: number;
}

export interface FishermanStrikeEvent {
  x: number;
  z: number;
  radius: number;
}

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
 * Low-poly territorial fisherman cruising smoothly around open pond channels
 * with a small stern outboard motor. Uses look-ahead tangential obstacle
 * avoidance so the boat never snags on rocks, and articulated character/rod
 * animations for fluid casting and lure slams.
 */
export class FishermanBoat {
  public readonly group = new THREE.Group();
  public state: BoatState = 'patrolling';
  public readonly maxHp = 3;
  public hp = 3;
  public readonly collisionRadius = 1.55;

  private readonly navRadius = 1.18;

  private readonly hullGroup = new THREE.Group();
  private readonly fishermanGroup = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly capPivot = new THREE.Group();
  private readonly rodArmPivot = new THREE.Group();
  private readonly rodForearmPivot = new THREE.Group();
  private readonly rodPivot = new THREE.Group();
  private readonly rodMidPivot = new THREE.Group();
  private readonly rodTipPivot = new THREE.Group();
  private readonly rodTipAnchor = new THREE.Object3D();
  private readonly freeArmPivot = new THREE.Group();
  private readonly freeForearmPivot = new THREE.Group();
  private readonly outboardPivot = new THREE.Group();
  private readonly motorHeadGroup = new THREE.Group();
  private readonly propellerPivot = new THREE.Group();
  private readonly propWakeMesh: THREE.Mesh;
  private readonly cigEmberAnchor = new THREE.Object3D();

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

  // Open-water scenic patrol loop through wide channels between boulders
  private readonly patrolWaypoints: readonly { x: number; z: number }[] = [
    { x: 0.4, z: -5.4 },
    { x: 1.5, z: -1.5 },
    { x: 2.1, z: 2.1 },
    { x: 1.7, z: 5.7 },
    { x: 0.9, z: 1.8 },
    { x: -2.1, z: 0.4 },
    { x: -0.7, z: -2.8 },
  ];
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

  // Territorial close-range lure slam state (never chases player)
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

  // Smoothed animation states (no snapping between phases)
  private curTorsoYaw = 0;
  private curHeadYaw = 0;
  private curHeadPitch = 0;
  private readonly bobberLocal = new THREE.Vector3(1.18, 0.04, 2.35);
  private readonly bobberPhaseStart = new THREE.Vector3();
  private readonly bobberApexLocal = new THREE.Vector3();

  // Reusable scratch vectors to keep per-frame allocations near zero
  private readonly tmpRodTip = new THREE.Vector3();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  constructor(private readonly waterLevel: number) {
    this.buildHull();
    this.buildFisherman();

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

    // Frothy prop-wash wake foam right behind the outboard propeller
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

    // Separate orange trucker cap that floats behind briefly when the boat sinks
    this.capFloatGroup = this.createTruckerCapGroup();
    this.capFloatGroup.visible = false;

    // Grounded water-surface telegraph ring for Dale's close-range lure slam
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

    this.hullGroup.add(this.fishermanGroup);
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

    this.placeAtWaypoint(0);
  }

  private createFlashMaterial(
    options: THREE.MeshStandardMaterialParameters
  ): THREE.MeshStandardMaterial {
    const mat = createLowPolyMaterial(options);
    this.flashMaterials.push(mat);
    return mat;
  }

  private buildHull(): void {
    // Tapered low-poly rowboat hull built from deformed octagonal cylinder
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

    const hullMat = this.createFlashMaterial({ vertexColors: true, roughness: 0.78 });
    const outerHull = new THREE.Mesh(
      applyVertexGradient(outerGeo, PALETTE.boatWoodDark, PALETTE.boatWoodLight, 'y', 0.05),
      hullMat
    );
    outerHull.position.y = 0.22;
    outerHull.castShadow = true;
    outerHull.receiveShadow = true;
    this.hullGroup.add(outerHull);

    // Recessed darker interior deck
    const deckGeo = new THREE.CylinderGeometry(0.86, 0.78, 0.12, 8);
    deckGeo.scale(0.68, 1, 1.38);
    const deck = new THREE.Mesh(
      applyVertexGradient(deckGeo, PALETTE.boatWoodDark, PALETTE.boatWoodMid, 'y', 0.03),
      hullMat
    );
    deck.position.y = 0.56;
    deck.receiveShadow = true;
    this.hullGroup.add(deck);

    // Wooden center bench seat
    const benchGeo = applyVertexGradient(
      new THREE.BoxGeometry(1.18, 0.1, 0.42),
      PALETTE.boatWoodMid,
      PALETTE.boatWoodLight,
      'y',
      0.03
    );
    const bench = new THREE.Mesh(benchGeo, hullMat);
    bench.position.set(0, 0.66, -0.05);
    bench.castShadow = true;
    this.hullGroup.add(bench);

    // Classic red-and-white fishing cooler at the bow
    const coolerBody = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.62, 0.36, 0.42),
        0xb32d38,
        PALETTE.coolerRed,
        'y',
        0.03
      ),
      this.createFlashMaterial({ vertexColors: true, roughness: 0.65 })
    );
    coolerBody.position.set(0, 0.78, 0.92);
    coolerBody.castShadow = true;
    this.hullGroup.add(coolerBody);

    const coolerLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.08, 0.46),
      this.createFlashMaterial({ color: PALETTE.undershirtWhite, roughness: 0.55 })
    );
    coolerLid.position.set(0, 0.99, 0.92);
    coolerLid.castShadow = true;
    this.hullGroup.add(coolerLid);

    // Compact low-poly outboard motor mounted on the stern transom (-Z)
    this.buildOutboardMotor();
  }

  private buildOutboardMotor(): void {
    this.outboardPivot.position.set(0, 0.64, -1.7);
    this.hullGroup.add(this.outboardPivot);

    const metalMat = this.createFlashMaterial({
      color: PALETTE.motorMetal,
      roughness: 0.55,
      metalness: 0.25,
    });
    const cowlingMat = this.createFlashMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0.15,
    });
    const stripeMat = this.createFlashMaterial({
      color: PALETTE.undershirtWhite,
      roughness: 0.5,
    });
    const accentMat = this.createFlashMaterial({
      color: PALETTE.coolerRed,
      roughness: 0.55,
    });

    // Transom clamp bracket gripping the stern edge
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.18), metalMat);
    clamp.position.set(0, -0.02, 0.04);
    clamp.castShadow = true;
    this.outboardPivot.add(clamp);

    // Vibrating motor head + vintage cowling + tiller handle
    this.outboardPivot.add(this.motorHeadGroup);

    const cowlingGeo = applyVertexGradient(
      new THREE.BoxGeometry(0.36, 0.32, 0.44),
      PALETTE.motorMetal,
      PALETTE.motorCowling,
      'y',
      0.04
    );
    const cowling = new THREE.Mesh(cowlingGeo, cowlingMat);
    cowling.position.set(0, 0.24, -0.1);
    cowling.castShadow = true;
    this.motorHeadGroup.add(cowling);

    // Vintage white & red accent stripes along the hood
    const whiteStripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.45), stripeMat);
    whiteStripe.position.set(0, 0.25, -0.1);
    this.motorHeadGroup.add(whiteStripe);

    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(0.385, 0.032, 0.455), accentMat);
    redStripe.position.set(0, 0.21, -0.1);
    this.motorHeadGroup.add(redStripe);

    // Pull-starter cap on top of motor hood
    const capDome = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.06, 6), metalMat);
    capDome.position.set(0, 0.42, -0.1);
    capDome.castShadow = true;
    this.motorHeadGroup.add(capDome);

    // Tiller steering arm extending forward toward the boat interior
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

    // Lower driveshaft, anti-cavitation plate & skeg extending into the water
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

    // Spinning 3-blade low-poly propeller behind the gearcase
    this.propellerPivot.position.set(0, -0.47, -0.25);
    this.outboardPivot.add(this.propellerPivot);

    const propMat = this.createFlashMaterial({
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

  private createTruckerCapGroup(): THREE.Group {
    const cap = new THREE.Group();
    const capMat = this.createFlashMaterial({ vertexColors: true, roughness: 0.7 });

    const crownGeo = applyVertexGradient(
      new THREE.CylinderGeometry(0.22, 0.27, 0.22, 7),
      PALETTE.capOrangeDark,
      PALETTE.capOrangeLight,
      'y',
      0.04
    );
    const crown = new THREE.Mesh(crownGeo, capMat);
    crown.position.y = 0.08;
    crown.castShadow = true;
    cap.add(crown);

    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.04),
      this.createFlashMaterial({ color: PALETTE.undershirtWhite, roughness: 0.6 })
    );
    patch.position.set(0, 0.09, 0.24);
    cap.add(patch);

    const brimGeo = applyVertexGradient(
      new THREE.BoxGeometry(0.38, 0.045, 0.34),
      PALETTE.capOrangeDark,
      PALETTE.capOrangeLight,
      'z',
      0.03
    );
    const brim = new THREE.Mesh(brimGeo, capMat);
    brim.position.set(0, -0.01, 0.28);
    brim.rotation.x = 0.12;
    brim.castShadow = true;
    cap.add(brim);

    return cap;
  }

  private buildFisherman(): void {
    this.fishermanGroup.position.set(0, 0.7, -0.05);

    // Seated navy-blue jeans legs anchored on the bench
    const jeansMat = this.createFlashMaterial({ color: PALETTE.jeansNavy, roughness: 0.8 });
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.36), jeansMat);
      thigh.position.set(side * 0.13, 0.08, 0.16);
      this.fishermanGroup.add(thigh);
    }

    // Articulated upper-body pivot at the hips so Dale twists & leans into casts and rowing
    this.torsoPivot.position.set(0, 0.12, 0);
    this.fishermanGroup.add(this.torsoPivot);

    // Wiry torso: white undershirt peeking out the center
    const undershirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.23, 0.62, 6),
      this.createFlashMaterial({ color: PALETTE.undershirtWhite, roughness: 0.78 })
    );
    undershirt.position.y = 0.24;
    undershirt.castShadow = true;
    this.torsoPivot.add(undershirt);

    // Unbuttoned pale maroon short-sleeve outer shirt panels
    const shirtMat = this.createFlashMaterial({ vertexColors: true, roughness: 0.75 });
    const backPanel = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.46, 0.62, 0.24),
        PALETTE.shirtMaroonDark,
        PALETTE.shirtMaroonLight,
        'y',
        0.04
      ),
      shirtMat
    );
    backPanel.position.set(0, 0.24, -0.08);
    backPanel.castShadow = true;
    this.torsoPivot.add(backPanel);

    for (const side of [-1, 1]) {
      const frontFlap = new THREE.Mesh(
        applyVertexGradient(
          new THREE.BoxGeometry(0.14, 0.6, 0.18),
          PALETTE.shirtMaroonDark,
          PALETTE.shirtMaroonLight,
          'y',
          0.03
        ),
        shirtMat
      );
      frontFlap.position.set(side * 0.16, 0.24, 0.11);
      frontFlap.castShadow = true;
      this.torsoPivot.add(frontFlap);
    }

    // Articulated head pivot so Dale glances toward the fish and nods/recoils
    this.headPivot.position.set(0, 0.58, 0.03);
    this.torsoPivot.add(this.headPivot);

    const head = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.22, 0),
      this.createFlashMaterial({ color: PALETTE.fishermanSkin, roughness: 0.75 })
    );
    head.scale.set(0.88, 1.08, 0.94);
    head.position.set(0, 0.15, 0);
    head.castShadow = true;
    this.headPivot.add(head);

    // Signature dark aviator sunglasses + thin gold bridge
    const lensMat = this.createFlashMaterial({
      color: PALETTE.aviatorLens,
      roughness: 0.18,
      metalness: 0.35,
    });
    const frameMat = this.createFlashMaterial({
      color: PALETTE.aviatorFrame,
      roughness: 0.35,
      metalness: 0.5,
    });
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), lensMat);
      lens.position.set(side * 0.095, 0.16, 0.17);
      lens.rotation.y = side * 0.16;
      this.headPivot.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.04), frameMat);
    bridge.position.set(0, 0.2, 0.18);
    this.headPivot.add(bridge);

    // Signature cigarette with glowing ember tip & smoke anchor
    const cigGroup = new THREE.Group();
    cigGroup.position.set(-0.08, 0.03, 0.18);
    cigGroup.rotation.y = -0.25;
    cigGroup.rotation.x = 0.08;
    const cigPaper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.19, 5),
      this.createFlashMaterial({ color: PALETTE.undershirtWhite })
    );
    cigPaper.rotation.x = Math.PI / 2;
    cigPaper.position.z = 0.09;
    cigGroup.add(cigPaper);

    const cigEmber = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.026, 0.03),
      createLowPolyMaterial({
        color: PALETTE.cigaretteEmber,
        emissive: PALETTE.cigaretteEmber,
        emissiveIntensity: 0.9,
      })
    );
    cigEmber.position.z = 0.19;
    cigGroup.add(cigEmber);

    this.cigEmberAnchor.position.set(0, 0.02, 0.21);
    cigGroup.add(this.cigEmberAnchor);
    this.headPivot.add(cigGroup);

    // Iconic bright orange Mack-style trucker cap on a micro-pivot for hit jolts
    this.capPivot.position.set(0, 0.3, -0.01);
    const cap = this.createTruckerCapGroup();
    cap.rotation.x = -0.05;
    this.capPivot.add(cap);
    this.headPivot.add(this.capPivot);

    // Articulated rod-holding arm (+X side): shoulder -> elbow -> wrist -> 3-segment flexing rod
    const sleeveMat = this.createFlashMaterial({ color: PALETTE.shirtMaroonLight });
    const skinMat = this.createFlashMaterial({ color: PALETTE.fishermanSkin });

    this.rodArmPivot.position.set(0.25, 0.42, 0.04);
    this.torsoPivot.add(this.rodArmPivot);

    const rodSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), sleeveMat);
    rodSleeve.position.set(0.01, -0.01, 0.1);
    rodSleeve.castShadow = true;
    this.rodArmPivot.add(rodSleeve);

    this.rodForearmPivot.position.set(0.02, -0.02, 0.2);
    this.rodArmPivot.add(this.rodForearmPivot);

    const rodForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.26), skinMat);
    rodForearm.position.set(0, 0, 0.12);
    rodForearm.castShadow = true;
    this.rodForearmPivot.add(rodForearm);

    // 3-segment flexible fishing rod gripped at wrist
    this.rodPivot.position.set(0, 0.01, 0.23);
    this.rodForearmPivot.add(this.rodPivot);

    const rodMat = this.createFlashMaterial({ vertexColors: true });

    // Segment 1 (handle + lower shaft)
    const seg1Len = 0.92;
    const seg1Geo = applyVertexGradient(
      new THREE.CylinderGeometry(0.032, 0.044, seg1Len, 5),
      PALETTE.boatWoodDark,
      PALETTE.boatWoodMid,
      'y',
      0.02
    );
    const seg1 = new THREE.Mesh(seg1Geo, rodMat);
    seg1.position.y = seg1Len * 0.5;
    seg1.castShadow = true;
    this.rodPivot.add(seg1);

    // Segment 2 (mid flexing shaft)
    this.rodMidPivot.position.set(0, seg1Len, 0);
    this.rodPivot.add(this.rodMidPivot);
    const seg2Len = 0.84;
    const seg2Geo = applyVertexGradient(
      new THREE.CylinderGeometry(0.023, 0.032, seg2Len, 5),
      PALETTE.boatWoodMid,
      PALETTE.rockMid,
      'y',
      0.02
    );
    const seg2 = new THREE.Mesh(seg2Geo, rodMat);
    seg2.position.y = seg2Len * 0.5;
    seg2.castShadow = true;
    this.rodMidPivot.add(seg2);

    // Segment 3 (whippy tip + exact line anchor)
    this.rodTipPivot.position.set(0, seg2Len, 0);
    this.rodMidPivot.add(this.rodTipPivot);
    const seg3Len = 0.72;
    const seg3Geo = applyVertexGradient(
      new THREE.CylinderGeometry(0.014, 0.023, seg3Len, 5),
      PALETTE.rockMid,
      PALETTE.rockLight,
      'y',
      0.02
    );
    const seg3 = new THREE.Mesh(seg3Geo, rodMat);
    seg3.position.y = seg3Len * 0.5;
    seg3.castShadow = true;
    this.rodTipPivot.add(seg3);

    this.rodTipAnchor.position.set(0, seg3Len, 0);
    this.rodTipPivot.add(this.rodTipAnchor);

    // Articulated free arm (-X side) for natural balance, rowing posture & expressive casting
    this.freeArmPivot.position.set(-0.25, 0.42, 0.04);
    this.torsoPivot.add(this.freeArmPivot);

    const freeSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), sleeveMat);
    freeSleeve.position.set(-0.01, -0.02, 0.09);
    freeSleeve.castShadow = true;
    this.freeArmPivot.add(freeSleeve);

    this.freeForearmPivot.position.set(-0.02, -0.03, 0.19);
    this.freeArmPivot.add(this.freeForearmPivot);

    const freeForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.24), skinMat);
    freeForearm.position.set(0, -0.02, 0.11);
    freeForearm.castShadow = true;
    this.freeForearmPivot.add(freeForearm);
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
    this.bobberLocal
      .set(1.18, 0.04, 2.35)
      .applyAxisAngle(Y_AXIS, this.heading);
    this.bobberMesh.position.copy(this.bobberLocal);
  }

  public get isTargetable(): boolean {
    return this.state === 'patrolling' && this.hp > 0;
  }

  public getWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.group.position);
  }

  public resetForNewRun(): void {
    this.hp = this.maxHp;
    this.state = 'patrolling';
    this.attackPhase = 'idle';
    this.attackTimer = 0;
    this.strikeDelivered = false;
    this.hitCooldown = 0;
    this.hitFlashTimer = 0;
    this.rockImpulse = 0;
    this.pitchImpulse = 0;
    this.hitJolt = 0;
    this.curTorsoYaw = 0;
    this.curHeadYaw = 0;
    this.curHeadPitch = 0;
    this.recoilVel.set(0, 0, 0);
    this.placeAtWaypoint(0);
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

  /**
   * Attempts to damage the boat when the player fish performs an attack nearby.
   */
  public tryDamage(
    attackerPos: THREE.Vector3,
    attackHeading: number,
    reachRadius: number,
    damage = 1
  ): BoatDamageResult {
    const noHit: BoatDamageResult = { hit: false, sunk: false, impactX: 0, impactZ: 0 };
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

    // Knock the boat gently away from the impact direction
    const pushX = this.group.position.x - attackerPos.x;
    const pushZ = this.group.position.z - attackerPos.z;
    const pushLen = Math.max(0.01, Math.hypot(pushX, pushZ));
    const pushMag = damage > 1 ? 4.4 : 3.6;
    this.recoilVel.set((pushX / pushLen) * pushMag, 0, (pushZ / pushLen) * pushMag);

    const impactX = THREE.MathUtils.lerp(this.group.position.x, snoutX, 0.5);
    const impactZ = THREE.MathUtils.lerp(this.group.position.z, snoutZ, 0.5);

    if (this.hp <= 0) {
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
      return { hit: true, sunk: true, impactX, impactZ };
    }

    return { hit: true, sunk: false, impactX, impactZ };
  }

  private updateNavigation(dt: number, swimRadius: number, obstacles: PondObstacle[]): void {
    const posX = this.group.position.x;
    const posZ = this.group.position.z;

    // Advance waypoint smoothly when arriving within generous arrival radius
    let wp = this.patrolWaypoints[this.waypointIndex];
    const toWpX = wp.x - posX;
    const toWpZ = wp.z - posZ;
    const wpDist = Math.hypot(toWpX, toWpZ);
    if (wpDist < 1.85) {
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

    // Look-ahead tangential obstacle avoidance (curves around boulders smoothly, never snags)
    const lookAheadDist = 2.2;
    const aheadX = posX + fwdX * lookAheadDist;
    const aheadZ = posZ + fwdZ * lookAheadDist;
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

        // Radial push away from obstacle
        steerX += nx * strength;
        steerZ += nz * strength;

        // Pick consistent left or right tangent aligned with boat heading & goal
        const tx1 = -nz;
        const tz1 = nx;
        const prefX = fwdX * 0.7 + (goalX / goalLen) * 0.3;
        const prefZ = fwdZ * 0.7 + (goalZ / goalLen) * 0.3;
        const sideSign = tx1 * prefX + tz1 * prefZ >= 0 ? 1 : -1;
        steerX += tx1 * sideSign * strength * 1.2;
        steerZ += tz1 * sideSign * strength * 1.2;
      }
    }

    // Soft shoreline steering so boat curves gracefully away from outer banks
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

    // Smooth turn-rate steering (decoupled from position deltas -> zero jitter!)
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

    // Outboard eases throttle gently while Dale braces to cast/strike
    const isCasting =
      this.attackPhase === 'windup' ||
      this.attackPhase === 'strike' ||
      this.attackPhase === 'recovery';

    const turnSlowdown = 1 - Math.min(0.4, Math.abs(angleDiff) * 0.3);
    const baseCruise = isCasting ? 0.62 : 1.56;
    const targetSpeed = baseCruise * turnSlowdown;
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, 1 - Math.exp(-3.6 * dt));

    // Integrate boat motion + damped combat hit recoil
    this.group.position.x += Math.sin(this.heading) * this.speed * dt;
    this.group.position.z += Math.cos(this.heading) * this.speed * dt;
    this.group.position.addScaledVector(this.recoilVel, dt);
    this.recoilVel.multiplyScalar(Math.exp(-5.5 * dt));

    // Safety fallback constraint (e.g. if heavy hit recoil pushes boat into a boulder)
    // Resolves position & cancels inward recoil only — never jerks heading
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
    // Pivot outboard smoothly opposite the turn direction (pushes stern to steer bow)
    const targetMotorYaw = THREE.MathUtils.clamp(-this.angularVel * 0.32, -0.45, 0.45);
    this.outboardPivot.rotation.y = THREE.MathUtils.lerp(
      this.outboardPivot.rotation.y,
      targetMotorYaw,
      1 - Math.exp(-8.0 * dt)
    );

    // Subtle putt-putt vibration on the motor cowling
    const vib = Math.sin(time * 46) * 0.008 * (0.4 + this.speed * 0.45);
    this.motorHeadGroup.rotation.z = vib;
    this.motorHeadGroup.position.y = Math.abs(vib) * 0.4;

    // Spin 3-blade propeller proportional to throttle/speed
    this.propellerPivot.rotation.z += dt * (8 + this.speed * 13);

    // Position & pulse frothy prop-wash wake right behind the stern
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
    playerAlive: boolean
  ): void {
    // 1. Target pose parameters (driven smoothly by gentle idle sway & attack phase)
    const idleSway = Math.sin(time * 1.9) * 0.025;
    let targetTorsoYaw = 0;
    let torsoPitch = idleSway;
    let torsoRoll = -this.angularVel * 0.06;

    // Neutral seated fishing pose for rod arm (+X) and free arm (-X)
    let rodArmPitch = -0.18 + Math.sin(time * 2.1) * 0.03;
    let rodArmYaw = -0.14;
    let rodArmRoll = -0.06;
    let rodForearmPitch = -0.16;
    let rodWristPitch = 0.84 + Math.sin(time * 2.4) * 0.035;
    let rodWristRoll = -0.24;
    let rodBend = 0.06 + Math.sin(time * 2.4) * 0.015; // gentle droop under bobber weight

    let freeArmPitch = 0.22 + idleSway;
    let freeArmYaw = 0.16;
    let freeArmRoll = 0.08;
    let freeForearmPitch = -0.32;

    // Subtle head tracking when player fish swims nearby
    const distToPlayer = Math.hypot(
      playerPos.x - this.group.position.x,
      playerPos.z - this.group.position.z
    );
    let desiredHeadYaw = 0;
    let desiredHeadPitch = 0.06;
    if (playerAlive && distToPlayer < 7.4) {
      const worldAngle = Math.atan2(
        playerPos.x - this.group.position.x,
        playerPos.z - this.group.position.z
      );
      const localAngle = normalizeAngle(worldAngle - this.heading - this.curTorsoYaw);
      desiredHeadYaw = THREE.MathUtils.clamp(localAngle, -0.78, 0.78);
      desiredHeadPitch = 0.22; // glances down toward the water
    }

    let lineSag = 0.34;

    // 2. Attack phase pose modulation
    if (this.attackPhase === 'windup') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.windupDuration, 0, 1);
      // Slight anticipation dip then strong eased overhead cock-back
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

      // Free arm lifts outward to counterbalance the windup
      freeArmPitch = THREE.MathUtils.lerp(0.22, -0.58, ease);
      freeArmYaw = THREE.MathUtils.lerp(0.16, 0.4, ease);
      freeArmRoll = THREE.MathUtils.lerp(0.08, 0.38, ease);
      freeForearmPitch = THREE.MathUtils.lerp(-0.32, -0.52, ease);

      desiredHeadPitch = THREE.MathUtils.lerp(0.15, -0.06, ease);
      lineSag = THREE.MathUtils.lerp(0.32, 0.06, ease);
    } else if (this.attackPhase === 'strike') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.strikeDuration, 0, 1);
      const whip = easeOutCubic(Math.min(1, rawP / 0.56));
      const rebound = rawP > 0.56 ? Math.sin((rawP - 0.56) * Math.PI * 5) * (1 - rawP) * 0.18 : 0;

      targetTorsoYaw = this.strikeAimYaw;
      torsoPitch = THREE.MathUtils.lerp(-0.24, 0.28, whip) + rebound * 0.3;
      torsoRoll = THREE.MathUtils.lerp(-0.1, 0.14, whip);

      rodArmPitch = THREE.MathUtils.lerp(-0.85, 0.18, whip) + rebound * 0.4;
      rodArmYaw = THREE.MathUtils.lerp(0.08, -0.06, whip);
      rodArmRoll = THREE.MathUtils.lerp(-0.2, -0.08, whip);
      rodForearmPitch = THREE.MathUtils.lerp(-0.55, -0.05, whip);
      rodWristPitch = THREE.MathUtils.lerp(0.55, 1.18, whip) + rebound * 0.35;
      rodWristRoll = -0.1;

      // Dramatic rod tip lag: bends back hard mid-swing, then snaps forward on impact!
      rodBend = rawP < 0.35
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

    // 3. Apply hit recoil jolt (arms flare & cap tips briefly when boat is struck)
    this.hitJolt *= Math.exp(-6.5 * dt);
    const joltWave = Math.sin(time * 26) * this.hitJolt;
    torsoPitch -= this.hitJolt * 0.24;
    torsoRoll += joltWave * 0.18;
    freeArmPitch -= this.hitJolt * 0.55;
    freeArmRoll += this.hitJolt * 0.38;
    this.capPivot.rotation.x = -this.hitJolt * 0.28;
    this.capPivot.rotation.z = joltWave * 0.22;

    // Smooth torso & head yaw tracking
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

    this.torsoPivot.rotation.set(torsoPitch, this.curTorsoYaw, torsoRoll);
    this.headPivot.rotation.set(this.curHeadPitch - this.hitJolt * 0.2, this.curHeadYaw, 0);

    this.rodArmPivot.rotation.set(rodArmPitch, rodArmYaw, rodArmRoll);
    this.rodForearmPivot.rotation.set(rodForearmPitch, 0, 0);
    this.rodPivot.rotation.set(rodWristPitch, 0, rodWristRoll);
    this.rodMidPivot.rotation.set(rodBend * 0.55, 0, 0);
    this.rodTipPivot.rotation.set(rodBend * 0.9, 0, 0);

    this.freeArmPivot.rotation.set(freeArmPitch, freeArmYaw, freeArmRoll);
    this.freeForearmPivot.rotation.set(freeForearmPitch, 0, 0);

    // 4. Update exact world matrices so rodTipAnchor & cigEmberAnchor are 100% accurate
    this.group.updateMatrixWorld(true);
    this.rodTipAnchor.getWorldPosition(this.tmpRodTip);
    this.tmpRodTip.sub(this.group.position);

    // 5. Smooth bobber trajectory across all phases (zero snapping!)
    const idleBobber = this.tmpVecA
      .set(1.18, 0.04 + Math.sin(time * 3.8) * 0.045, 2.35)
      .applyAxisAngle(Y_AXIS, this.heading);

    if (this.attackPhase === 'windup') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.windupDuration, 0, 1);
      const ease = easeInOutCubic(rawP);
      // Hang behind & slightly below the raised rod tip at the windup apex
      this.bobberApexLocal.set(
        this.tmpRodTip.x - Math.sin(this.heading + this.curTorsoYaw) * 0.35,
        Math.max(1.25, this.tmpRodTip.y - 0.55),
        this.tmpRodTip.z - Math.cos(this.heading + this.curTorsoYaw) * 0.35
      );
      // Smooth arced lift out of the water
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
        // Fast parabolic cast arc from overhead apex down into the water target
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
        // Splashdown bobbing on impact
        const subT = (rawP - 0.48) / 0.52;
        this.bobberLocal.copy(targetLocal);
        this.bobberLocal.y = 0.02 - Math.sin(subT * Math.PI * 2.5) * (1 - subT) * 0.1;
      }
    } else if (this.attackPhase === 'recovery') {
      const rawP = THREE.MathUtils.clamp(1 - this.attackTimer / this.recoveryDuration, 0, 1);
      const ease = easeInOutQuad(rawP);
      // Smooth skim across the water surface back to trailing idle position
      this.bobberLocal.lerpVectors(this.bobberPhaseStart, idleBobber, ease);
      this.bobberLocal.y = 0.04 + Math.sin(ease * Math.PI) * 0.08;
    } else {
      // Organic trailing drag on water during patrol & cooldown
      this.bobberLocal.lerp(idleBobber, 1 - Math.exp(-5.0 * dt));
      this.bobberLocal.y = idleBobber.y;
    }

    this.bobberMesh.position.copy(this.bobberLocal);
    this.bobberMesh.rotation.y = time * 1.4;
    this.bobberMesh.rotation.z = Math.sin(time * 3.8) * 0.14;

    // 6. Update 6-segment catenary fishing line from exact rod tip to bobber
    this.updateFishingLine(this.tmpRodTip, this.bobberLocal, lineSag);
  }

  private updateFishingLine(start: THREE.Vector3, end: THREE.Vector3, sag: number): void {
    // Quadratic Bezier control point with vertical sag (or upward whip arc)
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
        this.cigEmberAnchor.getWorldPosition(this.tmpVecA);
        this.tmpVecA.sub(this.group.position);
        puff.mesh.position.copy(this.tmpVecA);
        puff.mesh.visible = true;
        puff.mesh.scale.setScalar(0.6);
        puff.age = 0;
        puff.maxAge = 1.6;
        // Drift lazily up and slightly behind the moving boat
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

  public update(
    dt: number,
    time: number,
    swimRadius: number,
    obstacles: PondObstacle[],
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    onRipple: (x: number, z: number, strong: boolean) => void,
    onWindupStart: () => void,
    onStrike: (strike: FishermanStrikeEvent) => void
  ): void {
    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    // Hit flash emissive highlight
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
      // 1. Smooth look-ahead navigation & obstacle avoidance
      this.updateNavigation(dt, swimRadius, obstacles);

      // 2. Hull buoyancy, progressive damage list, hit rock & cast pitch recoil
      const damageRatio = (this.maxHp - this.hp) / this.maxHp;
      const draftOffset = -damageRatio * 0.22;
      this.rockImpulse *= Math.exp(-3.6 * dt);
      this.pitchImpulse *= Math.exp(-5.0 * dt);

      const bob = Math.sin(time * 2.2) * 0.055;
      const turnBank = -this.angularVel * 0.06;
      // Slight bow-up trim when the outboard is cruising at speed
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

      // 3. Territorial close-range lure slam attack state machine (never chases!)
      const distToPlayer = Math.hypot(
        playerPos.x - this.group.position.x,
        playerPos.z - this.group.position.z
      );

      if (!playerAlive && this.attackPhase !== 'idle') {
        this.attackPhase = 'idle';
        this.telegraphGroup.visible = false;
      } else if (this.attackPhase === 'idle') {
        this.telegraphGroup.visible = false;
        if (playerAlive && distToPlayer <= this.attackTriggerRange) {
          this.attackPhase = 'windup';
          this.attackTimer = this.windupDuration;
          this.strikeDelivered = false;
          this.bobberPhaseStart.copy(this.bobberLocal);

          // Lock target spot near player's current position (clamped within rod reach)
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

        // Keep torso aimed smoothly toward locked strike spot even as boat glides forward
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

        // Deliver strike damage & splash at exact bobber splashdown moment!
        if (!this.strikeDelivered && rawP >= 0.46) {
          this.strikeDelivered = true;
          this.pitchImpulse = 0.14;
          onRipple(this.strikeTarget.x, this.strikeTarget.z, true);
          onStrike({
            x: this.strikeTarget.x,
            z: this.strikeTarget.z,
            radius: this.strikeRadius,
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

      // 4. Outboard motor, Dale character rig, rod flex, bobber arc, catenary line & smoke
      this.updateOutboardMotor(dt, time);
      this.updateFishermanAndCast(dt, time, playerPos, playerAlive);
      this.updateSmokePuffs(dt);

      this.foamRing.visible = true;
      this.foamRing.rotation.y = this.heading;
      const foamPulse = 1 + Math.sin(time * 2.3) * 0.04;
      this.foamRing.scale.set(foamPulse, 1, foamPulse);

      // Gentle stern prop-wash wake ripples (faster when taking on water)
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

    // Respawning: peaceful breather, then a fresh fisherman rows back in at an open waypoint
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
}
