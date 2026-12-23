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

type AttackPhase = 'idle' | 'windup' | 'strike' | 'cooldown';

/**
 * Non-aggressive low-poly fisherman rowing peacefully around the pond.
 * Can be rammed/attacked by the player fish until the boat takes on water and sinks.
 */
export class FishermanBoat {
  public readonly group = new THREE.Group();
  public state: BoatState = 'patrolling';
  public readonly maxHp = 3;
  public hp = 3;
  public readonly collisionRadius = 1.55;

  private readonly hullGroup = new THREE.Group();
  private readonly fishermanGroup = new THREE.Group();
  private readonly rodPivot = new THREE.Group();
  private readonly bobberMesh: THREE.Mesh;
  private readonly lineMesh: THREE.Mesh;
  private readonly foamRing: THREE.Mesh;
  private readonly capFloatGroup: THREE.Group;
  private readonly telegraphGroup = new THREE.Group();
  private readonly telegraphRing: THREE.Mesh;
  private readonly telegraphFill: THREE.Mesh;
  private readonly telegraphRingMat: THREE.MeshBasicMaterial;
  private readonly telegraphFillMat: THREE.MeshBasicMaterial;

  private readonly flashMaterials: THREE.MeshStandardMaterial[] = [];

  private patrolAngle = -0.8;
  private heading = 0;
  private hitCooldown = 0;
  private hitFlashTimer = 0;
  private recoilVel = new THREE.Vector3();
  private rockImpulse = 0;
  private sinkProgress = 0;
  private respawnTimer = 0;
  private rippleTimer = 0;

  // Territorial close-range attack state (never chases player)
  private attackPhase: AttackPhase = 'idle';
  private attackTimer = 0;
  private readonly attackTriggerRange = 4.7;
  private readonly strikeRadius = 1.45;
  private readonly windupDuration = 0.68;
  private readonly strikeDuration = 0.24;
  private readonly cooldownDuration = 1.45;
  private readonly strikeTarget = new THREE.Vector3();
  private strikeDelivered = false;

  constructor(private readonly waterLevel: number) {
    // Build hull, fisherman, rod, foam ring, and floating straw hat
    this.buildHull();
    this.buildFisherman();

    const { bobber, line } = this.buildFishingLine();
    this.bobberMesh = bobber;
    this.lineMesh = line;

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
    this.group.add(this.bobberMesh);
    this.group.add(this.lineMesh);
    this.group.add(this.capFloatGroup);
    this.group.add(this.telegraphGroup);

    this.placeOnPatrol(0);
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
      // Stretch lengthwise along Z and pinch bow/stern into boat points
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

    // Resting low-poly oars along the sides
    const oarMat = this.createFlashMaterial({ color: PALETTE.boatWoodLight });
    for (const side of [-1, 1]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.65, 5), oarMat);
      shaft.rotation.z = side * 1.18;
      shaft.rotation.y = side * 0.25;
      shaft.position.set(side * 0.78, 0.52, -0.25);
      shaft.castShadow = true;
      this.hullGroup.add(shaft);

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.44), oarMat);
      blade.position.set(side * 1.45, 0.2, -0.45);
      blade.rotation.z = side * 0.35;
      blade.rotation.y = side * 0.25;
      this.hullGroup.add(blade);
    }
  }

  private createTruckerCapGroup(): THREE.Group {
    const cap = new THREE.Group();
    const capMat = this.createFlashMaterial({ vertexColors: true, roughness: 0.7 });

    // Bright orange baseball/trucker cap crown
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

    // Tiny cream logo patch on front of cap
    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.04),
      this.createFlashMaterial({ color: PALETTE.undershirtWhite, roughness: 0.6 })
    );
    patch.position.set(0, 0.09, 0.24);
    cap.add(patch);

    // Forward-projecting curved orange visor brim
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

    // Seated navy-blue jeans legs on the bench
    const jeansMat = this.createFlashMaterial({ color: PALETTE.jeansNavy, roughness: 0.8 });
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.36), jeansMat);
      thigh.position.set(side * 0.13, 0.08, 0.16);
      this.fishermanGroup.add(thigh);
    }

    // Wiry torso: white undershirt peeking out the center
    const undershirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.23, 0.62, 6),
      this.createFlashMaterial({ color: PALETTE.undershirtWhite, roughness: 0.78 })
    );
    undershirt.position.y = 0.36;
    undershirt.castShadow = true;
    this.fishermanGroup.add(undershirt);

    // Unbuttoned pale maroon/brownish short-sleeve outer shirt panels (left, right, back)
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
    backPanel.position.set(0, 0.36, -0.08);
    backPanel.castShadow = true;
    this.fishermanGroup.add(backPanel);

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
      frontFlap.position.set(side * 0.16, 0.36, 0.11);
      frontFlap.castShadow = true;
      this.fishermanGroup.add(frontFlap);
    }

    // Lean low-poly head & angular jawline
    const head = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.22, 0),
      this.createFlashMaterial({ color: PALETTE.fishermanSkin, roughness: 0.75 })
    );
    head.scale.set(0.88, 1.08, 0.94);
    head.position.set(0, 0.85, 0.03);
    head.castShadow = true;
    this.fishermanGroup.add(head);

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
      lens.position.set(side * 0.095, 0.86, 0.2);
      lens.rotation.y = side * 0.16;
      this.fishermanGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.04), frameMat);
    bridge.position.set(0, 0.9, 0.21);
    this.fishermanGroup.add(bridge);

    // Tiny signature cigarette with glowing ember tip at the corner of his mouth
    const cigGroup = new THREE.Group();
    cigGroup.position.set(-0.08, 0.73, 0.21);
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
    this.fishermanGroup.add(cigGroup);

    // Iconic bright orange Mack-style trucker baseball cap
    const cap = this.createTruckerCapGroup();
    cap.position.set(0, 1.0, 0.02);
    cap.rotation.x = -0.05;
    this.fishermanGroup.add(cap);

    // Arms reaching forward (maroon short sleeve + bare forearm holding the rod)
    const sleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.22),
      this.createFlashMaterial({ color: PALETTE.shirtMaroonLight })
    );
    sleeve.position.set(0.24, 0.52, 0.12);
    sleeve.rotation.y = -0.15;
    this.fishermanGroup.add(sleeve);

    const forearm = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.28),
      this.createFlashMaterial({ color: PALETTE.fishermanSkin })
    );
    forearm.position.set(0.26, 0.5, 0.32);
    forearm.rotation.y = -0.18;
    this.fishermanGroup.add(forearm);

    // Slender fishing rod extending off the starboard bow
    this.rodPivot.position.set(0.26, 0.5, 0.36);
    const rodGeo = applyVertexGradient(
      new THREE.CylinderGeometry(0.018, 0.042, 2.35, 5),
      PALETTE.boatWoodDark,
      PALETTE.rockLight,
      'y',
      0.02
    );
    const rod = new THREE.Mesh(
      rodGeo,
      this.createFlashMaterial({ vertexColors: true })
    );
    rod.position.set(0.32, 0.72, 0.85);
    rod.rotation.x = 0.82;
    rod.rotation.z = -0.26;
    rod.castShadow = true;
    this.rodPivot.add(rod);
    this.fishermanGroup.add(this.rodPivot);
  }

  private buildFishingLine(): { bobber: THREE.Mesh; line: THREE.Mesh } {
    const bobberGeo = applyVertexGradient(
      new THREE.OctahedronGeometry(0.13, 0),
      PALETTE.foam,
      PALETTE.bobberRed,
      'y',
      0.02
    );
    const bobber = new THREE.Mesh(
      bobberGeo,
      createLowPolyMaterial({ vertexColors: true, roughness: 0.35 })
    );

    const lineGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4);
    const line = new THREE.Mesh(
      lineGeo,
      new THREE.MeshBasicMaterial({
        color: PALETTE.foam,
        transparent: true,
        opacity: 0.65,
      })
    );
    return { bobber, line };
  }

  private computePatrolTarget(angle: number): { x: number; z: number } {
    // Gentle wide figure-oval around open pond water
    const x = Math.cos(angle) * 5.2 + Math.sin(angle * 2) * 1.1;
    const z = Math.sin(angle) * 4.4 - 0.5;
    return { x, z };
  }

  private placeOnPatrol(angle: number): void {
    const pos = this.computePatrolTarget(angle);
    const ahead = this.computePatrolTarget(angle + 0.08);
    this.group.position.set(pos.x, this.waterLevel, pos.z);
    this.heading = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
    this.hullGroup.rotation.set(0, this.heading, 0);
    this.foamRing.rotation.y = this.heading;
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
    this.recoilVel.set(0, 0, 0);
    this.patrolAngle = -0.8;
    this.placeOnPatrol(this.patrolAngle);
    this.hullGroup.visible = true;
    this.hullGroup.position.y = 0;
    this.hullGroup.rotation.set(0, this.heading, 0);
    this.bobberMesh.visible = true;
    this.lineMesh.visible = true;
    this.capFloatGroup.visible = false;
    this.capFloatGroup.scale.setScalar(1);
    this.telegraphGroup.visible = false;
    this.foamRing.visible = true;
    (this.foamRing.material as THREE.MeshBasicMaterial).opacity = 0.62;
  }

  /**
   * Attempts to damage the boat when the player fish performs an attack nearby.
   */
  public tryDamage(
    attackerPos: THREE.Vector3,
    attackHeading: number,
    reachRadius: number
  ): BoatDamageResult {
    const noHit: BoatDamageResult = { hit: false, sunk: false, impactX: 0, impactZ: 0 };
    if (!this.isTargetable || this.hitCooldown > 0) return noHit;

    // Check distance from fish snout/lunge point to boat center
    const snoutX = attackerPos.x + Math.sin(attackHeading) * 0.85;
    const snoutZ = attackerPos.z + Math.cos(attackHeading) * 0.85;
    const dist = Math.hypot(snoutX - this.group.position.x, snoutZ - this.group.position.z);
    const hitDist = this.collisionRadius + reachRadius;

    if (dist > hitDist) return noHit;

    this.hp = Math.max(0, this.hp - 1);
    this.hitCooldown = 0.52;
    this.hitFlashTimer = 0.2;
    this.rockImpulse = 0.42;

    // Knock the boat gently away from the impact direction
    const pushX = this.group.position.x - attackerPos.x;
    const pushZ = this.group.position.z - attackerPos.z;
    const pushLen = Math.max(0.01, Math.hypot(pushX, pushZ));
    this.recoilVel.set((pushX / pushLen) * 3.8, 0, (pushZ / pushLen) * 3.8);

    const impactX = THREE.MathUtils.lerp(this.group.position.x, snoutX, 0.5);
    const impactZ = THREE.MathUtils.lerp(this.group.position.z, snoutZ, 0.5);

    if (this.hp <= 0) {
      this.state = 'sinking';
      this.attackPhase = 'idle';
      this.telegraphGroup.visible = false;
      this.sinkProgress = 0;
      this.bobberMesh.visible = false;
      this.lineMesh.visible = false;
      this.capFloatGroup.visible = true;
      this.capFloatGroup.position.set(0.15, 0.12, 0.1);
      this.capFloatGroup.rotation.set(0.08, this.heading, 0.1);
      return { hit: true, sunk: true, impactX, impactZ };
    }

    return { hit: true, sunk: false, impactX, impactZ };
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
      this.patrolAngle += dt * 0.22;
      const target = this.computePatrolTarget(this.patrolAngle);

      // Move smoothly toward patrol point + apply hit recoil
      const prevX = this.group.position.x;
      const prevZ = this.group.position.z;

      this.group.position.x = THREE.MathUtils.lerp(prevX, target.x, Math.min(1, dt * 1.15));
      this.group.position.z = THREE.MathUtils.lerp(prevZ, target.z, Math.min(1, dt * 1.15));
      this.group.position.addScaledVector(this.recoilVel, dt);
      this.recoilVel.multiplyScalar(Math.exp(-5.5 * dt));

      // Keep boat cleanly inside pond and clear of boulders
      const r = Math.hypot(this.group.position.x, this.group.position.z);
      const maxR = swimRadius - 1.3;
      if (r > maxR) {
        this.group.position.x = (this.group.position.x / r) * maxR;
        this.group.position.z = (this.group.position.z / r) * maxR;
      }
      for (const obs of obstacles) {
        const ox = this.group.position.x - obs.x;
        const oz = this.group.position.z - obs.z;
        const d = Math.hypot(ox, oz);
        const minD = obs.radius + this.collisionRadius + 0.35;
        if (d < minD && d > 0.001) {
          this.group.position.x += (ox / d) * (minD - d);
          this.group.position.z += (oz / d) * (minD - d);
        }
      }

      // Smooth boat heading toward direction of travel
      const dx = this.group.position.x - prevX;
      const dz = this.group.position.z - prevZ;
      if (Math.hypot(dx, dz) > 0.002) {
        const desiredHeading = Math.atan2(dx, dz);
        let diff = desiredHeading - this.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heading += diff * Math.min(1, dt * 2.8);
      }

      // Damage list (takes on more water & tilts as HP drops)
      const damageRatio = (this.maxHp - this.hp) / this.maxHp;
      const draftOffset = -damageRatio * 0.22;
      this.rockImpulse *= Math.exp(-3.6 * dt);

      const bob = Math.sin(time * 2.2) * 0.055;
      this.hullGroup.position.y = draftOffset + bob;
      this.hullGroup.rotation.y = this.heading;
      this.hullGroup.rotation.z =
        damageRatio * 0.2 +
        Math.sin(time * 1.9) * (0.04 + damageRatio * 0.06) +
        Math.sin(time * 14) * this.rockImpulse;
      this.hullGroup.rotation.x =
        -damageRatio * 0.08 + Math.cos(time * 1.6) * 0.035;

      // Territorial close-range lure slam attack (never deviates from patrol to chase!)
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
          // Lock target spot near player's current position (clamped to rod reach around boat)
          const dxP = playerPos.x - this.group.position.x;
          const dzP = playerPos.z - this.group.position.z;
          const clampedD = Math.min(distToPlayer, this.attackTriggerRange - 0.35);
          const norm = Math.max(0.001, distToPlayer);
          this.strikeTarget.set(
            this.group.position.x + (dxP / norm) * clampedD,
            this.waterLevel + 0.055,
            this.group.position.z + (dzP / norm) * clampedD
          );
          this.telegraphGroup.visible = true;
          onWindupStart();
        }
      } else if (this.attackPhase === 'windup') {
        this.attackTimer -= dt;
        const p = THREE.MathUtils.clamp(1 - this.attackTimer / this.windupDuration, 0, 1);
        // Position telegraph in boat-local coordinates so it stays locked to the pond water spot
        this.telegraphGroup.position.set(
          this.strikeTarget.x - this.group.position.x,
          0.055,
          this.strikeTarget.z - this.group.position.z
        );
        this.telegraphRingMat.opacity = 0.45 + p * 0.5;
        this.telegraphFillMat.opacity = 0.14 + p * 0.28;
        this.telegraphFill.scale.setScalar(0.25 + p * 0.75);
        this.telegraphRing.scale.setScalar(1.08 - p * 0.08);

        if (this.attackTimer <= 0) {
          this.attackPhase = 'strike';
          this.attackTimer = this.strikeDuration;
        }
      } else if (this.attackPhase === 'strike') {
        this.attackTimer -= dt;
        if (!this.strikeDelivered) {
          this.strikeDelivered = true;
          onRipple(this.strikeTarget.x, this.strikeTarget.z, true);
          onStrike({
            x: this.strikeTarget.x,
            z: this.strikeTarget.z,
            radius: this.strikeRadius,
          });
        }
        const fade = THREE.MathUtils.clamp(this.attackTimer / this.strikeDuration, 0, 1);
        this.telegraphGroup.position.set(
          this.strikeTarget.x - this.group.position.x,
          0.055,
          this.strikeTarget.z - this.group.position.z
        );
        this.telegraphRingMat.opacity = fade * 0.9;
        this.telegraphFillMat.opacity = fade * 0.4;

        if (this.attackTimer <= 0) {
          this.attackPhase = 'cooldown';
          this.attackTimer = this.cooldownDuration;
          this.telegraphGroup.visible = false;
        }
      } else if (this.attackPhase === 'cooldown') {
        this.attackTimer -= dt;
        if (this.attackTimer <= 0) {
          this.attackPhase = 'idle';
        }
      }

      // Animate fishing rod & bobber based on idle fishing vs. windup/strike whip
      let rodPitch = Math.sin(time * 2.4) * 0.04;
      let bobberLocal = new THREE.Vector3(1.15, 0.04 + Math.sin(time * 3.8) * 0.045, 2.35)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.heading);

      if (this.attackPhase === 'windup') {
        const p = THREE.MathUtils.clamp(1 - this.attackTimer / this.windupDuration, 0, 1);
        rodPitch = THREE.MathUtils.lerp(0, -0.88, p); // Dale pulls rod back overhead
        bobberLocal.set(
          (this.strikeTarget.x - this.group.position.x) * 0.35,
          1.45 + p * 0.9,
          (this.strikeTarget.z - this.group.position.z) * 0.35
        );
      } else if (this.attackPhase === 'strike') {
        rodPitch = 0.52; // Snaps rod forward into the water
        bobberLocal.set(
          this.strikeTarget.x - this.group.position.x,
          0.02,
          this.strikeTarget.z - this.group.position.z
        );
      }

      this.rodPivot.rotation.x = rodPitch;
      const rodTipLocal = new THREE.Vector3(0.95, 2.25 - rodPitch * 0.7, 1.95 + rodPitch * 0.4);
      rodTipLocal.applyEuler(this.hullGroup.rotation).add(this.hullGroup.position);

      this.bobberMesh.position.copy(bobberLocal);

      // Connect rod tip to bobber with fishing line
      const lineVec = new THREE.Vector3().subVectors(this.bobberMesh.position, rodTipLocal);
      const lineLen = lineVec.length();
      this.lineMesh.position.copy(rodTipLocal).addScaledVector(lineVec, 0.5);
      this.lineMesh.scale.set(1, Math.max(0.05, lineLen), 1);
      this.lineMesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        lineVec.normalize()
      );

      this.foamRing.visible = true;
      this.foamRing.rotation.y = this.heading;
      const foamPulse = 1 + Math.sin(time * 2.3) * 0.04;
      this.foamRing.scale.set(foamPulse, 1, foamPulse);

      // Emit occasional gentle wake ripple
      this.rippleTimer += dt;
      if (this.rippleTimer > (this.hp === 1 ? 0.55 : 1.25)) {
        this.rippleTimer = 0;
        onRipple(this.group.position.x, this.group.position.z, this.hp === 1);
      }
      return;
    }

    if (this.state === 'sinking') {
      this.sinkProgress += dt * 0.42;
      const t = Math.min(1, this.sinkProgress);
      const easeIn = t * t;

      // Dramatic bow-up list as boat sinks beneath the turquoise water
      this.hullGroup.position.y = THREE.MathUtils.lerp(-0.15, -3.1, easeIn);
      this.hullGroup.rotation.x = THREE.MathUtils.lerp(-0.1, -0.78, t);
      this.hullGroup.rotation.z = THREE.MathUtils.lerp(0.2, 0.65, t) + Math.sin(time * 9) * 0.05;
      this.foamRing.scale.setScalar(1 + t * 1.1);
      (this.foamRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.62 * (1 - t));

      // Orange trucker cap bobs gently on the surface before fading away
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

    // Respawning: peaceful breather, then a fresh fisherman rows back in
    this.respawnTimer -= dt;
    if (this.respawnTimer <= 0) {
      this.hp = this.maxHp;
      this.state = 'patrolling';
      this.patrolAngle += Math.PI;
      this.placeOnPatrol(this.patrolAngle);
      this.hullGroup.visible = true;
      this.hullGroup.position.y = -0.35;
      this.hullGroup.rotation.set(0, this.heading, 0);
      this.bobberMesh.visible = true;
      this.lineMesh.visible = true;
      this.capFloatGroup.scale.setScalar(1);
      this.foamRing.visible = true;
      (this.foamRing.material as THREE.MeshBasicMaterial).opacity = 0.62;
      onRipple(this.group.position.x, this.group.position.z, true);
    }
  }
}
