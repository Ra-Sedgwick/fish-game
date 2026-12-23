import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from './palette';
import type { PondObstacle } from './pond';

export type FishAppearance = 'koi' | 'catfish';

export interface SwimInput {
  forward: number; // -1..1
  turn: number; // -1..1 (left positive)
  dashPressed: boolean;
  attackPressed: boolean;
}

export interface FishStage {
  name: string;
  catfishName: string;
  scale: number;
  minScore: number;
}

export const FISH_STAGES: FishStage[] = [
  { name: 'Pond Fry', catfishName: 'Whisker Fry', scale: 1.08, minScore: 0 },
  { name: 'Sunburst Koi', catfishName: 'River Catfish', scale: 1.26, minScore: 5 },
  { name: 'Lotus Dart', catfishName: 'Mud Stalker', scale: 1.44, minScore: 12 },
  { name: 'Golden Carp', catfishName: 'Channel Titan', scale: 1.64, minScore: 22 },
  { name: 'Pond Sovereign', catfishName: 'Abyssal Catfish', scale: 1.85, minScore: 35 },
];

export function getFishStageName(stageIndex: number, appearance: FishAppearance): string {
  const stage = FISH_STAGES[THREE.MathUtils.clamp(stageIndex, 0, FISH_STAGES.length - 1)];
  return appearance === 'catfish' ? stage.catfishName : stage.name;
}

/**
 * Builds a smooth, rounded low-poly U-arch (horseshoe) steel jaw plate with beveled
 * corners so Iron Jaws hug the curved contour of the fish snout instead of looking boxy.
 */
export function createRoundedJawArchGeometry(
  outerRx: number,
  outerRz: number,
  rimWidth: number,
  thickness: number
): THREE.BufferGeometry {
  const innerRx = Math.max(0.03, outerRx - rimWidth);
  const innerRz = Math.max(0.03, outerRz - rimWidth * 0.92);
  const steps = 10;

  const shape = new THREE.Shape();
  // Outer rounded semi-elliptical horseshoe curve from left (-X) around snout (+Y -> +Z) to right (+X)
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI - (i / steps) * Math.PI;
    const x = Math.cos(a) * outerRx;
    const y = Math.sin(a) * outerRz;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  // Smooth inner horseshoe return curve
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI;
    const x = Math.cos(a) * innerRx;
    const y = Math.sin(a) * innerRz;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const bevel = Math.min(0.022, thickness * 0.34);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.015, thickness - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 8,
  });
  // Rotate so 2D +Y maps to 3D +Z (snout forward) and center vertically on Y = 0
  geo.rotateX(Math.PI / 2);
  geo.center();
  // Re-align back hinge edge near Z = 0 so the arch extends cleanly forward along +Z
  geo.computeBoundingBox();
  const minZ = geo.boundingBox!.min.z;
  geo.translate(0, 0, -minZ);
  return geo;
}

export class PlayerFish {
  public readonly group = new THREE.Group();
  public heading = 0; // radians, 0 faces +Z
  public speed = 0;
  public readonly maxHp = 5;
  public hp = 5;
  public appearance: FishAppearance = 'koi';
  public hasIronJaws = false;
  public dashCooldown = 0;
  public readonly dashDuration = 0.45;
  public readonly dashMaxCooldown = 1.6;

  private readonly modelRoot = new THREE.Group();
  private readonly koiBodyGroup = new THREE.Group();
  private readonly catfishBodyGroup = new THREE.Group();
  private readonly tailPivot = new THREE.Group();
  private readonly koiTailGroup = new THREE.Group();
  private readonly catfishTailGroup = new THREE.Group();
  private readonly leftFinPivot = new THREE.Group();
  private readonly rightFinPivot = new THREE.Group();
  private readonly koiFinMeshes: THREE.Object3D[] = [];
  private readonly catfishFinMeshes: THREE.Object3D[] = [];
  private readonly barbelPivots: { pivot: THREE.Group; side: number; baseYaw: number; amp: number }[] = [];
  private readonly ironJawsGroup = new THREE.Group();
  private readonly upperJawPivot = new THREE.Group();
  private readonly lowerJawPivot = new THREE.Group();
  private readonly attackArcMesh: THREE.Mesh;
  private readonly attackArcMat: THREE.MeshBasicMaterial;
  private readonly flashMaterials: THREE.MeshStandardMaterial[] = [];

  private swimPhase = 0;
  private dashTimer = 0;
  private attackTimer = 0;
  private attackCooldown = 0;
  private hurtInvulnTimer = 0;
  private hitFlashTimer = 0;
  private knockbackVel = new THREE.Vector3();
  private readonly attackDuration = 0.28;
  private readonly attackMaxCooldown = 0.52;
  private currentScale = FISH_STAGES[0].scale;
  private targetScale = FISH_STAGES[0].scale;
  private bankAngle = 0;
  private rippleAccumulator = 0;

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

    this.buildGeometry();
    this.modelRoot.add(this.attackArcMesh);
    this.group.add(this.modelRoot);
    this.group.position.set(0, -0.32, 2.2);
    this.heading = Math.PI; // Start facing into the pond
    this.group.rotation.y = this.heading;
    this.modelRoot.scale.setScalar(this.currentScale);
  }

  private buildGeometry(): void {
    this.buildKoiGeometry();
    this.buildCatfishGeometry();
    this.buildIronJawsGeometry();

    this.modelRoot.add(this.koiBodyGroup);
    this.modelRoot.add(this.catfishBodyGroup);
    this.modelRoot.add(this.leftFinPivot, this.rightFinPivot);

    this.tailPivot.position.set(0, 0, -0.68);
    this.tailPivot.add(this.koiTailGroup, this.catfishTailGroup);
    this.modelRoot.add(this.tailPivot);

    this.modelRoot.add(this.ironJawsGroup);

    this.setAppearance('koi');
    this.setIronJaws(false);
  }

  private buildKoiGeometry(): void {
    // 1. Torso: faceted diamond-tapered koi body (marigold top, warm cream belly)
    const bodyGeo = new THREE.OctahedronGeometry(0.55, 1);
    bodyGeo.scale(0.62, 0.72, 1.55);
    const bPos = bodyGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const z = bPos.getZ(i);
      const y = bPos.getY(i);
      if (z < 0) {
        const taper = 1 + z * 0.36;
        bPos.setX(i, bPos.getX(i) * Math.max(0.35, taper));
        bPos.setY(i, y * Math.max(0.45, taper));
      }
      if (y < 0) {
        bPos.setY(i, y * 0.82);
      }
    }

    const paintedBody = applyVertexGradient(
      bodyGeo,
      PALETTE.fishBelly,
      PALETTE.fishOrangeLight,
      'y',
      0.04
    );
    const bodyMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.48 });
    this.flashMaterials.push(bodyMat);
    const body = new THREE.Mesh(paintedBody, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    this.koiBodyGroup.add(body);

    // Warm deep-orange saddle band across the back (classic koi marking)
    const saddleGeo = new THREE.OctahedronGeometry(0.42, 0);
    saddleGeo.scale(0.74, 0.56, 0.92);
    const saddle = new THREE.Mesh(
      applyVertexGradient(saddleGeo, PALETTE.fishOrangeDeep, PALETTE.fishOrangeLight, 'y', 0.03),
      bodyMat
    );
    saddle.position.set(0, 0.17, 0.08);
    saddle.castShadow = true;
    this.koiBodyGroup.add(saddle);

    // 2. Cute inset square dark eyes
    const eyeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const eyeMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.25 });
    const eyeRingGeo = new THREE.BoxGeometry(0.11, 0.11, 0.05);
    const eyeRingMat = createLowPolyMaterial({ color: PALETTE.foam, roughness: 0.5 });

    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(eyeRingGeo, eyeRingMat);
      ring.position.set(side * 0.24, 0.09, 0.46);
      ring.rotation.y = side * 0.45;
      this.koiBodyGroup.add(ring);

      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.26, 0.09, 0.48);
      this.koiBodyGroup.add(eye);
    }

    // 3. Origami-style dorsal fin (cyan-to-gold gradient)
    const finMat = createLowPolyMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.42,
    });
    this.flashMaterials.push(finMat);
    const dorsalGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.24, 0.58, 3),
      PALETTE.fishFinBase,
      PALETTE.fishFinTip,
      'y',
      0.03
    );
    dorsalGeo.scale(0.22, 1, 1.35);
    const dorsal = new THREE.Mesh(dorsalGeo, finMat);
    dorsal.position.set(0, 0.42, -0.05);
    dorsal.rotation.x = -0.58;
    dorsal.castShadow = true;
    this.koiBodyGroup.add(dorsal);

    // 4. Swept pectoral fins
    const makeKoiPectoral = (side: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.27, -0.08, 0.16);
      const pGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.2, 0.55, 3),
        PALETTE.fishOrangeLight,
        PALETTE.fishFinTip,
        'y',
        0.03
      );
      pGeo.rotateZ(-side * Math.PI * 0.5);
      pGeo.scale(1, 0.2, 0.85);
      const fin = new THREE.Mesh(pGeo, finMat);
      fin.position.set(side * 0.22, -0.02, -0.08);
      fin.rotation.y = -side * 0.45;
      fin.castShadow = true;
      pivot.add(fin);
      return pivot;
    };

    const leftFin = makeKoiPectoral(1);
    const rightFin = makeKoiPectoral(-1);
    this.leftFinPivot.add(leftFin);
    this.rightFinPivot.add(rightFin);
    this.koiFinMeshes.push(leftFin, rightFin);

    // 5. Articulated wagging tail fin (two-lobed low-poly fan)
    const tailStemGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.22, 0.42, 4),
      PALETTE.fishOrangeDeep,
      PALETTE.fishOrangeLight,
      'z',
      0.03
    );
    tailStemGeo.rotateX(-Math.PI / 2);
    const tailStem = new THREE.Mesh(tailStemGeo, bodyMat);
    tailStem.position.z = -0.1;
    this.koiTailGroup.add(tailStem);

    for (const lobe of [-1, 1]) {
      const lobeGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.22, 0.62, 3),
        PALETTE.fishFinBase,
        PALETTE.fishFinTip,
        'y',
        0.04
      );
      lobeGeo.rotateX(-Math.PI / 2);
      lobeGeo.scale(0.22, 1.0, 1.0);
      const finLobe = new THREE.Mesh(lobeGeo, finMat);
      finLobe.position.set(0, lobe * 0.14, -0.34);
      finLobe.rotation.x = lobe * 0.42;
      finLobe.castShadow = true;
      this.koiTailGroup.add(finLobe);
    }
  }

  private buildCatfishGeometry(): void {
    // 1. Broad, flattened shovel-headed river catfish torso
    const bodyGeo = new THREE.OctahedronGeometry(0.56, 1);
    bodyGeo.scale(0.8, 0.56, 1.56);
    const pos = bodyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (z > 0.2) {
        // Broaden and slightly flatten the shovel-like catfish head
        const headT = Math.min(1, (z - 0.2) / 0.65);
        pos.setX(i, x * (1 + headT * 0.22));
        pos.setY(i, y * (1 - headT * 0.18));
      } else if (z < 0) {
        // Sleek muscular tail taper
        const taper = 1 + z * 0.44;
        pos.setX(i, x * Math.max(0.28, taper));
        pos.setY(i, y * Math.max(0.45, taper));
      }
      if (y < 0) {
        pos.setY(i, y * 0.72);
      }
    }

    const catMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.45 });
    this.flashMaterials.push(catMat);
    const body = new THREE.Mesh(
      applyVertexGradient(bodyGeo, PALETTE.catfishBelly, PALETTE.catfishTop, 'y', 0.04),
      catMat
    );
    body.castShadow = true;
    body.receiveShadow = true;
    this.catfishBodyGroup.add(body);

    // Sleek dark dorsal crest along back
    const crestGeo = new THREE.OctahedronGeometry(0.4, 0);
    crestGeo.scale(0.82, 0.42, 1.05);
    const crest = new THREE.Mesh(
      applyVertexGradient(crestGeo, PALETTE.catfishMid, PALETTE.catfishTop, 'y', 0.03),
      catMat
    );
    crest.position.set(0, 0.14, 0.05);
    this.catfishBodyGroup.add(crest);

    // Wide-set amber-ringed dark catfish eyes
    const eyeMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.2 });
    const eyeRingMat = createLowPolyMaterial({ color: PALETTE.pelletCore, roughness: 0.45 });
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), eyeRingMat);
      ring.position.set(side * 0.31, 0.12, 0.42);
      ring.rotation.y = side * 0.35;
      this.catfishBodyGroup.add(ring);

      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), eyeMat);
      eye.position.set(side * 0.33, 0.12, 0.44);
      this.catfishBodyGroup.add(eye);
    }

    // Signature articulated Catfish whiskers (2 long sweeping barbels + 4 chin barbels)
    const whiskerMat = createLowPolyMaterial({
      color: PALETTE.catfishWhisker,
      roughness: 0.5,
    });
    this.flashMaterials.push(whiskerMat);

    for (const side of [-1, 1]) {
      // Long sweeping maxillary whisker
      const mainPivot = new THREE.Group();
      mainPivot.position.set(side * 0.32, 0.0, 0.66);

      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, 0.56, 4), whiskerMat);
      seg1.rotation.z = -side * Math.PI * 0.46;
      seg1.rotation.y = -side * 0.42;
      seg1.position.set(side * 0.24, -0.02, -0.08);
      mainPivot.add(seg1);

      const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.48, 4), whiskerMat);
      seg2.rotation.z = -side * Math.PI * 0.48;
      seg2.rotation.y = -side * 0.85;
      seg2.position.set(side * 0.56, -0.05, -0.32);
      mainPivot.add(seg2);

      this.catfishBodyGroup.add(mainPivot);
      this.barbelPivots.push({ pivot: mainPivot, side, baseYaw: 0, amp: 0.2 });

      // Two shorter chin barbels per side
      for (let b = 0; b < 2; b++) {
        const chinPivot = new THREE.Group();
        chinPivot.position.set(side * (0.12 + b * 0.11), -0.1, 0.66 - b * 0.05);
        const chinBarbel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.02, 0.32 + b * 0.08, 4),
          whiskerMat
        );
        chinBarbel.rotation.z = -side * 1.05;
        chinBarbel.rotation.x = 0.45;
        chinBarbel.position.set(side * 0.12, -0.07, -0.04);
        chinPivot.add(chinBarbel);
        this.catfishBodyGroup.add(chinPivot);
        this.barbelPivots.push({ pivot: chinPivot, side, baseYaw: 0, amp: 0.14 });
      }
    }

    // Spiky river dorsal fin + tiny catfish adipose fin
    const catFinMat = createLowPolyMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.5,
    });
    this.flashMaterials.push(catFinMat);

    const dorsalGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.22, 0.62, 3),
      PALETTE.catfishFin,
      PALETTE.catfishWhisker,
      'y',
      0.03
    );
    dorsalGeo.scale(0.24, 1, 1.15);
    const dorsal = new THREE.Mesh(dorsalGeo, catFinMat);
    dorsal.position.set(0, 0.36, 0.04);
    dorsal.rotation.x = -0.45;
    dorsal.castShadow = true;
    this.catfishBodyGroup.add(dorsal);

    const adipose = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.22, 3).scale(0.3, 1, 1.4),
      catFinMat
    );
    adipose.position.set(0, 0.18, -0.46);
    adipose.rotation.x = -0.65;
    this.catfishBodyGroup.add(adipose);

    // Broad flat catfish pectoral fins
    const makeCatPectoral = (side: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.36, -0.1, 0.18);
      const pGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.22, 0.56, 3),
        PALETTE.catfishFin,
        PALETTE.catfishMid,
        'y',
        0.03
      );
      pGeo.rotateZ(-side * Math.PI * 0.5);
      pGeo.scale(1, 0.18, 0.95);
      const fin = new THREE.Mesh(pGeo, catFinMat);
      fin.position.set(side * 0.22, -0.02, -0.08);
      fin.rotation.y = -side * 0.38;
      fin.castShadow = true;
      pivot.add(fin);
      return pivot;
    };

    const catLeft = makeCatPectoral(1);
    const catRight = makeCatPectoral(-1);
    this.leftFinPivot.add(catLeft);
    this.rightFinPivot.add(catRight);
    this.catfishFinMeshes.push(catLeft, catRight);

    // Sweeping forked catfish tail
    const stemGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.2, 0.44, 4),
      PALETTE.catfishFin,
      PALETTE.catfishTop,
      'z',
      0.03
    );
    stemGeo.rotateX(-Math.PI / 2);
    const stem = new THREE.Mesh(stemGeo, catMat);
    stem.position.z = -0.1;
    this.catfishTailGroup.add(stem);

    for (const lobe of [-1, 1]) {
      const lobeGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.18, 0.68, 3),
        PALETTE.catfishFin,
        PALETTE.catfishWhisker,
        'y',
        0.03
      );
      lobeGeo.rotateX(-Math.PI / 2);
      lobeGeo.scale(0.22, 1.0, 1.0);
      const finLobe = new THREE.Mesh(lobeGeo, catFinMat);
      finLobe.position.set(0, lobe * 0.16, -0.36);
      finLobe.rotation.x = lobe * 0.5;
      finLobe.castShadow = true;
      this.catfishTailGroup.add(finLobe);
    }
  }

  private buildIronJawsGeometry(): void {
    const steelMat = createLowPolyMaterial({
      color: PALETTE.ironLight,
      roughness: 0.22,
      metalness: 0.78,
    });
    const plateMat = createLowPolyMaterial({
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.68,
    });
    const boltMat = createLowPolyMaterial({
      color: PALETTE.ironDark,
      roughness: 0.4,
      metalness: 0.65,
    });
    this.flashMaterials.push(steelMat, plateMat);

    this.ironJawsGroup.position.set(0, -0.02, 0.56);

    // Rounded side hinge rivets bolted onto the cheeks
    for (const side of [-1, 1]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 8), boltMat);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(side * 0.24, 0, 0.02);
      this.ironJawsGroup.add(hinge);
    }

    // Upper rounded horseshoe steel jaw rim + curved row of gleaming iron fangs
    this.upperJawPivot.position.set(0, 0.04, 0.0);
    const upperPlateGeo = applyVertexGradient(
      createRoundedJawArchGeometry(0.25, 0.36, 0.11, 0.085),
      PALETTE.ironDark,
      PALETTE.ironMid,
      'y',
      0.03
    );
    const upperPlate = new THREE.Mesh(upperPlateGeo, plateMat);
    upperPlate.position.set(0, 0.045, 0.0);
    upperPlate.castShadow = true;
    this.upperJawPivot.add(upperPlate);

    const upperToothAngles = [-1.08, -0.54, 0, 0.54, 1.08];
    for (let i = 0; i < upperToothAngles.length; i++) {
      const a = upperToothAngles[i];
      const h = i === 1 || i === 3 ? 0.17 : i === 2 ? 0.15 : 0.135;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.042, h, 5), steelMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(Math.sin(a) * 0.21, -h * 0.28, Math.cos(a) * 0.31);
      tooth.castShadow = true;
      this.upperJawPivot.add(tooth);
    }
    this.ironJawsGroup.add(this.upperJawPivot);

    // Lower rounded horseshoe steel jaw rim + curved row of upward-pointing iron fangs
    this.lowerJawPivot.position.set(0, -0.05, 0.0);
    const lowerPlateGeo = applyVertexGradient(
      createRoundedJawArchGeometry(0.235, 0.33, 0.1, 0.08),
      PALETTE.ironDark,
      PALETTE.ironMid,
      'y',
      0.03
    );
    const lowerPlate = new THREE.Mesh(lowerPlateGeo, plateMat);
    lowerPlate.position.set(0, -0.042, 0.0);
    lowerPlate.castShadow = true;
    this.lowerJawPivot.add(lowerPlate);

    const lowerToothAngles = [-0.88, -0.32, 0.32, 0.88];
    for (let i = 0; i < lowerToothAngles.length; i++) {
      const a = lowerToothAngles[i];
      const h = i === 1 || i === 2 ? 0.155 : 0.135;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.039, h, 5), steelMat);
      tooth.position.set(Math.sin(a) * 0.195, h * 0.28, Math.cos(a) * 0.285);
      tooth.castShadow = true;
      this.lowerJawPivot.add(tooth);
    }
    this.ironJawsGroup.add(this.lowerJawPivot);
  }

  public setAppearance(appearance: FishAppearance): void {
    this.appearance = appearance;
    const isCatfish = appearance === 'catfish';
    this.koiBodyGroup.visible = !isCatfish;
    this.koiTailGroup.visible = !isCatfish;
    for (const m of this.koiFinMeshes) m.visible = !isCatfish;

    this.catfishBodyGroup.visible = isCatfish;
    this.catfishTailGroup.visible = isCatfish;
    for (const m of this.catfishFinMeshes) m.visible = isCatfish;

    // Fit Iron Jaws snugly to the broader catfish snout vs tapered koi snout
    this.ironJawsGroup.scale.set(isCatfish ? 1.24 : 1.0, isCatfish ? 0.94 : 1.0, 1.0);
    this.ironJawsGroup.position.set(0, isCatfish ? -0.04 : -0.02, isCatfish ? 0.6 : 0.56);
  }

  public setIronJaws(enabled: boolean): void {
    this.hasIronJaws = enabled;
    this.ironJawsGroup.visible = enabled;
    this.attackArcMat.color.setHex(enabled ? PALETTE.ironArc : PALETTE.attackArc);
  }

  public setTargetScale(scale: number): void {
    this.targetScale = scale;
  }

  public get isAlive(): boolean {
    return this.hp > 0;
  }

  public get isDashing(): boolean {
    return this.dashTimer > 0;
  }

  public get isAttacking(): boolean {
    return this.attackTimer > 0;
  }

  public get attackReach(): number {
    return (this.hasIronJaws ? 1.48 : 1.15) + this.currentScale * 0.4;
  }

  public get attackDamage(): number {
    return this.hasIronJaws ? 2 : 1;
  }

  public get dashReadyRatio(): number {
    if (this.dashCooldown <= 0) return 1;
    return THREE.MathUtils.clamp(1 - this.dashCooldown / this.dashMaxCooldown, 0, 1);
  }

  public takeDamage(amount: number, sourceX: number, sourceZ: number): { damaged: boolean; died: boolean } {
    if (!this.isAlive || this.hurtInvulnTimer > 0) {
      return { damaged: false, died: false };
    }
    this.hp = Math.max(0, this.hp - amount);
    this.hurtInvulnTimer = 1.05;
    this.hitFlashTimer = 0.26;

    // Knock fish away from the strike impact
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
    this.heading = Math.PI;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.attackCooldown = 0;
    this.attackTimer = 0;
    this.hurtInvulnTimer = 1.5;
    this.hitFlashTimer = 0;
    this.knockbackVel.set(0, 0, 0);
    this.bankAngle = 0;
    this.currentScale = FISH_STAGES[0].scale;
    this.targetScale = FISH_STAGES[0].scale;
    this.group.position.set(0, -0.32, 5.2);
    this.group.rotation.y = this.heading;
    this.modelRoot.rotation.set(0, 0, 0);
    this.modelRoot.scale.setScalar(this.currentScale);
    this.attackArcMesh.visible = false;
    for (const m of this.flashMaterials) {
      m.emissiveIntensity = 0;
    }
  }

  public update(
    dt: number,
    time: number,
    input: SwimInput,
    swimRadius: number,
    obstacles: PondObstacle[],
    onRipple: (x: number, z: number, strong: boolean) => void,
    onDashStart: () => void,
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
      this.attackArcMesh.visible = false;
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
      this.tailPivot.rotation.y = Math.sin(time * 1.4) * 0.08;
      return;
    }

    // Handle dash & basic attack triggers
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);

    if (input.attackPressed && this.attackCooldown <= 0) {
      this.attackTimer = this.attackDuration;
      this.attackCooldown = this.attackMaxCooldown;
      this.speed = Math.max(this.speed, 7.6);
      onRipple(this.group.position.x, this.group.position.z, true);
      onAttackStart();
    }

    if (input.dashPressed && this.dashCooldown <= 0) {
      this.dashTimer = this.dashDuration;
      this.dashCooldown = this.dashMaxCooldown;
      this.speed = Math.max(this.speed, 7.8);
      onRipple(this.group.position.x, this.group.position.z, true);
      onDashStart();
    }

    // Animate attack crescent shockwave & Iron Jaws chomp in front of the snout
    if (this.attackTimer > 0) {
      const progress = 1 - this.attackTimer / this.attackDuration;
      this.attackArcMesh.visible = true;
      const arcBoost = this.hasIronJaws ? 1.24 : 1.0;
      const scale = (0.75 + progress * 1.15) * arcBoost;
      this.attackArcMesh.scale.set(scale, 1, scale);
      this.attackArcMesh.position.z = 0.55 + progress * 0.48;
      this.attackArcMat.opacity = (1 - progress) * 0.92;

      if (this.hasIronJaws) {
        // Snap wide open on wind-up lunge, then clamp shut with a heavy chomp!
        const chompAngle =
          progress < 0.36
            ? THREE.MathUtils.lerp(0.08, 0.62, progress / 0.36)
            : THREE.MathUtils.lerp(0.62, 0.03, Math.min(1, (progress - 0.36) / 0.24));
        this.upperJawPivot.rotation.x = -chompAngle;
        this.lowerJawPivot.rotation.x = chompAngle;
      }
    } else {
      this.attackArcMesh.visible = false;
      if (this.hasIronJaws) {
        const idleGap = 0.06 + Math.sin(time * 3.4) * 0.025;
        this.upperJawPivot.rotation.x = THREE.MathUtils.lerp(
          this.upperJawPivot.rotation.x,
          -idleGap,
          Math.min(1, 10 * dt)
        );
        this.lowerJawPivot.rotation.x = THREE.MathUtils.lerp(
          this.lowerJawPivot.rotation.x,
          idleGap,
          Math.min(1, 10 * dt)
        );
      }
    }

    // Smooth steering & acceleration
    const maxSpeed = this.isDashing || this.isAttacking ? 8.6 : 4.9;
    const accel = this.isDashing || this.isAttacking ? 18.0 : 10.5;
    const drag = 4.2;

    if (input.forward !== 0) {
      const targetVel = input.forward > 0 ? maxSpeed * input.forward : -1.9;
      this.speed = THREE.MathUtils.lerp(this.speed, targetVel, Math.min(1, accel * dt));
    } else if (this.isDashing || this.isAttacking) {
      this.speed = THREE.MathUtils.lerp(this.speed, maxSpeed, Math.min(1, 10 * dt));
    } else {
      // Gentle forward glide & water drag
      this.speed *= Math.exp(-drag * dt);
      if (Math.abs(this.speed) < 0.02) this.speed = 0;
    }

    const turnRate = 2.95 * (0.62 + 0.38 * Math.min(1, Math.abs(this.speed) / 4.0));
    this.heading += input.turn * turnRate * dt;

    // Move along heading + knockback impulse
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

    // Slide smoothly around pond boulders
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

    // Subtle vertical bobbing + shallow dash/attack skim
    const baseDepth = this.isAttacking ? -0.14 : this.isDashing ? -0.18 : -0.34;
    const targetY = baseDepth + Math.sin(time * 2.6) * 0.055;
    this.group.position.y = THREE.MathUtils.lerp(this.group.position.y, targetY, Math.min(1, 7 * dt));

    // Grow smoothly when leveling up
    this.currentScale = THREE.MathUtils.lerp(this.currentScale, this.targetScale, Math.min(1, 4.5 * dt));
    const lungeStretch = this.isAttacking ? 1.12 : 1.0;
    this.modelRoot.scale.set(
      this.currentScale,
      this.currentScale,
      this.currentScale * lungeStretch
    );

    // Expressive swimming animation: tail wag, body wiggle, fin flutter & turn banking
    const speedRatio = Math.min(1.8, Math.abs(this.speed) / 4.5);
    const wagFreq = 5.2 + speedRatio * 9.5 + (this.isAttacking ? 10 : 0);
    this.swimPhase += dt * wagFreq;

    const wagAmp = 0.24 + speedRatio * 0.34 + (this.isAttacking ? 0.25 : 0);
    this.tailPivot.rotation.y = Math.sin(this.swimPhase) * wagAmp - input.turn * 0.22;
    this.modelRoot.rotation.y = -Math.sin(this.swimPhase) * (0.04 + speedRatio * 0.06);

    const targetBank = -input.turn * (0.16 + speedRatio * 0.14);
    this.bankAngle = THREE.MathUtils.lerp(this.bankAngle, targetBank, Math.min(1, 8 * dt));
    this.modelRoot.rotation.z = this.bankAngle;
    this.modelRoot.rotation.x = this.isAttacking
      ? -0.16
      : this.isDashing
        ? -0.08
        : Math.sin(time * 2.6) * 0.03;

    const finFlutter = Math.sin(this.swimPhase * 0.85) * (0.15 + speedRatio * 0.18);
    this.leftFinPivot.rotation.y = finFlutter;
    this.rightFinPivot.rotation.y = -finFlutter;

    // Expressive trailing sway on Catfish barbels/whiskers
    if (this.appearance === 'catfish') {
      for (const b of this.barbelPivots) {
        const sweepBack = -b.side * Math.min(0.45, speedRatio * 0.25);
        const turnSweep = -input.turn * 0.24;
        const wiggle = Math.sin(this.swimPhase * 0.75 + b.side) * b.amp * (0.5 + speedRatio * 0.5);
        b.pivot.rotation.y = b.baseYaw + sweepBack + turnSweep + wiggle;
        b.pivot.rotation.z = Math.cos(this.swimPhase * 0.6 + b.side) * 0.08;
      }
    }

    this.group.rotation.y = this.heading;

    // Emit wake ripples when moving
    if (Math.abs(this.speed) > 0.65) {
      this.rippleAccumulator += dt * (this.isDashing ? 7.5 : 2.6 + speedRatio * 1.4);
      if (this.rippleAccumulator >= 1) {
        this.rippleAccumulator = 0;
        const wakeX = this.group.position.x - Math.sin(this.heading) * 0.5 * this.currentScale;
        const wakeZ = this.group.position.z - Math.cos(this.heading) * 0.5 * this.currentScale;
        onRipple(wakeX, wakeZ, this.isDashing);
      }
    }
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

    // Gently veer away if the big player fish swims right beside them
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
}
