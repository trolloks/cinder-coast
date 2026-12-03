// Screenshot poses. Each pose is a real game state rendered by the same code that plays:
// the query string only places the cars, the damage and the camera before the shutter.
import * as THREE from 'three';
import { WORLD } from './config.js';

function poseVehicle(track, v, s, lateral, speed, yawOffset = 0, slip = 0) {
  const sm = track.sampleAtS(s);
  v.pos.copy(sm.p).addScaledVector(sm.side, lateral);
  v.pos.y = sm.p.y;
  v.yaw = Math.atan2(sm.tan.x, sm.tan.z) + yawOffset;
  const f = v.forward.clone();
  const r = v.right.clone();
  v.velocity.copy(f).multiplyScalar(speed).addScaledVector(r, slip);
  v.speedForward = speed;
  v.speedLateral = slip;
  v.steer = yawOffset * 0.4;
  v.throttle = 1;
  v.rpm = 0.55 + Math.min(0.4, speed / 90);
  v.s = track.raceProgress(v.pos.x, v.pos.z, v.pos.y).s;
  v.prevS = v.s;
  v.lap = 1;
  v.started = true;
  v.progress = v.s;
  v.updateVisuals(1 / 60);
}

function crumple(track, damage, v, severity, front = true) {
  v.pos.y = track.nearest(v.pos.x, v.pos.z, v.pos.y).sample.p.y;
  v.car.root.updateMatrixWorld(true);
  const f = v.forward.clone();
  const r = v.right.clone();
  const p = v.pos.clone().addScaledVector(f, front ? v.spec.length * 0.42 : -v.spec.length * 0.42);
  p.y += 0.42;
  p.addScaledVector(r, 0.3);
  damage.applyHit(v, p, new THREE.Vector3().copy(f).multiplyScalar(front ? -1 : 1).setY(0.2), severity);
}

function throwPart(damage, name, at, spin = true) {
  const part = damage.parts.find((p) => p.mesh.userData.part === name);
  if (!part) return false;
  part.mesh.position.copy(at);
  if (spin) part.mesh.rotation.set(Math.random() * 2, Math.random() * 3, Math.random() * 2);
  part.vel.set(0, 0, 0);
  part.settled = true;
  return true;
}

function setHud(race, hud, player, { place = 1, raceTime = 100, lapStart = 25, best = 71.88, lap = 2 }) {
  race.state = 'race';
  race.raceTime = raceTime;
  race.playerPlace = place;
  player.lap = lap;
  player.started = true;
  player.lapStart = lapStart;
  player.bestLap = best;
  player.progress = (lap - 1) * race.track.length + 10;
  hud.update(0, player, race);
}

export function applyShot(name, ctx) {
  const { race, track, damage, effects, chase, hud, scene } = ctx;
  const player = race.player;
  const rivals = race.field.filter((v) => v !== player);
  const L = track.length;
  const start = track.startS;

  // a clean slate: reset every car and put the camera under the race camera's control
  race.reset();
  chase.unfreeze();
  hud.setVisible(true);

  if (name === 'finish') {
    poseVehicle(track, player, start - 30, -1.2, 61, 0.02, 0);
    poseVehicle(track, rivals[0], start - 12, 2.4, 59, 0, 0);
    poseVehicle(track, rivals[1], start - 6, -3.0, 58, 0, 0);
    poseVehicle(track, rivals[2], start - 48, 3.1, 57, 0, 0);
    poseVehicle(track, rivals[3], start - 64, -2.2, 55, 0, 0);
    poseVehicle(track, rivals[4], start - 82, 1.8, 54, 0, 0);
    crumple(track, damage, player, 19, true);
    crumple(track, damage, player, 12, false);
    player.damage = 46;
    damage.detachPanel(player, 'hood', player.forward, 24);
    damage.detachPanel(player, 'rearBumper', player.forward.clone().negate(), 22);
    const f = player.forward.clone();
    const r = player.right.clone();
    throwPart(damage, 'hood', player.pos.clone().addScaledVector(f, 7).addScaledVector(r, 1.6).setY(player.pos.y + 0.12));
    throwPart(damage, 'rearBumper', player.pos.clone().addScaledVector(f, -5.2).addScaledVector(r, -2.8).setY(player.pos.y + 0.1));
    for (let i = 0; i < 3; i++) {
      effects.smokePuff(player.pos.clone().addScaledVector(f, 1.8).setY(player.pos.y + 0.8), new THREE.Vector3(0, 1.2, 0), 1.3, 0x6e6a64);
    }
    hud.setCar(player.spec.name);
    setHud(race, hud, player, { place: 2, raceTime: 146.2, lapStart: 74.1, best: 71.88, lap: 3 });
    hud.showNotice('FINAL LAP', 3);
    const camPos = player.pos.clone().addScaledVector(f, -10).addScaledVector(r, 4);
    camPos.y = player.pos.y + 3.8;
    const target = player.pos.clone().addScaledVector(f, 10).setY(player.pos.y + 1.0);
    chase.setPose(camPos, target, 54, 0.02);
  }

  if (name === 'drift') {
    const s = start + L * 0.455;
    poseVehicle(track, player, s, -1.2, 24, 0.62, -9.5);
    poseVehicle(track, rivals[0], s + 12, 2.1, 30, -0.08, 0);
    poseVehicle(track, rivals[1], s - 14, 3.0, 31, 0.05, 0);
    crumple(track, damage, player, 22, false);
    crumple(track, damage, player, 13, false);
    player.damage = 68;
    damage.detachPanel(player, 'rearBumper', player.forward.clone().negate(), 26);
    damage.detachPanel(player, 'leftDoor', player.right.clone().negate(), 20);
    const r = player.right.clone();
    const f = player.forward.clone();
    throwPart(damage, 'rearBumper', player.pos.clone().addScaledVector(f, -6).addScaledVector(r, 3.2).setY(player.pos.y + 0.9));
    throwPart(damage, 'leftDoor', player.pos.clone().addScaledVector(f, 1.4).addScaledVector(r, -3.9).setY(player.pos.y + 1.3));
    // a tyre-smoke trail off the loaded rear tyres
    const rearL = player.car.root.localToWorld(new THREE.Vector3(-0.85, 0.12, -player.spec.length * 0.32));
    const rearR = player.car.root.localToWorld(new THREE.Vector3(0.85, 0.12, -player.spec.length * 0.32));
    for (let i = 0; i < 18; i++) {
      const base = i % 2 ? rearL : rearR;
      const p = base.clone().addScaledVector(f, -0.4 - i * 0.32).addScaledVector(r, (Math.random() - 0.5) * 0.8).setY(player.pos.y + 0.3 + Math.random() * 1.0);
      effects.smokePuff(p, new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.1 + Math.random() * 1.8, (Math.random() - 0.5) * 1.2), 1.1 + Math.random() * 0.8, 0x9a958d);
    }
    for (let i = 0; i < 10; i++) {
      const p = player.pos.clone().addScaledVector(f, -1.5 - i * 1.1).addScaledVector(r, -0.8 + (i % 2) * 1.6).setY(player.pos.y + 0.04);
      effects.skid(p, player.yaw + (i % 2 ? -0.12 : 0.12));
    }
    const wall = player.pos.clone().addScaledVector(player.right, 4.2).addScaledVector(player.forward, -1.5);
    wall.y += 0.45;
    for (let i = 0; i < 7; i++) effects.sparkBurst(wall.clone().addScaledVector(player.forward, i * 0.7).setY(wall.y + 0.5), player.right.clone().negate(), 16, 1.5);
    hud.setCar(player.spec.name);
    setHud(race, hud, player, { place: 3, raceTime: 83.0, lapStart: 12.8, best: 71.88, lap: 2 });
    const camPos = player.pos.clone().addScaledVector(player.right, -6.0).addScaledVector(player.forward, -3.0);
    camPos.y = player.pos.y + 2.0;
    const target = player.pos.clone().addScaledVector(player.right, 3.0).addScaledVector(player.forward, 1.5).setY(player.pos.y + 0.85);
    chase.setPose(camPos, target, 51, 0.03);
  }

  if (name === 'side') {
    const s = start + 38;
    poseVehicle(track, player, s, 0, 0, 0, 0);
    hud.setCar(player.spec.name);
    setHud(race, hud, player, { place: 1, raceTime: 0, lapStart: 0, best: null, lap: 1 });
    const f = player.forward.clone();
    const r = player.right.clone();
    const camPos = player.pos.clone().addScaledVector(r, -9.5).addScaledVector(f, 0.2).setY(player.pos.y + 1.7);
    const target = player.pos.clone().setY(player.pos.y + 0.72);
    chase.setPose(camPos, target, 40, 0);
  }

  if (name === 'rear') {
    const s = start + 38;
    poseVehicle(track, player, s, 0, 0, 0, 0);
    player.damage = 0;
    hud.setCar(player.spec.name);
    setHud(race, hud, player, { place: 1, raceTime: 0, lapStart: 0, best: null, lap: 1 });
    const f = player.forward.clone();
    const r = player.right.clone();
    const camPos = player.pos.clone().addScaledVector(f, -6.2).addScaledVector(r, 3.2).setY(player.pos.y + 1.9);
    const target = player.pos.clone().setY(player.pos.y + 0.75);
    chase.setPose(camPos, target, 42, 0);
  }

  if (name === 'hero') {
    const s = start + 38;
    poseVehicle(track, player, s, 0, 0, 0, 0);
    poseVehicle(track, rivals[0], s + 9, 2.6, 0, 0, 0);
    player.damage = 0;
    hud.setCar(player.spec.name);
    setHud(race, hud, player, { place: 1, raceTime: 0, lapStart: 0, best: null, lap: 1 });
    const f = player.forward.clone();
    const r = player.right.clone();
    const camPos = player.pos.clone().addScaledVector(f, 5.8).addScaledVector(r, 4.6).setY(player.pos.y + 1.8);
    const target = player.pos.clone().setY(player.pos.y + 0.7);
    chase.setPose(camPos, target, 42, 0);
  }

  if (name === 'pack') {
    const s = start + L * 0.262;
    poseVehicle(track, player, s, -1.0, 41, 0, -1.2);
    poseVehicle(track, rivals[0], s + 7.5, 2.4, 42, 0.02, 0);
    poseVehicle(track, rivals[1], s + 13.5, -2.6, 41, -0.02, 0);
    poseVehicle(track, rivals[2], s + 20.5, 1.4, 40, 0.01, 0);
    poseVehicle(track, rivals[3], s - 7, 2.9, 39, 0, 0);
    poseVehicle(track, rivals[4], s - 13, -2.3, 39, 0, 0);
    player.damage = 24;
    rivals[1].damage = 38;
    hud.setCar(player.spec.name);
    setHud(race, hud, player, { place: 4, raceTime: 44.2, lapStart: 0, best: null, lap: 1 });
    const f = player.forward.clone();
    const r = player.right.clone();
    const camPos = player.pos.clone().addScaledVector(f, -24).addScaledVector(r, 8).addScaledVector(player.up, 10);
    const target = player.pos.clone().addScaledVector(f, 28).addScaledVector(r, 4).setY(player.pos.y + 1.0);
    chase.setPose(camPos, target, 46, 0);
  }

  if (name === 'wreck') {
    const s = start + L * 0.455;
    const wrecked = rivals[0];
    poseVehicle(track, wrecked, s, 1.6, 2, 2.35, 0);
    poseVehicle(track, player, s - 12, -3.8, 40, -0.04, 0);
    poseVehicle(track, rivals[1], s - 22, -2.4, 40, 0, 0);
    poseVehicle(track, rivals[2], s - 31, 2.7, 41, 0, 0);
    crumple(track, damage, wrecked, 30, true);
    crumple(track, damage, wrecked, 26, false);
    wrecked.damage = 100;
    damage.wreck(wrecked, new THREE.Vector3(0, 0.2, 1));
    damage.detachPanel(wrecked, 'leftDoor', wrecked.right.clone().negate(), 30);
    damage.detachPanel(wrecked, 'rightDoor', wrecked.right, 30);
    damage.detachPanel(wrecked, 'frontBumper', wrecked.forward, 30);
    damage.detachPanel(wrecked, 'hood', wrecked.forward, 30);
    damage.detachPanel(wrecked, 'trunk', wrecked.forward.clone().negate(), 30);
    const wf = wrecked.forward.clone();
    const wr = wrecked.right.clone();
    throwPart(damage, 'leftDoor', wrecked.pos.clone().addScaledVector(wr, -3.4).addScaledVector(wf, 1.6).setY(wrecked.pos.y + 0.5));
    throwPart(damage, 'rightDoor', wrecked.pos.clone().addScaledVector(wr, 4.0).addScaledVector(wf, -1.2).setY(wrecked.pos.y + 0.6));
    throwPart(damage, 'frontBumper', wrecked.pos.clone().addScaledVector(wf, 4.8).addScaledVector(wr, 1.4).setY(wrecked.pos.y + 0.2));
    throwPart(damage, 'hood', wrecked.pos.clone().addScaledVector(wf, 3.4).addScaledVector(wr, -2.2).setY(wrecked.pos.y + 0.3));
    throwPart(damage, 'trunk', wrecked.pos.clone().addScaledVector(wf, -4.0).addScaledVector(wr, 2.4).setY(wrecked.pos.y + 0.15));
    for (let i = 0; i < 14; i++) {
      effects.flame(wrecked.pos.clone().addScaledVector(wf, 1.4).addScaledVector(wr, (Math.random() - 0.5) * 0.8).setY(wrecked.pos.y + 0.85), new THREE.Vector3((Math.random() - 0.5) * 1.0, 2 + Math.random() * 2.2, (Math.random() - 0.5) * 1.0), 1.15);
      effects.smokePuff(wrecked.pos.clone().addScaledVector(wf, 1.2).setY(wrecked.pos.y + 1.1), new THREE.Vector3((Math.random() - 0.5) * 1.6, 2.2 + Math.random() * 2.0, (Math.random() - 0.5) * 1.6), 1.8, 0x2f2b28);
    }
    player.damage = 34;
    hud.setCar(player.spec.name);
    setHud(race, hud, player, { place: 1, raceTime: 112.6, lapStart: 41.4, best: 71.88, lap: 2 });
    hud.showNotice('P1', 3);
    const pf = player.forward.clone();
    const pr = player.right.clone();
    const camPos = player.pos.clone().addScaledVector(pf, -8.0).addScaledVector(pr, 3.4);
    camPos.y = player.pos.y + 3.0;
    chase.setPose(camPos, wrecked.pos.clone().addScaledVector(wf, 1.0).setY(wrecked.pos.y + 1.0), 48, 0.03);
  }

  // all static signs of damage should be lit and in frame from the first rendered frame
  for (const v of race.field) {
    v.car.root.updateMatrixWorld(true);
  }
  effects.update(0.016);
  hud.update(0, player, race);
}
