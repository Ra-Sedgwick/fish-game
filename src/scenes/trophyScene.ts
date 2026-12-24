import * as THREE from 'three';
import { PALETTE, applyVertexGradient, createLowPolyMaterial } from '../palette';
import { getFishDefinition, type FishId } from '../data/fishCatalog';
import {
  buildFishModelRig,
  buildIronJawsRig,
  buildTeslaCoilRig,
  type FishModelRig,
  type IronJawsRig,
  type TeslaCoilRig,
} from '../assets/fishModels';
import {
  buildCoolerGroup,
  buildStandingDaleRig,
  type StandingDaleRig,
} from '../assets/daleModel';
import { sharedPortraitRenderer } from '../assets/portraitRenderer';
import { disposeObject3D } from '../utils/dispose';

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
 * Animated low-poly 3D trophy vignette shown inside the "Belly Up!" death modal.
 * Shares the singleton PortraitRenderer and instantiates Dale, the caught fish,
 * and Iron Jaws directly from the shared asset factories.
 */
export class TrophyCatchScene {
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;

  private daleRig: StandingDaleRig | null = null;
  private fishPendulum: THREE.Group | null = null;
  private fishBodyPivot: THREE.Group | null = null;
  private fishScaleRoot: THREE.Group | null = null;
  private activeFishRig: FishModelRig | null = null;
  private activeFishId: FishId | null = null;
  private ironJawsRig: IronJawsRig | null = null;
  private teslaCoilRig: TeslaCoilRig | null = null;

  private readonly rodTipWorld = new THREE.Vector3();
  private readonly smokeOriginWorld = new THREE.Vector3();
  private readonly drips: DripParticle[] = [];
  private readonly smokePuffs: SmokePuff[] = [];
  private dripGeo: THREE.OctahedronGeometry | null = null;
  private smokeGeo: THREE.IcosahedronGeometry | null = null;

  private elapsed = 0;
  private dripTimer = 0;
  private smokeTimer = 0;

  constructor(private readonly container: HTMLElement) {}

  public show(
    stageScale: number,
    fishId: FishId = 'koi',
    hasIronJaws = false,
    hasTeslaCoil = false
  ): void {
    if (!this.scene || !this.camera) {
      this.initScene();
    }
    this.syncCaughtFish(fishId, hasIronJaws, hasTeslaCoil);

    if (this.fishScaleRoot) {
      const clamped = THREE.MathUtils.clamp(stageScale * 0.68, 0.72, 1.08);
      this.fishScaleRoot.scale.setScalar(clamped);
    }

    sharedPortraitRenderer.attach({
      container: this.container,
      scene: this.scene!,
      camera: this.camera!,
      canvasClassName: 'trophy-canvas',
      onUpdate: (dt) => {
        this.elapsed += dt;
        this.update(dt);
      },
    });
  }

  public hide(): void {
    sharedPortraitRenderer.detach(this.container);
  }

  private syncCaughtFish(fishId: FishId, hasIronJaws: boolean, hasTeslaCoil: boolean): void {
    if (!this.fishBodyPivot) return;
    const def = getFishDefinition(fishId);

    if (this.activeFishId !== fishId) {
      if (this.activeFishRig) {
        this.fishBodyPivot.remove(this.activeFishRig.root);
        disposeObject3D(this.activeFishRig.root);
      }
      this.activeFishRig = buildFishModelRig(fishId);
      this.activeFishRig.root.scale.setScalar(0.84);
      this.fishBodyPivot.add(this.activeFishRig.root);
      this.activeFishId = fishId;
    }

    if (this.ironJawsRig) {
      this.ironJawsRig.root.visible = fishId === 'koi' && hasIronJaws;
      const [jx, jy, jz] = def.jawSocketPos;
      this.ironJawsRig.root.position.set(jx * 0.84, jy * 0.84, jz * 0.84);
      this.ironJawsRig.root.scale.set(0.84 * def.trophyJawScaleX, 0.84, 0.84);
    }

    if (this.teslaCoilRig) {
      this.teslaCoilRig.root.visible = fishId === 'catfish' && hasTeslaCoil;
      this.teslaCoilRig.root.scale.setScalar(0.84);
    }
  }

  private initScene(): void {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.skyTop);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(36, 280 / 220, 0.1, 40);
    camera.position.set(0.25, 1.38, 4.15);
    camera.lookAt(0.12, 1.18, 0);
    this.camera = camera;

    scene.add(new THREE.HemisphereLight(0x9be4ff, 0x9aa852, 1.15));
    const sun = new THREE.DirectionalLight(0xfff6dc, 1.85);
    sun.position.set(4, 7, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x52c4ff, 0.55);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Mini dock pedestal & turquoise water strip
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

    const cooler = buildCoolerGroup();
    cooler.scale.setScalar(0.92);
    cooler.position.set(-0.74, 0.19, -0.22);
    cooler.rotation.y = 0.28;
    scene.add(cooler);

    // Standing Dale from shared daleModel.ts
    const daleRig = buildStandingDaleRig();
    daleRig.root.position.set(-0.28, 0.02, 0);
    daleRig.root.rotation.y = 0.16;
    scene.add(daleRig.root);
    this.daleRig = daleRig;

    daleRig.root.updateMatrixWorld(true);
    this.rodTipWorld.copy(daleRig.rodTipLocal).applyMatrix4(daleRig.root.matrixWorld);
    daleRig.cigEmberAnchor.getWorldPosition(this.smokeOriginWorld);

    // Fishing line, bobber & dangling caught fish pendulum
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

    const scaleRoot = new THREE.Group();
    scaleRoot.position.y = -lineLen;
    scaleRoot.rotation.y = 1.15;
    pendulum.add(scaleRoot);
    this.fishScaleRoot = scaleRoot;

    const fishBodyPivot = new THREE.Group();
    fishBodyPivot.rotation.x = -Math.PI / 2;
    fishBodyPivot.position.y = -0.58;
    scaleRoot.add(fishBodyPivot);
    this.fishBodyPivot = fishBodyPivot;

    const ironJawsRig = buildIronJawsRig();
    ironJawsRig.root.visible = false;
    fishBodyPivot.add(ironJawsRig.root);
    this.ironJawsRig = ironJawsRig;

    const teslaCoilRig = buildTeslaCoilRig();
    teslaCoilRig.root.visible = false;
    fishBodyPivot.add(teslaCoilRig.root);
    this.teslaCoilRig = teslaCoilRig;

    this.dripGeo = new THREE.OctahedronGeometry(0.045, 0);
    this.smokeGeo = new THREE.IcosahedronGeometry(0.04, 0);
  }

  private update(dt: number): void {
    const t = this.elapsed;

    if (this.camera) {
      const camAngle = Math.sin(t * 0.7) * 0.2;
      this.camera.position.x = 0.28 + Math.sin(camAngle) * 1.05;
      this.camera.position.z = 4.55 + Math.cos(camAngle) * 0.25;
      this.camera.position.y = 1.46 + Math.sin(t * 1.1) * 0.05;
      this.camera.lookAt(0.24, 1.24, 0);
    }

    if (this.daleRig) {
      this.daleRig.root.position.y = 0.02 + Math.sin(t * 2.2) * 0.018;
      this.daleRig.headPivot.rotation.x = Math.sin(t * 2.2) * 0.06;
      this.daleRig.headPivot.rotation.y = Math.sin(t * 1.1) * 0.1;
    }

    if (this.fishPendulum && this.fishBodyPivot && this.activeFishRig) {
      this.fishPendulum.rotation.z = Math.sin(t * 3.1) * 0.14;
      this.fishPendulum.rotation.x = Math.cos(t * 2.4) * 0.07;
      const flopBurst = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(t * 2.6)), 2);
      this.fishBodyPivot.rotation.z = Math.sin(t * 15) * 0.22 * flopBurst;
      this.activeFishRig.tailPivot.rotation.y = Math.sin(t * 18) * 0.58 * flopBurst;
    }

    if (this.teslaCoilRig && this.teslaCoilRig.root.visible) {
      this.teslaCoilRig.crownPivot.rotation.y = t * 2.2;
      for (let i = 0; i < this.teslaCoilRig.energyRings.length; i++) {
        const phase = t * 4.2 + i * Math.PI;
        this.teslaCoilRig.energyRingMats[i].emissiveIntensity = 0.85 + Math.sin(phase) * 0.3;
      }
    }

    // Water drips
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

    // Cigarette smoke puffs
    this.smokeTimer += dt;
    if (this.smokeTimer > 0.55 && this.scene && this.smokeGeo) {
      this.smokeTimer = 0;
      const mat = new THREE.MeshBasicMaterial({
        color: PALETTE.undershirtWhite,
        transparent: true,
        opacity: 0.55,
      });
      const puff = new THREE.Mesh(this.smokeGeo, mat);
      puff.position.copy(this.smokeOriginWorld);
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
