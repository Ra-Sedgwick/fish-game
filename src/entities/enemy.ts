import * as THREE from 'three';

export interface PondObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface EnemyDamageResult {
  hit: boolean;
  sunk: boolean;
  impactX: number;
  impactZ: number;
}

export interface EnemyStrikeEvent {
  x: number;
  z: number;
  radius: number;
  damage: number;
}

export interface EnemyJumpResponse {
  inZone: boolean;
  interrupted: boolean;
  wobbled: boolean;
}

export interface EnemyUpdateContext {
  dt: number;
  time: number;
  swimRadius: number;
  obstacles: readonly PondObstacle[];
  playerPos: THREE.Vector3;
  playerTargetable: boolean;
  onRipple: (x: number, z: number, strong: boolean) => void;
  onWindupStart: () => void;
  onStrike: (strike: EnemyStrikeEvent) => void;
}

/**
 * Common interface for all pond enemies (fisherman boats, kayaks, herons, bosses, etc.).
 * New enemy types implement this interface and register in EnemyManager without touching GameApp.
 */
export interface Enemy {
  readonly id: string;
  readonly displayName: string;
  readonly group: THREE.Group;
  readonly maxHp: number;
  readonly hp: number;
  readonly collisionRadius: number;
  readonly isTargetable: boolean;
  readonly isFinishable: boolean;
  readonly wormReward: number;
  readonly pelletReward: number;

  getWorldPosition(target: THREE.Vector3): THREE.Vector3;
  isInAttackZone(playerPos: THREE.Vector3): boolean;
  onPlayerJumpInZone(playerPos: THREE.Vector3): EnemyJumpResponse;
  prepareForFinisher(): void;
  triggerFinisherSink(): EnemyDamageResult;
  suppressDeathProp?(): void;
  tryDamage(
    attackerPos: THREE.Vector3,
    attackHeading: number,
    reachRadius: number,
    damage?: number
  ): EnemyDamageResult;
  update(ctx: EnemyUpdateContext): void;
  resetForNewRun(): void;
  dispose(): void;
}
