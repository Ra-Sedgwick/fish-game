import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from './palette';

export interface PondObstacle {
  x: number;
  z: number;
  radius: number;
}

interface FloatingPad {
  mesh: THREE.Group;
  baseY: number;
  phase: number;
  baseRot: number;
}

interface DriftingCloud {
  mesh: THREE.Group;
  angle: number;
  radius: number;
  height: number;
  speed: number;
}

interface DriftingLeaf {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
  speed: number;
}

export interface PondEnvironment {
  group: THREE.Group;
  waterLevel: number;
  swimRadius: number;
  obstacles: PondObstacle[];
  update(time: number, dt: number): void;
}

/** Deterministic PRNG so the pond diorama always looks handcrafted and balanced */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPondEnvironment(): PondEnvironment {
  const rand = mulberry32(4207);
  const group = new THREE.Group();
  const waterLevel = 0.0;
  const pondRadius = 11.4;
  const swimRadius = 9.7;
  const obstacles: PondObstacle[] = [];
  const pads: FloatingPad[] = [];
  const clouds: DriftingCloud[] = [];
  const leaves: DriftingLeaf[] = [];

  // ---------------------------------------------------------------------------
  // 1. Octagonal Beveled Diorama Base & Cliff Underside
  // ---------------------------------------------------------------------------
  const rimGeo = applyVertexGradient(
    new THREE.CylinderGeometry(16.6, 17.5, 1.4, 8),
    0x383b4d,
    PALETTE.dioramaRim,
    'y',
    0.02
  );
  const rim = new THREE.Mesh(
    rimGeo,
    createLowPolyMaterial({ vertexColors: true, roughness: 0.85 })
  );
  rim.position.y = -2.1;
  rim.rotation.y = Math.PI / 8;
  rim.receiveShadow = true;
  group.add(rim);

  // Angular floating cliff underside (tapered faceted rock island beneath the tray)
  const cliffUnderGeo = new THREE.CylinderGeometry(16.2, 5.2, 7.5, 8, 2);
  const cliffPos = cliffUnderGeo.attributes.position;
  for (let i = 0; i < cliffPos.count; i++) {
    const y = cliffPos.getY(i);
    if (y < 2.5) {
      const jitterX = (rand() - 0.5) * 1.6;
      const jitterZ = (rand() - 0.5) * 1.6;
      cliffPos.setX(i, cliffPos.getX(i) + jitterX);
      cliffPos.setZ(i, cliffPos.getZ(i) + jitterZ);
    }
  }
  const cliffUnder = new THREE.Mesh(
    applyVertexGradient(cliffUnderGeo, PALETTE.rockDark, PALETTE.rockLight, 'y', 0.05),
    createLowPolyMaterial({ vertexColors: true })
  );
  cliffUnder.position.y = -6.5;
  cliffUnder.rotation.y = Math.PI / 8;
  group.add(cliffUnder);

  // Warm sandy pond bed (subdivided low-poly disc with gentle bowl depth)
  const bedGeo = new THREE.CircleGeometry(15.6, 24);
  bedGeo.rotateX(-Math.PI / 2);
  // Build custom multi-ring pond basin geometry for crisp faceted bowl shading
  const basinGeo = buildPondBasinGeometry(15.8, pondRadius, rand);
  const basin = new THREE.Mesh(
    applyVertexGradient(basinGeo, PALETTE.sandDeep, PALETTE.sandLight, 'y', 0.04),
    createLowPolyMaterial({ vertexColors: true, roughness: 0.92 })
  );
  basin.receiveShadow = true;
  group.add(basin);
  bedGeo.dispose();

  // Underwater decorative pebbles on the sand floor
  const pebbleMat = createLowPolyMaterial({ vertexColors: true });
  for (let i = 0; i < 28; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 1.5 + rand() * (swimRadius - 1.2);
    const scale = 0.25 + rand() * 0.48;
    const pGeo = applyVertexGradient(
      new THREE.DodecahedronGeometry(scale, 0),
      PALETTE.rockMid,
      PALETTE.steppingStone,
      'y',
      0.06
    );
    const pebble = new THREE.Mesh(pGeo, pebbleMat);
    pebble.scale.set(1.2, 0.45, 0.95);
    pebble.position.set(Math.cos(angle) * dist, -1.78 + rand() * 0.12, Math.sin(angle) * dist);
    pebble.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    pebble.receiveShadow = true;
    group.add(pebble);
  }

  // ---------------------------------------------------------------------------
  // 2. Tiered Overhanging Mint-Emerald Grass Banks & Cliff Terraces
  // ---------------------------------------------------------------------------
  const bankSegments = 10;
  for (let i = 0; i < bankSegments; i++) {
    const angle = (i / bankSegments) * Math.PI * 2 + 0.15;
    // Leave one slightly lower sandy cove in front (+Z) for clean camera sightlines
    const isFrontCove = Math.sin(angle) > 0.65;
    const bankDist = pondRadius + (isFrontCove ? 2.55 : 1.75 + rand() * 0.75);
    const bankRadius = isFrontCove ? 2.6 : 3.0 + rand() * 1.1;
    const bankHeight = isFrontCove ? 0.8 : 1.35 + rand() * 1.15;

    const bank = createGrassTerrace(bankRadius, bankHeight, rand);
    bank.position.set(Math.cos(angle) * bankDist, -0.35, Math.sin(angle) * bankDist);
    bank.rotation.y = angle + rand() * 0.6;
    group.add(bank);

    // Occasional second overhanging upper terrace on the back/sides (like Tinh Hoang's stacked ledges)
    if (!isFrontCove && i % 2 === 0) {
      const upper = createGrassTerrace(bankRadius * 0.72, bankHeight * 0.65, rand);
      upper.position.set(
        Math.cos(angle) * (bankDist + 1.05),
        bankHeight - 0.35,
        Math.sin(angle) * (bankDist + 1.05)
      );
      upper.rotation.y = angle - 0.4;
      group.add(upper);

      // Add a stylized tree or palm on high terraces
      const topY = bankHeight * 1.65 - 0.32;
      const treeX = Math.cos(angle) * (bankDist + 0.95);
      const treeZ = Math.sin(angle) * (bankDist + 0.95);
      if (i % 4 === 0) {
        const palm = createPalmTree(rand);
        palm.position.set(treeX, topY, treeZ);
        palm.rotation.y = angle + Math.PI;
        group.add(palm);
      } else {
        const tree = createConfettiTree(rand);
        tree.position.set(treeX, topY, treeZ);
        group.add(tree);
      }
    }

    // Scatter flowers & grass tufts on the lower bank top
    const propCount = isFrontCove ? 2 : 4;
    for (let p = 0; p < propCount; p++) {
      const pAngle = rand() * Math.PI * 2;
      const pDist = rand() * (bankRadius * 0.62);
      const px = bank.position.x + Math.cos(pAngle) * pDist;
      const pz = bank.position.z + Math.sin(pAngle) * pDist;
      if (Math.hypot(px, pz) < pondRadius + 0.5) continue;

      if (p % 2 === 0) {
        const flower = createLowPolyFlower(rand);
        flower.position.set(px, bankHeight - 0.32, pz);
        group.add(flower);
      } else {
        const tuft = createGrassTuft(rand);
        tuft.position.set(px, bankHeight - 0.34, pz);
        group.add(tuft);
      }
    }
  }

  // Add stepping stones around the shallow cove edge
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.36 + i * 0.22;
    const d = pondRadius + 0.35 + (i % 2) * 0.45;
    const stoneGeo = applyVertexGradient(
      new THREE.CylinderGeometry(0.65, 0.78, 0.32, 6),
      PALETTE.rockMid,
      PALETTE.steppingStone,
      'y',
      0.03
    );
    const stone = new THREE.Mesh(stoneGeo, pebbleMat);
    stone.position.set(Math.cos(a) * d, -0.05, Math.sin(a) * d);
    stone.rotation.y = rand() * Math.PI;
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // ---------------------------------------------------------------------------
  // 3. Emerging Pond Boulders (with Waterline Foam Rings & Collision Radii)
  // ---------------------------------------------------------------------------
  const boulderSpecs = [
    { x: -4.2, z: -3.4, r: 1.55, h: 1.65 },
    { x: 4.8, z: -2.2, r: 1.35, h: 1.3 },
    { x: -1.8, z: 4.9, r: 1.15, h: 1.05 },
    { x: 5.1, z: 4.4, r: 1.45, h: 1.45 },
    { x: -6.4, z: 1.6, r: 1.25, h: 1.15 },
  ];

  const foamMat = new THREE.MeshBasicMaterial({
    color: PALETTE.foam,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  const rockFoamRings: { mesh: THREE.Mesh; phase: number }[] = [];

  for (const spec of boulderSpecs) {
    const rockGroup = new THREE.Group();
    const mainGeo = new THREE.DodecahedronGeometry(spec.r, 0);
    const rPos = mainGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      rPos.setX(i, rPos.getX(i) * (0.9 + rand() * 0.25));
      rPos.setY(i, rPos.getY(i) * (spec.h / spec.r));
      rPos.setZ(i, rPos.getZ(i) * (0.9 + rand() * 0.25));
    }
    const rock = new THREE.Mesh(
      applyVertexGradient(mainGeo, PALETTE.rockDark, PALETTE.rockLight, 'y', 0.06),
      createLowPolyMaterial({ vertexColors: true, roughness: 0.85 })
    );
    rock.position.y = -0.3;
    rock.rotation.y = rand() * Math.PI * 2;
    rock.castShadow = true;
    rock.receiveShadow = true;
    rockGroup.add(rock);

    // Small moss/grass cap on a couple of boulders
    if (spec.r > 1.3) {
      const mossGeo = applyVertexGradient(
        new THREE.CylinderGeometry(spec.r * 0.48, spec.r * 0.62, 0.24, 6),
        PALETTE.grassRim,
        PALETTE.grassTop,
        'y',
        0.03
      );
      const moss = new THREE.Mesh(
        mossGeo,
        createLowPolyMaterial({ vertexColors: true })
      );
      moss.position.y = spec.h * 0.78;
      moss.castShadow = true;
      rockGroup.add(moss);

      const flower = createLowPolyFlower(rand);
      flower.position.set(0.12, spec.h * 0.9, -0.08);
      rockGroup.add(flower);
    }

    // Crisp low-poly foam ring around the rock waterline
    const ringGeo = new THREE.RingGeometry(spec.r * 0.92, spec.r * 1.18, 9);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, foamMat);
    ring.position.y = waterLevel + 0.03;
    rockGroup.add(ring);
    rockFoamRings.push({ mesh: ring, phase: rand() * Math.PI * 2 });

    rockGroup.position.set(spec.x, 0, spec.z);
    group.add(rockGroup);

    obstacles.push({
      x: spec.x,
      z: spec.z,
      radius: spec.r + 0.55,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Floating Low-Poly Lily Pads & Magenta Lotus Blooms
  // ---------------------------------------------------------------------------
  const padLocations = [
    { x: -2.2, z: -5.8, s: 1.05, flower: true },
    { x: -0.7, z: -6.7, s: 0.75, flower: false },
    { x: 2.6, z: -5.4, s: 0.95, flower: true },
    { x: 7.2, z: -0.4, s: 1.0, flower: false },
    { x: 6.9, z: 1.3, s: 0.72, flower: true },
    { x: -6.8, z: -2.0, s: 0.88, flower: false },
    { x: -5.3, z: 5.5, s: 1.02, flower: true },
    { x: -3.7, z: 6.4, s: 0.7, flower: false },
    { x: 1.8, z: 6.8, s: 0.92, flower: false },
  ];

  for (const loc of padLocations) {
    const pad = createLilyPad(loc.s, loc.flower, rand);
    pad.position.set(loc.x, waterLevel + 0.05, loc.z);
    const baseRot = rand() * Math.PI * 2;
    pad.rotation.y = baseRot;
    group.add(pad);
    pads.push({
      mesh: pad,
      baseY: waterLevel + 0.05,
      phase: rand() * Math.PI * 2,
      baseRot,
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Animated Flat-Shaded Translucent Turquoise Water Surface
  // ---------------------------------------------------------------------------
  const waterGeo = new THREE.CircleGeometry(pondRadius + 1.15, 28);
  // Build a triangulated radial water grid so waves ripple cleanly across the pond
  const animatedWaterGeo = buildRadialWaterGeometry(pondRadius + 1.25, 11, 28);
  const waterPosAttr = animatedWaterGeo.attributes.position as THREE.BufferAttribute;
  const waterBasePos = new Float32Array(waterPosAttr.array.length);
  waterBasePos.set(waterPosAttr.array);

  // Paint a cyan-to-turquoise radial gradient across the water facets
  const wColors = new Float32Array(waterPosAttr.count * 3);
  const cShallow = new THREE.Color(PALETTE.waterShallow);
  const cDeep = new THREE.Color(PALETTE.waterDeep);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < waterPosAttr.count; i++) {
    const r = Math.hypot(waterPosAttr.getX(i), waterPosAttr.getZ(i));
    const t = THREE.MathUtils.clamp(1 - r / (pondRadius + 1.0), 0, 1);
    tmpColor.copy(cShallow).lerp(cDeep, t * 0.72);
    wColors[i * 3] = tmpColor.r;
    wColors[i * 3 + 1] = tmpColor.g;
    wColors[i * 3 + 2] = tmpColor.b;
  }
  animatedWaterGeo.setAttribute('color', new THREE.BufferAttribute(wColors, 3));
  waterGeo.dispose();

  const waterMat = createLowPolyMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.66,
    roughness: 0.2,
    metalness: 0.06,
  });
  const waterMesh = new THREE.Mesh(animatedWaterGeo, waterMat);
  waterMesh.position.y = waterLevel;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Subtle shoreline foam ring around the perimeter of the pond
  const shoreFoamGeo = new THREE.RingGeometry(pondRadius - 0.15, pondRadius + 0.3, 24);
  shoreFoamGeo.rotateX(-Math.PI / 2);
  const shoreFoam = new THREE.Mesh(
    shoreFoamGeo,
    new THREE.MeshBasicMaterial({
      color: PALETTE.foam,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  shoreFoam.position.y = waterLevel + 0.025;
  group.add(shoreFoam);

  // ---------------------------------------------------------------------------
  // 6. Low-Poly Flat-Bottomed Clouds & Drifting Confetti Leaf Shards
  // ---------------------------------------------------------------------------
  for (let i = 0; i < 5; i++) {
    const cloud = createLowPolyCloud(rand);
    const angle = (i / 5) * Math.PI * 2 + rand() * 0.4;
    const radius = 19 + rand() * 9;
    const height = 9.5 + rand() * 5.0;
    cloud.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    group.add(cloud);
    clouds.push({
      mesh: cloud,
      angle,
      radius,
      height,
      speed: 0.018 + rand() * 0.014,
    });
  }

  const leafColors = [
    PALETTE.leafLemon,
    PALETTE.frondTip,
    PALETTE.leafTurquoise,
    PALETTE.flowerMagenta,
  ];
  const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
  shardGeo.scale(1.2, 0.25, 0.7);
  for (let i = 0; i < 24; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: leafColors[i % leafColors.length],
    });
    const leaf = new THREE.Mesh(shardGeo, mat);
    const angle = rand() * Math.PI * 2;
    const dist = 3 + rand() * 12;
    const basePos = new THREE.Vector3(
      Math.cos(angle) * dist,
      2.2 + rand() * 5.8,
      Math.sin(angle) * dist
    );
    leaf.position.copy(basePos);
    group.add(leaf);
    leaves.push({
      mesh: leaf,
      basePos,
      phase: rand() * Math.PI * 2,
      speed: 0.5 + rand() * 0.7,
    });
  }

  // ---------------------------------------------------------------------------
  // Animation update
  // ---------------------------------------------------------------------------
  function update(time: number, dt: number): void {
    // Ripple water vertices gently
    for (let i = 0; i < waterPosAttr.count; i++) {
      const bx = waterBasePos[i * 3];
      const bz = waterBasePos[i * 3 + 2];
      const dist = Math.hypot(bx, bz);
      const edgeFade = THREE.MathUtils.clamp(1 - dist / (pondRadius + 1.4), 0.15, 1);
      const wave =
        Math.sin(bx * 0.55 + time * 1.65) * 0.055 +
        Math.cos(bz * 0.62 - time * 1.35) * 0.05 +
        Math.sin((bx + bz) * 0.35 + time * 1.1) * 0.03;
      waterPosAttr.setY(i, wave * edgeFade);
    }
    waterPosAttr.needsUpdate = true;
    animatedWaterGeo.computeVertexNormals();

    // Gentle foam ring pulsing around rocks & shore
    for (const rf of rockFoamRings) {
      const pulse = 1 + Math.sin(time * 2.1 + rf.phase) * 0.045;
      rf.mesh.scale.set(pulse, 1, pulse);
    }
    const shorePulse = 1 + Math.sin(time * 1.4) * 0.008;
    shoreFoam.scale.set(shorePulse, 1, shorePulse);

    // Bob lily pads on water
    for (const p of pads) {
      p.mesh.position.y = p.baseY + Math.sin(time * 1.8 + p.phase) * 0.035;
      p.mesh.rotation.y = p.baseRot + Math.sin(time * 0.55 + p.phase) * 0.06;
      p.mesh.rotation.z = Math.cos(time * 1.3 + p.phase) * 0.03;
    }

    // Drift clouds lazily around the diorama
    for (const c of clouds) {
      c.angle += c.speed * dt;
      c.mesh.position.x = Math.cos(c.angle) * c.radius;
      c.mesh.position.z = Math.sin(c.angle) * c.radius;
      c.mesh.position.y = c.height + Math.sin(time * 0.5 + c.angle) * 0.25;
      c.mesh.lookAt(0, c.height, 0);
    }

    // Flutter ambient golden/lime leaf shards
    for (const l of leaves) {
      const t = time * l.speed + l.phase;
      l.mesh.position.x = l.basePos.x + Math.sin(t) * 0.7;
      l.mesh.position.y = l.basePos.y + Math.cos(t * 0.85) * 0.45;
      l.mesh.position.z = l.basePos.z + Math.cos(t * 0.7) * 0.7;
      l.mesh.rotation.set(t * 1.4, t * 1.1, t * 0.9);
    }
  }

  return {
    group,
    waterLevel,
    swimRadius,
    obstacles,
    update,
  };
}

// =============================================================================
// Procedural Low-Poly Geometry Builders
// =============================================================================

function buildPondBasinGeometry(
  outerRadius: number,
  pondRadius: number,
  rand: () => number
): THREE.BufferGeometry {
  const rings = 5;
  const segments = 24;
  const vertices: number[] = [];
  const ringCoords: THREE.Vector3[][] = [];

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const radius = t * outerRadius;
    const ring: THREE.Vector3[] = [];
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      // Bowl shape: deep flat sand center, slopes up to shore apron
      let y = -1.85;
      if (radius > pondRadius - 1.5) {
        const shoreT = THREE.MathUtils.clamp((radius - (pondRadius - 1.5)) / 3.8, 0, 1);
        y = THREE.MathUtils.lerp(-1.85, -0.35, shoreT * shoreT);
      } else if (r > 0) {
        y += (rand() - 0.5) * 0.18;
      }
      const jitterR = r === 0 || r === rings ? 0 : (rand() - 0.5) * 0.35;
      ring.push(new THREE.Vector3(Math.cos(a) * (radius + jitterR), y, Math.sin(a) * (radius + jitterR)));
    }
    ringCoords.push(ring);
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const next = (s + 1) % segments;
      const a = ringCoords[r][s];
      const b = ringCoords[r][next];
      const c = ringCoords[r + 1][s];
      const d = ringCoords[r + 1][next];
      vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      vertices.push(b.x, b.y, b.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildRadialWaterGeometry(
  radius: number,
  rings: number,
  segments: number
): THREE.BufferGeometry {
  const vertices: number[] = [];
  const ringPts: THREE.Vector3[][] = [];

  for (let r = 0; r <= rings; r++) {
    const rad = (r / rings) * radius;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad));
    }
    ringPts.push(pts);
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const next = (s + 1) % segments;
      const a = ringPts[r][s];
      const b = ringPts[r][next];
      const c = ringPts[r + 1][s];
      const d = ringPts[r + 1][next];
      vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      vertices.push(b.x, b.y, b.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

function createGrassTerrace(
  radius: number,
  height: number,
  rand: () => number
): THREE.Group {
  const terrace = new THREE.Group();
  const sides = 6 + Math.floor(rand() * 2);

  // Angular slate cliff base
  const rockGeo = applyVertexGradient(
    new THREE.CylinderGeometry(radius * 0.88, radius * 0.98, height, sides),
    PALETTE.rockDark,
    PALETTE.rockLight,
    'y',
    0.05
  );
  const rock = new THREE.Mesh(
    rockGeo,
    createLowPolyMaterial({ vertexColors: true, roughness: 0.88 })
  );
  rock.position.y = height * 0.5;
  rock.castShadow = true;
  rock.receiveShadow = true;
  terrace.add(rock);

  // Overhanging thick beveled mint-emerald grass slab (signature Tinh Hoang look)
  const capHeight = 0.44;
  const capGeo = applyVertexGradient(
    new THREE.CylinderGeometry(radius * 1.04, radius * 0.96, capHeight, sides),
    PALETTE.grassRimDark,
    PALETTE.grassTop,
    'y',
    0.03
  );
  const cap = new THREE.Mesh(
    capGeo,
    createLowPolyMaterial({ vertexColors: true, roughness: 0.72 })
  );
  cap.position.y = height + capHeight * 0.35;
  cap.castShadow = true;
  cap.receiveShadow = true;
  terrace.add(cap);

  return terrace;
}

function createPalmTree(rand: () => number): THREE.Group {
  const palm = new THREE.Group();

  // Curved segmented grey-beige trunk
  const segments = 5;
  let curY = 0;
  let curX = 0;
  for (let i = 0; i < segments; i++) {
    const segH = 0.68;
    const rTop = 0.24 - i * 0.025;
    const rBot = 0.28 - i * 0.025;
    const segGeo = applyVertexGradient(
      new THREE.CylinderGeometry(rTop, rBot, segH, 5),
      PALETTE.palmTrunkDark,
      PALETTE.palmTrunkLight,
      'y',
      0.03
    );
    const seg = new THREE.Mesh(
      segGeo,
      createLowPolyMaterial({ vertexColors: true })
    );
    const lean = i * 0.11;
    seg.position.set(curX, curY + segH * 0.5, 0);
    seg.rotation.z = -lean;
    seg.castShadow = true;
    palm.add(seg);
    curY += Math.cos(lean) * segH * 0.92;
    curX += Math.sin(lean) * segH * 0.92;
  }

  // Broad cyan-to-lime gradient paddle fronds
  const crown = new THREE.Group();
  crown.position.set(curX, curY + 0.1, 0);
  const frondCount = 6;
  const frondMat = createLowPolyMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.65,
  });

  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + rand() * 0.2;
    const frondGroup = new THREE.Group();
    frondGroup.rotation.y = angle;

    // 2-segment drooping low-poly paddle frond
    const innerGeo = applyVertexGradient(
      new THREE.BoxGeometry(0.65, 0.08, 1.35),
      PALETTE.frondBase,
      PALETTE.grassMid,
      'z',
      0.03
    );
    const inner = new THREE.Mesh(innerGeo, frondMat);
    inner.position.set(0, 0.15, 0.7);
    inner.rotation.x = -0.22;
    inner.castShadow = true;
    frondGroup.add(inner);

    const tipGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.42, 1.35, 4),
      PALETTE.grassMid,
      PALETTE.frondTip,
      'y',
      0.03
    );
    tipGeo.rotateX(Math.PI / 2);
    tipGeo.scale(1, 0.18, 1);
    const tip = new THREE.Mesh(tipGeo, frondMat);
    tip.position.set(0, -0.05, 1.85);
    tip.rotation.x = 0.42;
    tip.castShadow = true;
    frondGroup.add(tip);

    crown.add(frondGroup);
  }
  palm.add(crown);

  return palm;
}

function createConfettiTree(rand: () => number): THREE.Group {
  const tree = new THREE.Group();

  // Slim tan trunk with a fork
  const trunkMat = createLowPolyMaterial({ color: PALETTE.treeTrunk });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 2.7, 5), trunkMat);
  trunk.position.y = 1.35;
  trunk.castShadow = true;
  tree.add(trunk);

  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.2, 5), trunkMat);
  branch.position.set(0.32, 2.15, 0.1);
  branch.rotation.z = -0.6;
  branch.castShadow = true;
  tree.add(branch);

  // Confetti-like faceted diamond leaf shards in cobalt, turquoise, emerald, and lemon
  const colors = [
    PALETTE.leafCobalt,
    PALETTE.leafTurquoise,
    PALETTE.leafEmerald,
    PALETTE.leafEmerald,
    PALETTE.leafLemon,
  ];
  const shardGeo = new THREE.OctahedronGeometry(0.28, 0);
  shardGeo.scale(1.0, 0.45, 0.72);

  const materials = colors.map((c) => createLowPolyMaterial({ color: c, roughness: 0.65 }));

  for (let i = 0; i < 42; i++) {
    const mat = materials[Math.floor(rand() * materials.length)];
    const leaf = new THREE.Mesh(shardGeo, mat);
    const theta = rand() * Math.PI * 2;
    const phi = rand() * Math.PI;
    const r = 0.45 + rand() * 1.15;
    leaf.position.set(
      Math.sin(phi) * Math.cos(theta) * r + (rand() > 0.7 ? 0.35 : 0),
      2.85 + Math.cos(phi) * r * 0.85,
      Math.sin(phi) * Math.sin(theta) * r
    );
    leaf.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const sc = 0.65 + rand() * 0.85;
    leaf.scale.setScalar(sc);
    leaf.castShadow = true;
    tree.add(leaf);
  }

  return tree;
}

function createLowPolyFlower(rand: () => number): THREE.Group {
  const flower = new THREE.Group();
  const petalColor = rand() > 0.4 ? PALETTE.flowerMagenta : PALETTE.flowerViolet;
  const petalMat = createLowPolyMaterial({ color: petalColor, roughness: 0.6 });
  const centerMat = createLowPolyMaterial({ color: PALETTE.flowerCenter, roughness: 0.5 });

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, 0.28, 4),
    createLowPolyMaterial({ color: PALETTE.grassRim })
  );
  stem.position.y = 0.14;
  flower.add(stem);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), petalMat);
    petal.scale.set(1.1, 0.4, 0.75);
    petal.position.set(Math.cos(a) * 0.12, 0.28, Math.sin(a) * 0.12);
    petal.rotation.y = -a;
    flower.add(petal);
  }

  const center = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), centerMat);
  center.position.y = 0.31;
  flower.add(center);

  return flower;
}

function createGrassTuft(rand: () => number): THREE.Group {
  const tuft = new THREE.Group();
  const mat = createLowPolyMaterial({
    color: rand() > 0.5 ? PALETTE.grassTop : PALETTE.frondTip,
  });
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36 + rand() * 0.18, 3), mat);
    blade.position.set((rand() - 0.5) * 0.18, 0.16, (rand() - 0.5) * 0.18);
    blade.rotation.set((rand() - 0.5) * 0.45, rand() * Math.PI, (rand() - 0.5) * 0.45);
    tuft.add(blade);
  }
  return tuft;
}

function createLilyPad(scale: number, withFlower: boolean, rand: () => number): THREE.Group {
  const padGroup = new THREE.Group();

  // Notched low-poly pie cylinder for classic lily pad silhouette
  const padGeo = applyVertexGradient(
    new THREE.CylinderGeometry(scale, scale * 0.94, 0.09, 10, 1, false, 0.24, Math.PI * 2 - 0.48),
    PALETTE.frondBase,
    PALETTE.frondTip,
    'x',
    0.04
  );
  const pad = new THREE.Mesh(
    padGeo,
    createLowPolyMaterial({ vertexColors: true, roughness: 0.62 })
  );
  pad.castShadow = true;
  pad.receiveShadow = true;
  padGroup.add(pad);

  if (withFlower) {
    const lotus = new THREE.Group();
    const outerMat = createLowPolyMaterial({ color: PALETTE.flowerMagenta, roughness: 0.5 });
    const innerMat = createLowPolyMaterial({ color: PALETTE.flowerViolet, roughness: 0.5 });
    const coreMat = createLowPolyMaterial({ color: PALETTE.flowerCenter, roughness: 0.4 });

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), outerMat);
      p.position.set(Math.cos(a) * 0.16, 0.12, Math.sin(a) * 0.16);
      p.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      lotus.add(p);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), innerMat);
      p.position.set(Math.cos(a) * 0.09, 0.16, Math.sin(a) * 0.09);
      p.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      lotus.add(p);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), coreMat);
    core.position.y = 0.17;
    lotus.add(core);
    lotus.position.set((rand() - 0.5) * 0.15, 0.02, (rand() - 0.5) * 0.15);
    padGroup.add(lotus);
  }

  return padGroup;
}

function createLowPolyCloud(rand: () => number): THREE.Group {
  const cloud = new THREE.Group();
  const puffCount = 3 + Math.floor(rand() * 2);

  for (let i = 0; i < puffCount; i++) {
    const r = 1.1 + (i === 0 ? 0.55 : rand() * 0.5);
    const geo = new THREE.IcosahedronGeometry(r, 1);
    const pos = geo.attributes.position;
    // Slice bottom flat for Tinh Hoang's signature flat-bottomed clouds
    for (let v = 0; v < pos.count; v++) {
      if (pos.getY(v) < -r * 0.18) {
        pos.setY(v, -r * 0.18);
      }
    }
    const painted = applyVertexGradient(geo, PALETTE.cloudUnder, PALETTE.cloudTop, 'y', 0.02);
    const puff = new THREE.Mesh(
      painted,
      createLowPolyMaterial({ vertexColors: true, roughness: 0.9 })
    );
    puff.position.set((i - (puffCount - 1) / 2) * 1.45, rand() * 0.25, (rand() - 0.5) * 0.55);
    cloud.add(puff);
  }

  return cloud;
}
