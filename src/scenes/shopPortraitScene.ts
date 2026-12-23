import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import {
  buildChefTakoRig,
  buildCounterJawsDisplay,
  buildCounterMakiBoard,
  type ChefTakoRig,
} from '../assets/squidModel';
import { sharedPortraitRenderer } from '../assets/portraitRenderer';

interface SparkleShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

/**
 * Animated low-poly 3D close-up portrait of Chef Tako inside the shop modal.
 * Shares the singleton PortraitRenderer and builds Chef Tako & counter props
 * directly from src/assets/squidModel.ts.
 */
export class ShopPortraitScene {
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;

  private takoRig: ChefTakoRig | null = null;
  private lanternPivot: THREE.Group | null = null;
  private displayJaws: THREE.Group | null = null;
  private sparkleGeo: THREE.OctahedronGeometry | null = null;
  private readonly sparkles: SparkleShard[] = [];

  private elapsed = 0;
  private celebrateTimer = 0;

  constructor(private readonly container: HTMLElement) {}

  public show(): void {
    if (!this.scene || !this.camera) {
      this.initScene();
    }
    sharedPortraitRenderer.attach({
      container: this.container,
      scene: this.scene!,
      camera: this.camera!,
      canvasClassName: 'shop-portrait-canvas',
      onUpdate: (dt) => {
        this.elapsed += dt;
        this.update(dt);
      },
    });
  }

  public hide(): void {
    sharedPortraitRenderer.detach(this.container);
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
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          1.8 + Math.random() * 1.4,
          (Math.random() - 0.5) * 0.6
        ),
        age: 0,
        maxAge: 0.75 + Math.random() * 0.3,
      });
    }
  }

  private initScene(): void {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.skyTop);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(34, 410 / 168, 0.1, 30);
    camera.position.set(0.08, 1.12, 3.15);
    camera.lookAt(0, 0.94, 0);
    this.camera = camera;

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

    // Wooden sushi stall backdrop, striped awning & lantern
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

    for (const nx of [-1.25, -0.75, 0.75, 1.25]) {
      const flap = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.28, 0.04),
        nx < 0 ? redMat : createLowPolyMaterial({ color: PALETTE.noriDark, roughness: 0.72 })
      );
      flap.position.set(nx, 1.72, 0.72);
      scene.add(flap);
    }

    const lanternPivot = new THREE.Group();
    lanternPivot.position.set(-1.18, 1.82, 0.62);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 4), darkWoodMat);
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

    // Foreground wooden counter + shared Tuna Maki & rounded Iron Jaws displays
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

    const makiBoard = buildCounterMakiBoard();
    makiBoard.position.set(-0.88, 0.54, 0.56);
    makiBoard.rotation.y = 0.22;
    scene.add(makiBoard);

    const jawStand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.32), darkWoodMat);
    jawStand.position.set(0.92, 0.54, 0.54);
    jawStand.rotation.y = -0.26;
    scene.add(jawStand);

    const displayJaws = buildCounterJawsDisplay();
    displayJaws.scale.setScalar(1.06);
    displayJaws.position.set(0.92, 0.67, 0.45);
    displayJaws.rotation.y = -0.35;
    scene.add(displayJaws);
    this.displayJaws = displayJaws;

    // Chef Tako from shared squidModel.ts
    const takoRig = buildChefTakoRig({ lowerTentaclesForward: true });
    takoRig.root.scale.setScalar(1.08);
    takoRig.root.position.set(0, 0.42, -0.05);
    scene.add(takoRig.root);
    this.takoRig = takoRig;

    this.sparkleGeo = new THREE.OctahedronGeometry(0.06, 0);
  }

  private update(dt: number): void {
    const t = this.elapsed;
    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
    }
    const celeb = this.celebrateTimer / 0.95;

    if (this.camera) {
      this.camera.position.x = 0.08 + Math.sin(t * 0.75) * 0.22;
      this.camera.position.y = 1.14 + Math.sin(t * 1.15) * 0.035;
      this.camera.lookAt(0, 0.94, 0);
    }

    if (this.takoRig) {
      const { root, headPivot, waveArmPivot, knifeArmPivot, sideTentacles, lowerTentacles } =
        this.takoRig;
      const hop = celeb > 0 ? Math.abs(Math.sin(celeb * Math.PI * 3)) * 0.16 * celeb : 0;
      root.position.y = 0.42 + Math.sin(t * 3.0) * 0.03 + hop;

      headPivot.rotation.z = Math.sin(t * 2.4) * 0.08;
      headPivot.rotation.y = Math.sin(t * 1.3) * 0.12;
      headPivot.rotation.x = Math.sin(t * 3.0) * 0.04 - celeb * 0.12;

      const waveRate = 4.6 + celeb * 9.0;
      const waveAmp = 0.34 + celeb * 0.35;
      waveArmPivot.rotation.z = Math.sin(t * waveRate) * waveAmp - 0.12;
      waveArmPivot.rotation.x = Math.cos(t * waveRate * 0.5) * 0.12;

      knifeArmPivot.rotation.x = Math.sin(t * 5.2) * 0.16 - 0.08;

      for (const st of sideTentacles) {
        const rate = 3.4 + celeb * 6.5;
        st.pivot.rotation.z = Math.sin(t * rate + st.side) * (0.2 + celeb * 0.22);
        st.pivot.rotation.y = Math.cos(t * (rate * 0.7) + st.side) * 0.16;
      }

      for (let i = 0; i < lowerTentacles.length; i++) {
        lowerTentacles[i].rotation.x = Math.sin(t * 3.6 + i * 1.1) * 0.16;
        lowerTentacles[i].rotation.y = Math.cos(t * 2.8 + i * 0.9) * 0.12;
      }
    }

    if (this.lanternPivot) {
      this.lanternPivot.rotation.z = Math.sin(t * 1.8) * 0.1;
    }
    if (this.displayJaws) {
      this.displayJaws.rotation.y = -0.35 + Math.sin(t * 1.4) * 0.14;
    }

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
