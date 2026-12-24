import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';

export interface PigChopperRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  mainRotorPivot: THREE.Group;
  rotorBlurMesh: THREE.Mesh;
  tailRotorPivot: THREE.Group;
  winchDrumPivot: THREE.Group;
  winchAnchor: THREE.Object3D;
  pigHeadPivot: THREE.Group;
}

export interface GrapplingClawRig {
  root: THREE.Group;
  prongs: THREE.Group[];
  attachAnchor: THREE.Object3D;
}

/**
 * Builds the Option B low-poly Tactical Utility Helicopter piloted by a deadpan pink pig
 * wearing dark aviator sunglasses and a pilot headset, with an open side winch bay.
 * Oriented so nose points along +Z and tail boom extends along -Z.
 */
export function buildPigChopperRig(): PigChopperRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const oliveMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.68 });
  const yellowMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.56 });
  const darkMetalMat = createLowPolyMaterial({
    color: PALETTE.chopperDarkMetal,
    roughness: 0.48,
    metalness: 0.35,
  });
  const lightMetalMat = createLowPolyMaterial({
    color: PALETTE.ironMid,
    roughness: 0.36,
    metalness: 0.48,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: PALETTE.chopperGlass,
    transparent: true,
    opacity: 0.36,
    roughness: 0.15,
    metalness: 0.25,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  // --- Fuselage belly & floor ---
  const floor = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(1.52, 0.24, 2.85),
      PALETTE.chopperYellowDark,
      PALETTE.chopperYellowLight,
      'y',
      0.03
    ),
    yellowMat
  );
  floor.position.set(0, -0.46, 0.15);
  floor.castShadow = true;
  bodyPivot.add(floor);

  // Tapered olive-teal nose cone
  const nose = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(1.36, 0.52, 0.85),
      PALETTE.chopperOliveDark,
      PALETTE.chopperOliveLight,
      'y',
      0.04
    ),
    oliveMat
  );
  nose.position.set(0, -0.18, 1.72);
  nose.rotation.x = 0.24;
  nose.castShadow = true;
  bodyPivot.add(nose);

  const noseTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.14, 0.9),
    yellowMat
  );
  noseTrim.position.set(0, -0.34, 1.72);
  noseTrim.rotation.x = 0.18;
  bodyPivot.add(noseTrim);

  // Cockpit windshield frame + translucent glass panes
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.82, 0.06), glassMat);
  frontGlass.position.set(0, 0.34, 1.62);
  frontGlass.rotation.x = -0.42;
  bodyPivot.add(frontGlass);

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.11), oliveMat);
    pillar.position.set(side * 0.66, 0.34, 1.54);
    pillar.rotation.x = -0.42;
    pillar.castShadow = true;
    bodyPivot.add(pillar);

    const midPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.14), oliveMat);
    midPost.position.set(side * 0.72, 0.18, 0.62);
    midPost.castShadow = true;
    bodyPivot.add(midPost);

    // Side cockpit lower door sill
    const sill = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.12, 0.36, 0.95),
        PALETTE.chopperOliveDark,
        PALETTE.chopperOliveLight,
        'y',
        0.03
      ),
      oliveMat
    );
    sill.position.set(side * 0.72, -0.18, 1.08);
    sill.castShadow = true;
    bodyPivot.add(sill);
  }

  // Rear enclosed cabin bulkhead (behind the open winch bay)
  const rearCabin = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(1.56, 1.18, 1.18),
      PALETTE.chopperOliveDark,
      PALETTE.chopperOliveLight,
      'y',
      0.04
    ),
    oliveMat
  );
  rearCabin.position.set(0, 0.18, -0.82);
  rearCabin.castShadow = true;
  bodyPivot.add(rearCabin);

  // Yellow side accent panels & recessed dark windows on rear cabin
  const rearYellowStripe = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(1.61, 0.24, 1.2),
      PALETTE.chopperYellowDark,
      PALETTE.chopperYellowLight,
      'y',
      0.03
    ),
    yellowMat
  );
  rearYellowStripe.position.set(0, -0.24, -0.82);
  bodyPivot.add(rearYellowStripe);

  for (const side of [-1, 1]) {
    for (const wz of [-0.55, -1.04]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.3), glassMat);
      win.position.set(side * 0.78, 0.28, wz);
      bodyPivot.add(win);
    }
  }

  // Roof deck & bright yellow engine fairing on top
  const roof = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(1.56, 0.22, 2.58),
      PALETTE.chopperOliveDark,
      PALETTE.chopperOliveLight,
      'y',
      0.03
    ),
    oliveMat
  );
  roof.position.set(0, 0.78, 0.12);
  roof.castShadow = true;
  bodyPivot.add(roof);

  const engineCowling = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(0.92, 0.36, 1.55),
      PALETTE.chopperYellowDark,
      PALETTE.chopperYellowLight,
      'y',
      0.04
    ),
    yellowMat
  );
  engineCowling.position.set(0, 1.02, -0.18);
  engineCowling.castShadow = true;
  bodyPivot.add(engineCowling);

  const exhaust = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.34, 6),
    darkMetalMat
  );
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0, 1.02, -1.05);
  bodyPivot.add(exhaust);

  // --- Open Side Winch Bay (between z = +0.55 and z = -0.24, visible from both sides) ---
  const winchMount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.34), darkMetalMat);
  winchMount.position.set(0, 0.56, 0.15);
  bodyPivot.add(winchMount);

  const winchDrumPivot = new THREE.Group();
  winchDrumPivot.position.set(0, 0.42, 0.15);
  bodyPivot.add(winchDrumPivot);

  const drumCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.36, 7),
    lightMetalMat
  );
  drumCore.rotation.x = Math.PI / 2;
  winchDrumPivot.add(drumCore);

  for (const dz of [-0.18, 0.18]) {
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.04, 7),
      darkMetalMat
    );
    flange.rotation.x = Math.PI / 2;
    flange.position.z = dz;
    winchDrumPivot.add(flange);
  }

  // Anchor right under the open bay winch where the grappling cable originates
  const winchAnchor = new THREE.Object3D();
  winchAnchor.position.set(0, 0.28, 0.15);
  bodyPivot.add(winchAnchor);

  // --- Tail Boom, Stabilizers & Tail Rotor ---
  const boomGeo = applyVertexGradient(
    new THREE.CylinderGeometry(0.16, 0.36, 2.55, 6),
    PALETTE.chopperOliveDark,
    PALETTE.chopperOliveLight,
    'z',
    0.04
  );
  boomGeo.rotateX(Math.PI / 2);
  const tailBoom = new THREE.Mesh(boomGeo, oliveMat);
  tailBoom.position.set(0, 0.34, -2.55);
  tailBoom.rotation.x = 0.08;
  tailBoom.castShadow = true;
  bodyPivot.add(tailBoom);

  const boomYellowBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.12, 1.9),
    yellowMat
  );
  boomYellowBand.position.set(0, 0.48, -2.42);
  boomYellowBand.rotation.x = 0.08;
  bodyPivot.add(boomYellowBand);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.28), yellowMat);
  hStab.position.set(0, 0.42, -3.28);
  bodyPivot.add(hStab);

  const vFin = new THREE.Mesh(
    applyVertexGradient(
      new THREE.BoxGeometry(0.14, 0.96, 0.44),
      PALETTE.chopperOliveDark,
      PALETTE.chopperYellowLight,
      'y',
      0.04
    ),
    yellowMat
  );
  vFin.position.set(0, 0.84, -3.84);
  vFin.rotation.x = -0.34;
  vFin.castShadow = true;
  bodyPivot.add(vFin);

  const tailRotorPivot = new THREE.Group();
  tailRotorPivot.position.set(0.16, 0.94, -3.92);
  bodyPivot.add(tailRotorPivot);

  const tailHub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 6), darkMetalMat);
  tailHub.rotation.z = Math.PI / 2;
  tailRotorPivot.add(tailHub);
  for (let i = 0; i < 4; i++) {
    const bladeWrap = new THREE.Group();
    bladeWrap.rotation.x = (i / 4) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.08), darkMetalMat);
    blade.position.y = 0.26;
    bladeWrap.add(blade);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.085), yellowMat);
    tip.position.y = 0.48;
    bladeWrap.add(tip);
    tailRotorPivot.add(bladeWrap);
  }

  // --- Yellow Landing Skids ---
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.11, 0.1, 2.75),
        PALETTE.chopperYellowDark,
        PALETTE.chopperYellowLight,
        'y',
        0.02
      ),
      yellowMat
    );
    skid.position.set(side * 0.82, -0.98, 0.25);
    skid.castShadow = true;
    bodyPivot.add(skid);

    const skidTip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.34), yellowMat);
    skidTip.position.set(side * 0.82, -0.9, 1.72);
    skidTip.rotation.x = -0.5;
    bodyPivot.add(skidTip);

    for (const sz of [-0.55, 0.95]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.08), yellowMat);
      strut.position.set(side * 0.68, -0.72, sz);
      strut.rotation.z = side * 0.32;
      bodyPivot.add(strut);
    }
  }

  // --- Main Rotor Mast, 4 Blades & Subtle Blur Disc ---
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.38, 6), darkMetalMat);
  mast.position.set(0, 1.32, 0.02);
  bodyPivot.add(mast);

  const mainRotorPivot = new THREE.Group();
  mainRotorPivot.position.set(0, 1.5, 0.02);
  bodyPivot.add(mainRotorPivot);

  const mainHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.12, 7), darkMetalMat);
  mainRotorPivot.add(mainHub);

  for (let i = 0; i < 4; i++) {
    const bladeWrap = new THREE.Group();
    bladeWrap.rotation.y = (i / 4) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 2.55), darkMetalMat);
    blade.position.z = 1.34;
    blade.castShadow = true;
    bladeWrap.add(blade);
    const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.045, 0.32), yellowMat);
    bladeTip.position.z = 2.52;
    bladeWrap.add(bladeTip);
    mainRotorPivot.add(bladeWrap);
  }

  const blurGeo = new THREE.RingGeometry(0.45, 2.68, 16);
  blurGeo.rotateX(-Math.PI / 2);
  const rotorBlurMesh = new THREE.Mesh(
    blurGeo,
    new THREE.MeshBasicMaterial({
      color: PALETTE.foam,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rotorBlurMesh.position.set(0, 1.5, 0.02);
  bodyPivot.add(rotorBlurMesh);

  // --- Deadpan Pink Pig Pilot in Cockpit ---
  const { pilotGroup, headPivot: pigHeadPivot } = buildDeadpanPigPilot();
  pilotGroup.position.set(0, -0.28, 1.02);
  bodyPivot.add(pilotGroup);

  return {
    root,
    bodyPivot,
    mainRotorPivot,
    rotorBlurMesh,
    tailRotorPivot,
    winchDrumPivot,
    winchAnchor,
    pigHeadPivot,
  };
}

function buildDeadpanPigPilot(): { pilotGroup: THREE.Group; headPivot: THREE.Group } {
  const pilotGroup = new THREE.Group();
  const pigMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.62 });
  const snoutMat = createLowPolyMaterial({ color: PALETTE.pigSnout, roughness: 0.55 });
  const darkMat = createLowPolyMaterial({ color: PALETTE.aviatorLens, roughness: 0.28 });
  const earInnerMat = createLowPolyMaterial({ color: PALETTE.pigEarInner, roughness: 0.65 });
  const frameMat = createLowPolyMaterial({
    color: PALETTE.aviatorFrame,
    roughness: 0.32,
    metalness: 0.48,
  });

  // Chunky seated pig torso
  const torso = new THREE.Mesh(
    applyVertexGradient(
      new THREE.IcosahedronGeometry(0.32, 0),
      PALETTE.pigPinkDark,
      PALETTE.pigPinkLight,
      'y',
      0.04
    ),
    pigMat
  );
  torso.scale.set(1.05, 1.05, 0.92);
  torso.position.set(0, 0.22, 0);
  pilotGroup.add(torso);

  // Flight stick & hooves
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.03, 0.36, 5),
    darkMat
  );
  stick.position.set(0, 0.16, 0.32);
  stick.rotation.x = -0.2;
  pilotGroup.add(stick);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.3), pigMat);
    arm.position.set(side * 0.22, 0.24, 0.2);
    arm.rotation.y = -side * 0.45;
    pilotGroup.add(arm);
  }

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.52, 0.04);
  pilotGroup.add(headPivot);

  const head = new THREE.Mesh(
    applyVertexGradient(
      new THREE.IcosahedronGeometry(0.28, 1),
      PALETTE.pigPinkDark,
      PALETTE.pigPinkLight,
      'y',
      0.04
    ),
    pigMat
  );
  head.scale.set(1.06, 0.96, 1.0);
  head.position.set(0, 0.12, 0);
  headPivot.add(head);

  // Protruding flat-shaded piggy snout + twin nostrils
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 6), snoutMat);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(1.18, 1, 0.85);
  snout.position.set(0, 0.07, 0.26);
  headPivot.add(snout);

  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.03), darkMat);
    nostril.position.set(side * 0.055, 0.07, 0.33);
    headPivot.add(nostril);
  }

  // Perky pig ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 4), pigMat);
    ear.position.set(side * 0.21, 0.35, 0.02);
    ear.rotation.z = -side * 0.48;
    ear.rotation.x = 0.22;
    headPivot.add(ear);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), earInnerMat);
    inner.position.set(side * 0.21, 0.34, 0.05);
    inner.rotation.z = -side * 0.48;
    inner.rotation.x = 0.22;
    headPivot.add(inner);
  }

  // Deadpan dark aviator sunglasses
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.05), darkMat);
    lens.position.set(side * 0.1, 0.19, 0.24);
    lens.rotation.y = side * 0.18;
    headPivot.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.04), frameMat);
  bridge.position.set(0, 0.22, 0.25);
  headPivot.add(bridge);

  // Pilot headset (headband + earcups + mic boom)
  const headband = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.07), darkMat);
  headband.position.set(0, 0.39, -0.01);
  headPivot.add(headband);

  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 6), darkMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.3, 0.15, 0);
    headPivot.add(cup);
  }

  const micBoom = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.26), darkMat);
  micBoom.position.set(-0.24, 0.06, 0.14);
  micBoom.rotation.y = 0.45;
  headPivot.add(micBoom);

  return { pilotGroup, headPivot };
}

/**
 * Builds the chunky 3-prong mechanical grappling claw lowered on the chopper's winch line.
 */
export function buildGrapplingClawRig(): GrapplingClawRig {
  const root = new THREE.Group();
  const metalMat = createLowPolyMaterial({
    color: PALETTE.ironLight,
    roughness: 0.35,
    metalness: 0.52,
  });
  const darkMetalMat = createLowPolyMaterial({
    color: PALETTE.chopperDarkMetal,
    roughness: 0.45,
    metalness: 0.4,
  });
  const yellowMat = createLowPolyMaterial({
    color: PALETTE.chopperYellowLight,
    roughness: 0.5,
  });

  // Top cable shackle & pulley housing
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.18, 6), yellowMat);
  collar.position.y = 0.06;
  collar.castShadow = true;
  root.add(collar);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.14, 6), darkMetalMat);
  hub.position.y = -0.06;
  hub.castShadow = true;
  root.add(hub);

  const prongs: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const armHolder = new THREE.Group();
    armHolder.rotation.y = angle;
    armHolder.position.set(0, -0.1, 0);
    root.add(armHolder);

    const hingePivot = new THREE.Group();
    hingePivot.position.set(0, 0, 0.14);
    armHolder.add(hingePivot);

    // Upper angled claw segment
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), metalMat);
    upper.position.set(0, -0.13, 0.08);
    upper.rotation.x = -0.42;
    upper.castShadow = true;
    hingePivot.add(upper);

    // Lower inward-hooked prong tip
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.075), metalMat);
    lower.position.set(0, -0.34, 0.06);
    lower.rotation.x = 0.58;
    lower.castShadow = true;
    hingePivot.add(lower);

    prongs.push(hingePivot);
  }

  const attachAnchor = new THREE.Object3D();
  attachAnchor.position.set(0, -0.34, 0);
  root.add(attachAnchor);

  return { root, prongs, attachAnchor };
}
