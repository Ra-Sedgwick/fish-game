import { TrophyCatchScene } from '../scenes/trophyScene';
import type { FishId } from '../data/fishCatalog';

export interface RespawnSummary {
  pellets: number;
  boatsSunk: number;
  stageName: string;
  stageScale: number;
  fishId: FishId;
  hasIronJaws: boolean;
  hasTeslaCoil: boolean;
}

/**
 * Owns the "Belly Up!" death modal and hosts the shared-renderer 3D TrophyCatchScene.
 */
export class RespawnModal {
  private readonly overlay: HTMLDivElement;
  private readonly pelletsEl: HTMLElement;
  private readonly sunkEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private readonly trophyScene: TrophyCatchScene;

  constructor(mountRoot: HTMLElement, onRespawn: () => void) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'respawn-overlay';
    this.overlay.id = 'respawn-overlay';
    this.overlay.innerHTML = `
      <div class="respawn-card">
        <div class="respawn-title">Belly Up!</div>
        <div class="respawn-sub">Caught on Dale's line!</div>
        <div class="trophy-stage" id="trophy-stage"></div>
        <div class="respawn-stats">
          <div class="stat-block">
            <span class="stat-label">Pellets</span>
            <span class="stat-value" id="dead-pellets">0</span>
          </div>
          <div class="stat-block">
            <span class="stat-label">Boats Sunk</span>
            <span class="stat-value" id="dead-sunk">0</span>
          </div>
          <div class="stat-block">
            <span class="stat-label">Stage</span>
            <span class="stage-value" id="dead-stage">Pond Fry</span>
          </div>
        </div>
        <button class="respawn-btn" id="respawn-btn" type="button">Respawn</button>
        <div class="respawn-hint">Press Enter, Space, or click Respawn to swim again</div>
      </div>
    `;
    mountRoot.appendChild(this.overlay);

    this.pelletsEl = this.overlay.querySelector('#dead-pellets')!;
    this.sunkEl = this.overlay.querySelector('#dead-sunk')!;
    this.stageEl = this.overlay.querySelector('#dead-stage')!;
    this.trophyScene = new TrophyCatchScene(this.overlay.querySelector('#trophy-stage') as HTMLElement);

    const respawnBtn = this.overlay.querySelector('#respawn-btn') as HTMLButtonElement;
    respawnBtn.addEventListener('click', onRespawn);
  }

  public show(summary: RespawnSummary): void {
    this.pelletsEl.textContent = String(summary.pellets);
    this.sunkEl.textContent = String(summary.boatsSunk);
    this.stageEl.textContent = summary.stageName;
    this.overlay.classList.add('visible');
    this.trophyScene.show(
      summary.stageScale,
      summary.fishId,
      summary.hasIronJaws,
      summary.hasTeslaCoil
    );
  }

  public hide(): void {
    this.trophyScene.hide();
    this.overlay.classList.remove('visible');
  }
}
