export interface HudCallbacks {
  onToggleSound: () => boolean;
  onOpenShop: () => void;
}

/**
 * Owns the persistent gameplay HUD overlay: player health pips, pellets, worms,
 * boats sunk, stage, dash bar, sound toggle, contextual enemy combat bar,
 * dock shop prompt, and toast notifications.
 */
export class GameHud {
  public readonly topRightContainer: HTMLDivElement;

  private readonly scoreEl: HTMLElement;
  private readonly wormEl: HTMLElement;
  private readonly sunkEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private readonly dashFillEl: HTMLElement;
  private readonly soundBtn: HTMLButtonElement;
  private readonly playerHpPips: HTMLDivElement[];

  private readonly boatHud: HTMLDivElement;
  private readonly boatTitleEl: HTMLElement;
  private readonly boatHpPipsWrap: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly shopPromptBtn: HTMLButtonElement;
  private toastTimeout: number | undefined;

  constructor(mountRoot: HTMLElement, initialStageName: string, callbacks: HudCallbacks) {
    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.innerHTML = `
      <div class="hud-top">
        <div class="stat-card">
          <div class="player-hp-wrap">
            <span class="stat-label">Health</span>
            <div class="player-hp-pips" id="player-hp-pips">
              <div class="player-hp-pip filled"></div>
              <div class="player-hp-pip filled"></div>
              <div class="player-hp-pip filled"></div>
              <div class="player-hp-pip filled"></div>
              <div class="player-hp-pip filled"></div>
            </div>
          </div>
          <div class="divider"></div>
          <div class="stat-block">
            <span class="stat-label">Pellets</span>
            <span class="stat-value" id="score-val">0</span>
          </div>
          <div class="divider"></div>
          <div class="stat-block">
            <span class="stat-label">Worms</span>
            <span class="worm-value"><span class="worm-dot"></span><span id="worm-val">0</span></span>
          </div>
          <div class="divider"></div>
          <div class="stat-block">
            <span class="stat-label">Boats Sunk</span>
            <span class="stat-value" id="sunk-val">0</span>
          </div>
          <div class="divider"></div>
          <div class="stat-block">
            <span class="stat-label">Stage</span>
            <span class="stage-value" id="stage-val">${initialStageName}</span>
          </div>
          <div class="divider"></div>
          <div class="dash-wrap">
            <span class="stat-label">Dash</span>
            <div class="dash-track"><div class="dash-fill" id="dash-fill"></div></div>
          </div>
        </div>
        <div class="hud-top-right" id="hud-top-right">
          <button class="sound-btn" id="sound-btn" type="button">Sound: On</button>
        </div>
      </div>
      <div class="hud-bottom">
        <div class="controls-pill">
          <span><span class="kbd">WASD</span> / <span class="kbd">Arrows</span> Swim</span>
          <span><span class="kbd">Click</span> / <span class="kbd">F</span> Attack</span>
          <span><span class="kbd">Space</span> Dash</span>
          <span><span class="kbd">E</span> Shop</span>
          <span><span class="kbd">Drag</span> Orbit</span>
        </div>
      </div>
    `;
    mountRoot.appendChild(hud);

    this.boatHud = document.createElement('div');
    this.boatHud.className = 'boat-hud';
    this.boatHud.innerHTML = `
      <div class="boat-hud-header">
        <span class="boat-title" id="boat-title">Fisherman's Boat</span>
        <span class="combat-tag">In Combat</span>
      </div>
      <div class="hp-pips" id="boat-hp-pips"></div>
    `;
    mountRoot.appendChild(this.boatHud);

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'toast';
    mountRoot.appendChild(this.toastEl);

    this.shopPromptBtn = document.createElement('button');
    this.shopPromptBtn.type = 'button';
    this.shopPromptBtn.className = 'shop-prompt';
    this.shopPromptBtn.id = 'shop-prompt';
    this.shopPromptBtn.innerHTML = `<span class="kbd">E</span> Open Chef Tako's Sushi Stall`;
    mountRoot.appendChild(this.shopPromptBtn);

    this.topRightContainer = hud.querySelector('#hud-top-right') as HTMLDivElement;
    this.scoreEl = hud.querySelector('#score-val')!;
    this.wormEl = hud.querySelector('#worm-val')!;
    this.sunkEl = hud.querySelector('#sunk-val')!;
    this.stageEl = hud.querySelector('#stage-val')!;
    this.dashFillEl = hud.querySelector('#dash-fill')!;
    this.soundBtn = hud.querySelector('#sound-btn') as HTMLButtonElement;
    this.playerHpPips = Array.from(hud.querySelectorAll<HTMLDivElement>('#player-hp-pips .player-hp-pip'));
    this.boatTitleEl = this.boatHud.querySelector('#boat-title')!;
    this.boatHpPipsWrap = this.boatHud.querySelector('#boat-hp-pips') as HTMLDivElement;

    this.soundBtn.addEventListener('click', () => {
      const muted = callbacks.onToggleSound();
      this.soundBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
    });

    this.shopPromptBtn.addEventListener('click', () => {
      callbacks.onOpenShop();
    });
  }

  public setScore(score: number): void {
    this.scoreEl.textContent = String(score);
  }

  public setWorms(worms: number): void {
    this.wormEl.textContent = String(worms);
  }

  public setBoatsSunk(sunk: number): void {
    this.sunkEl.textContent = String(sunk);
  }

  public setStage(stageName: string): void {
    this.stageEl.textContent = stageName;
  }

  public setDashRatio(ratio: number): void {
    this.dashFillEl.style.width = `${Math.round(ratio * 100)}%`;
  }

  public setPlayerHp(hp: number): void {
    const isDanger = hp <= 1;
    const isWarn = hp === 2;
    for (let i = 0; i < this.playerHpPips.length; i++) {
      const pip = this.playerHpPips[i];
      const filled = i < hp;
      pip.classList.toggle('filled', filled);
      pip.classList.toggle('danger', filled && isDanger);
      pip.classList.toggle('warn', filled && isWarn);
    }
  }

  public setEnemyHud(visible: boolean, title = "Fisherman's Boat", hp = 0, maxHp = 3): void {
    this.boatHud.classList.toggle('visible', visible);
    if (!visible) return;
    this.boatTitleEl.textContent = title;
    if (this.boatHpPipsWrap.childElementCount !== maxHp) {
      this.boatHpPipsWrap.innerHTML = '';
      for (let i = 0; i < maxHp; i++) {
        const pip = document.createElement('div');
        pip.className = 'hp-pip';
        this.boatHpPipsWrap.appendChild(pip);
      }
    }
    const pips = this.boatHpPipsWrap.children;
    for (let i = 0; i < pips.length; i++) {
      pips[i].classList.toggle('filled', i < hp);
    }
  }

  public setShopPromptVisible(visible: boolean): void {
    this.shopPromptBtn.classList.toggle('visible', visible);
  }

  public showToast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('visible');
    window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
    }, 2200);
  }
}
