import * as THREE from 'three';
import './style.css';
import { PALETTE } from './palette';
import { createPondEnvironment, type PondObstacle } from './pond';
import {
  AmbientMinnow,
  FISH_STAGES,
  PlayerFish,
  getFishStageName,
  type SwimInput,
} from './fish';
import { FishermanBoat } from './boat';
import { TrophyCatchScene } from './trophyScene';
import { ShopPortraitScene } from './shopPortraitScene';
import { PondEffects } from './effects';
import { PelletManager } from './pellets';
import { GummyWormManager } from './worms';
import { SushiShop } from './shop';
import { PondAudio } from './audio';
import { PondCameraController } from './camera';

const app = document.querySelector<HTMLDivElement>('#app')!;

// =============================================================================
// 1. Scene, Sky Gradient Backdrop & Renderer
// =============================================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.skyTop);
scene.fog = new THREE.FogExp2(PALETTE.fog, 0.0115);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
app.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(
  48,
  window.innerWidth / window.innerHeight,
  0.1,
  160
);
const cameraController = new PondCameraController(camera, renderer.domElement);

// =============================================================================
// 2. Cheerful Midday Diorama Lighting (Warm Sun + Cool Sky & Olive Bounce)
// =============================================================================
const hemiLight = new THREE.HemisphereLight(0x88dcff, 0x9aa852, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff6dc, 1.95);
sunLight.position.set(16, 26, 12);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 4;
sunLight.shadow.camera.far = 65;
const shadowBound = 20;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Subtle cool rim fill from opposite side so shaded facets stay crisp and vibrant
const fillLight = new THREE.DirectionalLight(0x52c4ff, 0.45);
fillLight.position.set(-14, 10, -14);
scene.add(fillLight);

// =============================================================================
// 3. World Entities
// =============================================================================
const pond = createPondEnvironment();
scene.add(pond.group);

const shop = new SushiShop(pond.waterLevel);
scene.add(shop.group);

const staticObstacles: PondObstacle[] = [...pond.obstacles, shop.obstacle];

const playerFish = new PlayerFish();
scene.add(playerFish.group);

const boat = new FishermanBoat(pond.waterLevel);
scene.add(boat.group);

const effects = new PondEffects(pond.waterLevel);
scene.add(effects.group);

const pellets = new PelletManager(pond.waterLevel, pond.swimRadius, staticObstacles);
scene.add(pellets.group);

const gummyWorms = new GummyWormManager(pond.waterLevel, pond.swimRadius, staticObstacles);
scene.add(gummyWorms.group);

// Ambient companion minnows darting around the pond
const minnows: AmbientMinnow[] = [
  new AmbientMinnow(0.4, 3.6, 0.36),
  new AmbientMinnow(2.2, 5.4, -0.28),
  new AmbientMinnow(4.1, 6.8, 0.24),
  new AmbientMinnow(5.3, 4.3, -0.32),
];
for (const m of minnows) {
  scene.add(m.group);
}

const audio = new PondAudio();

// =============================================================================
// 4. HUD Overlay
// =============================================================================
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
        <span class="stage-value" id="stage-val">${FISH_STAGES[0].name}</span>
      </div>
      <div class="divider"></div>
      <div class="dash-wrap">
        <span class="stat-label">Dash</span>
        <div class="dash-track"><div class="dash-fill" id="dash-fill"></div></div>
      </div>
    </div>
    <div class="hud-top-right">
      <button class="sound-btn" id="sound-btn" type="button">Sound: On</button>
      <div class="debug-wrap" id="debug-wrap">
        <button class="debug-toggle-btn" id="debug-toggle-btn" type="button">Debug ▾</button>
        <div class="debug-panel" id="debug-panel">
          <div class="debug-section">
            <span class="debug-label">Fish Form</span>
            <div class="debug-row">
              <button class="debug-btn active" id="dbg-fish-koi" type="button">Koi</button>
              <button class="debug-btn" id="dbg-fish-catfish" type="button">Catfish</button>
            </div>
          </div>
          <div class="debug-section">
            <span class="debug-label">Iron Jaws</span>
            <div class="debug-row">
              <button class="debug-btn" id="dbg-jaws-toggle" type="button">Off (1 DMG)</button>
            </div>
          </div>
          <div class="debug-section">
            <span class="debug-label">Add Pellets</span>
            <div class="debug-row">
              <button class="debug-btn pellet-accent" id="dbg-pellet-1" type="button">+1</button>
              <button class="debug-btn pellet-accent" id="dbg-pellet-5" type="button">+5</button>
              <button class="debug-btn pellet-accent" id="dbg-pellet-15" type="button">+15</button>
            </div>
          </div>
          <div class="debug-section">
            <span class="debug-label">Add Gummy Worms</span>
            <div class="debug-row">
              <button class="debug-btn worm-accent" id="dbg-worm-1" type="button">+1</button>
              <button class="debug-btn worm-accent" id="dbg-worm-3" type="button">+3</button>
              <button class="debug-btn worm-accent" id="dbg-worm-10" type="button">+10</button>
            </div>
          </div>
        </div>
      </div>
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
app.appendChild(hud);

const boatHud = document.createElement('div');
boatHud.className = 'boat-hud';
boatHud.innerHTML = `
  <div class="boat-hud-header">
    <span class="boat-title">Fisherman's Boat</span>
    <span class="combat-tag" id="combat-tag">In Combat</span>
  </div>
  <div class="hp-pips" id="boat-hp-pips">
    <div class="hp-pip filled"></div>
    <div class="hp-pip filled"></div>
    <div class="hp-pip filled"></div>
  </div>
`;
app.appendChild(boatHud);

const toast = document.createElement('div');
toast.className = 'toast';
app.appendChild(toast);

const shopPrompt = document.createElement('button');
shopPrompt.type = 'button';
shopPrompt.className = 'shop-prompt';
shopPrompt.id = 'shop-prompt';
shopPrompt.innerHTML = `<span class="kbd">E</span> Open Chef Tako's Sushi Stall`;
app.appendChild(shopPrompt);

const TUNA_MAKI_COST = 3;
const IRON_JAWS_COST = 6;

const shopOverlay = document.createElement('div');
shopOverlay.className = 'shop-overlay';
shopOverlay.id = 'shop-overlay';
shopOverlay.innerHTML = `
  <div class="shop-card">
    <div class="shop-header">
      <div class="shop-title-wrap">
        <div class="shop-title">Chef Tako's Sushi Stall</div>
        <div class="shop-sub">Fresh rolls & heavy hardware for pond predators</div>
      </div>
      <div class="shop-balance"><span class="worm-dot"></span><span id="shop-worm-val">0</span> Worms</div>
    </div>
    <div class="shop-portrait-stage" id="shop-portrait-stage"></div>
    <div class="shop-items">
      <div class="shop-item">
        <div class="shop-item-icon">
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
            <circle cx="17" cy="17" r="14" fill="#1d2b25"/>
            <circle cx="17" cy="17" r="11" fill="#f7f5ee"/>
            <circle cx="17" cy="17" r="5.5" fill="#f04456"/>
          </svg>
        </div>
        <div class="shop-item-info">
          <div class="shop-item-name">Tuna Maki <span class="shop-item-tag">Catfish Form</span></div>
          <div class="shop-item-desc">Ruby tuna roll that transforms you into a sleek whiskered river Catfish.</div>
        </div>
        <button class="shop-buy-btn" id="buy-maki-btn" type="button">Buy · ${TUNA_MAKI_COST}</button>
      </div>
      <div class="shop-item">
        <div class="shop-item-icon">
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
            <path d="M5 15C5 8.5 10.2 5.5 17 5.5C23.8 5.5 29 8.5 29 15H25L22.5 12L20 15.5L17 12L14 15.5L11.5 12L9 15H5Z" fill="#e2ecf5"/>
            <path d="M5 19C5 25.5 10.2 28.5 17 28.5C23.8 28.5 29 25.5 29 19H25L22.5 22L20 18.5L17 22L14 18.5L11.5 22L9 19H5Z" fill="#90a3b2"/>
            <path d="M5.5 13.5C6.8 8.8 11.2 6.2 17 6.2C22.8 6.2 27.2 8.8 28.5 13.5" stroke="#465463" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M5.5 20.5C6.8 25.2 11.2 27.8 17 27.8C22.8 27.8 27.2 25.2 28.5 20.5" stroke="#465463" stroke-width="2.4" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="shop-item-info">
          <div class="shop-item-name">Iron Jaws <span class="shop-item-tag">2× Damage</span></div>
          <div class="shop-item-desc">Bolted steel chompers that double your bite damage and extend attack reach.</div>
        </div>
        <button class="shop-buy-btn" id="buy-jaws-btn" type="button">Buy · ${IRON_JAWS_COST}</button>
      </div>
    </div>
    <div class="shop-footer">
      <span class="shop-tip">Sink fisherman boats to collect Gummy Worms</span>
      <button class="shop-close-btn" id="shop-close-btn" type="button">Keep Swimming</button>
    </div>
  </div>
`;
app.appendChild(shopOverlay);

const respawnOverlay = document.createElement('div');
respawnOverlay.className = 'respawn-overlay';
respawnOverlay.id = 'respawn-overlay';
respawnOverlay.innerHTML = `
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
        <span class="stage-value" id="dead-stage">${FISH_STAGES[0].name}</span>
      </div>
    </div>
    <button class="respawn-btn" id="respawn-btn" type="button">Respawn</button>
    <div class="respawn-hint">Press Enter, Space, or click Respawn to swim again</div>
  </div>
`;
app.appendChild(respawnOverlay);

const trophyScene = new TrophyCatchScene(document.getElementById('trophy-stage')!);
const shopPortraitScene = new ShopPortraitScene(document.getElementById('shop-portrait-stage')!);

// Toggle to false later when hiding the debug drawer for release
const SHOW_DEBUG_MENU = true;
const debugWrap = document.getElementById('debug-wrap')!;
const debugToggleBtn = document.getElementById('debug-toggle-btn') as HTMLButtonElement;
const debugPanel = document.getElementById('debug-panel')!;
const dbgFishKoiBtn = document.getElementById('dbg-fish-koi') as HTMLButtonElement;
const dbgFishCatfishBtn = document.getElementById('dbg-fish-catfish') as HTMLButtonElement;
const dbgJawsToggleBtn = document.getElementById('dbg-jaws-toggle') as HTMLButtonElement;
const dbgPellet1Btn = document.getElementById('dbg-pellet-1') as HTMLButtonElement;
const dbgPellet5Btn = document.getElementById('dbg-pellet-5') as HTMLButtonElement;
const dbgPellet15Btn = document.getElementById('dbg-pellet-15') as HTMLButtonElement;
const dbgWorm1Btn = document.getElementById('dbg-worm-1') as HTMLButtonElement;
const dbgWorm3Btn = document.getElementById('dbg-worm-3') as HTMLButtonElement;
const dbgWorm10Btn = document.getElementById('dbg-worm-10') as HTMLButtonElement;

if (!SHOW_DEBUG_MENU) {
  debugWrap.style.display = 'none';
}

const scoreEl = document.getElementById('score-val')!;
const wormEl = document.getElementById('worm-val')!;
const shopWormEl = document.getElementById('shop-worm-val')!;
const buyMakiBtn = document.getElementById('buy-maki-btn') as HTMLButtonElement;
const buyJawsBtn = document.getElementById('buy-jaws-btn') as HTMLButtonElement;
const shopCloseBtn = document.getElementById('shop-close-btn') as HTMLButtonElement;
const sunkEl = document.getElementById('sunk-val')!;
const stageEl = document.getElementById('stage-val')!;
const dashFillEl = document.getElementById('dash-fill')!;
const soundBtn = document.getElementById('sound-btn')!;
const boatHpPips = Array.from(document.querySelectorAll<HTMLDivElement>('#boat-hp-pips .hp-pip'));
const playerHpPips = Array.from(
  document.querySelectorAll<HTMLDivElement>('#player-hp-pips .player-hp-pip')
);
const respawnBtn = document.getElementById('respawn-btn')!;
const deadPelletsEl = document.getElementById('dead-pellets')!;
const deadSunkEl = document.getElementById('dead-sunk')!;
const deadStageEl = document.getElementById('dead-stage')!;

let toastTimeout: number | undefined;
function showToast(text: string): void {
  toast.textContent = text;
  toast.classList.add('visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    toast.classList.remove('visible');
  }, 2200);
}

soundBtn.addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggleMute();
  soundBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
});

function refreshBoatHud(visible: boolean): void {
  boatHud.classList.toggle('visible', visible);
  for (let i = 0; i < boatHpPips.length; i++) {
    boatHpPips[i].classList.toggle('filled', i < boat.hp);
  }
}

function refreshPlayerHpHud(): void {
  const isDanger = playerFish.hp <= 1;
  const isWarn = playerFish.hp === 2;
  for (let i = 0; i < playerHpPips.length; i++) {
    const pip = playerHpPips[i];
    const filled = i < playerFish.hp;
    pip.classList.toggle('filled', filled);
    pip.classList.toggle('danger', filled && isDanger);
    pip.classList.toggle('warn', filled && isWarn);
  }
}

let score = 0;
let boatsSunk = 0;
let currentStageIndex = 0;
let combatMemoryTimer = 0;
let combatIntensity = 0;

let wormCount = 0;
let ownsTunaMaki = false;
let ownsIronJaws = false;
let shopOpen = false;
let nearShop = false;

function refreshStageText(): void {
  stageEl.textContent = getFishStageName(currentStageIndex, playerFish.appearance);
}

function refreshDebugUi(): void {
  const isCatfish = playerFish.appearance === 'catfish';
  dbgFishKoiBtn.classList.toggle('active', !isCatfish);
  dbgFishCatfishBtn.classList.toggle('active', isCatfish);
  dbgJawsToggleBtn.classList.toggle('active', playerFish.hasIronJaws);
  dbgJawsToggleBtn.textContent = playerFish.hasIronJaws ? 'On (2 DMG)' : 'Off (1 DMG)';
  refreshStageText();
}

function refreshShopUi(): void {
  wormEl.textContent = String(wormCount);
  shopWormEl.textContent = String(wormCount);

  if (ownsTunaMaki) {
    const isCatfish = playerFish.appearance === 'catfish';
    buyMakiBtn.disabled = false;
    buyMakiBtn.className = isCatfish ? 'shop-buy-btn equipped' : 'shop-buy-btn owned';
    buyMakiBtn.textContent = isCatfish ? 'Catfish On' : 'Equip Catfish';
  } else {
    buyMakiBtn.disabled = wormCount < TUNA_MAKI_COST;
    buyMakiBtn.className = 'shop-buy-btn';
    buyMakiBtn.textContent = `Buy · ${TUNA_MAKI_COST}`;
  }

  if (ownsIronJaws) {
    buyJawsBtn.disabled = true;
    buyJawsBtn.className = 'shop-buy-btn equipped';
    buyJawsBtn.textContent = 'Equipped';
  } else {
    buyJawsBtn.disabled = wormCount < IRON_JAWS_COST;
    buyJawsBtn.className = 'shop-buy-btn';
    buyJawsBtn.textContent = `Buy · ${IRON_JAWS_COST}`;
  }

  refreshDebugUi();
}

let debugExpanded = false;
debugToggleBtn.addEventListener('click', () => {
  debugExpanded = !debugExpanded;
  debugPanel.classList.toggle('open', debugExpanded);
  debugToggleBtn.textContent = debugExpanded ? 'Debug ▴' : 'Debug ▾';
});

dbgFishKoiBtn.addEventListener('click', () => {
  audio.unlock();
  playerFish.setAppearance('koi');
  refreshShopUi();
});

dbgFishCatfishBtn.addEventListener('click', () => {
  audio.unlock();
  playerFish.setAppearance('catfish');
  refreshShopUi();
});

dbgJawsToggleBtn.addEventListener('click', () => {
  audio.unlock();
  const next = !playerFish.hasIronJaws;
  playerFish.setIronJaws(next);
  ownsIronJaws = next;
  refreshShopUi();
});

const debugAddPellets = (amount: number): void => {
  audio.unlock();
  const leveledUp = addScore(amount);
  audio.playCollect(leveledUp);
};
dbgPellet1Btn.addEventListener('click', () => debugAddPellets(1));
dbgPellet5Btn.addEventListener('click', () => debugAddPellets(5));
dbgPellet15Btn.addEventListener('click', () => debugAddPellets(15));

const debugAddWorms = (amount: number): void => {
  audio.unlock();
  wormCount += amount;
  refreshShopUi();
  audio.playWormCollect();
};
dbgWorm1Btn.addEventListener('click', () => debugAddWorms(1));
dbgWorm3Btn.addEventListener('click', () => debugAddWorms(3));
dbgWorm10Btn.addEventListener('click', () => debugAddWorms(10));

function setShopOpen(open: boolean): void {
  if (open && (!playerFish.isAlive || !nearShop)) return;
  shopOpen = open;
  shopOverlay.classList.toggle('visible', shopOpen);
  if (shopOpen) {
    keys.clear();
    dashQueued = false;
    attackQueued = false;
    refreshShopUi();
    shopPortraitScene.show();
  } else {
    shopPortraitScene.hide();
  }
}

shopPrompt.addEventListener('click', () => {
  audio.unlock();
  setShopOpen(true);
});

shopCloseBtn.addEventListener('click', () => setShopOpen(false));
shopOverlay.addEventListener('click', (e) => {
  if (e.target === shopOverlay) setShopOpen(false);
});

buyMakiBtn.addEventListener('click', () => {
  audio.unlock();
  if (!ownsTunaMaki) {
    if (wormCount < TUNA_MAKI_COST) return;
    wormCount -= TUNA_MAKI_COST;
    ownsTunaMaki = true;
    playerFish.setAppearance('catfish');
    audio.playShopPurchase();
    shopPortraitScene.triggerCelebration();
    effects.spawnRipple(playerFish.group.position.x, playerFish.group.position.z, true);
    effects.spawnSplash(playerFish.group.position.x, playerFish.group.position.z, PALETTE.catfishWhisker, 12);
    showToast('Ate Tuna Maki! Transformed into Catfish!');
  } else {
    const next = playerFish.appearance === 'catfish' ? 'koi' : 'catfish';
    playerFish.setAppearance(next);
    audio.playCollect(false);
    showToast(next === 'catfish' ? 'Switched to Catfish!' : 'Switched to Koi!');
  }
  refreshShopUi();
});

buyJawsBtn.addEventListener('click', () => {
  audio.unlock();
  if (ownsIronJaws || wormCount < IRON_JAWS_COST) return;
  wormCount -= IRON_JAWS_COST;
  ownsIronJaws = true;
  playerFish.setIronJaws(true);
  audio.playShopPurchase();
  shopPortraitScene.triggerCelebration();
  effects.spawnRipple(playerFish.group.position.x, playerFish.group.position.z, true);
  effects.spawnSplash(playerFish.group.position.x, playerFish.group.position.z, PALETTE.ironLight, 14);
  showToast('Equipped Iron Jaws! (2× Bite Damage)');
  refreshShopUi();
});

refreshShopUi();

function showRespawnPrompt(): void {
  setShopOpen(false);
  deadPelletsEl.textContent = String(score);
  deadSunkEl.textContent = String(boatsSunk);
  deadStageEl.textContent = getFishStageName(currentStageIndex, playerFish.appearance);
  respawnOverlay.classList.add('visible');
  trophyScene.show(
    FISH_STAGES[currentStageIndex].scale,
    playerFish.appearance,
    playerFish.hasIronJaws
  );
}

function respawnPlayer(): void {
  if (playerFish.isAlive) return;
  audio.unlock();
  trophyScene.hide();
  respawnOverlay.classList.remove('visible');
  score = 0;
  boatsSunk = 0;
  currentStageIndex = 0;
  combatMemoryTimer = 0;
  scoreEl.textContent = '0';
  sunkEl.textContent = '0';
  refreshStageText();
  playerFish.respawn();
  boat.resetForNewRun();
  refreshPlayerHpHud();
  effects.spawnRipple(playerFish.group.position.x, playerFish.group.position.z, true);
  effects.spawnSplash(playerFish.group.position.x, playerFish.group.position.z, PALETTE.foam, 10);
  showToast('Back in the pond!');
}

respawnBtn.addEventListener('click', respawnPlayer);

// =============================================================================
// 5. Input Handling
// =============================================================================
const keys = new Set<string>();
let dashQueued = false;
let attackQueued = false;

window.addEventListener('keydown', (e) => {
  audio.unlock();
  const code = e.code;
  if (
    code === 'Space' ||
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight'
  ) {
    e.preventDefault();
  }
  if (!playerFish.isAlive) {
    if ((code === 'Enter' || code === 'Space' || code === 'KeyR') && !e.repeat) {
      respawnPlayer();
    }
    return;
  }
  if (shopOpen) {
    if ((code === 'Escape' || code === 'KeyE' || code === 'KeyB') && !e.repeat) {
      setShopOpen(false);
    }
    return;
  }
  if ((code === 'KeyE' || code === 'KeyB') && nearShop && !e.repeat) {
    setShopOpen(true);
    return;
  }
  if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') && !e.repeat) {
    dashQueued = true;
  }
  if ((code === 'KeyF' || code === 'KeyE' || code === 'KeyJ') && !e.repeat) {
    attackQueued = true;
  }
  keys.add(code);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Quick click on canvas triggers basic attack (without interfering with mouse-drag orbit)
let pointerDownPos: { x: number; y: number } | null = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (e.button === 0) {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  }
});

window.addEventListener('pointerup', (e) => {
  if (!pointerDownPos || e.button !== 0) return;
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  pointerDownPos = null;
  if (!shopOpen && dist < 6 && e.target === renderer.domElement) {
    attackQueued = true;
  }
});

function readInput(): SwimInput {
  if (shopOpen) {
    dashQueued = false;
    attackQueued = false;
    return { forward: 0, turn: 0, dashPressed: false, attackPressed: false };
  }
  const forward =
    (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const turn =
    (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);

  const dashPressed = dashQueued;
  const attackPressed = attackQueued;
  dashQueued = false;
  attackQueued = false;
  return { forward, turn, dashPressed, attackPressed };
}

// =============================================================================
// 6. Progression, Combat State & Main Loop
// =============================================================================
function addScore(points: number): boolean {
  score += points;
  scoreEl.textContent = String(score);

  let leveledUp = false;
  for (let i = FISH_STAGES.length - 1; i >= 0; i--) {
    if (score >= FISH_STAGES[i].minScore) {
      if (i > currentStageIndex) {
        currentStageIndex = i;
        leveledUp = true;
        const stage = FISH_STAGES[i];
        const stageName = getFishStageName(i, playerFish.appearance);
        stageEl.textContent = stageName;
        playerFish.setTargetScale(stage.scale);
        showToast(`Grew into ${stageName}!`);
      }
      break;
    }
  }
  return leveledUp;
}

function onPelletCollected(x: number, z: number): void {
  effects.spawnRipple(x, z, true);
  effects.spawnSplash(x, z, PALETTE.pelletCore, 10);
  if (playerFish.hp < playerFish.maxHp) {
    playerFish.heal(1);
    refreshPlayerHpHud();
  }
  const leveledUp = addScore(1);
  audio.playCollect(leveledUp);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
const boatPosTmp = new THREE.Vector3();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  const input = readInput();

  pond.update(elapsed, dt);

  nearShop = shop.update(dt, elapsed, playerFish.group.position, playerFish.isAlive);
  if (!nearShop && shopOpen) {
    setShopOpen(false);
  }
  shopPrompt.classList.toggle('visible', nearShop && !shopOpen && playerFish.isAlive);

  boat.update(
    dt,
    elapsed,
    pond.swimRadius,
    staticObstacles,
    playerFish.group.position,
    playerFish.isAlive && !shopOpen,
    (rx, rz, strong) => effects.spawnRipple(rx, rz, strong),
    () => {
      combatMemoryTimer = Math.max(combatMemoryTimer, 4.5);
      audio.playFishermanCast();
    },
    (strike) => {
      effects.spawnSplash(strike.x, strike.z, PALETTE.dangerTelegraph, 9);
      effects.spawnSplash(strike.x, strike.z, PALETTE.foam, 6);
      audio.playFishermanSplash();

      const distToStrike = Math.hypot(
        playerFish.group.position.x - strike.x,
        playerFish.group.position.z - strike.z
      );
      if (playerFish.isAlive && distToStrike <= strike.radius + 0.35) {
        const res = playerFish.takeDamage(1, strike.x, strike.z);
        if (res.damaged) {
          combatMemoryTimer = 7.5;
          refreshPlayerHpHud();
          effects.spawnRipple(playerFish.group.position.x, playerFish.group.position.z, true);
          effects.spawnSplash(
            playerFish.group.position.x,
            playerFish.group.position.z,
            PALETTE.dangerTelegraph,
            10
          );
          if (res.died) {
            audio.playPlayerDeath();
            showRespawnPrompt();
          } else {
            audio.playPlayerHit();
          }
        }
      }
    }
  );

  // Include active patrolling boat & sushi stall in obstacle list so fish doesn't clip
  const dynamicObstacles: PondObstacle[] = boat.isTargetable
    ? [
        ...staticObstacles,
        {
          x: boat.group.position.x,
          z: boat.group.position.z,
          radius: boat.collisionRadius,
        },
      ]
    : staticObstacles;

  playerFish.update(
    dt,
    elapsed,
    input,
    pond.swimRadius,
    dynamicObstacles,
    (rx, rz, strong) => effects.spawnRipple(rx, rz, strong),
    () => {
      effects.spawnSplash(playerFish.group.position.x, playerFish.group.position.z, PALETTE.foam, 7);
      audio.playDash();
    },
    () => {
      effects.spawnSplash(
        playerFish.group.position.x,
        playerFish.group.position.z,
        playerFish.hasIronJaws ? PALETTE.ironLight : PALETTE.attackArc,
        playerFish.hasIronJaws ? 9 : 6
      );
      audio.playAttack(playerFish.hasIronJaws);
    }
  );

  // Check basic attack impact against the fisherman's boat
  if (playerFish.isAlive && playerFish.isAttacking && boat.isTargetable) {
    const result = boat.tryDamage(
      playerFish.group.position,
      playerFish.heading,
      playerFish.attackReach,
      playerFish.attackDamage
    );
    if (result.hit) {
      combatMemoryTimer = 7.5;
      effects.spawnRipple(result.impactX, result.impactZ, true);
      effects.spawnSplinters(
        result.impactX,
        result.impactZ,
        result.sunk ? 18 : playerFish.hasIronJaws ? 14 : 9
      );
      effects.spawnSplash(
        result.impactX,
        result.impactZ,
        playerFish.hasIronJaws ? PALETTE.ironLight : PALETTE.foam,
        result.sunk ? 14 : 8
      );

      if (result.sunk) {
        boatsSunk++;
        sunkEl.textContent = String(boatsSunk);
        combatMemoryTimer = 0;
        const leveledUp = addScore(3);
        gummyWorms.spawnBurst(boat.group.position.x, boat.group.position.z, 3);
        audio.playBoatSink();
        if (!leveledUp) {
          showToast('Boat Sunk! Grab the Gummy Worms!');
        }
      } else {
        audio.playBoatHit(playerFish.hasIronJaws);
      }
    }
  }

  // Smooth combat state drives HUD & adaptive suspense music
  if (combatMemoryTimer > 0) {
    combatMemoryTimer = Math.max(0, combatMemoryTimer - dt);
  }
  boat.getWorldPosition(boatPosTmp);
  const distToBoat = Math.hypot(
    playerFish.group.position.x - boatPosTmp.x,
    playerFish.group.position.z - boatPosTmp.z
  );
  const inProximity = playerFish.isAlive && boat.isTargetable && distToBoat < 5.8;
  const inCombat =
    playerFish.isAlive &&
    boat.isTargetable &&
    (inProximity || combatMemoryTimer > 0 || boat.hp < boat.maxHp);

  const targetIntensity = inCombat ? 1 : 0;
  const fadeRate = targetIntensity > combatIntensity ? 2.4 : 0.9;
  combatIntensity = THREE.MathUtils.lerp(combatIntensity, targetIntensity, Math.min(1, dt * fadeRate));
  audio.setCombatIntensity(combatIntensity);
  audio.updateMusic(dt);

  refreshBoatHud(inCombat && !nearShop);

  for (const m of minnows) {
    m.update(dt, elapsed, playerFish.group.position);
  }

  const pickupRadius = 0.85 + FISH_STAGES[currentStageIndex].scale * 0.35;
  if (playerFish.isAlive) {
    pellets.update(elapsed, playerFish.group.position, pickupRadius, onPelletCollected);
  }
  gummyWorms.update(
    dt,
    elapsed,
    playerFish.group.position,
    playerFish.isAlive,
    pickupRadius,
    (wx, wz, color) => {
      wormCount++;
      refreshShopUi();
      effects.spawnRipple(wx, wz, true);
      effects.spawnSplash(wx, wz, color, 9);
      audio.playWormCollect();
    },
    (lx, lz) => effects.spawnRipple(lx, lz, false)
  );

  effects.update(dt);
  cameraController.update(dt, playerFish.group.position, playerFish.heading, playerFish.speed);

  dashFillEl.style.width = `${Math.round(playerFish.dashReadyRatio * 100)}%`;

  renderer.render(scene, camera);
}

animate();
