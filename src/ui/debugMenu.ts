import { FISH_CATALOG, type FishId } from '../data/fishCatalog';

export interface DebugMenuCallbacks {
  onSelectFish: (fishId: FishId) => void;
  onToggleIronJaws: () => void;
  onToggleTeslaCoil: () => void;
  onTogglePigRescue: () => void;
  onAddPellets: (amount: number) => void;
  onAddWorms: (amount: number) => void;
}

/**
 * Expandable top-right Debug Menu dynamically populated from FISH_CATALOG.
 * Controlled by a single enabled flag in GameApp so it can be hidden cleanly for release.
 */
export class DebugMenu {
  private readonly wrap: HTMLDivElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly panel: HTMLDivElement;
  private readonly fishButtons = new Map<FishId, HTMLButtonElement>();
  private readonly jawsBtn: HTMLButtonElement;
  private readonly teslaBtn: HTMLButtonElement;
  private readonly pigRescueBtn: HTMLButtonElement;
  private expanded = false;

  constructor(mountContainer: HTMLElement, enabled: boolean, callbacks: DebugMenuCallbacks) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'debug-wrap';
    this.wrap.id = 'debug-wrap';
    if (!enabled) {
      this.wrap.style.display = 'none';
    }

    const fishButtonsHtml = FISH_CATALOG.map(
      (f) => `<button class="debug-btn" data-fish-id="${f.id}" type="button">${f.label}</button>`
    ).join('');

    this.wrap.innerHTML = `
      <button class="debug-toggle-btn" id="debug-toggle-btn" type="button">Debug ▾</button>
      <div class="debug-panel" id="debug-panel">
        <div class="debug-section">
          <span class="debug-label">Fish Form</span>
          <div class="debug-row">${fishButtonsHtml}</div>
        </div>
        <div class="debug-section">
          <span class="debug-label">Fish Upgrades (2× DMG)</span>
          <div class="debug-row">
            <button class="debug-btn" id="dbg-jaws-toggle" type="button">Iron Jaws</button>
            <button class="debug-btn" id="dbg-tesla-toggle" type="button">Tesla Coil</button>
          </div>
        </div>
        <div class="debug-section">
          <span class="debug-label">Add Pellets</span>
          <div class="debug-row">
            <button class="debug-btn pellet-accent" data-add-pellets="1" type="button">+1</button>
            <button class="debug-btn pellet-accent" data-add-pellets="5" type="button">+5</button>
            <button class="debug-btn pellet-accent" data-add-pellets="15" type="button">+15</button>
          </div>
        </div>
        <div class="debug-section">
          <span class="debug-label">Add Gummy Worms</span>
          <div class="debug-row">
            <button class="debug-btn worm-accent" data-add-worms="1" type="button">+1</button>
            <button class="debug-btn worm-accent" data-add-worms="3" type="button">+3</button>
            <button class="debug-btn worm-accent" data-add-worms="10" type="button">+10</button>
          </div>
        </div>
        <div class="debug-section">
          <span class="debug-label">Experimental</span>
          <div class="debug-row">
            <button class="debug-btn" id="dbg-pig-rescue-toggle" type="button">Pig Rescue: On</button>
          </div>
        </div>
      </div>
    `;
    mountContainer.appendChild(this.wrap);

    this.toggleBtn = this.wrap.querySelector('#debug-toggle-btn') as HTMLButtonElement;
    this.panel = this.wrap.querySelector('#debug-panel') as HTMLDivElement;
    this.jawsBtn = this.wrap.querySelector('#dbg-jaws-toggle') as HTMLButtonElement;
    this.teslaBtn = this.wrap.querySelector('#dbg-tesla-toggle') as HTMLButtonElement;
    this.pigRescueBtn = this.wrap.querySelector('#dbg-pig-rescue-toggle') as HTMLButtonElement;

    this.toggleBtn.addEventListener('click', () => {
      this.expanded = !this.expanded;
      this.panel.classList.toggle('open', this.expanded);
      this.toggleBtn.textContent = this.expanded ? 'Debug ▴' : 'Debug ▾';
    });

    for (const f of FISH_CATALOG) {
      const btn = this.wrap.querySelector<HTMLButtonElement>(`[data-fish-id="${f.id}"]`);
      if (btn) {
        this.fishButtons.set(f.id, btn);
        btn.addEventListener('click', () => callbacks.onSelectFish(f.id));
      }
    }

    this.jawsBtn.addEventListener('click', () => callbacks.onToggleIronJaws());
    this.teslaBtn.addEventListener('click', () => callbacks.onToggleTeslaCoil());
    this.pigRescueBtn.addEventListener('click', () => callbacks.onTogglePigRescue());

    this.wrap.querySelectorAll<HTMLButtonElement>('[data-add-pellets]').forEach((btn) => {
      const amt = Number(btn.dataset.addPellets ?? '1');
      btn.addEventListener('click', () => callbacks.onAddPellets(amt));
    });

    this.wrap.querySelectorAll<HTMLButtonElement>('[data-add-worms]').forEach((btn) => {
      const amt = Number(btn.dataset.addWorms ?? '1');
      btn.addEventListener('click', () => callbacks.onAddWorms(amt));
    });
  }

  public refresh(
    activeFish: FishId,
    hasIronJaws: boolean,
    hasTeslaCoil: boolean,
    experimentalPigRescue: boolean
  ): void {
    for (const [id, btn] of this.fishButtons) {
      btn.classList.toggle('active', id === activeFish);
    }
    this.jawsBtn.classList.toggle('active', hasIronJaws);
    this.jawsBtn.textContent = hasIronJaws ? 'Jaws: On' : 'Jaws: Off';
    this.teslaBtn.classList.toggle('active', hasTeslaCoil);
    this.teslaBtn.textContent = hasTeslaCoil ? 'Tesla: On' : 'Tesla: Off';
    this.pigRescueBtn.classList.toggle('active', experimentalPigRescue);
    this.pigRescueBtn.textContent = experimentalPigRescue ? 'Pig Rescue: On' : 'Pig Rescue: Off';
  }
}
