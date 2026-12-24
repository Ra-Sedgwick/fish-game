import { UPGRADE_CATALOG, type UpgradeDefinition, type UpgradeId } from '../data/upgradeCatalog';
import { ShopPortraitScene } from '../scenes/shopPortraitScene';
import type { FishId } from '../data/fishCatalog';

export interface ShopModalState {
  worms: number;
  activeFish: FishId;
  ownedUpgrades: ReadonlySet<UpgradeId>;
}

export interface ShopModalCallbacks {
  onSelectUpgrade: (upgrade: UpgradeDefinition) => void;
  onClose: () => void;
}

/**
 * Data-driven Shop UI rendering upgrade cards automatically from UPGRADE_CATALOG
 * alongside the live animated 3D Chef Tako portrait.
 */
export class ShopModal {
  private readonly overlay: HTMLDivElement;
  private readonly wormBalanceEl: HTMLElement;
  private readonly buttons = new Map<UpgradeId, HTMLButtonElement>();
  private readonly portraitScene: ShopPortraitScene;

  constructor(mountRoot: HTMLElement, callbacks: ShopModalCallbacks) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'shop-overlay';
    this.overlay.id = 'shop-overlay';

    const itemsHtml = UPGRADE_CATALOG.map(
      (u) => `
      <div class="shop-item">
        <div class="shop-item-icon">${u.iconSvg}</div>
        <div class="shop-item-info">
          <div class="shop-item-name">${u.name} <span class="shop-item-tag">${u.tag}</span></div>
          <div class="shop-item-desc">${u.description}</div>
        </div>
        <button class="shop-buy-btn" data-upgrade-id="${u.id}" type="button">Buy · ${u.cost}</button>
      </div>
    `
    ).join('');

    this.overlay.innerHTML = `
      <div class="shop-card">
        <div class="shop-header">
          <div class="shop-title-wrap">
            <div class="shop-title">Chef Tako's Sushi Stall</div>
            <div class="shop-sub">Fresh rolls & heavy hardware for pond predators</div>
          </div>
          <div class="shop-balance"><span class="worm-dot"></span><span id="shop-worm-val">0</span> Worms</div>
        </div>
        <div class="shop-portrait-stage" id="shop-portrait-stage"></div>
        <div class="shop-items">${itemsHtml}</div>
        <div class="shop-footer">
          <span class="shop-tip">Sink fisherman boats to collect Gummy Worms</span>
          <button class="shop-close-btn" id="shop-close-btn" type="button">Exit Shop</button>
        </div>
      </div>
    `;
    mountRoot.appendChild(this.overlay);

    this.wormBalanceEl = this.overlay.querySelector('#shop-worm-val')!;
    const portraitHost = this.overlay.querySelector('#shop-portrait-stage') as HTMLElement;
    this.portraitScene = new ShopPortraitScene(portraitHost);

    for (const upgrade of UPGRADE_CATALOG) {
      const btn = this.overlay.querySelector<HTMLButtonElement>(
        `[data-upgrade-id="${upgrade.id}"]`
      );
      if (btn) {
        this.buttons.set(upgrade.id, btn);
        btn.addEventListener('click', () => callbacks.onSelectUpgrade(upgrade));
      }
    }

    const closeBtn = this.overlay.querySelector('#shop-close-btn') as HTMLButtonElement;
    closeBtn.addEventListener('click', () => callbacks.onClose());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) callbacks.onClose();
    });
  }

  public refresh(state: ShopModalState): void {
    this.wormBalanceEl.textContent = String(state.worms);

    for (const upgrade of UPGRADE_CATALOG) {
      const btn = this.buttons.get(upgrade.id);
      if (!btn) continue;
      const owned = state.ownedUpgrades.has(upgrade.id);

      if (upgrade.category === 'appearance' && upgrade.fishId) {
        if (owned) {
          const equipped = state.activeFish === upgrade.fishId;
          btn.disabled = false;
          btn.className = equipped ? 'shop-buy-btn equipped' : 'shop-buy-btn owned';
          btn.textContent = equipped ? 'Catfish On' : 'Equip Catfish';
        } else {
          btn.disabled = state.worms < upgrade.cost;
          btn.className = 'shop-buy-btn';
          btn.textContent = `Buy · ${upgrade.cost}`;
        }
      } else {
        if (owned) {
          btn.disabled = true;
          const activeOnFish = !upgrade.targetFish || state.activeFish === upgrade.targetFish;
          btn.className = activeOnFish ? 'shop-buy-btn equipped' : 'shop-buy-btn owned';
          btn.textContent = activeOnFish
            ? 'Equipped'
            : upgrade.targetFish === 'koi'
              ? 'Owned (Koi)'
              : 'Owned (Catfish)';
        } else {
          btn.disabled = state.worms < upgrade.cost;
          btn.className = 'shop-buy-btn';
          btn.textContent = `Buy · ${upgrade.cost}`;
        }
      }
    }
  }

  public show(state: ShopModalState): void {
    this.refresh(state);
    this.overlay.classList.add('visible');
    this.portraitScene.show();
  }

  public hide(): void {
    this.overlay.classList.remove('visible');
    this.portraitScene.hide();
  }

  public triggerCelebration(): void {
    this.portraitScene.triggerCelebration();
  }
}
