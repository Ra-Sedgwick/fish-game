import * as THREE from 'three';

export type FishId = 'koi' | 'catfish';

export interface FishStageThreshold {
  scale: number;
  minScore: number;
}

export interface FishDefinition {
  id: FishId;
  label: string;
  stageNames: readonly [string, string, string, string, string];
  jawSocketPos: readonly [number, number, number];
  jawSocketScale: readonly [number, number, number];
  trophyJawScaleX: number;
  speedMult: number;
  baseMaxHp: number;
  unlockedByDefault: boolean;
}

export const FISH_STAGE_THRESHOLDS: readonly FishStageThreshold[] = [
  { scale: 1.08, minScore: 0 },
  { scale: 1.26, minScore: 5 },
  { scale: 1.44, minScore: 12 },
  { scale: 1.64, minScore: 22 },
  { scale: 1.85, minScore: 35 },
];

export const FISH_CATALOG: readonly FishDefinition[] = [
  {
    id: 'koi',
    label: 'Koi',
    stageNames: ['Pond Fry', 'Sunburst Koi', 'Lotus Dart', 'Golden Carp', 'Pond Sovereign'],
    jawSocketPos: [0, -0.02, 0.56],
    jawSocketScale: [1.0, 1.0, 1.0],
    trophyJawScaleX: 1.0,
    speedMult: 1.0,
    baseMaxHp: 5,
    unlockedByDefault: true,
  },
  {
    id: 'catfish',
    label: 'Catfish',
    stageNames: ['Whisker Fry', 'River Catfish', 'Mud Stalker', 'Channel Titan', 'Abyssal Catfish'],
    jawSocketPos: [0, -0.04, 0.6],
    jawSocketScale: [1.24, 0.94, 1.0],
    trophyJawScaleX: 1.22,
    speedMult: 1.0,
    baseMaxHp: 5,
    unlockedByDefault: false,
  },
];

export function getFishDefinition(id: FishId): FishDefinition {
  return FISH_CATALOG.find((f) => f.id === id) ?? FISH_CATALOG[0];
}

export function getFishStageName(stageIndex: number, fishId: FishId): string {
  const def = getFishDefinition(fishId);
  const clamped = THREE.MathUtils.clamp(stageIndex, 0, def.stageNames.length - 1);
  return def.stageNames[clamped];
}
