import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';

export type MaterialFactory = (
  options?: THREE.MeshStandardMaterialParameters
) => THREE.MeshStandardMaterial;

export interface DaleHeadRig {
  headPivot: THREE.Group;
  capPivot: THREE.Group;
  cigEmberAnchor: THREE.Object3D;
}

export interface SeatedDaleRig extends DaleHeadRig {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  rodArmPivot: THREE.Group;
  rodForearmPivot: THREE.Group;
  rodPivot: THREE.Group;
  rodMidPivot: THREE.Group;
  rodTipPivot: THREE.Group;
  rodTipAnchor: THREE.Object3D;
  freeArmPivot: THREE.Group;
  freeForearmPivot: THREE.Group;
}

export interface StandingDaleRig {
  root: THREE.Group;
  headPivot: THREE.Group;
  rodTipLocal: THREE.Vector3;
  cigEmberAnchor: THREE.Object3D;
}

export interface SwimmingDaleRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  capPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  /** Local anchor near the back of Dale's collar/shoulders where the claw grabs him. */
  grappleAnchor: THREE.Object3D;
}

export function createTruckerCapGroup(
  makeMat: MaterialFactory = createLowPolyMaterial
): THREE.Group {
  const cap = new THREE.Group();
  const capMat = makeMat({ vertexColors: true, roughness: 0.7 });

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
    makeMat({ color: PALETTE.undershirtWhite, roughness: 0.6 })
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

export function buildCoolerGroup(
  makeMat: MaterialFactory = createLowPolyMaterial
): THREE.Group {
  const cooler = new THREE.Group();
  const body = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(0.62, 0.36, 0.42),
      0xb32d38,
      PALETTE.coolerRed,
      'y',
      0.03
    ),
    makeMat({ vertexColors: true, roughness: 0.65 })
  );
  body.castShadow = true;
  cooler.add(body);

  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.08, 0.46),
    makeMat({ color: PALETTE.undershirtWhite, roughness: 0.55 })
  );
  lid.position.y = 0.21;
  lid.castShadow = true;
  cooler.add(lid);
  return cooler;
}

function buildDaleHead(makeMat: MaterialFactory): DaleHeadRig {
  const headPivot = new THREE.Group();
  const capPivot = new THREE.Group();
  const cigEmberAnchor = new THREE.Object3D();

  const head = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.22, 0),
    makeMat({ color: PALETTE.fishermanSkin, roughness: 0.75 })
  );
  head.scale.set(0.88, 1.08, 0.94);
  head.position.set(0, 0.15, 0);
  head.castShadow = true;
  headPivot.add(head);

  const lensMat = makeMat({
    color: PALETTE.aviatorLens,
    roughness: 0.18,
    metalness: 0.35,
  });
  const frameMat = makeMat({
    color: PALETTE.aviatorFrame,
    roughness: 0.35,
    metalness: 0.5,
  });
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), lensMat);
    lens.position.set(side * 0.095, 0.16, 0.17);
    lens.rotation.y = side * 0.16;
    headPivot.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.04), frameMat);
  bridge.position.set(0, 0.2, 0.18);
  headPivot.add(bridge);

  // Glowing cigarette & smoke anchor
  const cigGroup = new THREE.Group();
  cigGroup.position.set(-0.08, 0.03, 0.18);
  cigGroup.rotation.y = -0.25;
  cigGroup.rotation.x = 0.08;
  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.19, 5),
    makeMat({ color: PALETTE.undershirtWhite })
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

  cigEmberAnchor.position.set(0, 0.02, 0.21);
  cigGroup.add(cigEmberAnchor);
  headPivot.add(cigGroup);

  // Orange trucker cap on a micro-pivot
  capPivot.position.set(0, 0.3, -0.01);
  const cap = createTruckerCapGroup(makeMat);
  cap.rotation.x = -0.05;
  capPivot.add(cap);
  headPivot.add(capPivot);

  return { headPivot, capPivot, cigEmberAnchor };
}

function addDaleTorsoMeshes(parent: THREE.Group, makeMat: MaterialFactory, height = 0.62, yCenter = 0.24): void {
  const undershirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.23, height, 6),
    makeMat({ color: PALETTE.undershirtWhite, roughness: 0.78 })
  );
  undershirt.position.y = yCenter;
  undershirt.castShadow = true;
  parent.add(undershirt);

  const shirtMat = makeMat({ vertexColors: true, roughness: 0.75 });
  const backPanel = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(0.46, height, 0.24),
      PALETTE.shirtMaroonDark,
      PALETTE.shirtMaroonLight,
      'y',
      0.04
    ),
    shirtMat
  );
  backPanel.position.set(0, yCenter, -0.08);
  backPanel.castShadow = true;
  parent.add(backPanel);

  for (const side of [-1, 1]) {
    const frontFlap = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.14, height - 0.02, 0.18),
        PALETTE.shirtMaroonDark,
        PALETTE.shirtMaroonLight,
        'y',
        0.03
      ),
      shirtMat
    );
    frontFlap.position.set(side * 0.16, yCenter, 0.11);
    frontFlap.castShadow = true;
    parent.add(frontFlap);
  }
}

/**
 * Articulated seated Dale Gribble rig for FishermanBoat, including 3-segment flexing rod.
 */
export function buildSeatedDaleRig(makeMat: MaterialFactory): SeatedDaleRig {
  const root = new THREE.Group();
  const torsoPivot = new THREE.Group();
  const rodArmPivot = new THREE.Group();
  const rodForearmPivot = new THREE.Group();
  const rodPivot = new THREE.Group();
  const rodMidPivot = new THREE.Group();
  const rodTipPivot = new THREE.Group();
  const rodTipAnchor = new THREE.Object3D();
  const freeArmPivot = new THREE.Group();
  const freeForearmPivot = new THREE.Group();

  // Seated jeans thighs
  const jeansMat = makeMat({ color: PALETTE.jeansNavy, roughness: 0.8 });
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.36), jeansMat);
    thigh.position.set(side * 0.13, 0.08, 0.16);
    root.add(thigh);
  }

  torsoPivot.position.set(0, 0.12, 0);
  root.add(torsoPivot);
  addDaleTorsoMeshes(torsoPivot, makeMat, 0.62, 0.24);

  const { headPivot, capPivot, cigEmberAnchor } = buildDaleHead(makeMat);
  headPivot.position.set(0, 0.58, 0.03);
  torsoPivot.add(headPivot);

  const sleeveMat = makeMat({ color: PALETTE.shirtMaroonLight });
  const skinMat = makeMat({ color: PALETTE.fishermanSkin });

  // Rod-holding arm (+X side)
  rodArmPivot.position.set(0.25, 0.42, 0.04);
  torsoPivot.add(rodArmPivot);

  const rodSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), sleeveMat);
  rodSleeve.position.set(0.01, -0.01, 0.1);
  rodSleeve.castShadow = true;
  rodArmPivot.add(rodSleeve);

  rodForearmPivot.position.set(0.02, -0.02, 0.2);
  rodArmPivot.add(rodForearmPivot);

  const rodForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.26), skinMat);
  rodForearm.position.set(0, 0, 0.12);
  rodForearm.castShadow = true;
  rodForearmPivot.add(rodForearm);

  // 3-segment flexing fishing rod
  rodPivot.position.set(0, 0.01, 0.23);
  rodForearmPivot.add(rodPivot);
  const rodMat = makeMat({ vertexColors: true });

  const seg1Len = 0.92;
  const seg1 = new THREE.Mesh(
    applyVertexGradient(
      new THREE.CylinderGeometry(0.032, 0.044, seg1Len, 5),
      PALETTE.boatWoodDark,
      PALETTE.boatWoodMid,
      'y',
      0.02
    ),
    rodMat
  );
  seg1.position.y = seg1Len * 0.5;
  seg1.castShadow = true;
  rodPivot.add(seg1);

  rodMidPivot.position.set(0, seg1Len, 0);
  rodPivot.add(rodMidPivot);
  const seg2Len = 0.84;
  const seg2 = new THREE.Mesh(
    applyVertexGradient(
      new THREE.CylinderGeometry(0.023, 0.032, seg2Len, 5),
      PALETTE.boatWoodMid,
      PALETTE.rockMid,
      'y',
      0.02
    ),
    rodMat
  );
  seg2.position.y = seg2Len * 0.5;
  seg2.castShadow = true;
  rodMidPivot.add(seg2);

  rodTipPivot.position.set(0, seg2Len, 0);
  rodMidPivot.add(rodTipPivot);
  const seg3Len = 0.72;
  const seg3 = new THREE.Mesh(
    applyVertexGradient(
      new THREE.CylinderGeometry(0.014, 0.023, seg3Len, 5),
      PALETTE.rockMid,
      PALETTE.rockLight,
      'y',
      0.02
    ),
    rodMat
  );
  seg3.position.y = seg3Len * 0.5;
  seg3.castShadow = true;
  rodTipPivot.add(seg3);

  rodTipAnchor.position.set(0, seg3Len, 0);
  rodTipPivot.add(rodTipAnchor);

  // Free counterbalance arm (-X side)
  freeArmPivot.position.set(-0.25, 0.42, 0.04);
  torsoPivot.add(freeArmPivot);

  const freeSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), sleeveMat);
  freeSleeve.position.set(-0.01, -0.02, 0.09);
  freeSleeve.castShadow = true;
  freeArmPivot.add(freeSleeve);

  freeForearmPivot.position.set(-0.02, -0.03, 0.19);
  freeArmPivot.add(freeForearmPivot);

  const freeForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.24), skinMat);
  freeForearm.position.set(0, -0.02, 0.11);
  freeForearm.castShadow = true;
  freeForearmPivot.add(freeForearm);

  return {
    root,
    torsoPivot,
    headPivot,
    capPivot,
    cigEmberAnchor,
    rodArmPivot,
    rodForearmPivot,
    rodPivot,
    rodMidPivot,
    rodTipPivot,
    rodTipAnchor,
    freeArmPivot,
    freeForearmPivot,
  };
}

/**
 * Standing Dale Gribble trophy-catch rig sharing head, cap, glasses, cigarette,
 * and shirt builders with SeatedDaleRig.
 */
export function buildStandingDaleRig(): StandingDaleRig {
  const root = new THREE.Group();
  const jeansMat = createLowPolyMaterial({ color: PALETTE.jeansNavy, roughness: 0.82 });
  const bootMat = createLowPolyMaterial({ color: PALETTE.boatWoodDark, roughness: 0.85 });
  const skinMat = createLowPolyMaterial({ color: PALETTE.fishermanSkin, roughness: 0.75 });
  const sleeveMat = createLowPolyMaterial({ color: PALETTE.shirtMaroonLight });

  // Legs & boots in wide trophy stance
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.18), jeansMat);
    leg.position.set(side * 0.14, 0.4, 0);
    leg.rotation.z = side * -0.05;
    leg.castShadow = true;
    root.add(leg);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.28), bootMat);
    boot.position.set(side * 0.16, 0.07, 0.04);
    boot.castShadow = true;
    root.add(boot);
  }

  addDaleTorsoMeshes(root, createLowPolyMaterial, 0.68, 1.04);

  const { headPivot, cigEmberAnchor } = buildDaleHead(createLowPolyMaterial);
  headPivot.position.set(0, 1.42, 0.03);
  root.add(headPivot);

  // Left arm cocked on hip
  const leftUpper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), sleeveMat);
  leftUpper.position.set(-0.32, 1.18, 0);
  leftUpper.rotation.z = -0.58;
  root.add(leftUpper);

  const leftForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.1), skinMat);
  leftForearm.position.set(-0.33, 0.94, 0.05);
  leftForearm.rotation.z = 0.62;
  root.add(leftForearm);

  // Right arm holding bent rod aloft
  const rightUpper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), sleeveMat);
  rightUpper.position.set(0.34, 1.28, 0.05);
  rightUpper.rotation.z = 0.95;
  root.add(rightUpper);

  const rightForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.1), skinMat);
  rightForearm.position.set(0.56, 1.44, 0.12);
  rightForearm.rotation.z = 0.45;
  rightForearm.rotation.x = -0.2;
  root.add(rightForearm);

  const rodBase = new THREE.Mesh(
    applyVertexGradient(
      new THREE.CylinderGeometry(0.02, 0.036, 1.22, 5),
      PALETTE.boatWoodDark,
      PALETTE.rockLight,
      'y',
      0.02
    ),
    createLowPolyMaterial({ vertexColors: true })
  );
  rodBase.position.set(0.74, 1.82, 0.16);
  rodBase.rotation.z = -0.34;
  rodBase.castShadow = true;
  root.add(rodBase);

  const rodTipSeg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 0.58, 5),
    createLowPolyMaterial({ color: PALETTE.rockLight })
  );
  rodTipSeg.position.set(1.12, 2.24, 0.18);
  rodTipSeg.rotation.z = -1.2;
  root.add(rodTipSeg);

  return {
    root,
    headPivot,
    rodTipLocal: new THREE.Vector3(1.37, 2.13, 0.18),
    cigEmberAnchor,
  };
}

/**
 * Articulated full-body Dale rig for the experimental helicopter rescue:
 * treads frantically in the pond, then dangles & kicks when snagged by the 3-prong claw.
 */
export function buildSwimmingDaleRig(): SwimmingDaleRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const makeMat: MaterialFactory = createLowPolyMaterial;
  const jeansMat = makeMat({ color: PALETTE.jeansNavy, roughness: 0.82 });
  const bootMat = makeMat({ color: PALETTE.boatWoodDark, roughness: 0.85 });
  const sleeveMat = makeMat({ color: PALETTE.shirtMaroonLight, roughness: 0.75 });
  const skinMat = makeMat({ color: PALETTE.fishermanSkin, roughness: 0.75 });

  // Torso centered slightly below grapple anchor so swinging feels weighty
  addDaleTorsoMeshes(bodyPivot, makeMat, 0.64, 0.05);

  const { headPivot, capPivot } = buildDaleHead(makeMat);
  headPivot.position.set(0, 0.4, 0.03);
  bodyPivot.add(headPivot);

  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.27, 0.26, 0.02);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28, 0.13), sleeveMat);
    upper.position.set(side * 0.03, -0.12, 0.02);
    upper.castShadow = true;
    pivot.add(upper);

    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.1), skinMat);
    fore.position.set(side * 0.05, -0.34, 0.06);
    fore.rotation.x = -0.35;
    fore.castShadow = true;
    pivot.add(fore);
    return pivot;
  };

  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  bodyPivot.add(leftArmPivot, rightArmPivot);

  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.13, -0.26, 0);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.17), jeansMat);
    leg.position.set(0, -0.26, 0);
    leg.castShadow = true;
    pivot.add(leg);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.27), bootMat);
    boot.position.set(0, -0.56, 0.05);
    boot.castShadow = true;
    pivot.add(boot);
    return pivot;
  };

  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  const grappleAnchor = new THREE.Object3D();
  grappleAnchor.position.set(0, 0.34, -0.12);
  bodyPivot.add(grappleAnchor);

  return {
    root,
    bodyPivot,
    headPivot,
    capPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    grappleAnchor,
  };
}
