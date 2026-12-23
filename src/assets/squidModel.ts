import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import { createRoundedJawArchGeometry } from './fishModels';

export interface ChefTakoRig {
  root: THREE.Group;
  headPivot: THREE.Group;
  waveArmPivot: THREE.Group;
  knifeArmPivot: THREE.Group;
  sideTentacles: { pivot: THREE.Group; side: number }[];
  lowerTentacles: THREE.Group[];
}

export function buildMakiMesh(radius: number, height: number): THREE.Group {
  const maki = new THREE.Group();
  const nori = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 8),
    createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.82 })
  );
  nori.castShadow = true;
  maki.add(nori);

  const rice = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, height + 0.012, 8),
    createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.65 })
  );
  maki.add(rice);

  const tuna = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.44, radius * 0.44, height + 0.024, 6),
    createLowPolyMaterial({ color: PALETTE.tunaRed, roughness: 0.42 })
  );
  maki.add(tuna);
  return maki;
}

export function buildCounterMakiBoard(): THREE.Group {
  const group = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.06, 0.34),
    createLowPolyMaterial({ color: PALETTE.shackWood, roughness: 0.78 })
  );
  board.castShadow = true;
  group.add(board);

  for (let i = 0; i < 3; i++) {
    const roll = buildMakiMesh(0.085, 0.12);
    roll.position.set(-0.18 + i * 0.18, 0.09, 0);
    group.add(roll);
  }
  return group;
}

export function buildCounterJawsDisplay(): THREE.Group {
  const displayJaws = new THREE.Group();
  const ironMat = createLowPolyMaterial({
    color: PALETTE.ironLight,
    roughness: 0.24,
    metalness: 0.74,
  });
  const darkIronMat = createLowPolyMaterial({
    color: PALETTE.ironDark,
    roughness: 0.4,
    metalness: 0.62,
  });

  const archGeo = createRoundedJawArchGeometry(0.155, 0.215, 0.044, 0.032);
  for (const sign of [-1, 1]) {
    const arch = new THREE.Mesh(archGeo, darkIronMat);
    arch.position.y = sign * 0.044;
    arch.rotation.x = sign * -0.18;
    displayJaws.add(arch);

    for (const a of [-1.05, -0.52, 0, 0.52, 1.05]) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 3), ironMat);
      tooth.position.set(Math.sin(a) * 0.132, sign * 0.012, Math.cos(a) * 0.188);
      tooth.rotation.x = sign > 0 ? Math.PI : 0;
      tooth.rotation.y = a;
      displayJaws.add(tooth);
    }
  }
  return displayJaws;
}

/**
 * Single source of truth for Chef Tako (the Sushi Chef Squid) with all 8 articulated
 * tentacles (waving arm, knife arm, 2 curling side tentacles, and 4 lower tentacles).
 * Shared between the pond-edge SushiShop and the 3D ShopPortraitScene.
 */
export function buildChefTakoRig(options?: { lowerTentaclesForward?: boolean }): ChefTakoRig {
  const root = new THREE.Group();
  const headPivot = new THREE.Group();
  const waveArmPivot = new THREE.Group();
  const knifeArmPivot = new THREE.Group();
  const sideTentacles: { pivot: THREE.Group; side: number }[] = [];
  const lowerTentacles: THREE.Group[] = [];

  const squidMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.54 });
  const chefCoatMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.72 });
  const bandMat = createLowPolyMaterial({ color: PALETTE.chefBand, roughness: 0.62 });
  const eyeMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.2 });
  const shineMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.3 });

  // Double-breasted white sushi chef jacket
  const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 0.54, 8), chefCoatMat);
  jacket.position.y = 0.25;
  jacket.castShadow = true;
  root.add(jacket);

  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.14, 0.1),
    createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.7 })
  );
  collar.position.set(0, 0.45, 0.21);
  root.add(collar);

  for (const bx of [-0.072, 0.072]) {
    for (const by of [0.22, 0.34]) {
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.04), eyeMat);
      btn.position.set(bx, by, 0.28);
      root.add(btn);
    }
  }

  // Head & coral-pink mantle pivot
  headPivot.position.set(0, 0.53, 0);
  root.add(headPivot);

  const headGeo = applyVertexGradient(
    new THREE.IcosahedronGeometry(0.33, 1),
    PALETTE.squidCoralDark,
    PALETTE.squidCoral,
    'y',
    0.04
  );
  headGeo.scale(0.96, 1.14, 0.92);
  const headMesh = new THREE.Mesh(headGeo, squidMat);
  headMesh.position.y = 0.25;
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Cute triangular mantle side fins
  for (const side of [-1, 1]) {
    const finGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.165, 0.33, 3),
      PALETTE.squidCoralDark,
      PALETTE.squidCream,
      'y',
      0.03
    );
    finGeo.scale(0.3, 1, 0.8);
    const fin = new THREE.Mesh(finGeo, squidMat);
    fin.position.set(side * 0.32, 0.43, -0.02);
    fin.rotation.z = side * -0.95;
    fin.castShadow = true;
    headPivot.add(fin);
  }

  // Big expressive eyes with white glints
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.135, 0.06), shineMat);
    sclera.position.set(side * 0.145, 0.195, 0.26);
    sclera.rotation.y = side * 0.24;
    headPivot.add(sclera);

    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.098, 0.05), eyeMat);
    pupil.position.set(side * 0.15, 0.195, 0.285);
    pupil.rotation.y = side * 0.24;
    headPivot.add(pupil);

    const glint = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.033, 0.03), shineMat);
    glint.position.set(side * 0.165, 0.225, 0.305);
    headPivot.add(glint);
  }

  // Red hachimaki headband & pleated Sushi Chef Toque
  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.325, 0.086, 8), bandMat);
  headband.position.y = 0.37;
  headPivot.add(headband);

  const toqueBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.22, 8), chefCoatMat);
  toqueBase.position.y = 0.51;
  toqueBase.castShadow = true;
  headPivot.add(toqueBase);

  const toquePuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.285, 0), chefCoatMat);
  toquePuff.scale.set(1.08, 0.81, 1.05);
  toquePuff.position.y = 0.73;
  toquePuff.castShadow = true;
  headPivot.add(toquePuff);

  // 4 lower tentacles (resting forward on portrait counter, or hanging down in world stall)
  if (options?.lowerTentaclesForward) {
    const tentGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.074, 0.44, 5),
      PALETTE.squidCream,
      PALETTE.squidCoral,
      'y',
      0.04
    );
    tentGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const tPivot = new THREE.Group();
      const spread = (i - 1.5) * 0.16;
      tPivot.position.set(spread, 0.13, 0.24);
      const tMesh = new THREE.Mesh(tentGeo, squidMat);
      tMesh.position.z = 0.13;
      tMesh.rotation.y = spread * 0.9;
      tPivot.add(tMesh);
      root.add(tPivot);
      lowerTentacles.push(tPivot);
    }
  } else {
    const tentGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.075, 0.56, 5),
      PALETTE.squidCream,
      PALETTE.squidCoral,
      'y',
      0.04
    );
    tentGeo.rotateX(Math.PI);
    for (let i = 0; i < 4; i++) {
      const tPivot = new THREE.Group();
      const angle = ((i - 1.5) / 3) * 1.4;
      tPivot.position.set(Math.sin(angle) * 0.24, 0.08, Math.cos(angle) * 0.18);
      const tMesh = new THREE.Mesh(tentGeo, squidMat);
      tMesh.position.y = -0.22;
      tMesh.rotation.z = -Math.sin(angle) * 0.45;
      tPivot.add(tMesh);
      root.add(tPivot);
      lowerTentacles.push(tPivot);
    }
  }

  // Left front waving tentacle (+X)
  waveArmPivot.position.set(0.29, 0.37, 0.1);
  const waveArm = new THREE.Mesh(
    applyVertexGradient(
      new THREE.CylinderGeometry(0.052, 0.082, 0.52, 5),
      PALETTE.squidCoralDark,
      PALETTE.squidCoral,
      'y',
      0.04
    ),
    squidMat
  );
  waveArm.position.set(0.14, 0.16, 0.12);
  waveArm.rotation.z = -0.58;
  waveArm.rotation.x = 0.33;
  waveArm.castShadow = true;
  waveArmPivot.add(waveArm);
  root.add(waveArmPivot);

  // Right front knife tentacle (-X)
  knifeArmPivot.position.set(-0.29, 0.35, 0.12);
  const knifeArm = new THREE.Mesh(
    applyVertexGradient(
      new THREE.CylinderGeometry(0.052, 0.082, 0.46, 5),
      PALETTE.squidCoralDark,
      PALETTE.squidCoral,
      'y',
      0.04
    ),
    squidMat
  );
  knifeArm.position.set(-0.08, -0.02, 0.18);
  knifeArm.rotation.x = 1.24;
  knifeArm.rotation.z = 0.25;
  knifeArm.castShadow = true;
  knifeArmPivot.add(knifeArm);

  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.056, 0.18),
    createLowPolyMaterial({ color: PALETTE.shackWoodDark })
  );
  handle.position.set(-0.14, -0.055, 0.38);
  knifeArmPivot.add(handle);

  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.11, 0.45),
    createLowPolyMaterial({
      color: PALETTE.ironLight,
      roughness: 0.2,
      metalness: 0.72,
    })
  );
  blade.position.set(-0.14, -0.035, 0.66);
  blade.castShadow = true;
  knifeArmPivot.add(blade);
  root.add(knifeArmPivot);

  // Extra curling mid-side tentacles (one on each side!)
  for (const side of [-1, 1]) {
    const sidePivot = new THREE.Group();
    sidePivot.position.set(side * 0.295, 0.24, 0.05);

    const upperSeg = new THREE.Mesh(
      applyVertexGradient(
        new THREE.CylinderGeometry(0.049, 0.075, 0.43, 5),
        PALETTE.squidCoralDark,
        PALETTE.squidCoral,
        'y',
        0.04
      ),
      squidMat
    );
    upperSeg.rotation.z = side * -1.17;
    upperSeg.rotation.y = side * -0.27;
    upperSeg.position.set(side * 0.195, -0.05, 0.06);
    upperSeg.castShadow = true;
    sidePivot.add(upperSeg);

    const curlTip = new THREE.Mesh(
      applyVertexGradient(
        new THREE.ConeGeometry(0.049, 0.35, 5),
        PALETTE.squidCoral,
        PALETTE.squidCream,
        'y',
        0.04
      ),
      squidMat
    );
    curlTip.rotation.z = side * -0.5;
    curlTip.rotation.x = 0.24;
    curlTip.position.set(side * 0.44, 0.035, 0.14);
    curlTip.castShadow = true;
    sidePivot.add(curlTip);

    root.add(sidePivot);
    sideTentacles.push({ pivot: sidePivot, side });
  }

  return { root, headPivot, waveArmPivot, knifeArmPivot, sideTentacles, lowerTentacles };
}
