// Cinder Coast — game boot, race state machine, input, and the frame loop.
import * as THREE from 'three';
import { CAR_CATALOG, LIVERIES, RIVAL_LIVERIES, WORLD, TRACK } from './config.js';
import { buildSky } from './sky.js';
import { Track } from './track.js';
import { Vehicle, collidePair } from './vehicle.js';
import { RivalDriver } from './ai.js';
import { DamageSystem } from './damage.js';
import { Effects } from './particles.js';
import { ChaseCamera } from './camera.js';
import { Hud } from './hud.js';
import { GameAudio } from './audio.js';
import { applyShot } from './shots.js';
import { formatTime, ordinal } from './util.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8aa7b8);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 2200);
const sky = buildSky(scene, renderer);
const track = new Track(scene, renderer);
const effects = new Effects(scene);
const damage = new DamageSystem(scene, effects, track);
const hud = new Hud(track);
const chase = new ChaseCamera(camera, track);
const audio = new GameAudio();

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
if (params.get('fast') === '1') {
  renderer.setPixelRatio(0.5);
  renderer.shadowMap.enabled = false;
  renderer.setSize(640, 360);
}

class Race {
  constructor(specIndex = 0) {
    this.track = track;
    this.laps = WORLD.laps;
    this.specIndex = specIndex;
    this.field = [];
    this.rivals = [];
    this.state = 'menu';
    this.raceTime = 0;
    this.countdown = 3.6;
    this.playerPlace = 6;
    this.finished = false;
    this.finishTimer = 0;
    this.resultShown = false;
    this.lastCount = 4;
    this.build();
  }

  build() {
    for (const v of this.field) scene.remove(v.car.root);
    const livery = LIVERIES[this.specIndex % LIVERIES.length];
    const player = new Vehicle({
      track, spec: CAR_CATALOG[this.specIndex], isPlayer: true,
      name: 'YOU', number: 7, colour: CAR_CATALOG[this.specIndex].colour,
      accent: CAR_CATALOG[this.specIndex].accent, damage,
    });
    damage.register(player);
    this.field = [player];
    this.rivals = [];
    for (let i = 0; i < WORLD.rivals; i++) {
      const spec = CAR_CATALOG[(this.specIndex + 1 + i) % CAR_CATALOG.length];
      const liv = RIVAL_LIVERIES[i % RIVAL_LIVERIES.length];
      const v = new Vehicle({
        track, spec, isPlayer: false, name: liv.name, number: i + 2,
        colour: liv.colour, accent: liv.accent, damage,
      });
      damage.register(v);
      this.field.push(v);
      this.rivals.push(new RivalDriver(v, track, { skill: 0.84 + (i % 5) * 0.028, seed: i + 3 }));
    }
    this.player = player;
    scene.add(...this.field.map((v) => v.car.root));
    this.reset();
  }

  reset() {
    damage.reset();
    effects.clear();
    this.raceTime = 0;
    this.countdown = 3.6;
    this.state = 'menu';
    this.finished = false;
    this.finishTimer = 0;
    this.resultShown = false;
    this.lastCount = 4;
    this.playerPlace = this.field.length;
    const gridOrder = [...this.field.filter((v) => !v.isPlayer), this.player];
    for (let i = 0; i < gridOrder.length; i++) {
      const v = gridOrder[i];
      v.lap = 0; v.started = false; v.finished = false; v.finishTime = 0;
      v.bestLap = null; v.lastLap = null; v.lapStart = 0; v.cp = 0; v.lapDistance = 0;
      v.damage = 0; v.wrecked = false; v.hitTimer = 0; v.shake = 0;
      v.wheelDetached = false;
      for (const w of v.car.wheels) w.attached = true;
      v.car.paint.color.setHex(v.colour);
      v.car.paint.roughness = 0.28;
      for (const name of Object.keys(v.panelHealth)) v.panelHealth[name] = 0;
      const s = track.startS - 9 - i * 8.4;
      const lateral = i % 2 === 0 ? -2.9 : 2.9;
      v.placeAt(s, lateral);
      v.car.root.position.set(v.pos.x, v.pos.y, v.pos.z);
    }
    this.playerPlace = this.field.length;
    this.updatePlaces();
  }

  start() {
    this.reset();
    this.state = 'countdown';
    this.countdown = 3.6;
    this.lastCount = 4;
    hud.setVisible(true);
    hud.setCar(this.player.spec.name);
    hud.showWrecked(false);
    hud.lastDamage = 0;
    hud.el.notice.classList.remove('show');
    audio.start();
    audio.beep(330, 0.12, 0.12);
    chase.snapTo(this.player);
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('results').classList.add('hidden');
    document.getElementById('pause').classList.add('hidden');
  }

  updatePlaces() {
    const score = (v) => (v.finished ? 1e8 - v.finishTime * 1000 : v.progress);
    const sorted = [...this.field].sort((a, b) => score(b) - score(a));
    sorted.forEach((v, i) => { v.place = i + 1; });
    this.playerPlace = this.player.place;
  }

  playerInput() {
    const up = keys.has('KeyW') || keys.has('ArrowUp') || mouseDown;
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    let steer = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) steer += 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) steer -= 1;
    if (steer === 0 && mouseActive && (mouseDown || performance.now() - lastMouseMove < 2200)) {
      steer = Math.max(-1, Math.min(1, ((0.5 - mouseX / window.innerWidth)) * 2.4));
    }
    return { throttle: up ? 1 : 0, brake: down ? 1 : 0, steer, handbrake: keys.has('Space') };
  }

  update(dt) {
    if (this.state === 'menu') {
      chase.intro(dt, this.player.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), track.length);
      for (const v of this.field) v.updateVisuals(0);
      return;
    }
    if (this.state === 'paused' || this.state === 'results') return;

    if (this.state === 'countdown') {
      this.countdown -= dt;
      const count = Math.ceil(this.countdown);
      if (count !== this.lastCount && count > 0) {
        this.lastCount = count;
        hud.showNotice(String(count), 0.9);
        audio.beep(440, 0.14, 0.2);
      }
      if (this.countdown <= 0) {
        this.state = 'race';
        this.raceTime = 0;
        hud.showNotice('GO', 1.1);
        audio.beep(880, 0.28, 0.24);
        for (const v of this.field) v.lapStart = 0;
      }
      chase.update(dt, this.player);
      for (const v of this.field) v.updateVisuals(0);
      return;
    }

    this.raceTime += dt;
    const pinput = this.playerInput();
    const before = this.field.map((v) => ({ started: v.started, lap: v.lap }));
    this.player.update(dt, pinput);
    this.rivals.forEach((ai, i) => {
      const v = this.field[i + 1];
      v.update(dt, ai.update(dt, this.raceTime, this.field));
    });

    for (let i = 0; i < this.field.length; i++) {
      for (let j = i + 1; j < this.field.length; j++) {
        if (collidePair(this.field[i], this.field[j], damage)) {
          if ((this.field[i].isPlayer || this.field[j].isPlayer) && this.player.shake > 0.2) {
            chase.shake = Math.max(chase.shake, this.player.shake);
          }
        }
      }
    }

    // lap timing and the finish
    this.field.forEach((v, i) => {
      const b = before[i];
      if (!b.started && v.started) {
        v.lapStart = this.raceTime;
      }
      if (v.started && v.lap > b.lap && v.lap > 1) {
        const lapTime = this.raceTime - v.lapStart;
        v.lastLap = lapTime;
        if (v.bestLap === null || lapTime < v.bestLap) v.bestLap = lapTime;
        v.lapStart = this.raceTime;
        if (v.isPlayer && !v.finished) {
          if (v.lap > this.laps) {
            v.finished = true;
            v.finishTime = this.raceTime;
            v.lap = this.laps;
            this.finished = true;
            this.finishTimer = 0;
            if (!this.resultShown) hud.showNotice('FINISH', 2.2);
          } else if (v.lap === this.laps) {
            hud.showNotice('FINAL LAP', 1.7);
          }
        } else if (v.lap > this.laps) {
          v.finished = true;
          v.finishTime = this.raceTime;
          v.lap = this.laps;
        }
      }
    });

    if (!this.finished && this.player.wrecked) {
      this.finishTimer += dt;
      if (this.finishTimer > 2.2 && !this.resultShown) {
        this.finished = true;
        this.finishTimer = 0;
        this.showResults();
      }
    }
    this.updatePlaces();
    if (this.finished) {
      this.finishTimer += dt;
      if (!this.resultShown && this.finishTimer > 1.5) this.showResults();
    }

    chase.update(dt, this.player);
    audio.update(dt, this.player);
  }

  showResults() {
    this.resultShown = true;
    this.state = 'results';
    const sorted = [...this.field].sort((a, b) => {
      const sa = a.finished ? 1e8 - a.finishTime : a.progress;
      const sb = b.finished ? 1e8 - b.finishTime : b.progress;
      return sb - sa;
    });
    const me = sorted.indexOf(this.player) + 1;
    document.getElementById('resTitle').textContent = this.player.wrecked ? 'WRECKED' : 'RACE COMPLETE';
    document.getElementById('resPos').textContent = `P${me}${ordinal(me)}`;
    document.getElementById('resTime').textContent = this.player.finished ? formatTime(this.player.finishTime) : 'DNF';
    document.getElementById('resBest').textContent = formatTime(this.player.bestLap);
    document.getElementById('resDamage').textContent = `${Math.round(this.player.damage)}%`;
    document.getElementById('resStandings').innerHTML = sorted.map((v, i) => (
      `<div class="${v === this.player ? 'me' : ''}"><span>${i + 1}. ${v.name}</span><span>${v.finished ? formatTime(v.finishTime) : '—'}</span></div>`
    )).join('');
    document.getElementById('results').classList.remove('hidden');
    hud.setVisible(false);
  }

  revive() {
    damage.reset();
    effects.clear();
    this.reset();
    this.start();
  }

  garage() {
    this.state = 'menu';
    document.getElementById('results').classList.add('hidden');
    document.getElementById('pause').classList.add('hidden');
    hud.setVisible(false);
    document.getElementById('menu').classList.remove('hidden');
    this.reset();
  }
}

// ---------------- input ----------------
const keys = new Set();
let mouseDown = false;
let mouseActive = false;
let mouseX = window.innerWidth / 2;
let lastMouseMove = 0;

let race;
let selected = 0;
let shotReadyFrames = 0;

function makeMenu() {
  const picker = document.getElementById('carPicker');
  picker.innerHTML = '';
  CAR_CATALOG.forEach((spec, i) => {
    const card = document.createElement('button');
    card.className = `car-card${i === selected ? ' sel' : ''}`;
    card.innerHTML = `<b>${spec.name}</b><i>${spec.klass}</i>
      <div class="stat"><em>POWER</em><span>${Math.round(spec.stats[0] * 100)}</span></div><div class="bar"><u style="width:${spec.stats[0] * 100}%"></u></div>
      <div class="stat"><em>GRIP</em><span>${Math.round(spec.stats[1] * 100)}</span></div><div class="bar"><u style="width:${spec.stats[1] * 100}%"></u></div>
      <div class="stat"><em>WEIGHT</em><span>${Math.round(spec.stats[2] * 100)}</span></div><div class="bar"><u style="width:${spec.stats[2] * 100}%"></u></div>`;
    card.addEventListener('click', () => {
      selected = i;
      document.querySelectorAll('.car-card').forEach((el, j) => el.classList.toggle('sel', j === i));
      rebuildRace();
    });
    picker.appendChild(card);
  });
}

function rebuildRace() {
  const old = race;
  if (old) for (const v of old.field) scene.remove(v.car.root);
  race = new Race(selected);
  chase.mode = 0;
  if (old && old.state !== 'menu') race.start();
}

function onResize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (hud.map) hud.update(0, race.player, race);
}

window.addEventListener('resize', onResize);

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Escape') {
    if (race.state === 'race' || race.state === 'countdown') {
      race.state = 'paused';
      document.getElementById('pause').classList.remove('hidden');
    } else if (race.state === 'paused') {
      race.state = race.countdown > 0 ? 'countdown' : 'race';
      document.getElementById('pause').classList.add('hidden');
    }
  }
  if (e.code === 'KeyC' && (race.state === 'race' || race.state === 'countdown')) chase.cycle();
  if (e.code === 'KeyM') audio.setMuted(!audio.muted);
  if (e.code === 'KeyR' && race.state !== 'menu') race.revive();
  if (e.code === 'KeyQ' && (race.state === 'paused' || race.state === 'results')) race.garage();
  if (e.code === 'Enter' && race.state === 'menu') startGame();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  if (e.button === 0) mouseDown = true;
  mouseActive = true;
  lastMouseMove = performance.now();
});
window.addEventListener('pointerup', () => { mouseDown = false; });
window.addEventListener('blur', () => { keys.clear(); mouseDown = false; mouseActive = false; });
window.addEventListener('pointermove', (e) => {
  mouseX = e.clientX;
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) {
    mouseActive = true;
    lastMouseMove = performance.now();
  }
});

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('againBtn').addEventListener('click', () => {
  document.getElementById('results').classList.add('hidden');
  race.revive();
});

function startGame() {
  audio.start();
  mouseActive = false;
  mouseDown = false;
  lastMouseMove = performance.now();
  race.start();
}

// ---------------- boot ----------------
race = new Race(0);
makeMenu();
chase.snapTo(race.player);

const loading = document.getElementById('loading');
document.getElementById('startBtn').disabled = false;

if (shotName) {
  // real screenshot state: same renderer, same HUD, posed cars, frozen clock
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  if (shotName === 'drift') selected = 1;
  if (shotName === 'pack') selected = 2;
  if (selected !== 0) {
    race = new Race(selected);
    makeMenu();
  }
  applyShot(shotName, { race, track, damage, effects, chase, hud, scene });
  document.body.classList.add('shot-mode');
}

let last = performance.now();
let frames = 0;
let elapsed = 0;

function frame(now) {
  window.__frameCount = (window.__frameCount || 0) + 1;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  elapsed += dt;
  frames++;

  if (shotName) {
    // frozen world: only the sky and water drift, and the HUD is already posed
    if (frames === 1) {
      hud.setVisible(true);
      hud.update(0, race.player, race);
    }
    for (const v of race.field) v.updateVisuals(0);
    track.update(dt * 0.2);
    sky.update(dt, race.player.pos);
    if (frames > 4 && shotReadyFrames === 0) {
      window.__SHOT_READY__ = true;
      shotReadyFrames = frames;
    }
  } else {
    race.update(dt);
    if (race.state === 'race' || race.state === 'countdown') {
      hud.update(dt, race.player, race);
    }
    effects.update(dt);
    damage.update(dt);
    track.update(dt);
    sky.update(dt, race.player.pos);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

if (loading) {
  setTimeout(() => {
    loading.style.opacity = '0';
    setTimeout(() => loading.classList.add('hidden'), 550);
  }, 250);
}

requestAnimationFrame(frame);

// expose just enough for the screenshot harness and local debugging
window.CINDER = { scene, camera, race, track, hud, chase, renderer, applyShot, effects, damage };
window.THREE = THREE;
window.CINDER.RivalDriver = RivalDriver;
