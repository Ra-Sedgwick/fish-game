import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from './palette';
import { createRoundedJawArchGeometry } from './fish';

interface SparkleShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

/**
 * Animated low-poly 3D close-up portrait of Chef Tako (the Sushi Chef Squid)
 * behind his sunlit pond-edge sushi counter, shown inside the shop modal.
 * Mirrors the TrophyCatchScene vignette aesthetic and reacts with a celebratory
 * hop & sparkle burst whenever the player buys an item.
 */
export class ShopPortraitScene {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;

  private squidRoot: THREE.Group | null = null;
  private headPivot: THREE.Group | null = null;
  private waveArmPivot: THREE.Group | null = null;
  private knifeArmPivot: THREE.Group | null = null;
  private sideTentacles: { pivot: THREE.Group; side: number }[] = [];
  private lowerTentacles: THREE.Group[] = [];
  private lanternPivot: THREE.Group | null = null;
  private displayJaws: THREE.Group | null = null;
  private sparkleGeo: THREE.OctahedronGeometry | null = null;
  private readonly sparkles: SparkleShard[] = [];

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private celebrateTimer = 0;

  constructor(private readonly container: HTMLElement) {}

  public show(): void {
    if (!this.renderer) {
      this.initScene();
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

  public triggerCelebration(): void {
    this.celebrateTimer = 0.95;
    if (!this.scene || !this.sparkleGeo) return;
    const colors = [
      PALETTE.lanternGlow,
      PALETTE.gummyPink,
      PALETTE.gummyLime,
      PALETTE.gummyBlue,
      PALETTE.chefWhite,
    ];
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.sparkleGeo, mat);
      mesh.position.set((Math.random() - 0.5) * 0.5, 0.85 + Math.random() * 0.45, 0.25);
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 1.1 + Math.random() * 1.2;
      this.scene.add(mesh);
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * speed, 1.8 + Math.random() * 1.4, (Math.random() - 0.5) * 0.6),
        age: 0,
        maxAge: 0.75 + Math.random() * 0.3,
      });
    }
  }

  private resize(): void {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(260, this.container.clientWidth || 410);
    const height = Math.max(150, this.container.clientHeight || 168);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private initScene(): void {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.skyTop);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(34, 410 / 168, 0.1, 30);
    camera.position.set(0.08, 1.12, 3.15);
    camera.lookAt(0, 0.94, 0);
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = 'shop-portrait-canvas';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // Warm sunlit stall lighting matching the pond diorama
    scene.add(new THREE.HemisphereLight(0x9be4ff, 0xa89258, 1.12));
    const sun = new THREE.DirectionalLight(0xfff6dc, 1.75);
    sun.position.set(3.2, 5.5, 4.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    scene.add(sun);

    const lanternGlowLight = new THREE.PointLight(PALETTE.lanternGlow, 1.35, 5.5, 1.6);
    lanternGlowLight.position.set(-1.1, 1.55, 0.85);
    scene.add(lanternGlowLight);

    const rim = new THREE.DirectionalLight(0x52c4ff, 0.5);
    rim.position.set(-3.5, 2.5, -2.5);
    scene.add(rim);

    // -------------------------------------------------------------------------
    // 1. Cozy Wooden Sushi Stall Backdrop, Striped Awning & Swaying Lantern
    // -------------------------------------------------------------------------
    const woodMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.8 });
    const darkWoodMat = createLowPolyMaterial({ color: PALETTE.shackWoodDark, roughness: 0.85 });

    const backWall = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(4.4, 2.4, 0.16),
        PALETTE.shackWoodDark,
        PALETTE.shackWood,
        'y',
        0.04
      ),
      woodMat
    );
    backWall.position.set(0, 1.15, -0.82);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Striped red & cream awning eave overhead
    const redMat = createLowPolyMaterial({ color: PALETTE.shackRoof, roughness: 0.65 });
    const whiteMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.65 });
    for (let i = 0; i < 7; i++) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.16, 1.65),
        i % 2 === 0 ? redMat : whiteMat
      );
      panel.position.set(-1.68 + i * 0.56, 1.98, 0.05);
      panel.rotation.x = -0.18;
      scene.add(panel);
    }

    // Hanging noren flaps framing top corners
    for (const nx of [-1.25, -0.75, 0.75, 1.25]) {
      const flap = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.28, 0.04),
        nx < 0 ? redMat : createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.72 })
      );
      flap.position.set(nx, 1.72, 0.72);
      scene.add(flap);
    }

    // Swaying warm paper chochin lantern on upper-left
    const lanternPivot = new THREE.Group();
    lanternPivot.position.set(-1.18, 1.82, 0.62);
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.24, 4),
      darkWoodMat
    );
    cord.position.y = -0.12;
    lanternPivot.add(cord);

    const lanternBody = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.17, 1),
      createLowPolyMaterial({
        color: PALETTE.lanternGlow,
        emissive: PALETTE.lanternGlow,
        emissiveIntensity: 0.82,
        roughness: 0.35,
      })
    );
    lanternBody.scale.set(0.88, 1.22, 0.88);
    lanternBody.position.y = -0.34;
    lanternPivot.add(lanternBody);
    scene.add(lanternPivot);
    this.lanternPivot = lanternPivot;

    // Wooden foreground sushi counter
    const counter = new THREE.Mesh(
      applyVertexGradient(
        new THREE.BoxGeometry(3.6, 0.45, 0.95),
        PALETTE.shackWoodDark,
        PALETTE.boatWoodLight,
        'y',
        0.03
      ),
      woodMat
    );
    counter.position.set(0, 0.28, 0.48);
    counter.receiveShadow = true;
    scene.add(counter);

    // Left counter prop: wooden geta board with 3 Tuna Maki rolls
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.06, 0.36),
      createLowPolyMaterial({ color: PALETTE.shackWood, roughness: 0.75 })
    );
    board.position.set(-0.88, 0.54, 0.56);
    board.rotation.y = 0.22;
    board.castShadow = true;
    scene.add(board);

    const noriMat = createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.8 });
    const riceMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.65 });
    const tunaMat = createLowPolyMaterial({ color: PALETTE.tunaRed, roughness: 0.4 });
    for (let i = 0; i < 3; i++) {
      const maki = new THREE.Group();
      maki.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.13, 8), noriMat));
      maki.add(new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.14, 8), riceMat));
      maki.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.15, 6), tunaMat));
      maki.position.set(-1.05 + i * 0.18, 0.63, 0.58 - i * 0.04);
      scene.add(maki);
    }

    // Right counter prop: gleaming miniature Iron Jaws on a display block
    const jawStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.08, 0.32),
      darkWoodMat
    );
    jawStand.position.set(0.92, 0.54, 0.54);
    jawStand.rotation.y = -0.26;
    scene.add(jawStand);

    const jawsGroup = new THREE.Group();
    jawsGroup.position.set(0.92, 0.67, 0.45);
    jawsGroup.rotation.y = -0.35;
    const ironMat = createLowPolyMaterial({
      color: PALETTE.ironLight,
      roughness: 0.22,
      metalness: 0.78,
    });
    const darkIronMat = createLowPolyMaterial({
      color: PALETTE.ironDark,
      roughness: 0.38,
      metalness: 0.65,
    });
    const displayArchGeo = createRoundedJawArchGeometry(0.165, 0.23, 0.072, 0.056);
    for (const sign of [-1, 1]) {
      const plate = new THREE.Mesh(displayArchGeo, darkIronMat);
      plate.position.y = sign * 0.062;
      plate.rotation.x = sign * -0.2;
      jawsGroup.add(plate);
      for (const a of [-0.82, 0, 0.82]) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.1, 5), ironMat);
        tooth.position.set(Math.sin(a) * 0.135, sign * 0.015, Math.cos(a) * 0.195);
        tooth.rotation.x = sign > 0 ? Math.PI : 0;
        jawsGroup.add(tooth);
      }
    }
    scene.add(jawsGroup);
    this.displayJaws = jawsGroup;

    // -------------------------------------------------------------------------
    // 2. Animated Close-Up Chef Tako (Sushi Chef Squid)
    // -------------------------------------------------------------------------
    const squid = new THREE.Group();
    squid.position.set(0, 0.42, -0.05);
    scene.add(squid);
    this.squidRoot = squid;

    const squidMat = createLowPolyMaterial({ vertexColors: true, roughness: 0.52 });
    const jacketMat = createLowPolyMaterial({ color: PALETTE.chefWhite, roughness: 0.7 });
    const bandMat = createLowPolyMaterial({ color: PALETTE.chefBand, roughness: 0.6 });
    const eyeMat = createLowPolyMaterial({ color: PALETTE.fishEye, roughness: 0.2 });

    // Double-breasted white chef jacket
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.58, 8), jacketMat);
    jacket.position.y = 0.28;
    jacket.castShadow = true;
    squid.add(jacket);

    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.15, 0.1),
      createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.7 })
    );
    collar.position.set(0, 0.5, 0.24);
    squid.add(collar);

    for (const bx of [-0.08, 0.08]) {
      for (const by of [0.24, 0.37]) {
        const btn = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), eyeMat);
        btn.position.set(bx, by, 0.31);
        squid.add(btn);
      }
    }

    // Head & mantle pivot
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.58, 0);
    squid.add(headPivot);
    this.headPivot = headPivot;

    const headGeo = applyVertexGradient(
      new THREE.IcosahedronGeometry(0.36, 1),
      PALETTE.squidCoralDark,
      PALETTE.squidCoral,
      'y',
      0.04
    );
    headGeo.scale(0.96, 1.12, 0.92);
    const headMesh = new THREE.Mesh(headGeo, squidMat);
    headMesh.position.y = 0.26;
    headMesh.castShadow = true;
    headPivot.add(headMesh);

    // Side squid mantle fins
    for (const side of [-1, 1]) {
      const finGeo = applyVertexGradient(
        new THREE.ConeGeometry(0.18, 0.36, 3),
        PALETTE.squidCoralDark,
        PALETTE.squidCream,
        'y',
        0.03
      );
      finGeo.scale(0.3, 1, 0.8);
      const fin = new THREE.Mesh(finGeo, squidMat);
      fin.position.set(side * 0.35, 0.46, -0.02);
      fin.rotation.z = side * -0.95;
      headPivot.add(fin);
    }

    // Expressive eyes with bright highlights
    for (const side of [-1, 1]) {
      const sclera = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.145, 0.06), jacketMat);
      sclera.position.set(side * 0.16, 0.21, 0.29);
      sclera.rotation.y = side * 0.24;
      headPivot.add(sclera);

      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.105, 0.05), eyeMat);
      pupil.position.set(side * 0.165, 0.21, 0.315);
      pupil.rotation.y = side * 0.24;
      headPivot.add(pupil);

      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.03), jacketMat);
      glint.position.set(side * 0.185, 0.245, 0.335);
      headPivot.add(glint);
    }

    // Red hachimaki headband & pleated chef toque
    const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.09, 8), bandMat);
    headband.position.y = 0.4;
    headPivot.add(headband);

    const toqueBase = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.22, 8), jacketMat);
    toqueBase.position.y = 0.54;
    toqueBase.castShadow = true;
    headPivot.add(toqueBase);

    const toquePuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), jacketMat);
    toquePuff.scale.set(1.08, 0.8, 1.05);
    toquePuff.position.y = 0.76;
    toquePuff.castShadow = true;
    headPivot.add(toquePuff);

    // Wiggling front tentacles resting along the counter edge
    const tentGeo = applyVertexGradient(
      new THREE.ConeGeometry(0.08, 0.46, 5),
      PALETTE.squidCream,
      PALETTE.squidCoral,
      'y',
      0.04
    );
    tentGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const tPivot = new THREE.Group();
      const spread = (i - 1.5) * 0.18;
      tPivot.position.set(spread, 0.14, 0.26);
      const tMesh = new THREE.Mesh(tentGeo, squidMat);
      tMesh.position.z = 0.14;
      tMesh.rotation.y = spread * 0.9;
      tPivot.add(tMesh);
      squid.add(tPivot);
      this.lowerTentacles.push(tPivot);
    }

    // Welcoming waving tentacle (+X side)
    const waveArmPivot = new THREE.Group();
    waveArmPivot.position.set(0.33, 0.42, 0.12);
    const waveArm = new THREE.Mesh(
      applyVertexGradient(
        new THREE.CylinderGeometry(0.056, 0.088, 0.56, 5),
        PALETTE.squidCoralDark,
        PALETTE.squidCoral,
        'y',
        0.04
      ),
      squidMat
    );
    waveArm.position.set(0.16, 0.18, 0.12);
    waveArm.rotation.z = -0.58;
    waveArm.rotation.x = 0.3;
    waveArm.castShadow = true;
    waveArmPivot.add(waveArm);
    squid.add(waveArmPivot);
    this.waveArmPivot = waveArmPivot;

    // Sushi knife tentacle (-X side)
    const knifeArmPivot = new THREE.Group();
    knifeArmPivot.position.set(-0.33, 0.4, 0.14);
    const knifeArm = new THREE.Mesh(
      applyVertexGradient(
        new THREE.CylinderGeometry(0.056, 0.088, 0.5, 5),
        PALETTE.squidCoralDark,
        PALETTE.squidCoral,
        'y',
        0.04
      ),
      squidMat
    );
    knifeArm.position.set(-0.08, -0.02, 0.18);
    knifeArm.rotation.x = 1.22;
    knifeArm.rotation.z = 0.24;
    knifeArmPivot.add(knifeArm);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.2), darkWoodMat);
    handle.position.set(-0.14, -0.05, 0.4);
    knifeArmPivot.add(handle);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.12, 0.48), ironMat);
    blade.position.set(-0.14, -0.03, 0.7);
    knifeArmPivot.add(blade);
    squid.add(knifeArmPivot);
    this.knifeArmPivot = knifeArmPivot;

    // Extra expressive pair of side tentacles (one more on each side!)
    for (const side of [-1, 1]) {
      const sidePivot = new THREE.Group();
      sidePivot.position.set(side * 0.33, 0.27, 0.06);

      const upperSeg = new THREE.Mesh(
        applyVertexGradient(
          new THREE.CylinderGeometry(0.054, 0.082, 0.46, 5),
          PALETTE.squidCoralDark,
          PALETTE.squidCoral,
          'y',
          0.04
        ),
        squidMat
      );
      upperSeg.rotation.z = side * -1.16;
      upperSeg.rotation.y = side * -0.26;
      upperSeg.position.set(side * 0.21, -0.05, 0.07);
      upperSeg.castShadow = true;
      sidePivot.add(upperSeg);

      const curlTip = new THREE.Mesh(
        applyVertexGradient(
          new THREE.ConeGeometry(0.054, 0.38, 5),
          PALETTE.squidCoral,
          PALETTE.squidCream,
          'y',
          0.04
        ),
        squidMat
      );
      curlTip.rotation.z = side * -0.48;
      curlTip.rotation.x = 0.22;
      curlTip.position.set(side * 0.48, 0.04, 0.15);
      curlTip.castShadow = true;
      sidePivot.add(curlTip);

      squid.add(sidePivot);
      this.sideTentacles.push({ pivot: sidePivot, side });
    }

    this.sparkleGeo = new THREE.OctahedronGeometry(0.06, 0);
  }

  private update(dt: number): void {
    const t = this.elapsed;
    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
    }
    const celeb = this.celebrateTimer / 0.95;

    // Gentle lively camera drift
    if (this.camera) {
      this.camera.position.x = 0.08 + Math.sin(t * 0.75) * 0.22;
      this.camera.position.y = 1.14 + Math.sin(t * 1.15) * 0.035;
      this.camera.lookAt(0, 0.94, 0);
    }

    // Chef Tako cheerful bob + happy celebration hop on purchase
    if (this.squidRoot) {
      const hop = celeb > 0 ? Math.abs(Math.sin(celeb * Math.PI * 3)) * 0.16 * celeb : 0;
      this.squidRoot.position.y = 0.42 + Math.sin(t * 3.0) * 0.03 + hop;
    }
    if (this.headPivot) {
      this.headPivot.rotation.z = Math.sin(t * 2.4) * 0.08;
      this.headPivot.rotation.y = Math.sin(t * 1.3) * 0.12;
      this.headPivot.rotation.x = Math.sin(t * 3.0) * 0.04 - celeb * 0.12;
    }
    if (this.waveArmPivot) {
      const waveRate = 4.6 + celeb * 9.0;
      const waveAmp = 0.34 + celeb * 0.35;
      this.waveArmPivot.rotation.z = Math.sin(t * waveRate) * waveAmp - 0.12;
      this.waveArmPivot.rotation.x = Math.cos(t * waveRate * 0.5) * 0.12;
    }
    if (this.knifeArmPivot) {
      this.knifeArmPivot.rotation.x = Math.sin(t * 5.2) * 0.16 - 0.08;
    }
    for (const st of this.sideTentacles) {
      const rate = 3.4 + celeb * 6.5;
      st.pivot.rotation.z = Math.sin(t * rate + st.side) * (0.2 + celeb * 0.22);
      st.pivot.rotation.y = Math.cos(t * (rate * 0.7) + st.side) * 0.16;
    }
    for (let i = 0; i < this.lowerTentacles.length; i++) {
      this.lowerTentacles[i].rotation.x = Math.sin(t * 3.6 + i * 1.1) * 0.16;
      this.lowerTentacles[i].rotation.y = Math.cos(t * 2.8 + i * 0.9) * 0.12;
    }
    if (this.lanternPivot) {
      this.lanternPivot.rotation.z = Math.sin(t * 1.8) * 0.1;
    }
    if (this.displayJaws) {
      this.displayJaws.rotation.y = -0.35 + Math.sin(t * 1.4) * 0.14;
    }

    // Update celebration sparkle shards
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.scene?.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparkles.splice(i, 1);
        continue;
      }
      s.vel.y -= 4.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 6;
      s.mesh.rotation.y += dt * 5;
      const p = 1 - s.age / s.maxAge;
      s.mesh.scale.setScalar(p);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = p;
    }
  }
}
