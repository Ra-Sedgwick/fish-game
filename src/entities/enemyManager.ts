import * as THREE from 'three';
import type {
  Enemy,
  EnemyDamageResult,
  EnemyJumpResponse,
  EnemyUpdateContext,
  PondObstacle,
} from './enemy';

export interface EnemyHitInfo {
  enemy: Enemy;
  result: EnemyDamageResult;
}

export interface EnemyJumpInfo {
  enemy: Enemy;
  response: EnemyJumpResponse;
}

/**
 * Manages any number of active enemies in a level: updates AI/patrols, checks player
 * attacks, exposes dynamic collision footprints, and picks the focal enemy for combat HUD.
 */
export class EnemyManager {
  public readonly group = new THREE.Group();
  private readonly enemies: Enemy[] = [];
  private readonly tmpPos = new THREE.Vector3();

  public add(enemy: Enemy): void {
    this.enemies.push(enemy);
    this.group.add(enemy.group);
  }

  public get all(): readonly Enemy[] {
    return this.enemies;
  }

  public update(ctx: EnemyUpdateContext): void {
    for (const enemy of this.enemies) {
      enemy.update(ctx);
    }
  }

  public collectObstacles(target: PondObstacle[]): void {
    for (const enemy of this.enemies) {
      if (!enemy.isTargetable) continue;
      enemy.getWorldPosition(this.tmpPos);
      target.push({
        x: this.tmpPos.x,
        z: this.tmpPos.z,
        radius: enemy.collisionRadius,
      });
    }
  }

  public tryPlayerAttack(
    attackerPos: THREE.Vector3,
    attackHeading: number,
    reachRadius: number,
    damage: number
  ): EnemyHitInfo[] {
    const hits: EnemyHitInfo[] = [];
    for (const enemy of this.enemies) {
      if (!enemy.isTargetable) continue;
      const result = enemy.tryDamage(attackerPos, attackHeading, reachRadius, damage);
      if (result.hit) {
        hits.push({ enemy, result });
      }
    }
    return hits;
  }

  public findFinishableInZone(playerPos: THREE.Vector3): Enemy | null {
    let best: Enemy | null = null;
    let bestDist = Infinity;
    for (const enemy of this.enemies) {
      if (!enemy.isTargetable || !enemy.isFinishable || !enemy.isInAttackZone(playerPos)) {
        continue;
      }
      enemy.getWorldPosition(this.tmpPos);
      const d = Math.hypot(playerPos.x - this.tmpPos.x, playerPos.z - this.tmpPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  public notifyPlayerJump(playerPos: THREE.Vector3): EnemyJumpInfo[] {
    const affected: EnemyJumpInfo[] = [];
    for (const enemy of this.enemies) {
      if (!enemy.isTargetable) continue;
      const response = enemy.onPlayerJumpInZone(playerPos);
      if (response.inZone) {
        affected.push({ enemy, response });
      }
    }
    return affected;
  }

  public findClosestTargetable(
    playerPos: THREE.Vector3
  ): { enemy: Enemy; distance: number } | null {
    let best: Enemy | null = null;
    let bestDist = Infinity;
    for (const enemy of this.enemies) {
      if (!enemy.isTargetable) continue;
      enemy.getWorldPosition(this.tmpPos);
      const d = Math.hypot(playerPos.x - this.tmpPos.x, playerPos.z - this.tmpPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best ? { enemy: best, distance: bestDist } : null;
  }

  public hasAnyDamagedTargetable(): boolean {
    return this.enemies.some((e) => e.isTargetable && e.hp < e.maxHp);
  }

  public resetAllForNewRun(): void {
    for (const enemy of this.enemies) {
      enemy.resetForNewRun();
    }
  }

  public dispose(): void {
    for (const enemy of this.enemies) {
      this.group.remove(enemy.group);
      enemy.dispose();
    }
    this.enemies.length = 0;
  }
}
