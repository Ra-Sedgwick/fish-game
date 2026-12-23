import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from './palette';
import { createRoundedJawArchGeometry } from './fish';
import type { PondObstacle } from './pond';

/**
 * Pond-edge wooden sushi stall run by Chef Tako, a low-poly Sushi Chef Squid.
 * Displays Tuna Maki rolls and Iron Jaws on the counter and exposes an interactive
 * water dock zone where the player fish can swim up to open the shop.
 */
export class SushiShop {
  public readonly group = new THREE.Group();
  public readonly obstacle: PondObstacle;
  public readonly zoneCenter = new THREE.Vector3();
  public readonly zoneRadius = 3.05;

  private readonly stallGroup = new THREE.Group();
  private readonly squidGroup = new THREE.Group();
  private readonly squidHeadPivot = new THREE.Group();
  private readonly waveTentaclePivot = new THREE.Group();
  private readonly knifeTentaclePivot = new THREE.Group();
  private readonly sideTentacles: { pivot: THREE.Group; side: number }[] = [];
  private readonly lowerTentacles: THREE.Group[] = [];
  private readonly lanterns: THREE.Group[] = [];
  private readonly zoneRing: THREE.Mesh;
  private readonly zoneRingMat: THREE.MeshBasicMaterial;
  private readonly zoneInner: THREE.Mesh;
  private readonly zoneInnerMat: THREE.MeshBasicMaterial;

  private playerInRange = false;
  private excitement = 0;

  constructor(private readonly waterLevel: number) {
    // Place snugly against the North-East grassy bank facing inward toward pond center
    const stallX = 4.4;
    const stallZ = -8.8;
    const facingYaw = Math.atan2(-stallX, -stallZ);

    this.stallGroup.position.set(stallX, this.waterLevel, stallZ);
    this.stallGroup.rotation.y = facingYaw;
    this.group.add(this.stallGroup);

    // Solid pier footprint so fish & boat glide cleanly around the stall stilts
    this.obstacle = { x: stallX, z: stallZ, radius: 1.75 };

    // Compute world-space shop interaction dock zone directly in front of the counter (+Z)
    const forwardX = Math.sin(facingYaw);
    const forwardZ = Math.cos(facingYaw);
    this.zoneCenter.set(stallX + forwardX * 2.45, this.waterLevel, stallZ + forwardZ * 2.45);

    this.buildShack();
    this.buildCounterDisplays();
    this.buildSushiChefSquid();

    // Glowing floating water zone ring right in front of the counter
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

  public isPlayerInRange(playerPos: THREE.Vector3): boolean {
    return (
      Math.hypot(playerPos.x - this.zoneCenter.x, playerPos.z - this.zoneCenter.z) <=
      this.zoneRadius
    );
  }

  private buildShack(): void {
    const woodMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.82 });
    const darkWoodMat = createLowPolyMaterial({ color: PALETTE.shackWoodDark, roughness: 0.86 });

    // 1. Sturdy pier stilts rooted into the sandy pond bed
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

    // 2. Wooden pier deck planks
    const deckGeo = applyVertexGradient(
      new THREE.BoxGeometry(2.75, 0.22, 2.05),
      PALETTE.shackWoodDark,
      PALETTE.shackWood,
      'y',
      0.04
    );
    const deck = new THREE.Mesh(deckGeo, woodMat);
    deck.position.set(0, 0.28, 0.02);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.stallGroup.add(deck);

    // Subtle waterline foam collar around the front pier edge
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

    // 3. Serving counter facing the pond (+Z)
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

    // Back wooden half-wall behind Chef Tako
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

    // 4. Four corner timber columns supporting the awning roof
    for (const sx of [-1.14, 1.14]) {
      for (const sz of [-0.82, 0.72]) {
        const colH = sz > 0 ? 2.15 : 1.92;
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, colH, 0.14), darkWoodMat);
        col.position.set(sx, 0.38 + colH * 0.5, sz);
        col.castShadow = true;
        this.stallGroup.add(col);
      }
    }

    // 5. Striped coral-red & cream sloped stall awning roof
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

    // Wooden roof ridge beam & decorative sushi emblem signboard above front eave
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.12, 0.14), darkWoodMat);
    beam.position.set(0, -0.06, 1.12);
    roofGroup.add(beam);

    // Mini hanging noren curtain flaps under the front awning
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

    // Cute maki sign emblem mounted at center of the front awning
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.42, 0.08),
      createLowPolyMaterial({ color: PALETTE.boatWoodLight, roughness: 0.75 })
    );
    signBoard.position.set(0, 2.74, 0.92);
    signBoard.castShadow = true;
    this.stallGroup.add(signBoard);

    const signMaki = this.createMakiMesh(0.14, 0.11);
    signMaki.rotation.x = Math.PI / 2;
    signMaki.position.set(0, 2.74, 0.99);
    this.stallGroup.add(signMaki);

    // 6. Two swaying warm glowing paper chochin lanterns hanging from front eaves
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

    // Gentle warm local glow over the sushi counter
    const counterLight = new THREE.PointLight(PALETTE.lanternGlow, 1.15, 6.2, 1.8);
    counterLight.position.set(0, 2.0, 1.15);
    this.stallGroup.add(counterLight);
  }

  private createMakiMesh(radius: number, height: number): THREE.Group {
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

  private buildCounterDisplays(): void {
    // Left counter display: wooden geta sushi board with 3 fresh Tuna Maki rolls
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.06, 0.34),
      createLowPolyMaterial({ color: PALETTE.shackWood, roughness: 0.78 })
    );
    board.position.set(-0.66, 1.18, 0.68);
    board.rotation.y = 0.12;
    board.castShadow = true;
    this.stallGroup.add(board);

    for (let i = 0; i < 3; i++) {
      const roll = this.createMakiMesh(0.085, 0.12);
      roll.position.set(-0.84 + i * 0.18, 1.27, 0.68);
      this.stallGroup.add(roll);
    }

    // Right counter display: gleaming miniature Iron Jaws on a wooden block
    const jawStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.08, 0.32),
      createLowPolyMaterial({ color: PALETTE.shackWoodDark, roughness: 0.8 })
    );
    jawStand.position.set(0.7, 1.18, 0.68);
    jawStand.rotation.y = -0.15;
    this.stallGroup.add(jawStand);

    const ironMat = createLowPolyMaterial({
      color: PALETTE.ironLight,
      roughness: 0.28,
      metalness: 0.65,
    });
    const darkIronMat = createLowPolyMaterial({
      color: PALETTE.ironDark,
      roughness: 0.4,
      metalness: 0.55,
    });

    const displayJaws = new THREE.Group();
    displayJaws.position.set(0.7, 1.29, 0.6);
    displayJaws.rotation.y = -0.25;
    const displayArchGeo = createRoundedJawArchGeometry(0.15, 0.21, 0.068, 0.05);
    for (const sign of [-1, 1]) {
      const arch = new THREE.Mesh(displayArchGeo, darkIronMat);
      arch.position.y = sign * 0.055;
      arch.rotation.x = sign * -0.18;
      displayJaws.add(arch);

      for (const a of [-0.82, 0, 0.82]) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.085, 5), ironMat);
        tooth.position.set(Math.sin(a) * 0.125, sign * 0.015, Math.cos(a) * 0.18);
        tooth.rotation.x = sign > 0 ? Math.PI : 0;
        displayJaws.add(tooth);
      }
    }
    this.stallGroup.add(displayJaws);
  }

  private buildSushiChefSquid(): void {
    this.squidGroup.position.set(0, 1.02, -0.08);
    this.stallGroup.add(this.squidGroup);

    const squidMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.55 });
    const chefCoatMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.72 });
    const bandMat = createLowPolyMaterial({ color: PALETTE.chefBand, roughness: 0.65 });
    const eyeMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.2 });
    const shineMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.3 });

    // Crisp white double-breasted sushi chef jacket
    const jacket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.31, 0.52, 7),
      chefCoatMat
    );
    jacket.position.y = 0.24;
    jacket.castShadow = true;
    this.squidGroup.add(jacket);

    // Subtle dark lapel collar & buttons on chef jacket
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.14, 0.1),
      createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.7 })
    );
    collar.position.set(0, 0.44, 0.2);
    this.squidGroup.add(collar);

    for (const bx of [-0.07, 0.07]) {
      for (const by of [0.22, 0.33]) {
        const btn = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.04), eyeMat);
        btn.position.set(bx, by, 0.27);
        this.squidGroup.add(btn);
      }
    }

    // Bulbous pointed coral-pink squid head & mantle
    this.squidHeadPivot.position.set(0, 0.52, 0);
    this.squidGroup.add(this.squidHeadPivot);

    const headGeo = applyVertexGradient(
      new THREE.IcosahedronGeometry(0.32, 1),
      PALETTE.squidCoralDark,
      PALETTE.squidCoral,
      'y',
      0.04
    );
    headGeo.scale(0.96, 1.15, 0.92);
    const headMesh = new THREE.Mesh(headGeo, squidMat);
    headMesh.position.y = 0.24;
    headMesh.castShadow = true;
    this.squidHeadPivot.add(headMesh);

    // Cute triangular side squid mantle fins
    for (const side of [-1, 1]) {
      const finGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.16, 0.32, 3),
        PALETTE.squidCoralDark,
        PALETTE.squidCream,
        'y',
        0.03
      );
      finGeo.scale(0.3, 1, 0.8);
      const fin = new THREE.Mesh(finGeo, squidMat);
      fin.position.set(side * 0.31, 0.42, -0.02);
      fin.rotation.z = side * -0.95;
      fin.castShadow = true;
      this.squidHeadPivot.add(fin);
    }

    // Expressive big squid eyes with bright white highlights
    for (const side of [-1, 1]) {
      const sclera = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.06), shineMat);
      sclera.position.set(side * 0.14, 0.19, 0.25);
      sclera.rotation.y = side * 0.24;
      this.squidHeadPivot.add(sclera);

      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.05), eyeMat);
      pupil.position.set(side * 0.145, 0.19, 0.275);
      pupil.rotation.y = side * 0.24;
      this.squidHeadPivot.add(pupil);

      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.03), shineMat);
      glint.position.set(side * 0.16, 0.22, 0.295);
      this.squidHeadPivot.add(glint);
    }

    // Red hachimaki headband wrapped around forehead
    const headband = new THREE.Mesh(
      new THREE.CylinderGeometry(0.305, 0.315, 0.085, 8),
      bandMat
    );
    headband.position.y = 0.36;
    this.squidHeadPivot.add(headband);

    // Tall white pleated Sushi Chef Toque perched proudly on top!
    const toqueBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.22, 8),
      chefCoatMat
    );
    toqueBase.position.y = 0.5;
    toqueBase.castShadow = true;
    this.squidHeadPivot.add(toqueBase);

    const toquePuff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      chefCoatMat
    );
    toquePuff.scale.set(1.08, 0.82, 1.05);
    toquePuff.position.y = 0.72;
    toquePuff.castShadow = true;
    this.squidHeadPivot.add(toquePuff);

    // 4 wiggling lower tentacles around the base of Chef Tako
    const tentacleGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.075, 0.56, 5),
      PALETTE.squidCream,
      PALETTE.squidCoral,
      'y',
      0.04
    );
    tentacleGeo.rotateX(Math.PI);

    for (let i = 0; i < 4; i++) {
      const tPivot = new THREE.Group();
      const angle = ((i - 1.5) / 3) * 1.4;
      tPivot.position.set(Math.sin(angle) * 0.24, 0.08, Math.cos(angle) * 0.18);
      const tMesh = new THREE.Mesh(tentacleGeo, squidMat);
      tMesh.position.y = -0.22;
      tMesh.rotation.z = -Math.sin(angle) * 0.45;
      tPivot.add(tMesh);
      this.squidGroup.add(tPivot);
      this.lowerTentacles.push(tPivot);
    }

    // Left front chef tentacle (+X): waves enthusiastically to invite the player fish!
    this.waveTentaclePivot.position.set(0.28, 0.36, 0.1);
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
    waveArm.rotation.x = 0.35;
    waveArm.castShadow = true;
    this.waveTentaclePivot.add(waveArm);
    this.squidGroup.add(this.waveTentaclePivot);

    // Right front chef tentacle (-X): holds a gleaming low-poly sushi knife!
    this.knifeTentaclePivot.position.set(-0.28, 0.34, 0.12);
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
    knifeArm.rotation.x = 1.25;
    knifeArm.rotation.z = 0.25;
    knifeArm.castShadow = true;
    this.knifeTentaclePivot.add(knifeArm);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.055, 0.18),
      createLowPolyMaterial({ color: PALETTE.shackWoodDark })
    );
    handle.position.set(-0.14, -0.06, 0.38);
    this.knifeTentaclePivot.add(handle);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.11, 0.44),
      createLowPolyMaterial({
        color: PALETTE.ironLight,
        roughness: 0.2,
        metalness: 0.72,
      })
    );
    blade.position.set(-0.14, -0.04, 0.66);
    blade.castShadow = true;
    this.knifeTentaclePivot.add(blade);
    this.squidGroup.add(this.knifeTentaclePivot);

    // Extra expressive pair of side tentacles (one more on each side!)
    for (const side of [-1, 1]) {
      const sidePivot = new THREE.Group();
      sidePivot.position.set(side * 0.29, 0.23, 0.05);

      const upperSeg = new THREE.Mesh(
        applyVertexGradient(
          new THREE.CylinderGeometry(0.048, 0.074, 0.42, 5),
          PALETTE.squidCoralDark,
          PALETTE.squidCoral,
          'y',
          0.04
        ),
        squidMat
      );
      upperSeg.rotation.z = side * -1.18;
      upperSeg.rotation.y = side * -0.28;
      upperSeg.position.set(side * 0.19, -0.05, 0.06);
      upperSeg.castShadow = true;
      sidePivot.add(upperSeg);

      const curlTip = new THREE.Mesh(
        applyVertexGradient(
          new THREE.ConeGeometry(0.048, 0.34, 5),
          PALETTE.squidCoral,
          PALETTE.squidCream,
          'y',
          0.04
        ),
        squidMat
      );
      curlTip.rotation.z = side * -0.52;
      curlTip.rotation.x = 0.25;
      curlTip.position.set(side * 0.43, 0.03, 0.14);
      curlTip.castShadow = true;
      sidePivot.add(curlTip);

      this.squidGroup.add(sidePivot);
      this.sideTentacles.push({ pivot: sidePivot, side });
    }
  }

  public update(dt: number, time: number, playerPos: THREE.Vector3, playerAlive: boolean): boolean {
    this.playerInRange = playerAlive && this.isPlayerInRange(playerPos);
    const targetExc = this.playerInRange ? 1 : 0;
    this.excitement = THREE.MathUtils.lerp(
      this.excitement,
      targetExc,
      1 - Math.exp(-6.0 * dt)
    );

    // Chef Tako cheerful bob & head tracking
    this.squidGroup.position.y = 1.02 + Math.sin(time * (2.8 + this.excitement * 2.4)) * (0.045 + this.excitement * 0.03);
    this.squidHeadPivot.rotation.z = Math.sin(time * 2.2) * 0.07;
    this.squidHeadPivot.rotation.x = Math.sin(time * 3.1) * 0.04 + this.excitement * 0.08;

    // Enthusiastic tentacle wave when player approaches the counter
    const waveSpeed = 3.2 + this.excitement * 6.5;
    const waveAmp = 0.18 + this.excitement * 0.42;
    this.waveTentaclePivot.rotation.z = Math.sin(time * waveSpeed) * waveAmp - this.excitement * 0.28;
    this.waveTentaclePivot.rotation.x = Math.cos(time * waveSpeed * 0.5) * 0.12;

    // Rhythmic little sushi-chopping motion with the knife tentacle
    this.knifeTentaclePivot.rotation.x = Math.sin(time * 4.5) * 0.14 - 0.08;

    // Expressive sway on the extra mid-side tentacles
    for (const st of this.sideTentacles) {
      const rate = 3.0 + this.excitement * 4.2;
      st.pivot.rotation.z = Math.sin(time * rate + st.side) * (0.18 + this.excitement * 0.16);
      st.pivot.rotation.y = Math.cos(time * (rate * 0.75) + st.side) * 0.18;
    }

    // Gentle sway on lower tentacles
    for (let i = 0; i < this.lowerTentacles.length; i++) {
      this.lowerTentacles[i].rotation.x = Math.sin(time * 3.2 + i * 1.1) * 0.18;
      this.lowerTentacles[i].rotation.z = Math.cos(time * 2.6 + i * 0.9) * 0.14;
    }

    // Sway hanging lanterns lazily in the pond breeze
    for (let i = 0; i < this.lanterns.length; i++) {
      this.lanterns[i].rotation.z = Math.sin(time * 1.9 + i * 1.4) * 0.09;
      this.lanterns[i].rotation.x = Math.cos(time * 1.5 + i * 1.1) * 0.06;
    }

    // Dock interaction ring pulses brighter when the player swims into range
    const ringPulse = 1 + Math.sin(time * (2.6 + this.excitement * 3.2)) * (0.05 + this.excitement * 0.04);
    this.zoneRing.scale.set(ringPulse, 1, ringPulse);
    this.zoneRingMat.opacity = 0.42 + this.excitement * 0.48;
    this.zoneInnerMat.opacity = 0.07 + this.excitement * 0.18;

    return this.playerInRange;
  }
}
