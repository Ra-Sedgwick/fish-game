import { PALETTE } from '../palette';

export interface BoulderSpec {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface LilyPadSpec {
  x: number;
  z: number;
  s: number;
  flower: boolean;
}

export interface Waypoint2D {
  x: number;
  z: number;
}

export interface MinnowSeed {
  angle: number;
  radius: number;
  speed: number;
}

export interface EnemySpawnConfig {
  type: 'fisherman_boat';
  waypoints: readonly Waypoint2D[];
  startWaypointIndex?: number;
}

export interface LevelDefinition {
  id: string;
  name: string;
  seed: number;
  waterLevel: number;
  pondRadius: number;
  swimRadius: number;
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  playerSpawn: { x: number; z: number; heading: number };
  boulders: readonly BoulderSpec[];
  lilyPads: readonly LilyPadSpec[];
  shopPlacement: { x: number; z: number };
  pelletCount: number;
  minnows: readonly MinnowSeed[];
  enemies: readonly EnemySpawnConfig[];
}

export const LEVEL_CATALOG: readonly LevelDefinition[] = [
  {
    id: 'sunlit_pond',
    name: 'Sunlit Koi Pond',
    seed: 4207,
    waterLevel: 0.0,
    pondRadius: 11.4,
    swimRadius: 9.7,
    skyColor: PALETTE.skyTop,
    fogColor: PALETTE.fog,
    fogDensity: 0.0115,
    playerSpawn: { x: 0, z: 2.2, heading: Math.PI },
    boulders: [
      { x: -4.2, z: -3.4, r: 1.55, h: 1.65 },
      { x: 4.8, z: -2.2, r: 1.35, h: 1.3 },
      { x: -1.8, z: 4.9, r: 1.15, h: 1.05 },
      { x: 5.1, z: 4.4, r: 1.45, h: 1.45 },
      { x: -6.4, z: 1.6, r: 1.25, h: 1.15 },
    ],
    lilyPads: [
      { x: -2.2, z: -5.8, s: 1.05, flower: true },
      { x: -0.7, z: -6.7, s: 0.75, flower: false },
      { x: 2.6, z: -5.4, s: 0.95, flower: true },
      { x: 7.2, z: -0.4, s: 1.0, flower: false },
      { x: 6.9, z: 1.3, s: 0.72, flower: true },
      { x: -6.8, z: -2.0, s: 0.88, flower: false },
      { x: -5.3, z: 5.5, s: 1.02, flower: true },
      { x: -3.7, z: 6.4, s: 0.7, flower: false },
      { x: 1.8, z: 6.8, s: 0.92, flower: false },
    ],
    shopPlacement: { x: 4.4, z: -8.8 },
    pelletCount: 6,
    minnows: [
      { angle: 0.4, radius: 3.6, speed: 0.36 },
      { angle: 2.2, radius: 5.4, speed: -0.28 },
      { angle: 4.1, radius: 6.8, speed: 0.24 },
      { angle: 5.3, radius: 4.3, speed: -0.32 },
    ],
    enemies: [
      {
        type: 'fisherman_boat',
        startWaypointIndex: 0,
        waypoints: [
          { x: 0.4, z: -5.4 },
          { x: 1.5, z: -1.5 },
          { x: 2.1, z: 2.1 },
          { x: 1.7, z: 5.7 },
          { x: 0.9, z: 1.8 },
          { x: -2.1, z: 0.4 },
          { x: -0.7, z: -2.8 },
        ],
      },
    ],
  },
];

export function getLevelDefinition(id: string): LevelDefinition {
  return LEVEL_CATALOG.find((l) => l.id === id) ?? LEVEL_CATALOG[0];
}
