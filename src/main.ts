import * as THREE from 'three';
import './style.css';
import { PALETTE } from './palette';
import { createPondEnvironment, type PondObstacle } from './pond';
import { AmbientMinnow, FISH_STAGES, PlayerFish, type SwimInput } from './fish';
import { FishermanBoat } from './boat';
import { TrophyCatchScene } from './trophyScene';
import { PondEffects } from './effects';
import { PelletManager } from './pellets';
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

const playerFish = new PlayerFish();
scene.add(playerFish.group);

const boat = new FishermanBoat(pond.waterLevel);
scene.add(boat.group);

const effects = new PondEffects(pond.waterLevel);
scene.add(effects.group);

const pellets = new PelletManager(pond.waterLevel, pond.swimRadius, pond.obstacles);
scene.add(pellets.group);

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
    <button class="sound-btn" id="sound-btn" type="button">Sound: On</button>
  </div>
  <div class="hud-bottom">
    <div class="controls-pill">
      <span><span class="kbd">WASD</span> / <span class="kbd">Arrows</span> Swim</span>
      <span><span class="kbd">Click</span> / <span class="kbd">F</span> Attack</span>
      <span><span class="kbd">Space</span> Dash</span>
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

const scoreEl = document.getElementById('score-val')!;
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

function showRespawnPrompt(): void {
  deadPelletsEl.textContent = String(score);
  deadSunkEl.textContent = String(boatsSunk);
  deadStageEl.textContent = FISH_STAGES[currentStageIndex].name;
  respawnOverlay.classList.add('visible');
  trophyScene.show(FISH_STAGES[currentStageIndex].scale);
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
  stageEl.textContent = FISH_STAGES[0].name;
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
  if (dist < 6 && e.target === renderer.domElement) {
    attackQueued = true;
  }
});

function readInput(): SwimInput {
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
let score = 0;
let boatsSunk = 0;
let currentStageIndex = 0;
let combatMemoryTimer = 0;
let combatIntensity = 0;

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
        stageEl.textContent = stage.name;
        playerFish.setTargetScale(stage.scale);
        showToast(`Grew into ${stage.name}!`);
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

  boat.update(
    dt,
    elapsed,
    pond.swimRadius,
    pond.obstacles,
    playerFish.group.position,
    playerFish.isAlive,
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

  // Include active patrolling boat in dynamic obstacle list so fish doesn't clip inside hull
  const dynamicObstacles: PondObstacle[] = boat.isTargetable
    ? [
        ...pond.obstacles,
        {
          x: boat.group.position.x,
          z: boat.group.position.z,
          radius: boat.collisionRadius,
        },
      ]
    : pond.obstacles;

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
        PALETTE.attackArc,
        6
      );
      audio.playAttack();
    }
  );

  // Check basic attack impact against the fisherman's boat
  if (playerFish.isAlive && playerFish.isAttacking && boat.isTargetable) {
    const result = boat.tryDamage(
      playerFish.group.position,
      playerFish.heading,
      playerFish.attackReach
    );
    if (result.hit) {
      combatMemoryTimer = 7.5;
      effects.spawnRipple(result.impactX, result.impactZ, true);
      effects.spawnSplinters(result.impactX, result.impactZ, result.sunk ? 18 : 9);
      effects.spawnSplash(result.impactX, result.impactZ, PALETTE.foam, result.sunk ? 14 : 7);

      if (result.sunk) {
        boatsSunk++;
        sunkEl.textContent = String(boatsSunk);
        combatMemoryTimer = 0;
        const leveledUp = addScore(3);
        audio.playBoatSink();
        if (!leveledUp) {
          showToast('Boat Sunk! +3 Pellets');
        }
      } else {
        audio.playBoatHit();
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

  refreshBoatHud(inCombat);

  for (const m of minnows) {
    m.update(dt, elapsed, playerFish.group.position);
  }

  if (playerFish.isAlive) {
    const pickupRadius = 0.85 + FISH_STAGES[currentStageIndex].scale * 0.35;
    pellets.update(elapsed, playerFish.group.position, pickupRadius, onPelletCollected);
  }

  effects.update(dt);
  cameraController.update(dt, playerFish.group.position, playerFish.heading, playerFish.speed);

  dashFillEl.style.width = `${Math.round(playerFish.dashReadyRatio * 100)}%`;

  renderer.render(scene, camera);
}

animate();
