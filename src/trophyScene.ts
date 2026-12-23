import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from './palette';
import { createRoundedJawArchGeometry, type FishAppearance } from './fish';

interface DripParticle {
  mesh: THREE.Mesh;
  velY: number;
  age: number;
  maxAge: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  driftX: number;
}

/**
 * Animated low-poly 3D trophy vignette shown inside the "Belly Up!" death modal:
 * Dale stands proudly on the dock/boat deck in a classic fisherman trophy pose,
 * holding up your wriggling koi dangling on the fishing line.
 */
export class TrophyCatchScene {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;

  private daleGroup: THREE.Group | null = null;
  private daleHead: THREE.Group | null = null;
  private fishPendulum: THREE.Group | null = null;
  private fishBodyPivot: THREE.Group | null = null;
  private fishTailPivot: THREE.Group | null = null;
  private fishScaleRoot: THREE.Group | null = null;
  private koiGroup: THREE.Group | null = null;
  private catfishGroup: THREE.Group | null = null;
  private koiTailGroup: THREE.Group | null = null;
  private catfishTailGroup: THREE.Group | null = null;
  private ironJawsGroup: THREE.Group | null = null;
  private rodTipWorld = new THREE.Vector3();
  private lineMesh: THREE.Mesh | null = null;
  private smokeOrigin = new THREE.Vector3();

  private readonly drips: DripParticle[] = [];
  private readonly smokePuffs: SmokePuff[] = [];
  private dripGeo: THREE.OctahedronGeometry | null = null;
  private smokeGeo: THREE.IcosahedronGeometry | null = null;

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private dripTimer = 0;
  private smokeTimer = 0;

  constructor(private readonly container: HTMLElement) {}

  public show(
    stageScale: number,
    appearance: FishAppearance = 'koi',
    hasIronJaws = false
  ): void {
    if (!this.renderer) {
      this.initScene();
    }
    if (this.fishScaleRoot) {
      const clamped = THREE.MathUtils.clamp(stageScale * 0.72, 0.75, 1.15);
      this.fishScaleRoot.scale.setScalar(clamped);
    }
    const isCatfish = appearance === 'catfish';
    if (this.koiGroup) this.koiGroup.visible = !isCatfish;
    if (this.koiTailGroup) this.koiTailGroup.visible = !isCatfish;
    if (this.catfishGroup) this.catfishGroup.visible = isCatfish;
    if (this.catfishTailGroup) this.catfishTailGroup.visible = isCatfish;
    if (this.ironJawsGroup) {
      this.ironJawsGroup.visible = hasIronJaws;
      this.ironJawsGroup.scale.set(isCatfish ? 1.22 : 1.0, 1.0, 1.0);
    }
    this.resize();
    if (this.rafId === null) {
      this.lastTime = performance.now();
      const tick = (now: number) => {
        this.rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;
        this.elapsed += dt;
        this.update(dt);
        if (this.renderer && this.scene && this.camera) {
          this.renderer.render(this.scene, this.camera);
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  public hide(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private resize(): void {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(240, this.container.clientWidth || 280);
    const height = Math.max(190, this.container.clientHeight || 220);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private initScene(): void {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.skyTop);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(36, 280 / 220, 0.1, 40);
    camera.position.set(0.25, 1.38, 4.15);
    camera.lookAt(0.12, 1.18, 0);
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = 'trophy-canvas';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // Sunny diorama lighting matching the main pond
    scene.add(new THREE.HemisphereLight(0x9be4ff, 0x9aa852, 1.15));
    const sun = new THREE.DirectionalLight(0xfff6dc, 1.85);
    sun.position.set(4, 7, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x52c4ff, 0.55);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // -------------------------------------------------------------------------
    // 1. Mini Wooden Boat-Deck / Dock Pedestal & Turquoise Water Strip
    // -------------------------------------------------------------------------
    const waterDisc = new THREE.Mesh(
      applyVertexGradient(
        new THREE.CylinderGeometry(3.2, 3.2, 0.14, 12),
        PALETTE.waterDeep,
        PALETTE.waterShallow,
        'y',
        0.02
      ),
      createLowPolyMaterial({ vertexColors: true, roughness: 0.25 })
    );
    waterDisc.position.set(0, -0.22, -0.3);
    scene.add(waterDisc);

    const deck = new THREE.Mesh(
      applyVertexGradient(
        new THREE.CylinderGeometry(1.42, 1.55, 0.24, 8),
        PALETTE.boatWoodDark,
        PALETTE.boatWoodLight,
        'y',
        0.04
      ),
      createLowPolyMaterial({ vertexColors: true, roughness: 0.8 })
    );
    deck.position.set(0, -0.1, 0);
    deck.receiveShadow = true;
    scene.add(deck);

    // Classic red-and-white cooler beside Dale's boots
    const cooler = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.56, 0.34, 0.38),
        0xb32d38,
        PALETTE.coolerRed,
        'y',
        0.03
      ),
      createLowPolyMaterial({ vertexColors: true, roughness: 0.65 })
    );
    cooler.position.set(-0.74, 0.19, -0.22);
    cooler.rotation.y = 0.28;
    cooler.castShadow = true;
    scene.add(cooler);

    const coolerLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.07, 0.42),
      createLowPolyMaterial({ color: PALETTE.undershirtWhite, roughness: 0.5 })
    );
    coolerLid.position.set(-0.74, 0.38, -0.22);
    coolerLid.rotation.y = 0.28;
    scene.add(coolerLid);

    // -------------------------------------------------------------------------
    // 2. Standing Dale Gribble in Proud Trophy-Catch Pose
    // -------------------------------------------------------------------------
    const dale = new THREE.Group();
    dale.position.set(-0.28, 0.02, 0);
    dale.rotation.y = 0.16;
    scene.add(dale);
    this.daleGroup = dale;

    const jeansMat = createLowPolyMaterial({ color: PALETTE.jeansNavy, roughness: 0.82 });
    const bootMat = createLowPolyMaterial({ color: PALETTE.boatWoodDark, roughness: 0.85 });
    const skinMat = createLowPolyMaterial({ color: PALETTE.fishermanSkin, roughness: 0.75 });
    const shirtMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.74 });

    // Legs & work boots in confident wide stance
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.18), jeansMat);
      leg.position.set(side * 0.14, 0.4, 0);
      leg.rotation.z = side * -0.05;
      leg.castShadow = true;
      dale.add(leg);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.28), bootMat);
      boot.position.set(side * 0.16, 0.07, 0.04);
      boot.castShadow = true;
      dale.add(boot);
    }

    // Wiry torso: white undershirt + unbuttoned pale maroon overshirt
    const undershirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.22, 0.68, 6),
      createLowPolyMaterial({ color: PALETTE.undershirtWhite, roughness: 0.78 })
    );
    undershirt.position.y = 1.04;
    undershirt.castShadow = true;
    dale.add(undershirt);

    const backShirt = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.46, 0.68, 0.22),
        PALETTE.shirtMaroonDark,
        PALETTE.shirtMaroonLight,
        'y',
        0.04
      ),
      shirtMat
    );
    backShirt.position.set(0, 1.04, -0.08);
    backShirt.castShadow = true;
    dale.add(backShirt);

    for (const side of [-1, 1]) {
      const flap = new THREE.Mesh(
        applyVertexGradient(
          new THREE.BoxGeometry(0.14, 0.66, 0.17),
          PALETTE.shirtMaroonDark,
          PALETTE.shirtMaroonLight,
          'y',
          0.03
        ),
        shirtMat
      );
      flap.position.set(side * 0.16, 1.04, 0.1);
      flap.castShadow = true;
      dale.add(flap);
    }

    // Proud head group (slight smug nod animation)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.56, 0.03);
    dale.add(headGroup);
    this.daleHead = headGroup;

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), skinMat);
    head.scale.set(0.88, 1.08, 0.94);
    head.castShadow = true;
    headGroup.add(head);

    // Dark aviator sunglasses + gold bridge
    const lensMat = createLowPolyMaterial({
      color: PALETTE.aviatorLens,
      roughness: 0.18,
      metalness: 0.35,
    });
    const frameMat = createLowPolyMaterial({
      color: PALETTE.aviatorFrame,
      roughness: 0.35,
      metalness: 0.5,
    });
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), lensMat);
      lens.position.set(side * 0.095, 0.02, 0.18);
      lens.rotation.y = side * 0.16;
      headGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.04), frameMat);
    bridge.position.set(0, 0.06, 0.19);
    headGroup.add(bridge);

    // Smug crooked grin + signature glowing cigarette
    const cigGroup = new THREE.Group();
    cigGroup.position.set(-0.08, -0.11, 0.19);
    cigGroup.rotation.y = -0.25;
    cigGroup.rotation.x = 0.08;
    const cigPaper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 0.19, 5),
      createLowPolyMaterial({ color: PALETTE.undershirtWhite })
    );
    cigPaper.rotation.x = Math.PI / 2;
    cigPaper.position.z = 0.09;
    cigGroup.add(cigPaper);

    const cigEmber = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.026, 0.03),
      createLowPolyMaterial({
        color: PALETTE.cigaretteEmber,
        emissive: PALETTE.cigaretteEmber,
        emissiveIntensity: 0.95,
      })
    );
    cigEmber.position.z = 0.19;
    cigGroup.add(cigEmber);
    headGroup.add(cigGroup);
    this.smokeOrigin.set(-0.4, 1.48, 0.36);

    // Bright orange Mack trucker cap with cream logo patch
    const capMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.7 });
    const crown = new THREE.Mesh(
      applyVertexGradient(
        new THREE.CylinderGeometry(0.22, 0.27, 0.22, 7),
        PALETTE.capOrangeDark,
        PALETTE.capOrangeLight,
        'y',
        0.04
      ),
      capMat
    );
    crown.position.y = 0.24;
    crown.castShadow = true;
    headGroup.add(crown);

    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.04),
      createLowPolyMaterial({ color: PALETTE.undershirtWhite, roughness: 0.6 })
    );
    patch.position.set(0, 0.25, 0.24);
    headGroup.add(patch);

    const brim = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(0.38, 0.045, 0.34),
        PALETTE.capOrangeDark,
        PALETTE.capOrangeLight,
        'z',
        0.03
      ),
      capMat
    );
    brim.position.set(0, 0.15, 0.28);
    brim.rotation.x = 0.1;
    brim.castShadow = true;
    headGroup.add(brim);

    // Left arm cocked proudly on hip (classic trophy photo stance!)
    const leftUpper = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, 0.14),
      createLowPolyMaterial({ color: PALETTE.shirtMaroonLight })
    );
    leftUpper.position.set(-0.32, 1.18, 0);
    leftUpper.rotation.z = -0.58;
    dale.add(leftUpper);

    const leftForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.1), skinMat);
    leftForearm.position.set(-0.33, 0.94, 0.05);
    leftForearm.rotation.z = 0.62;
    dale.add(leftForearm);

    // Right arm raised proudly holding the fishing rod aloft
    const rightUpper = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, 0.14),
      createLowPolyMaterial({ color: PALETTE.shirtMaroonLight })
    );
    rightUpper.position.set(0.34, 1.28, 0.05);
    rightUpper.rotation.z = 0.95;
    dale.add(rightUpper);

    const rightForearm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.1), skinMat);
    rightForearm.position.set(0.56, 1.44, 0.12);
    rightForearm.rotation.z = 0.45;
    rightForearm.rotation.x = -0.2;
    dale.add(rightForearm);

    // Bent fishing rod curving gracefully out over the trophy fish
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
    dale.add(rodBase);

    const rodTipSeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.02, 0.58, 5),
      createLowPolyMaterial({ color: PALETTE.rockLight })
    );
    rodTipSeg.position.set(1.12, 2.24, 0.18);
    rodTipSeg.rotation.z = -1.2;
    dale.add(rodTipSeg);

    // Anchor point flush at the curved rod tip (in world space, accounting for dale offset/rot)
    const tipLocal = new THREE.Vector3(1.37, 2.13, 0.18);
    dale.updateMatrixWorld(true);
    this.rodTipWorld.copy(tipLocal).applyMatrix4(dale.matrixWorld);

    // -------------------------------------------------------------------------
    // 3. Taut Fishing Line, Red/White Bobber & Your Wriggling Caught Koi!
    // -------------------------------------------------------------------------
    const pendulum = new THREE.Group();
    pendulum.position.copy(this.rodTipWorld);
    scene.add(pendulum);
    this.fishPendulum = pendulum;

    const lineLen = 0.56;
    const line = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, lineLen, 4),
      new THREE.MeshBasicMaterial({ color: PALETTE.foam })
    );
    line.position.y = -lineLen * 0.5;
    pendulum.add(line);
    this.lineMesh = line;

    // Red-and-white bobber right above the fish's mouth
    const bobber = new THREE.Mesh(
      applyVertexGradient(
        new THREE.OctahedronGeometry(0.085, 0),
        PALETTE.foam,
        PALETTE.bobberRed,
        'y',
        0.02
      ),
      createLowPolyMaterial({ vertexColors: true, roughness: 0.35 })
    );
    bobber.position.y = -lineLen + 0.14;
    pendulum.add(bobber);

    // Build caught koi hanging vertically by the mouth in lively three-quarter profile
    const scaleRoot = new THREE.Group();
    scaleRoot.position.y = -lineLen;
    scaleRoot.rotation.y = 1.15;
    pendulum.add(scaleRoot);
    this.fishScaleRoot = scaleRoot;

    const fishBodyPivot = new THREE.Group();
    // Rotate +Z (fish snout) to point straight UP (+Y) toward the fishing hook!
    fishBodyPivot.rotation.x = -Math.PI / 2;
    fishBodyPivot.position.y = -0.58;
    scaleRoot.add(fishBodyPivot);
    this.fishBodyPivot = fishBodyPivot;

    const koiGroup = new THREE.Group();
    fishBodyPivot.add(koiGroup);
    this.koiGroup = koiGroup;

    const koiBodyGeo = new THREE.OctahedronGeometry(0.46, 1);
    koiBodyGeo.scale(0.62, 0.72, 1.55);
    const bodyMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.45 });
    const koiBody = new THREE.Mesh(
      applyVertexGradient(koiBodyGeo, PALETTE.fishBelly, PALETTE.fishOrangeLight, 'y', 0.04),
      bodyMat
    );
    koiBody.castShadow = true;
    koiGroup.add(koiBody);

    const saddle = new THREE.Mesh(
      applyVertexGradient(
        new THREE.OctahedronGeometry(0.35, 0).scale(0.74, 0.56, 0.92),
        PALETTE.fishOrangeDeep,
        PALETTE.fishOrangeLight,
        'y',
        0.03
      ),
      bodyMat
    );
    saddle.position.set(0, 0.14, 0.06);
    koiGroup.add(saddle);

    // Wide surprised eyes on the caught koi
    const eyeWhiteMat = createLowPolyMaterial({ color: PALETTE.foam, roughness: 0.4 });
    const eyeDarkMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.2 });
    for (const side of [-1, 1]) {
      const white = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), eyeWhiteMat);
      white.position.set(side * 0.21, 0.07, 0.38);
      koiGroup.add(white);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.07), eyeDarkMat);
      pupil.position.set(side * 0.22, 0.07, 0.4);
      koiGroup.add(pupil);
    }

    const finMat = createLowPolyMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.42,
    });

    const dorsalGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.2, 0.48, 3),
      PALETTE.fishFinBase,
      PALETTE.fishFinTip,
      'y',
      0.03
    );
    dorsalGeo.scale(0.22, 1, 1.3);
    const dorsal = new THREE.Mesh(dorsalGeo, finMat);
    dorsal.position.set(0, 0.35, -0.05);
    dorsal.rotation.x = -0.55;
    koiGroup.add(dorsal);

    for (const side of [-1, 1]) {
      const pGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.17, 0.46, 3),
        PALETTE.fishOrangeLight,
        PALETTE.fishFinTip,
        'y',
        0.03
      );
      pGeo.rotateZ(-side * Math.PI * 0.5);
      pGeo.scale(1, 0.2, 0.85);
      const fin = new THREE.Mesh(pGeo, finMat);
      fin.position.set(side * 0.36, -0.08, 0.08);
      fin.rotation.y = -side * 0.45;
      koiGroup.add(fin);
    }

    // Alternate Catfish trophy model (shown when player bought Tuna Maki)
    const catfishGroup = new THREE.Group();
    catfishGroup.visible = false;
    fishBodyPivot.add(catfishGroup);
    this.catfishGroup = catfishGroup;

    const catMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.45 });
    const catBodyGeo = new THREE.OctahedronGeometry(0.47, 1);
    catBodyGeo.scale(0.8, 0.56, 1.56);
    const catBody = new THREE.Mesh(
      applyVertexGradient(catBodyGeo, PALETTE.catfishBelly, PALETTE.catfishTop, 'y', 0.04),
      catMat
    );
    catBody.castShadow = true;
    catfishGroup.add(catBody);

    const whiskerMat = createLowPolyMaterial({ color: PALETTE.catfishWhisker, roughness: 0.5 });
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.08, 0.06),
        createLowPolyMaterial({ color: PALETTE.pelletCore, roughness: 0.45 })
      );
      ring.position.set(side * 0.26, 0.1, 0.36);
      catfishGroup.add(ring);

      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.07), eyeDarkMat);
      pupil.position.set(side * 0.27, 0.1, 0.38);
      catfishGroup.add(pupil);

      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 0.58, 4), whiskerMat);
      whisker.rotation.z = -side * 1.3;
      whisker.rotation.y = -side * 0.55;
      whisker.position.set(side * 0.42, -0.02, 0.46);
      catfishGroup.add(whisker);

      const catFinGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.18, 0.46, 3),
        PALETTE.catfishFin,
        PALETTE.catfishMid,
        'y',
        0.03
      );
      catFinGeo.rotateZ(-side * Math.PI * 0.5);
      catFinGeo.scale(1, 0.18, 0.9);
      const catFin = new THREE.Mesh(catFinGeo, finMat);
      catFin.position.set(side * 0.42, -0.08, 0.1);
      catFin.rotation.y = -side * 0.38;
      catfishGroup.add(catFin);
    }

    const catDorsalGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.18, 0.5, 3),
      PALETTE.catfishFin,
      PALETTE.catfishWhisker,
      'y',
      0.03
    );
    catDorsalGeo.scale(0.24, 1, 1.15);
    const catDorsal = new THREE.Mesh(catDorsalGeo, finMat);
    catDorsal.position.set(0, 0.3, 0.04);
    catDorsal.rotation.x = -0.45;
    catfishGroup.add(catDorsal);

    // Optional rounded Iron Jaws clamped onto the caught trophy fish's snout
    const ironJaws = new THREE.Group();
    ironJaws.position.set(0, -0.02, 0.46);
    ironJaws.visible = false;
    const ironMat = createLowPolyMaterial({
      color: PALETTE.ironLight,
      roughness: 0.25,
      metalness: 0.72,
    });
    const plateMat = createLowPolyMaterial({
      color: PALETTE.ironMid,
      roughness: 0.35,
      metalness: 0.65,
    });
    const archGeo = createRoundedJawArchGeometry(0.2, 0.28, 0.085, 0.068);
    for (const sign of [-1, 1]) {
      const plate = new THREE.Mesh(archGeo, plateMat);
      plate.position.set(0, sign * 0.065, 0);
      ironJaws.add(plate);
      for (const a of [-0.82, 0, 0.82]) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 5), ironMat);
        tooth.position.set(Math.sin(a) * 0.16, sign * 0.01, Math.cos(a) * 0.24);
        tooth.rotation.x = sign > 0 ? Math.PI : 0;
        ironJaws.add(tooth);
      }
    }
    fishBodyPivot.add(ironJaws);
    this.ironJawsGroup = ironJaws;

    // Articulated tail fin flopping frantically at the bottom
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.56);
    fishBodyPivot.add(tailPivot);
    this.fishTailPivot = tailPivot;

    const koiTailGroup = new THREE.Group();
    tailPivot.add(koiTailGroup);
    this.koiTailGroup = koiTailGroup;

    for (const lobe of [-1, 1]) {
      const lobeGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.19, 0.52, 3),
        PALETTE.fishFinBase,
        PALETTE.fishFinTip,
        'y',
        0.04
      );
      lobeGeo.rotateX(-Math.PI / 2);
      lobeGeo.scale(0.22, 1, 1);
      const finLobe = new THREE.Mesh(lobeGeo, finMat);
      finLobe.position.set(0, lobe * 0.12, -0.26);
      finLobe.rotation.x = lobe * 0.42;
      koiTailGroup.add(finLobe);
    }

    const catfishTailGroup = new THREE.Group();
    catfishTailGroup.visible = false;
    tailPivot.add(catfishTailGroup);
    this.catfishTailGroup = catfishTailGroup;

    for (const lobe of [-1, 1]) {
      const lobeGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.16, 0.56, 3),
        PALETTE.catfishFin,
        PALETTE.catfishWhisker,
        'y',
        0.03
      );
      lobeGeo.rotateX(-Math.PI / 2);
      lobeGeo.scale(0.22, 1, 1);
      const finLobe = new THREE.Mesh(lobeGeo, finMat);
      finLobe.position.set(0, lobe * 0.14, -0.28);
      finLobe.rotation.x = lobe * 0.5;
      catfishTailGroup.add(finLobe);
    }

    this.dripGeo = new THREE.OctahedronGeometry(0.045, 0);
    this.smokeGeo = new THREE.IcosahedronGeometry(0.04, 0);
  }

  private update(dt: number): void {
    const t = this.elapsed;

    // Gentle trophy camera showcase sway (wide enough to frame full bent rod tip)
    if (this.camera) {
      const camAngle = Math.sin(t * 0.7) * 0.2;
      this.camera.position.x = 0.28 + Math.sin(camAngle) * 1.05;
      this.camera.position.z = 4.55 + Math.cos(camAngle) * 0.25;
      this.camera.position.y = 1.46 + Math.sin(t * 1.1) * 0.05;
      this.camera.lookAt(0.24, 1.24, 0);
    }

    // Dale proud breathing & smug head nod
    if (this.daleGroup) {
      this.daleGroup.position.y = 0.02 + Math.sin(t * 2.2) * 0.018;
    }
    if (this.daleHead) {
      this.daleHead.rotation.x = Math.sin(t * 2.2) * 0.06;
      this.daleHead.rotation.y = Math.sin(t * 1.1) * 0.1;
    }

    // Caught koi swings like a pendulum and flops frantically on the line
    if (this.fishPendulum && this.fishBodyPivot && this.fishTailPivot && this.lineMesh) {
      this.fishPendulum.rotation.z = Math.sin(t * 3.1) * 0.14;
      this.fishPendulum.rotation.x = Math.cos(t * 2.4) * 0.07;
      // Wriggling flop bursts every ~1.2s
      const flopBurst = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(t * 2.6)), 2);
      this.fishBodyPivot.rotation.z = Math.sin(t * 15) * 0.22 * flopBurst;
      this.fishTailPivot.rotation.y = Math.sin(t * 18) * 0.58 * flopBurst;
      this.lineMesh.visible = true;
    }

    // Spawn dripping water drops from the caught fish
    this.dripTimer += dt;
    if (this.dripTimer > 0.34 && this.scene && this.dripGeo) {
      this.dripTimer = 0;
      const mat = new THREE.MeshBasicMaterial({
        color: PALETTE.foam,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(this.dripGeo, mat);
      mesh.position.set(
        this.rodTipWorld.x + (Math.random() - 0.5) * 0.22,
        0.72,
        this.rodTipWorld.z + (Math.random() - 0.5) * 0.16
      );
      this.scene.add(mesh);
      this.drips.push({ mesh, velY: -0.4, age: 0, maxAge: 0.65 });
    }

    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i];
      d.age += dt;
      if (d.age >= d.maxAge) {
        this.scene?.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.drips.splice(i, 1);
        continue;
      }
      d.velY -= 5.2 * dt;
      d.mesh.position.y += d.velY * dt;
      const fade = 1 - d.age / d.maxAge;
      d.mesh.scale.setScalar(fade);
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
    }

    // Tiny lazy cigarette smoke puffs rising from Dale's cigarette
    this.smokeTimer += dt;
    if (this.smokeTimer > 0.55 && this.scene && this.smokeGeo) {
      this.smokeTimer = 0;
      const mat = new THREE.MeshBasicMaterial({
        color: PALETTE.undershirtWhite,
        transparent: true,
        opacity: 0.55,
      });
      const puff = new THREE.Mesh(this.smokeGeo, mat);
      puff.position.copy(this.smokeOrigin);
      this.scene.add(puff);
      this.smokePuffs.push({
        mesh: puff,
        age: 0,
        maxAge: 1.5,
        driftX: (Math.random() - 0.5) * 0.18,
      });
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.scene?.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.smokePuffs.splice(i, 1);
        continue;
      }
      const p = s.age / s.maxAge;
      s.mesh.position.y += dt * 0.34;
      s.mesh.position.x += s.driftX * dt;
      s.mesh.scale.setScalar(0.6 + p * 1.6);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.45;
    }
  }
}
