import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import type { FishId } from '../data/fishCatalog';

export interface FishBarbelRig {
  pivot: THREE.Group;
  side: number;
  baseYaw: number;
  amp: number;
}

export interface FishModelRig {
  root: THREE.Group;
  tailPivot: THREE.Group;
  leftFinPivot: THREE.Group;
  rightFinPivot: THREE.Group;
  barbels: FishBarbelRig[];
}

export interface IronJawsRig {
  root: THREE.Group;
  upperJawPivot: THREE.Group;
  lowerJawPivot: THREE.Group;
}

export interface TeslaCoilRig {
  root: THREE.Group;
  crownPivot: THREE.Group;
  energyRings: THREE.Mesh[];
  energyRingMats: THREE.MeshStandardMaterial[];
  idleArcs: THREE.Group[];
  attackBolts: THREE.Group;
  attackBoltMats: THREE.MeshBasicMaterial[];
}

/**
 * Builds an angular, faceted low-poly steel U-arch (fur-trap style) jaw rim that
 * curves around the mouth contour with crisp flat forged-iron edges instead of puffy rounded lips.
 */
export function createRoundedJawArchGeometry(
  outerRx: number,
  outerRz: number,
  rimWidth: number,
  thickness: number
): THREE.BufferGeometry {
  const innerRx = Math.max(0.03, outerRx - rimWidth);
  const innerRz = Math.max(0.03, outerRz - rimWidth * 0.9);
  // 6 angular facets give a crisp forged-iron trap curve with sharp corner breaks
  const steps = 6;

  const shape = new THREE.Shape();
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI - (i / steps) * Math.PI;
    const x = Math.cos(a) * outerRx;
    const y = Math.sin(a) * outerRz;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI;
    const x = Math.cos(a) * innerRx;
    const y = Math.sin(a) * innerRz;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, thickness),
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  geo.computeBoundingBox();
  const minZ = geo.boundingBox!.min.z;
  geo.translate(0, 0, -minZ);
  return geo;
}

/**
 * Single source of truth for building articulated player/trophy fish models.
 * Adding a new FishId only requires adding a builder branch here and an entry in fishCatalog.ts.
 */
export function buildFishModelRig(
  fishId: FishId,
  flashMaterials?: THREE.MeshStandardMaterial[]
): FishModelRig {
  return fishId === 'catfish'
    ? buildCatfishRig(flashMaterials)
    : buildKoiRig(flashMaterials);
}

function buildKoiRig(flashMaterials?: THREE.MeshStandardMaterial[]): FishModelRig {
  const root = new THREE.Group();
  const tailPivot = new THREE.Group();
  const leftFinPivot = new THREE.Group();
  const rightFinPivot = new THREE.Group();

  // 1. Torso: faceted diamond-tapered koi body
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

  const bodyMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.48 });
  flashMaterials?.push(bodyMat);
  const body = new THREE.Mesh(
    applyVertexGradient(bodyGeo, PALETTE.fishBelly, PALETTE.fishOrangeLight, 'y', 0.04),
    bodyMat
  );
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // Deep-orange koi saddle marking
  const saddleGeo = new THREE.OctahedronGeometry(0.42, 0);
  saddleGeo.scale(0.74, 0.56, 0.92);
  const saddle = new THREE.Mesh(
    applyVertexGradient(saddleGeo, PALETTE.fishOrangeDeep, PALETTE.fishOrangeLight, 'y', 0.03),
    bodyMat
  );
  saddle.position.set(0, 0.17, 0.08);
  saddle.castShadow = true;
  root.add(saddle);

  // Cute inset square dark eyes
  const eyeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const eyeMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.25 });
  const eyeRingGeo = new THREE.BoxGeometry(0.11, 0.11, 0.05);
  const eyeRingMat = createLowPolyMaterial({ color: PALETTE.foam, roughness: 0.5 });

  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(eyeRingGeo, eyeRingMat);
    ring.position.set(side * 0.24, 0.09, 0.46);
    ring.rotation.y = side * 0.45;
    root.add(ring);

    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.26, 0.09, 0.48);
    root.add(eye);
  }

  // Origami-style dorsal fin
  const finMat = createLowPolyMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.42,
  });
  flashMaterials?.push(finMat);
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
  root.add(dorsal);

  // Swept pectoral fins
  const addPectoral = (side: number, pivot: THREE.Group): void => {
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
    root.add(pivot);
  };
  addPectoral(1, leftFinPivot);
  addPectoral(-1, rightFinPivot);

  // Articulated two-lobed tail fin
  tailPivot.position.set(0, 0, -0.68);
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
  tailPivot.add(tailStem);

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
    tailPivot.add(finLobe);
  }
  root.add(tailPivot);

  return { root, tailPivot, leftFinPivot, rightFinPivot, barbels: [] };
}

function buildCatfishRig(flashMaterials?: THREE.MeshStandardMaterial[]): FishModelRig {
  const root = new THREE.Group();
  const tailPivot = new THREE.Group();
  const leftFinPivot = new THREE.Group();
  const rightFinPivot = new THREE.Group();
  const barbels: FishBarbelRig[] = [];

  // 1. Broad, flattened shovel-headed river catfish torso
  const bodyGeo = new THREE.OctahedronGeometry(0.56, 1);
  bodyGeo.scale(0.8, 0.56, 1.56);
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z > 0.2) {
      const headT = Math.min(1, (z - 0.2) / 0.65);
      pos.setX(i, x * (1 + headT * 0.22));
      pos.setY(i, y * (1 - headT * 0.18));
    } else if (z < 0) {
      const taper = 1 + z * 0.44;
      pos.setX(i, x * Math.max(0.28, taper));
      pos.setY(i, y * Math.max(0.45, taper));
    }
    if (y < 0) {
      pos.setY(i, y * 0.72);
    }
  }

  const catMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.45 });
  flashMaterials?.push(catMat);
  const body = new THREE.Mesh(
    applyVertexGradient(bodyGeo, PALETTE.catfishBelly, PALETTE.catfishTop, 'y', 0.04),
    catMat
  );
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // Sleek dark dorsal crest
  const crestGeo = new THREE.OctahedronGeometry(0.4, 0);
  crestGeo.scale(0.82, 0.42, 1.05);
  const crest = new THREE.Mesh(
    applyVertexGradient(crestGeo, PALETTE.catfishMid, PALETTE.catfishTop, 'y', 0.03),
    catMat
  );
  crest.position.set(0, 0.14, 0.05);
  root.add(crest);

  // Wide-set amber-ringed dark catfish eyes
  const eyeMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.2 });
  const eyeRingMat = createLowPolyMaterial({ color: PALETTE.pelletCore, roughness: 0.45 });
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), eyeRingMat);
    ring.position.set(side * 0.31, 0.12, 0.42);
    ring.rotation.y = side * 0.35;
    root.add(ring);

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), eyeMat);
    eye.position.set(side * 0.33, 0.12, 0.44);
    root.add(eye);
  }

  // Articulated catfish barbels swept cleanly backward (-Z) from the broad snout
  const whiskerMat = createLowPolyMaterial({ color: PALETTE.catfishWhisker, roughness: 0.5 });
  flashMaterials?.push(whiskerMat);
  const upAxis = new THREE.Vector3(0, 1, 0);

  for (const side of [-1, 1]) {
    const mainPivot = new THREE.Group();
    mainPivot.position.set(side * 0.31, -0.01, 0.64);

    // Segment 1: extends outward and cleanly backward (-Z)
    const len1 = 0.56;
    const dir1 = new THREE.Vector3(side * 0.82, -0.05, -0.57).normalize();
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, len1, 4), whiskerMat);
    seg1.quaternion.setFromUnitVectors(upAxis, dir1);
    seg1.position.copy(dir1).multiplyScalar(len1 * 0.5);
    mainPivot.add(seg1);

    // Segment 2: continues seamlessly from seg1 tip, curving further back along the flank
    const len2 = 0.5;
    const dir2 = new THREE.Vector3(side * 0.54, -0.07, -0.84).normalize();
    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.022, len2, 4), whiskerMat);
    seg2.quaternion.setFromUnitVectors(upAxis, dir2);
    seg2.position
      .copy(dir1)
      .multiplyScalar(len1)
      .addScaledVector(dir2, len2 * 0.5);
    mainPivot.add(seg2);

    root.add(mainPivot);
    barbels.push({ pivot: mainPivot, side, baseYaw: 0, amp: 0.18 });

    // Two shorter chin barbels per side angled downward & backward
    for (let b = 0; b < 2; b++) {
      const chinPivot = new THREE.Group();
      chinPivot.position.set(side * (0.12 + b * 0.11), -0.09, 0.62 - b * 0.05);
      const chinLen = 0.32 + b * 0.08;
      const chinDir = new THREE.Vector3(side * (0.46 + b * 0.16), -0.44, -0.76).normalize();
      const chinBarbel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.02, chinLen, 4),
        whiskerMat
      );
      chinBarbel.quaternion.setFromUnitVectors(upAxis, chinDir);
      chinBarbel.position.copy(chinDir).multiplyScalar(chinLen * 0.5);
      chinPivot.add(chinBarbel);
      root.add(chinPivot);
      barbels.push({ pivot: chinPivot, side, baseYaw: 0, amp: 0.12 });
    }
  }

  // Spiky river dorsal + adipose fin
  const catFinMat = createLowPolyMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.5,
  });
  flashMaterials?.push(catFinMat);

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
  root.add(dorsal);

  const adipose = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.22, 3).scale(0.3, 1, 1.4),
    catFinMat
  );
  adipose.position.set(0, 0.18, -0.46);
  adipose.rotation.x = -0.65;
  root.add(adipose);

  // Broad flat catfish pectoral fins
  const addPectoral = (side: number, pivot: THREE.Group): void => {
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
    root.add(pivot);
  };
  addPectoral(1, leftFinPivot);
  addPectoral(-1, rightFinPivot);

  // Sweeping forked catfish tail
  tailPivot.position.set(0, 0, -0.68);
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
  tailPivot.add(stem);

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
    tailPivot.add(finLobe);
  }
  root.add(tailPivot);

  return { root, tailPivot, leftFinPivot, rightFinPivot, barbels };
}

/**
 * Single source of truth for the articulated angular fur-trap Iron Jaws upgrade,
 * shared by PlayerFish and TrophyCatchScene.
 */
export function buildIronJawsRig(
  flashMaterials?: THREE.MeshStandardMaterial[]
): IronJawsRig {
  const root = new THREE.Group();
  const upperJawPivot = new THREE.Group();
  const lowerJawPivot = new THREE.Group();

  const steelMat = createLowPolyMaterial({
    color: PALETTE.ironLight,
    roughness: 0.2,
    metalness: 0.82,
  });
  const plateMat = createLowPolyMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.72,
  });
  const boltMat = createLowPolyMaterial({
    color: PALETTE.ironDark,
    roughness: 0.42,
    metalness: 0.68,
  });
  flashMaterials?.push(steelMat, plateMat);

  // Mechanical fur-trap spring hinge brackets on the sides
  for (const side of [-1, 1]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.14), boltMat);
    bracket.position.set(side * 0.24, 0, 0.01);
    root.add(bracket);

    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 6), steelMat);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(side * 0.26, 0, 0.01);
    root.add(pin);
  }

  // Upper angular steel fur-trap arch + 7 serrated sawtooth spikes
  upperJawPivot.position.set(0, 0.032, 0);
  const upperPlateGeo = applyVertexGradient(
    createRoundedJawArchGeometry(0.255, 0.36, 0.068, 0.046),
    PALETTE.ironDark,
    PALETTE.ironMid,
    'y',
    0.03
  );
  const upperPlate = new THREE.Mesh(upperPlateGeo, plateMat);
  upperPlate.position.set(0, 0.025, 0);
  upperPlate.castShadow = true;
  upperJawPivot.add(upperPlate);

  const upperToothAngles = [-1.22, -0.82, -0.41, 0, 0.41, 0.82, 1.22];
  for (let i = 0; i < upperToothAngles.length; i++) {
    const a = upperToothAngles[i];
    const h = i % 2 === 1 ? 0.16 : 0.135;
    const toothGeo = new THREE.ConeGeometry(0.042, h, 3);
    toothGeo.scale(0.82, 1, 1.15);
    const tooth = new THREE.Mesh(toothGeo, steelMat);
    tooth.rotation.x = Math.PI;
    tooth.rotation.y = a;
    tooth.position.set(Math.sin(a) * 0.22, -h * 0.36, Math.cos(a) * 0.32);
    tooth.castShadow = true;
    upperJawPivot.add(tooth);
  }
  root.add(upperJawPivot);

  // Lower angular steel fur-trap arch + 6 interlocking serrated sawtooth spikes
  lowerJawPivot.position.set(0, -0.036, 0);
  const lowerPlateGeo = applyVertexGradient(
    createRoundedJawArchGeometry(0.245, 0.34, 0.064, 0.044),
    PALETTE.ironDark,
    PALETTE.ironMid,
    'y',
    0.03
  );
  const lowerPlate = new THREE.Mesh(lowerPlateGeo, plateMat);
  lowerPlate.position.set(0, -0.024, 0);
  lowerPlate.castShadow = true;
  lowerJawPivot.add(lowerPlate);

  const lowerToothAngles = [-1.02, -0.61, -0.2, 0.2, 0.61, 1.02];
  for (let i = 0; i < lowerToothAngles.length; i++) {
    const a = lowerToothAngles[i];
    const h = i === 2 || i === 3 ? 0.15 : 0.135;
    const toothGeo = new THREE.ConeGeometry(0.04, h, 3);
    toothGeo.scale(0.82, 1, 1.15);
    const tooth = new THREE.Mesh(toothGeo, steelMat);
    tooth.rotation.y = a;
    tooth.position.set(Math.sin(a) * 0.21, h * 0.36, Math.cos(a) * 0.3);
    tooth.castShadow = true;
    lowerJawPivot.add(tooth);
  }
  root.add(lowerJawPivot);

  return { root, upperJawPivot, lowerJawPivot };
}

function buildZigZagBoltGroup(
  points: readonly [number, number, number][],
  thickness: number,
  mat: THREE.MeshBasicMaterial
): THREE.Group {
  const group = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < points.length - 1; i++) {
    a.set(points[i][0], points[i][1], points[i][2]);
    b.set(points[i + 1][0], points[i + 1][1], points[i + 1][2]);
    dir.subVectors(b, a);
    const len = dir.length();
    if (len < 0.001) continue;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(thickness * 0.72, thickness, len + thickness * 0.6, 4),
      mat
    );
    seg.position.addVectors(a, b).multiplyScalar(0.5);
    dir.divideScalar(len);
    seg.quaternion.setFromUnitVectors(up, dir);
    group.add(seg);
  }
  return group;
}

/**
 * Single source of truth for the Catfish's bolted Tesla-Coil & Battery Rig (Option 2),
 * shared by PlayerFish and TrophyCatchScene.
 */
export function buildTeslaCoilRig(
  flashMaterials?: THREE.MeshStandardMaterial[]
): TeslaCoilRig {
  const root = new THREE.Group();

  const strapMat = createLowPolyMaterial({
    color: PALETTE.ironDark,
    roughness: 0.45,
    metalness: 0.62,
  });
  const buckleMat = createLowPolyMaterial({
    color: PALETTE.ironMid,
    roughness: 0.3,
    metalness: 0.76,
  });
  const copperMat = createLowPolyMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.68,
  });
  const brassMat = createLowPolyMaterial({
    color: PALETTE.teslaBrass,
    roughness: 0.28,
    metalness: 0.78,
  });
  const batteryYellowMat = createLowPolyMaterial({
    color: PALETTE.teslaBatteryYellow,
    roughness: 0.46,
  });
  const batteryDarkMat = createLowPolyMaterial({
    color: PALETTE.teslaBatteryDark,
    roughness: 0.55,
  });
  flashMaterials?.push(strapMat, copperMat, batteryYellowMat);

  // 1. Forged-iron harness straps wrapping snugly around the Catfish's broad torso
  const addStrap = (zPos: number, rx: number, ry: number): void => {
    const strapGeo = new THREE.TorusGeometry(1, 0.055, 5, 10);
    strapGeo.scale(rx, ry, 1.0);
    const strap = new THREE.Mesh(strapGeo, strapMat);
    strap.position.set(0, -0.01, zPos);
    strap.castShadow = true;
    root.add(strap);

    for (const side of [-1, 1]) {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.13), buckleMat);
      buckle.position.set(side * (rx + 0.02), -0.01, zPos);
      root.add(buckle);
    }
  };
  addStrap(0.14, 0.42, 0.27);
  addStrap(-0.18, 0.37, 0.25);

  // Longitudinal dorsal mounting spine linking front & rear straps
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.5), strapMat);
  spine.position.set(0, 0.26, -0.02);
  spine.castShadow = true;
  root.add(spine);

  // 2. Heavy-duty yellow & black battery cell bolted onto the rear flank/back
  const batteryGroup = new THREE.Group();
  batteryGroup.position.set(-0.22, 0.25, -0.2);
  batteryGroup.rotation.z = 0.28;
  batteryGroup.rotation.y = -0.1;
  root.add(batteryGroup);

  const cellBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.36), batteryYellowMat);
  cellBody.castShadow = true;
  batteryGroup.add(cellBody);

  for (const bz of [-0.17, 0.17]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, 0.07), batteryDarkMat);
    cap.position.z = bz;
    batteryGroup.add(cap);
  }
  const hazardBand = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.055, 0.12), batteryDarkMat);
  hazardBand.position.y = 0.02;
  batteryGroup.add(hazardBand);

  // Thick power cable routing from the battery into the copper Tesla spire base
  const powerLead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.34, 5),
    batteryDarkMat
  );
  powerLead.position.set(-0.1, 0.3, -0.02);
  powerLead.rotation.x = Math.PI / 2 - 0.12;
  powerLead.rotation.z = -0.45;
  root.add(powerLead);

  // 3. Wound copper Tesla coil spire bolted on the front-dorsal mount
  const spireBase = new THREE.Group();
  spireBase.position.set(0, 0.27, 0.16);
  root.add(spireBase);

  const hexMount = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.09, 6), brassMat);
  hexMount.position.y = 0.04;
  hexMount.castShadow = true;
  spireBase.add(hexMount);

  const coilGeo = applyVertexGradient(
    new THREE.CylinderGeometry(0.085, 0.11, 0.44, 7),
    PALETTE.teslaCopperDark,
    PALETTE.teslaCopperLight,
    'y',
    0.04
  );
  const coilCore = new THREE.Mesh(coilGeo, copperMat);
  coilCore.position.y = 0.29;
  coilCore.castShadow = true;
  spireBase.add(coilCore);

  // Stacked copper coil rib collars
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115 - i * 0.006, 0.115 - i * 0.006, 0.032, 7),
      copperMat
    );
    rib.position.y = 0.15 + i * 0.09;
    spireBase.add(rib);
  }

  // Glowing electric-cyan energy rings hovering around the copper spire
  const energyRings: THREE.Mesh[] = [];
  const energyRingMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 2; i++) {
    const ringMat = createLowPolyMaterial({
      color: PALETTE.electricCyan,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const ringGeo = new THREE.TorusGeometry(0.165 + i * 0.025, 0.018, 4, 8);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.24 + i * 0.16;
    spireBase.add(ring);
    energyRings.push(ring);
    energyRingMats.push(ringMat);
  }

  // 3-Sphere Brass Electrode Crown at spire top
  const crownPivot = new THREE.Group();
  crownPivot.position.y = 0.54;
  spireBase.add(crownPivot);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.18, 5), brassMat);
  stem.position.y = 0.08;
  crownPivot.add(stem);

  const topSphere = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), brassMat);
  topSphere.position.y = 0.19;
  topSphere.castShadow = true;
  crownPivot.add(topSphere);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 4), brassMat);
    arm.position.set(side * 0.09, 0.1, 0);
    arm.rotation.z = -side * 1.15;
    crownPivot.add(arm);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), brassMat);
    orb.position.set(side * 0.19, 0.14, 0);
    crownPivot.add(orb);
  }

  // 4. Subtle crackling idle arcs around the brass crown
  const idleArcs: THREE.Group[] = [];
  const idleCyanMat = new THREE.MeshBasicMaterial({
    color: PALETTE.electricCyan,
    transparent: true,
    opacity: 0.9,
  });
  const idleYellowMat = new THREE.MeshBasicMaterial({
    color: PALETTE.electricYellow,
    transparent: true,
    opacity: 0.9,
  });
  const idleConfigs: readonly [readonly [number, number, number][], THREE.MeshBasicMaterial][] = [
    [
      [
        [-0.19, 0.14, 0],
        [-0.08, 0.27, 0.05],
        [0, 0.19, 0],
        [0.09, 0.26, -0.04],
        [0.19, 0.14, 0],
      ],
      idleCyanMat,
    ],
    [
      [
        [0, 0.19, 0],
        [0.14, 0.02, 0.16],
        [0.24, -0.18, 0.34],
      ],
      idleYellowMat,
    ],
    [
      [
        [0, 0.19, 0],
        [-0.15, 0.03, 0.15],
        [-0.25, -0.18, 0.34],
      ],
      idleCyanMat,
    ],
  ];
  for (const [pts, mat] of idleConfigs) {
    const arc = buildZigZagBoltGroup(pts, 0.018, mat);
    arc.visible = false;
    crownPivot.add(arc);
    idleArcs.push(arc);
  }

  // 5. Explosive jagged forward lightning discharge shown during Catfish electric attacks
  const attackBolts = new THREE.Group();
  attackBolts.visible = false;
  root.add(attackBolts);

  const boltCyanMat = new THREE.MeshBasicMaterial({
    color: PALETTE.electricCyan,
    transparent: true,
    opacity: 0,
  });
  const boltYellowMat = new THREE.MeshBasicMaterial({
    color: PALETTE.electricYellow,
    transparent: true,
    opacity: 0,
  });
  const boltCoreMat = new THREE.MeshBasicMaterial({
    color: PALETTE.electricCore,
    transparent: true,
    opacity: 0,
  });
  const attackBoltMats = [boltCyanMat, boltYellowMat, boltCoreMat];

  // Center core spear lightning bolt from spire crown straight forward past snout
  attackBolts.add(
    buildZigZagBoltGroup(
      [
        [0, 0.96, 0.16],
        [0.08, 0.62, 0.54],
        [-0.1, 0.34, 0.92],
        [0.06, 0.16, 1.32],
        [0, 0.08, 1.72],
      ],
      0.038,
      boltCoreMat
    )
  );
  // Left & right forked cyan/yellow arcs wrapping outward from crown & whiskers
  attackBolts.add(
    buildZigZagBoltGroup(
      [
        [0.18, 0.92, 0.16],
        [0.42, 0.48, 0.56],
        [0.24, 0.22, 0.95],
        [0.54, 0.12, 1.36],
        [0.34, 0.06, 1.66],
      ],
      0.03,
      boltCyanMat
    )
  );
  attackBolts.add(
    buildZigZagBoltGroup(
      [
        [-0.18, 0.92, 0.16],
        [-0.44, 0.46, 0.58],
        [-0.22, 0.22, 0.96],
        [-0.52, 0.12, 1.35],
        [-0.32, 0.06, 1.66],
      ],
      0.03,
      boltYellowMat
    )
  );
  // Forward electric arc crest connecting the left/center/right forks
  attackBolts.add(
    buildZigZagBoltGroup(
      [
        [-0.64, 0.1, 1.06],
        [-0.36, 0.18, 1.34],
        [0, 0.1, 1.56],
        [0.36, 0.18, 1.34],
        [0.64, 0.1, 1.06],
      ],
      0.032,
      boltCyanMat
    )
  );

  return {
    root,
    crownPivot,
    energyRings,
    energyRingMats,
    idleArcs,
    attackBolts,
    attackBoltMats,
  };
}
