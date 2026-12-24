import * as THREE from 'three';
import type { LevelDefinition } from '../data/levelCatalog';
import { createPondEnvironment, type PondEnvironment } from './pond';
import { SushiShop } from '../entities/shop';
import { EnemyManager } from '../entities/enemyManager';
import { FishermanBoat } from '../entities/boat';
import { PelletManager } from '../entities/pellets';
import { GummyWormManager } from '../entities/worms';
import { PondEffects } from '../entities/effects';
import { AmbientMinnow } from '../entities/fish';
import { PigHelicopterRescue } from '../entities/pigRescue';
import type { PondObstacle } from '../entities/enemy';

export interface ActiveLevel {
  definition: LevelDefinition;
  root: THREE.Group;
  pond: PondEnvironment;
  shop: SushiShop;
  enemies: EnemyManager;
  pellets: PelletManager;
  worms: GummyWormManager;
  effects: PondEffects;
  pigRescue: PigHelicopterRescue;
  minnows: AmbientMinnow[];
  staticObstacles: PondObstacle[];
}

/**
 * Loads and unloads LevelDefinitions into the main Three.js scene,
 * ensuring every geometry and material from the previous level is cleanly disposed.
 */
export class LevelManager {
  private current: ActiveLevel | null = null;

  constructor(private readonly scene: THREE.Scene) {}

  public get active(): ActiveLevel {
    if (!this.current) {
      throw new Error('No level loaded in LevelManager');
    }
    return this.current;
  }

  public load(definition: LevelDefinition): ActiveLevel {
    this.unload();

    this.scene.background = new THREE.Color(definition.skyColor);
    this.scene.fog = new THREE.FogExp2(definition.fogColor, definition.fogDensity);

    const root = new THREE.Group();
    const pond = createPondEnvironment(definition);
    root.add(pond.group);

    const shop = new SushiShop(definition.waterLevel, definition.shopPlacement);
    root.add(shop.group);

    const staticObstacles: PondObstacle[] = [...pond.obstacles, shop.obstacle];

    const enemies = new EnemyManager();
    definition.enemies.forEach((spawn, idx) => {
      if (spawn.type === 'fisherman_boat') {
        const boat = new FishermanBoat(
          `${definition.id}_boat_${idx}`,
          definition.waterLevel,
          spawn.waypoints,
          spawn.startWaypointIndex ?? 0
        );
        enemies.add(boat);
      }
    });
    root.add(enemies.group);

    const effects = new PondEffects(definition.waterLevel);
    root.add(effects.group);

    const pigRescue = new PigHelicopterRescue(definition.waterLevel);
    root.add(pigRescue.group);

    const pellets = new PelletManager(
      definition.waterLevel,
      pond.swimRadius,
      staticObstacles,
      definition.pelletCount
    );
    root.add(pellets.group);

    const worms = new GummyWormManager(
      definition.waterLevel,
      pond.swimRadius,
      staticObstacles
    );
    root.add(worms.group);

    const minnows = definition.minnows.map(
      (seed) => new AmbientMinnow(seed.angle, seed.radius, seed.speed)
    );
    for (const m of minnows) {
      root.add(m.group);
    }

    this.scene.add(root);
    this.current = {
      definition,
      root,
      pond,
      shop,
      enemies,
      pellets,
      worms,
      effects,
      pigRescue,
      minnows,
      staticObstacles,
    };
    return this.current;
  }

  public unload(): void {
    if (!this.current) return;
    const lvl = this.current;
    this.scene.remove(lvl.root);
    lvl.pond.dispose();
    lvl.shop.dispose();
    lvl.enemies.dispose();
    lvl.pellets.dispose();
    lvl.worms.dispose();
    lvl.effects.dispose();
    lvl.pigRescue.dispose();
    for (const m of lvl.minnows) {
      m.dispose();
    }
    this.current = null;
  }
}
