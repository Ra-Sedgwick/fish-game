import * as THREE from 'three';
import './style.css';
import { PALETTE } from './palette';
import { createPondEnvironment } from './pond';
import { AmbientMinnow, FISH_STAGES, PlayerFish, type SwimInput } from './fish';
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
      <div class="stat-block">
        <span class="stat-label">Pellets</span>
        <span class="stat-value" id="score-val">0</span>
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
      <span><span class="kbd">Space</span> Dash</span>
      <span><span class="kbd">Drag</span> Orbit</span>
      <span><span class="kbd">Scroll</span> Zoom</span>
    </div>
  </div>
`;
app.appendChild(hud);

const toast = document.createElement('div');
toast.className = 'toast';
app.appendChild(toast);

const scoreEl = document.getElementById('score-val')!;
const stageEl = document.getElementById('stage-val')!;
const dashFillEl = document.getElementById('dash-fill')!;
const soundBtn = document.getElementById('sound-btn')!;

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

// =============================================================================
// 5. Input Handling
// =============================================================================
const keys = new Set<string>();
let dashQueued = false;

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
  if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') && !e.repeat) {
    dashQueued = true;
  }
  keys.add(code);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('pointerdown', () => {
  audio.unlock();
});

function readInput(): SwimInput {
  const forward =
    (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const turn =
    (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);

  const dashPressed = dashQueued;
  dashQueued = false;
  return { forward, turn, dashPressed };
}

// =============================================================================
// 6. Progression & Main Loop
// =============================================================================
let score = 0;
let currentStageIndex = 0;

function onPelletCollected(x: number, z: number): void {
  score++;
  scoreEl.textContent = String(score);
  effects.spawnRipple(x, z, true);
  effects.spawnSplash(x, z, PALETTE.pelletCore, 10);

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
  audio.playCollect(leveledUp);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  const input = readInput();

  pond.update(elapsed, dt);

  playerFish.update(
    dt,
    elapsed,
    input,
    pond.swimRadius,
    pond.obstacles,
    (rx, rz, strong) => effects.spawnRipple(rx, rz, strong),
    () => {
      effects.spawnSplash(playerFish.group.position.x, playerFish.group.position.z, PALETTE.foam, 7);
      audio.playDash();
    }
  );

  for (const m of minnows) {
    m.update(dt, elapsed, playerFish.group.position);
  }

  const pickupRadius = 0.85 + FISH_STAGES[currentStageIndex].scale * 0.35;
  pellets.update(elapsed, playerFish.group.position, pickupRadius, onPelletCollected);

  effects.update(dt);
  cameraController.update(dt, playerFish.group.position, playerFish.heading, playerFish.speed);

  dashFillEl.style.width = `${Math.round(playerFish.dashReadyRatio * 100)}%`;

  renderer.render(scene, camera);
}

animate();
