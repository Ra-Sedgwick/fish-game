import * as THREE from 'three';
import { PALETTE } from '../palette';
import { PondAudio } from '../audio';
import { PondCameraController } from '../camera';
import {
  FISH_STAGE_THRESHOLDS,
  getFishStageName,
  type FishId,
} from '../data/fishCatalog';
import { LEVEL_CATALOG, getLevelDefinition } from '../data/levelCatalog';
import { getUpgradeDefinition, type UpgradeDefinition } from '../data/upgradeCatalog';
import { PlayerFish, type SwimInput } from '../entities/fish';
import type { PondObstacle } from '../entities/enemy';
import { LevelManager } from '../world/levelManager';
import { GameHud } from '../ui/hud';
import { ShopModal } from '../ui/shopModal';
import { RespawnModal } from '../ui/respawnModal';
import { DebugMenu } from '../ui/debugMenu';
import { createInitialRunState, type GameMode, type RunState } from './state';

// Flip to false when hiding the debug drawer for release builds
const SHOW_DEBUG_MENU = true;

/**
 * Top-level game orchestrator: manages the Three.js renderer, state machine
 * (menu/playing/paused/shop/dead), level lifecycle, input routing, and UI panels.
 */
export class GameApp {
  private readonly scene = new THREE.Scene();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly cameraController: PondCameraController;
  private readonly audio = new PondAudio();
  private readonly playerFish = new PlayerFish();
  private readonly levelManager: LevelManager;

  private readonly hud: GameHud;
  private readonly shopModal: ShopModal;
  private readonly respawnModal: RespawnModal;
  private readonly debugMenu: DebugMenu;

  private readonly state: RunState;
  private readonly clock = new THREE.Clock();
  private readonly keys = new Set<string>();
  private readonly dynamicObstacles: PondObstacle[] = [];

  private jumpQueued = false;
  private attackQueued = false;
  private postShopGraceTimer = 0;
  private awaitingShopZoneExit = false;
  private experimentalPigRescue = true;
  private pointerDownPos: { x: number; y: number } | null = null;
  private readonly tmpFinisherPos = new THREE.Vector3();

  constructor(mountRoot: HTMLElement) {
    // 1. Renderer & Camera
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    mountRoot.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(
      48,
      window.innerWidth / window.innerHeight,
      0.1,
      160
    );
    this.cameraController = new PondCameraController(this.camera, this.renderer.domElement);

    // 2. Cheerful Midday Diorama Lighting
    this.setupLighting();

    // 3. Player Fish & Initial Level
    this.scene.add(this.playerFish.group);
    this.levelManager = new LevelManager(this.scene);

    const firstLevel = LEVEL_CATALOG[0];
    this.state = createInitialRunState(firstLevel.id);
    this.loadLevel(firstLevel.id);

    // 4. Modular UI Components
    const initialStageName = getFishStageName(this.state.stageIndex, this.state.activeFish);
    this.hud = new GameHud(mountRoot, initialStageName, {
      onToggleSound: () => {
        this.audio.unlock();
        return this.audio.toggleMute();
      },
    });

    this.shopModal = new ShopModal(mountRoot, {
      onSelectUpgrade: (upgrade) => this.handleShopUpgradeSelect(upgrade),
      onClose: () => this.closeShop(),
    });

    this.respawnModal = new RespawnModal(mountRoot, () => this.respawnPlayer());

    this.debugMenu = new DebugMenu(this.hud.topRightContainer, SHOW_DEBUG_MENU, {
      onSelectFish: (fishId) => {
        this.audio.unlock();
        this.applyFishType(fishId);
      },
      onToggleIronJaws: () => {
        this.audio.unlock();
        this.toggleIronJawsDebug();
      },
      onToggleTeslaCoil: () => {
        this.audio.unlock();
        this.toggleTeslaCoilDebug();
      },
      onTogglePigRescue: () => {
        this.audio.unlock();
        this.experimentalPigRescue = !this.experimentalPigRescue;
        if (!this.experimentalPigRescue) {
          this.levelManager.active.pigRescue.cancel();
        }
        this.syncUi();
      },
      onAddPellets: (amount) => {
        this.audio.unlock();
        const leveledUp = this.addScore(amount);
        this.audio.playCollect(leveledUp);
      },
      onAddWorms: (amount) => {
        this.audio.unlock();
        this.state.worms += amount;
        this.syncUi();
        this.audio.playWormCollect();
      },
    });

    this.syncUi();
    this.bindInputListeners();
    this.startLoop();
  }

  private setupLighting(): void {
    const hemiLight = new THREE.HemisphereLight(0x88dcff, 0x9aa852, 1.05);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff6dc, 1.95);
    sunLight.position.set(16, 26, 12);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 65;
    const shadowBound = 20;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    this.scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x52c4ff, 0.45);
    fillLight.position.set(-14, 10, -14);
    this.scene.add(fillLight);
  }

  public loadLevel(levelId: string): void {
    const def = getLevelDefinition(levelId);
    this.state.levelId = def.id;
    this.awaitingShopZoneExit = false;
    this.playerFish.cancelFinisher();
    this.levelManager.load(def);
    this.playerFish.setSpawnPoint(def.playerSpawn.x, def.playerSpawn.z, def.playerSpawn.heading);
    this.playerFish.group.position.set(def.playerSpawn.x, -0.32, def.playerSpawn.z);
    this.playerFish.heading = def.playerSpawn.heading;
    this.playerFish.group.rotation.y = def.playerSpawn.heading;
  }

  private setMode(nextMode: GameMode): void {
    if (this.state.mode === nextMode) return;
    const prevMode = this.state.mode;
    this.state.mode = nextMode;

    if (prevMode === 'shop') {
      this.shopModal.hide();
      this.postShopGraceTimer = 0.9;
      this.awaitingShopZoneExit = true;
    }
    if (prevMode === 'dead') {
      this.respawnModal.hide();
    }

    if (nextMode === 'shop') {
      this.clearQueuedInput();
      this.shopModal.show({
        worms: this.state.worms,
        activeFish: this.state.activeFish,
        ownedUpgrades: this.state.ownedUpgrades,
      });
    } else if (nextMode === 'dead') {
      this.clearQueuedInput();
      const stage = FISH_STAGE_THRESHOLDS[this.state.stageIndex];
      this.respawnModal.show({
        pellets: this.state.score,
        boatsSunk: this.state.boatsSunk,
        stageName: getFishStageName(this.state.stageIndex, this.state.activeFish),
        stageScale: stage.scale,
        fishId: this.state.activeFish,
        hasIronJaws: this.playerFish.hasIronJaws,
        hasTeslaCoil: this.playerFish.hasTeslaCoil,
      });
    }
  }

  private openShop(): void {
    if (this.state.mode !== 'playing' || !this.playerFish.isAlive || !this.state.nearShop) return;
    this.setMode('shop');
  }

  private closeShop(): void {
    if (this.state.mode !== 'shop') return;
    this.setMode('playing');
  }

  private clearQueuedInput(): void {
    this.keys.clear();
    this.jumpQueued = false;
    this.attackQueued = false;
  }

  private applyFishType(fishId: FishId): void {
    this.state.activeFish = fishId;
    this.playerFish.setFishType(fishId);
    this.syncUi();
  }

  private toggleIronJawsDebug(): void {
    const jawsDef = getUpgradeDefinition('iron_jaws');
    const enable = !this.playerFish.hasIronJaws;
    this.playerFish.setIronJaws(
      enable,
      jawsDef?.modifiers?.damageBonus ?? 1,
      jawsDef?.modifiers?.reachBonus ?? 0.33
    );
    if (enable) {
      this.state.ownedUpgrades.add('iron_jaws');
    } else {
      this.state.ownedUpgrades.delete('iron_jaws');
    }
    this.syncUi();
  }

  private toggleTeslaCoilDebug(): void {
    const teslaDef = getUpgradeDefinition('tesla_coil');
    const enable = !this.playerFish.hasTeslaCoil;
    this.playerFish.setTeslaCoil(
      enable,
      teslaDef?.modifiers?.damageBonus ?? 1,
      teslaDef?.modifiers?.reachBonus ?? 0.33
    );
    if (enable) {
      this.state.ownedUpgrades.add('tesla_coil');
    } else {
      this.state.ownedUpgrades.delete('tesla_coil');
    }
    this.syncUi();
  }

  private handleShopUpgradeSelect(upgrade: UpgradeDefinition): void {
    this.audio.unlock();
    const owned = this.state.ownedUpgrades.has(upgrade.id);
    const level = this.levelManager.active;

    if (upgrade.category === 'appearance' && upgrade.fishId) {
      if (!owned) {
        if (this.state.worms < upgrade.cost) return;
        this.state.worms -= upgrade.cost;
        this.state.ownedUpgrades.add(upgrade.id);
        this.applyFishType(upgrade.fishId);
        this.audio.playShopPurchase();
        this.shopModal.triggerCelebration();
        level.effects.spawnRipple(this.playerFish.group.position.x, this.playerFish.group.position.z, true);
        level.effects.spawnSplash(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          upgrade.splashColor,
          12
        );
        this.hud.showToast(upgrade.toastOnBuy);
      } else {
        const nextFish: FishId = this.state.activeFish === upgrade.fishId ? 'koi' : upgrade.fishId;
        this.applyFishType(nextFish);
        this.audio.playCollect(false);
        this.hud.showToast(nextFish === 'catfish' ? 'Switched to Catfish!' : 'Switched to Koi!');
      }
      this.syncUi();
      return;
    }

    if (owned || this.state.worms < upgrade.cost) return;
    this.state.worms -= upgrade.cost;
    this.state.ownedUpgrades.add(upgrade.id);

    if (upgrade.id === 'iron_jaws') {
      this.playerFish.setIronJaws(
        true,
        upgrade.modifiers?.damageBonus ?? 1,
        upgrade.modifiers?.reachBonus ?? 0.33
      );
    } else if (upgrade.id === 'tesla_coil') {
      this.playerFish.setTeslaCoil(
        true,
        upgrade.modifiers?.damageBonus ?? 1,
        upgrade.modifiers?.reachBonus ?? 0.33
      );
    }

    this.audio.playShopPurchase();
    this.shopModal.triggerCelebration();
    level.effects.spawnRipple(this.playerFish.group.position.x, this.playerFish.group.position.z, true);
    level.effects.spawnSplash(
      this.playerFish.group.position.x,
      this.playerFish.group.position.z,
      upgrade.splashColor,
      14
    );
    this.hud.showToast(upgrade.toastOnBuy);
    this.syncUi();
  }

  private syncUi(): void {
    this.hud.setScore(this.state.score);
    this.hud.setWorms(this.state.worms);
    this.hud.setBoatsSunk(this.state.boatsSunk);
    this.hud.setStage(getFishStageName(this.state.stageIndex, this.state.activeFish));
    this.hud.setPlayerHp(this.playerFish.hp);
    this.shopModal.refresh({
      worms: this.state.worms,
      activeFish: this.state.activeFish,
      ownedUpgrades: this.state.ownedUpgrades,
    });
    this.debugMenu.refresh(
      this.state.activeFish,
      this.playerFish.hasIronJaws,
      this.playerFish.hasTeslaCoil,
      this.experimentalPigRescue
    );
  }

  private addScore(points: number): boolean {
    this.state.score += points;
    this.hud.setScore(this.state.score);

    let leveledUp = false;
    for (let i = FISH_STAGE_THRESHOLDS.length - 1; i >= 0; i--) {
      if (this.state.score >= FISH_STAGE_THRESHOLDS[i].minScore) {
        if (i > this.state.stageIndex) {
          this.state.stageIndex = i;
          leveledUp = true;
          const stageName = getFishStageName(i, this.state.activeFish);
          this.hud.setStage(stageName);
          this.playerFish.setTargetScale(FISH_STAGE_THRESHOLDS[i].scale);
          this.hud.showToast(`Grew into ${stageName}!`);
        }
        break;
      }
    }
    return leveledUp;
  }

  private respawnPlayer(): void {
    if (this.playerFish.isAlive) return;
    this.audio.unlock();

    this.state.score = 0;
    this.state.boatsSunk = 0;
    this.state.stageIndex = 0;
    this.state.combatMemoryTimer = 0;
    this.awaitingShopZoneExit = false;

    this.playerFish.respawn();
    this.levelManager.active.enemies.resetAllForNewRun();
    this.levelManager.active.pigRescue.cancel();
    this.setMode('playing');
    this.syncUi();

    const effects = this.levelManager.active.effects;
    effects.spawnRipple(this.playerFish.group.position.x, this.playerFish.group.position.z, true);
    effects.spawnSplash(this.playerFish.group.position.x, this.playerFish.group.position.z, PALETTE.foam, 10);
    this.hud.showToast('Back in the pond!');
  }

  private bindInputListeners(): void {
    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      const code = e.code;
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (this.state.mode === 'dead') {
        if ((code === 'Enter' || code === 'Space' || code === 'KeyR') && !e.repeat) {
          this.respawnPlayer();
        }
        return;
      }

      if (this.state.mode === 'shop') {
        if (code === 'Escape' && !e.repeat) {
          this.closeShop();
        }
        return;
      }

      if (this.state.mode !== 'playing') return;

      if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') && !e.repeat) {
        this.jumpQueued = true;
      }
      if ((code === 'KeyF' || code === 'KeyJ') && !e.repeat) {
        this.attackQueued = true;
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (e.button === 0) {
        this.pointerDownPos = { x: e.clientX, y: e.clientY };
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.pointerDownPos || e.button !== 0) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (this.state.mode === 'playing' && dist < 6 && e.target === this.renderer.domElement) {
        this.attackQueued = true;
      }
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private readSwimInput(): SwimInput {
    if (this.state.mode !== 'playing') {
      this.jumpQueued = false;
      this.attackQueued = false;
      return { forward: 0, turn: 0, jumpPressed: false, attackPressed: false };
    }
    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const turn =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);

    const jumpPressed = this.jumpQueued;
    const attackPressed = this.attackQueued;
    this.jumpQueued = false;
    this.attackQueued = false;
    return { forward, turn, jumpPressed, attackPressed };
  }

  private startLoop(): void {
    const animate = () => {
      requestAnimationFrame(animate);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;
      this.update(dt, elapsed);
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  private update(dt: number, elapsed: number): void {
    const level = this.levelManager.active;

    level.pond.update(elapsed, dt);

    this.state.nearShop = level.shop.update(
      dt,
      elapsed,
      this.playerFish.group.position,
      this.playerFish.isAlive
    );

    if (this.awaitingShopZoneExit) {
      if (
        !this.playerFish.isAlive ||
        !level.shop.isPlayerInRange(this.playerFish.group.position, 0.35)
      ) {
        this.awaitingShopZoneExit = false;
      }
    } else if (
      this.state.nearShop &&
      this.state.mode === 'playing' &&
      this.playerFish.isAlive &&
      !this.playerFish.isInFinisher
    ) {
      this.openShop();
    }

    const input = this.readSwimInput();
    const isPlaying = this.state.mode === 'playing';
    const isShopping = this.state.mode === 'shop';
    if (isPlaying && this.postShopGraceTimer > 0) {
      this.postShopGraceTimer = Math.max(0, this.postShopGraceTimer - dt);
    }
    const combatActive = isPlaying && this.postShopGraceTimer <= 0;

    // Update all level enemies (background patrol/animations continue, but attacks suspend while shopping)
    level.enemies.update({
      dt,
      time: elapsed,
      swimRadius: level.pond.swimRadius,
      obstacles: level.staticObstacles,
      playerPos: this.playerFish.group.position,
      playerTargetable: this.playerFish.isAlive && combatActive && !this.playerFish.isInFinisher,
      onRipple: (rx, rz, strong) => level.effects.spawnRipple(rx, rz, strong),
      onWindupStart: () => {
        if (!combatActive) return;
        this.state.combatMemoryTimer = Math.max(this.state.combatMemoryTimer, 4.5);
        this.audio.playFishermanCast();
      },
      onStrike: (strike) => {
        if (!combatActive) return;
        level.effects.spawnSplash(strike.x, strike.z, PALETTE.dangerTelegraph, 9);
        level.effects.spawnSplash(strike.x, strike.z, PALETTE.foam, 6);
        this.audio.playFishermanSplash();

        const distToStrike = Math.hypot(
          this.playerFish.group.position.x - strike.x,
          this.playerFish.group.position.z - strike.z
        );
        if (this.playerFish.isAlive && combatActive && distToStrike <= strike.radius + 0.35) {
          const res = this.playerFish.takeDamage(strike.damage, strike.x, strike.z);
          if (res.damaged) {
            this.state.combatMemoryTimer = 7.5;
            this.hud.setPlayerHp(this.playerFish.hp);
            level.effects.spawnRipple(
              this.playerFish.group.position.x,
              this.playerFish.group.position.z,
              true
            );
            level.effects.spawnSplash(
              this.playerFish.group.position.x,
              this.playerFish.group.position.z,
              PALETTE.dangerTelegraph,
              10
            );
            if (res.died) {
              this.audio.playPlayerDeath();
              this.setMode('dead');
            } else {
              this.audio.playPlayerHit();
            }
          }
        }
      },
    });

    // Rebuild dynamic obstacle buffer (while shopping, omit enemy hulls so passing boats don't shove player)
    this.dynamicObstacles.length = 0;
    for (const obs of level.staticObstacles) {
      this.dynamicObstacles.push(obs);
    }
    if (!isShopping) {
      level.enemies.collectObstacles(this.dynamicObstacles);
    }

    // Check for boat-slam Finisher Move when jumping inside a near-death enemy's attack zone
    if (isPlaying && input.jumpPressed && this.playerFish.canJump) {
      const finishTarget = level.enemies.findFinishableInZone(this.playerFish.group.position);
      if (finishTarget) {
        input.jumpPressed = false;
        finishTarget.prepareForFinisher();
        finishTarget.getWorldPosition(this.tmpFinisherPos);

        level.effects.spawnRipple(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          true
        );
        level.effects.spawnSplash(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          PALETTE.foam,
          11
        );
        level.effects.spawnSplash(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          PALETTE.waterShallow,
          6
        );
        this.audio.playJumpLaunch(true);

        this.playerFish.startBoatSlamFinisher(
          this.tmpFinisherPos,
          level.pond.swimRadius,
          () => {
            const result = finishTarget.triggerFinisherSink();
            if (!result.sunk) return;
            this.state.boatsSunk++;
            this.hud.setBoatsSunk(this.state.boatsSunk);
            this.state.combatMemoryTimer = 0;
            level.effects.spawnRipple(result.impactX, result.impactZ, true);
            level.effects.spawnSplinters(result.impactX, result.impactZ, 26);
            level.effects.spawnSplash(result.impactX, result.impactZ, PALETTE.foam, 16);
            level.effects.spawnSplash(result.impactX, result.impactZ, PALETTE.pelletCore, 8);
            if (this.playerFish.isTeslaCoilActive) {
              level.effects.spawnElectricBurst(result.impactX, result.impactZ, 18);
            }
            const leveledUp = this.addScore(finishTarget.pelletReward);
            level.worms.spawnBurst(result.impactX, result.impactZ, finishTarget.wormReward);
            if (this.experimentalPigRescue) {
              finishTarget.suppressDeathProp?.();
              level.pigRescue.trigger(result.impactX, result.impactZ, this.camera.position);
            }
            this.audio.playFinisherSlam();
            this.audio.playBoatSink();
            if (!leveledUp) {
              this.hud.showToast('Boat Crushed! Grab the Gummy Worms!');
            }
          },
          (out) => finishTarget.getWorldPosition(out)
        );
      }
    }

    this.playerFish.update(
      dt,
      elapsed,
      input,
      level.pond.swimRadius,
      this.dynamicObstacles,
      (rx, rz, strong) => level.effects.spawnRipple(rx, rz, strong),
      () => {
        level.effects.spawnSplash(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          PALETTE.foam,
          9
        );
        level.effects.spawnSplash(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          PALETTE.waterShallow,
          5
        );
        this.audio.playJumpLaunch(false);

        const affected = level.enemies.notifyPlayerJump(this.playerFish.group.position);
        if (affected.length > 0) {
          let anyInterrupted = false;
          for (const { enemy, response } of affected) {
            enemy.getWorldPosition(this.tmpFinisherPos);
            level.effects.spawnRipple(this.tmpFinisherPos.x, this.tmpFinisherPos.z, true);
            this.state.combatMemoryTimer = Math.max(this.state.combatMemoryTimer, 6.0);
            if (response.interrupted) anyInterrupted = true;
          }
          this.audio.playBoatWobble(anyInterrupted);
          if (anyInterrupted) {
            this.hud.showToast('Attack Interrupted!');
          }
        }
      },
      () => {
        level.effects.spawnSplash(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          PALETTE.foam,
          10
        );
        level.effects.spawnSplash(
          this.playerFish.group.position.x,
          this.playerFish.group.position.z,
          PALETTE.waterShallow,
          5
        );
        this.audio.playJumpSplashdown();
      },
      () => {
        const style = this.playerFish.activeAttackStyle;
        if (style === 'tesla_coil') {
          const frontX = this.playerFish.group.position.x + Math.sin(this.playerFish.heading) * 0.9;
          const frontZ = this.playerFish.group.position.z + Math.cos(this.playerFish.heading) * 0.9;
          level.effects.spawnElectricBurst(frontX, frontZ, 11);
        } else {
          level.effects.spawnSplash(
            this.playerFish.group.position.x,
            this.playerFish.group.position.z,
            style === 'iron_jaws' ? PALETTE.ironLight : PALETTE.attackArc,
            style === 'iron_jaws' ? 9 : 6
          );
        }
        this.audio.playAttack(style);
      }
    );

    // Check player lunge/bite against all active enemies (suspended while shopping)
    if (isPlaying && this.playerFish.isAlive && this.playerFish.isAttacking) {
      const attackStyle = this.playerFish.activeAttackStyle;
      const hits = level.enemies.tryPlayerAttack(
        this.playerFish.group.position,
        this.playerFish.heading,
        this.playerFish.attackReach,
        this.playerFish.attackDamage
      );
      for (const { enemy, result } of hits) {
        this.state.combatMemoryTimer = 7.5;
        level.effects.spawnRipple(result.impactX, result.impactZ, true);
        level.effects.spawnSplinters(
          result.impactX,
          result.impactZ,
          result.sunk ? 18 : attackStyle !== 'basic' ? 14 : 9
        );
        if (attackStyle === 'tesla_coil') {
          level.effects.spawnElectricBurst(result.impactX, result.impactZ, result.sunk ? 18 : 13);
        }
        level.effects.spawnSplash(
          result.impactX,
          result.impactZ,
          attackStyle === 'tesla_coil'
            ? PALETTE.electricCyan
            : attackStyle === 'iron_jaws'
              ? PALETTE.ironLight
              : PALETTE.foam,
          result.sunk ? 14 : 8
        );

        if (result.sunk) {
          this.state.boatsSunk++;
          this.hud.setBoatsSunk(this.state.boatsSunk);
          this.state.combatMemoryTimer = 0;
          const leveledUp = this.addScore(enemy.pelletReward);
          level.worms.spawnBurst(enemy.group.position.x, enemy.group.position.z, enemy.wormReward);
          if (this.experimentalPigRescue) {
            enemy.suppressDeathProp?.();
            level.pigRescue.trigger(
              enemy.group.position.x,
              enemy.group.position.z,
              this.camera.position
            );
          }
          this.audio.playBoatSink();
          if (!leveledUp) {
            this.hud.showToast('Boat Sunk! Grab the Gummy Worms!');
          }
        } else {
          this.audio.playBoatHit(attackStyle);
        }
      }
    }

    // Combat state drives contextual enemy HUD & adaptive suspense soundtrack (suspended in shop)
    if (isPlaying && this.state.combatMemoryTimer > 0) {
      this.state.combatMemoryTimer = Math.max(0, this.state.combatMemoryTimer - dt);
    }
    const closest = level.enemies.findClosestTargetable(this.playerFish.group.position);
    const inProximity = isPlaying && this.playerFish.isAlive && closest !== null && closest.distance < 5.8;
    const inCombat =
      isPlaying &&
      this.playerFish.isAlive &&
      closest !== null &&
      (inProximity ||
        this.state.combatMemoryTimer > 0 ||
        level.enemies.hasAnyDamagedTargetable());

    const targetIntensity = inCombat ? 1 : 0;
    const fadeRate = targetIntensity > this.state.combatIntensity ? 2.4 : 0.9;
    this.state.combatIntensity = THREE.MathUtils.lerp(
      this.state.combatIntensity,
      targetIntensity,
      Math.min(1, dt * fadeRate)
    );
    this.audio.setCombatIntensity(this.state.combatIntensity);
    this.audio.updateMusic(dt);

    this.hud.setEnemyHud(
      inCombat && !this.state.nearShop && closest !== null,
      closest?.enemy.displayName,
      closest?.enemy.hp,
      closest?.enemy.maxHp,
      closest?.enemy.isFinishable ?? false
    );

    for (const m of level.minnows) {
      m.update(dt, elapsed, this.playerFish.group.position);
    }

    const pickupRadius = 0.85 + FISH_STAGE_THRESHOLDS[this.state.stageIndex].scale * 0.35;
    if (this.playerFish.isAlive) {
      level.pellets.update(elapsed, this.playerFish.group.position, pickupRadius, (px, pz) => {
        level.effects.spawnRipple(px, pz, true);
        level.effects.spawnSplash(px, pz, PALETTE.pelletCore, 10);
        if (this.playerFish.hp < this.playerFish.maxHp) {
          this.playerFish.heal(1);
          this.hud.setPlayerHp(this.playerFish.hp);
        }
        const leveledUp = this.addScore(1);
        this.audio.playCollect(leveledUp);
      });
    }

    level.worms.update(
      dt,
      elapsed,
      this.playerFish.group.position,
      this.playerFish.isAlive,
      pickupRadius,
      (wx, wz, color) => {
        this.state.worms++;
        this.syncUi();
        level.effects.spawnRipple(wx, wz, true);
        level.effects.spawnSplash(wx, wz, color, 9);
        this.audio.playWormCollect();
      },
      (lx, lz) => level.effects.spawnRipple(lx, lz, false)
    );

    level.pigRescue.update(dt, elapsed, {
      onRipple: (rx, rz, strong) => level.effects.spawnRipple(rx, rz, strong),
      onSplash: (sx, sz, color, count) => level.effects.spawnSplash(sx, sz, color, count),
      onResurface: () => {
        if (!isShopping) this.audio.playFishermanResurface();
      },
      onChopperPulse: (proximity) => {
        if (!isShopping) this.audio.playChopperPulse(proximity);
      },
      onClawGrab: () => {
        if (!isShopping) this.audio.playClawGrab();
      },
      onHoistStart: () => {
        if (!isShopping) this.audio.playHoistWhoosh();
      },
    });

    level.effects.update(dt);
    this.cameraController.update(
      dt,
      this.playerFish.group.position,
      this.playerFish.heading,
      this.playerFish.speed
    );
    this.hud.setJumpRatio(this.playerFish.jumpReadyRatio);
  }
}
