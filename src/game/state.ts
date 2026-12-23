import type { FishId } from '../data/fishCatalog';
import type { UpgradeId } from '../data/upgradeCatalog';

export type GameMode = 'menu' | 'playing' | 'paused' | 'shop' | 'dead';

export interface RunState {
  levelId: string;
  mode: GameMode;
  score: number;
  boatsSunk: number;
  stageIndex: number;
  worms: number;
  activeFish: FishId;
  ownedUpgrades: Set<UpgradeId>;
  nearShop: boolean;
  combatMemoryTimer: number;
  combatIntensity: number;
}

export function createInitialRunState(levelId: string): RunState {
  return {
    levelId,
    mode: 'playing',
    score: 0,
    boatsSunk: 0,
    stageIndex: 0,
    worms: 0,
    activeFish: 'koi',
    ownedUpgrades: new Set<UpgradeId>(),
    nearShop: false,
    combatMemoryTimer: 0,
    combatIntensity: 0,
  };
}
