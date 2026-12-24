import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import {
  buildChefTakoRig,
  buildCounterJawsDisplay,
  buildCounterMakiBoard,
  buildMakiMesh,
  type ChefTakoRig,
} from '../assets/squidModel';
import { disposeObject3D } from '../utils/dispose';
import type { PondObstacle } from './enemy';

/**
 * Pond-edge wooden sushi stall run by Chef Tako (built via shared squidModel.ts).
 * Placement is driven by the active LevelDefinition.
 */
export class SushiShop {
  public readonly group = new THREE.Group();
  public readonly obstacle: PondObstacle;
  public readonly zoneCenter = new THREE.Vector3();
  /** Auto-enter trigger radius matching the glowing circle in front of the stall. */
  public readonly zoneRadius = 1.5;
  /** Wider greeting radius where Chef Tako waves as the player approaches. */
  private readonly greetRadius = 3.2;

  private readonly stallGroup = new THREE.Group();
  private readonly takoRig: ChefTakoRig;
  private readonly lanterns: THREE.Group[] = [];
  private readonly zoneRing: THREE.Mesh;
  private readonly zoneRingMat: THREE.MeshBasicMaterial;
  private readonly zoneInner: THREE.Mesh;
  private readonly zoneInnerMat: THREE.MeshBasicMaterial;

  private playerInRange = false;
  private excitement = 0;

  constructor(private readonly waterLevel: number, placement: { x: number; z: number }) {
    const { x: stallX, z: stallZ } = placement;
    const facingYaw = Math.atan2(-stallX, -stallZ);

    this.stallGroup.position.set(stallX, this.waterLevel, stallZ);
    this.stallGroup.rotation.y = facingYaw;
    this.group.add(this.stallGroup);

    this.obstacle = { x: stallX, z: stallZ, radius: 1.75 };

    const forwardX = Math.sin(facingYaw);
    const forwardZ = Math.cos(facingYaw);
    this.zoneCenter.set(stallX + forwardX * 2.45, this.waterLevel, stallZ + forwardZ * 2.45);

    this.buildShack();
    this.buildCounterDisplays();

    this.takoRig = buildChefTakoRig({ lowerTentaclesForward: false });
    this.takoRig.root.position.set(0, 1.02, -0.08);
    this.stallGroup.add(this.takoRig.root);

    // Glowing floating water zone ring in front of the counter
    const ringGeo = new THREE.RingGeometry(1.15, 1.38, 16);
    ringGeo.rotateX(-Math.PI / 2);
    this.zoneRingMat = new THREE.MeshBasicMaterial({
      color: PALETTE.lanternGlow,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.zoneRing = new THREE.Mesh(ringGeo, this.zoneRingMat);
    this.zoneRing.position.set(this.zoneCenter.x, this.waterLevel + 0.045, this.zoneCenter.z);
    this.group.add(this.zoneRing);

    const innerGeo = new THREE.CircleGeometry(1.12, 16);
    innerGeo.rotateX(-Math.PI / 2);
    this.zoneInnerMat = new THREE.MeshBasicMaterial({
      color: PALETTE.grassTop,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    });
    this.zoneInner = new THREE.Mesh(innerGeo, this.zoneInnerMat);
    this.zoneInner.position.set(this.zoneCenter.x, this.waterLevel + 0.04, this.zoneCenter.z);
    this.group.add(this.zoneInner);
  }

  public isPlayerInRange(playerPos: THREE.Vector3, margin = 0): boolean {
    return (
      Math.hypot(playerPos.x - this.zoneCenter.x, playerPos.z - this.zoneCenter.z) <=
      this.zoneRadius + margin
    );
  }

  private buildShack(): void {
    const woodMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.82 });
    const darkWoodMat = createLowPolyMaterial({ color: PALETTE.shackWoodDark, roughness: 0.86 });

    // Pier stilts rooted into the pond bed
    for (const sx of [-1.15, 1.15]) {
      for (const sz of [-0.75, 0.78]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.13, 2.25, 6),
          darkWoodMat
        );
        post.position.set(sx, -0.78, sz);
        post.castShadow = true;
        this.stallGroup.add(post);
      }
    }

    // Wooden pier deck
    const deck = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(2.75, 0.22, 2.05),
        PALETTE.shackWoodDark,
        PALETTE.shackWood,
        'y',
        0.04
      ),
      woodMat
    );
    deck.position.set(0, 0.28, 0.02);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.stallGroup.add(deck);

    // Waterline foam collar
    const foamGeo = new THREE.RingGeometry(1.35, 1.62, 8);
    foamGeo.rotateX(-Math.PI / 2);
    foamGeo.scale(1.15, 1, 0.82);
    const pierFoam = new THREE.Mesh(
      foamGeo,
      new THREE.MeshBasicMaterial({
        color: PALETTE.foam,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    pierFoam.position.set(0, 0.03, 0.05);
    this.stallGroup.add(pierFoam);

    // Front serving counter
    const counterBase = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(2.3, 0.68, 0.56),
        PALETTE.shackWoodDark,
        PALETTE.shackWood,
        'y',
        0.04
      ),
      woodMat
    );
    counterBase.position.set(0, 0.72, 0.64);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    this.stallGroup.add(counterBase);

    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.11, 0.68),
      createLowPolyMaterial({ color: PALETTE.boatWoodLight, roughness: 0.72 })
    );
    counterTop.position.set(0, 1.09, 0.66);
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    this.stallGroup.add(counterTop);

    const backWall = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(2.38, 1.35, 0.14),
        PALETTE.shackWoodDark,
        PALETTE.shackWood,
        'y',
        0.04
      ),
      woodMat
    );
    backWall.position.set(0, 1.06, -0.84);
    backWall.castShadow = true;
    this.stallGroup.add(backWall);

    // Corner timber columns
    for (const sx of [-1.14, 1.14]) {
      for (const sz of [-0.82, 0.72]) {
        const colH = sz > 0 ? 2.15 : 1.92;
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, colH, 0.14), darkWoodMat);
        col.position.set(sx, 0.38 + colH * 0.5, sz);
        col.castShadow = true;
        this.stallGroup.add(col);
      }
    }

    // Striped red & cream sloped awning roof
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, 2.52, -0.02);
    roofGroup.rotation.x = -0.14;
    this.stallGroup.add(roofGroup);

    const stripeCount = 7;
    const roofWidth = 3.0;
    const stripeW = roofWidth / stripeCount;
    const redRoofMat = createLowPolyMaterial({ color: PALETTE.shackRoof, roughness: 0.68 });
    const whiteRoofMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.65 });

    for (let i = 0; i < stripeCount; i++) {
      const x = -roofWidth * 0.5 + stripeW * (i + 0.5);
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(stripeW + 0.01, 0.15, 2.32),
        i % 2 === 0 ? redRoofMat : whiteRoofMat
      );
      panel.position.set(x, 0, 0);
      panel.castShadow = true;
      roofGroup.add(panel);
    }

    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.12, 0.14), darkWoodMat);
    beam.position.set(0, -0.06, 1.12);
    roofGroup.add(beam);

    // Noren curtain flaps
    for (let i = 0; i < 4; i++) {
      const flapX = -0.96 + i * 0.64;
      const flap = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.34, 0.04),
        createLowPolyMaterial({
          color: i % 2 === 0 ? PALETTE.shackRoof : PALETTE.noriDark,
          roughness: 0.72,
        })
      );
      flap.position.set(flapX, 2.18, 0.94);
      flap.castShadow = true;
      this.stallGroup.add(flap);
    }

    // Maki signboard emblem
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.42, 0.08),
      createLowPolyMaterial({ color: PALETTE.boatWoodLight, roughness: 0.75 })
    );
    signBoard.position.set(0, 2.74, 0.92);
    signBoard.castShadow = true;
    this.stallGroup.add(signBoard);

    const signMaki = buildMakiMesh(0.14, 0.11);
    signMaki.rotation.x = Math.PI / 2;
    signMaki.position.set(0, 2.74, 0.99);
    this.stallGroup.add(signMaki);

    // Swaying warm paper chochin lanterns
    const lanternMat = createLowPolyMaterial({
      color: PALETTE.lanternGlow,
      emissive: PALETTE.lanternGlow,
      emissiveIntensity: 0.72,
      roughness: 0.4,
    });
    const capMat = createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.7 });

    for (const side of [-1, 1]) {
      const lPivot = new THREE.Group();
      lPivot.position.set(side * 1.24, 2.34, 0.96);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 4), capMat);
      cord.position.y = -0.12;
      lPivot.add(cord);

      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), lanternMat);
      body.scale.set(0.88, 1.22, 0.88);
      body.position.y = -0.34;
      lPivot.add(body);

      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.05, 6), capMat);
      topCap.position.y = -0.18;
      lPivot.add(topCap);

      const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.05, 6), capMat);
      botCap.position.y = -0.5;
      lPivot.add(botCap);

      this.stallGroup.add(lPivot);
      this.lanterns.push(lPivot);
    }

    const counterLight = new THREE.PointLight(PALETTE.lanternGlow, 1.15, 6.2, 1.8);
    counterLight.position.set(0, 2.0, 1.15);
    this.stallGroup.add(counterLight);
  }

  private buildCounterDisplays(): void {
    const makiBoard = buildCounterMakiBoard();
    makiBoard.position.set(-0.66, 1.18, 0.68);
    makiBoard.rotation.y = 0.12;
    this.stallGroup.add(makiBoard);

    const jawStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.08, 0.32),
      createLowPolyMaterial({ color: PALETTE.shackWoodDark, roughness: 0.8 })
    );
    jawStand.position.set(0.7, 1.18, 0.68);
    jawStand.rotation.y = -0.15;
    this.stallGroup.add(jawStand);

    const displayJaws = buildCounterJawsDisplay();
    displayJaws.position.set(0.7, 1.29, 0.6);
    displayJaws.rotation.y = -0.25;
    this.stallGroup.add(displayJaws);
  }

  public update(dt: number, time: number, playerPos: THREE.Vector3, playerAlive: boolean): boolean {
    const dist = Math.hypot(playerPos.x - this.zoneCenter.x, playerPos.z - this.zoneCenter.z);
    this.playerInRange = playerAlive && dist <= this.zoneRadius;
    const targetExc = playerAlive && dist <= this.greetRadius ? 1 : 0;
    this.excitement = THREE.MathUtils.lerp(
      this.excitement,
      targetExc,
      1 - Math.exp(-6.0 * dt)
    );

    const { root, headPivot, waveArmPivot, knifeArmPivot, sideTentacles, lowerTentacles } =
      this.takoRig;

    root.position.y =
      1.02 + Math.sin(time * (2.8 + this.excitement * 2.4)) * (0.045 + this.excitement * 0.03);
    headPivot.rotation.z = Math.sin(time * 2.2) * 0.07;
    headPivot.rotation.x = Math.sin(time * 3.1) * 0.04 + this.excitement * 0.08;

    const waveSpeed = 3.2 + this.excitement * 6.5;
    const waveAmp = 0.18 + this.excitement * 0.42;
    waveArmPivot.rotation.z = Math.sin(time * waveSpeed) * waveAmp - this.excitement * 0.28;
    waveArmPivot.rotation.x = Math.cos(time * waveSpeed * 0.5) * 0.12;

    knifeArmPivot.rotation.x = Math.sin(time * 4.5) * 0.14 - 0.08;

    for (const st of sideTentacles) {
      const rate = 3.0 + this.excitement * 4.2;
      st.pivot.rotation.z = Math.sin(time * rate + st.side) * (0.18 + this.excitement * 0.16);
      st.pivot.rotation.y = Math.cos(time * (rate * 0.75) + st.side) * 0.18;
    }

    for (let i = 0; i < lowerTentacles.length; i++) {
      lowerTentacles[i].rotation.x = Math.sin(time * 3.2 + i * 1.1) * 0.18;
      lowerTentacles[i].rotation.z = Math.cos(time * 2.6 + i * 0.9) * 0.14;
    }

    for (let i = 0; i < this.lanterns.length; i++) {
      this.lanterns[i].rotation.z = Math.sin(time * 1.9 + i * 1.4) * 0.09;
      this.lanterns[i].rotation.x = Math.cos(time * 1.5 + i * 1.1) * 0.06;
    }

    const ringPulse =
      1 + Math.sin(time * (2.6 + this.excitement * 3.2)) * (0.05 + this.excitement * 0.04);
    this.zoneRing.scale.set(ringPulse, 1, ringPulse);
    this.zoneRingMat.opacity = 0.42 + this.excitement * 0.48;
    this.zoneInnerMat.opacity = 0.07 + this.excitement * 0.18;

    return this.playerInRange;
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}
