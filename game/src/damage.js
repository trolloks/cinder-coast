// Damage: crumpled geometry, panels and wheels that tear off and tumble, smoke, fire,
// and the performance loss that makes a crash matter.
import * as THREE from 'three';
import { DAMAGE } from './config.js';
import { crumpleHull } from './car.js';

const PART_NAMES = ['frontBumper', 'rearBumper', 'hood', 'trunk', 'leftDoor', 'rightDoor', 'leftMirror', 'rightMirror', 'spoiler'];

export class DamageSystem {
  constructor(scene, effects, track) {
    this.scene = scene;
    this.effects = effects;
    this.track = track;
    this.parts = [];
    this.tmp = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.parts.length = 0;
    if (!this.vehicles) return;
    for (const v of this.vehicles) {
      for (const mesh of Object.values(v.car.panels)) this.reattach(mesh);
      for (const w of v.car.wheels) this.reattach(w.container);
      const hull = v.car.hull;
      const pos = hull.geometry.attributes.position;
      pos.array.set(hull.userData.base);
      pos.needsUpdate = true;
      hull.geometry.computeVertexNormals();
      hull.geometry.computeBoundingSphere();
      if (v.fireLight) { this.scene.remove(v.fireLight); v.fireLight = null; }
    }
  }

  reattach(mesh) {
    const home = mesh.userData.home;
    if (!home) return;
    home.parent.add(mesh);
    mesh.position.copy(home.position);
    mesh.quaternion.copy(home.quaternion);
    mesh.userData.detached = false;
  }

  register(vehicle) {
    if (!this.vehicles) this.vehicles = [];
    this.vehicles.push(vehicle);
    vehicle.panelHealth = {};
    for (const name of PART_NAMES) vehicle.panelHealth[name] = 0;
    vehicle.wrecked = false;
    vehicle.damage = 0;
  }

  /** A hard hit. `severity` is in hit points (about 0.6 to 45). */
  applyHit(vehicle, worldPoint, worldDir, severity, options = {}) {
    if (vehicle.wrecked && !options.force) return;
    const car = vehicle.car;
    car.root.updateMatrixWorld(true);
    const localPoint = car.root.worldToLocal(worldPoint.clone());

    vehicle.damage = Math.min(DAMAGE.max, vehicle.damage + severity);
    const hitPower = Math.min(1.6, 0.22 + severity / 26);
    crumpleHull(car, worldPoint, worldDir, 0.85 + hitPower * 0.7, 0.10 + hitPower * 0.34);

    // glass and sparks
    if (severity > 5) {
      this.effects.sparkBurst(worldPoint, worldDir, Math.round(6 + severity * 0.8), Math.min(2, hitPower));
      if (severity > 8 && Math.abs(localPoint.z) < car.spec.length * 0.34 && localPoint.y > 0.55) {
        this.effects.glassBurst(worldPoint, worldDir, Math.round(8 + severity * 0.5));
      }
    }

    // panel damage, chosen by where the hit landed
    const L = car.spec.length;
    const W = car.spec.width;
    const candidates = [];
    if (localPoint.z > L * 0.28) candidates.push('frontBumper', 'hood');
    if (localPoint.z < -L * 0.28) candidates.push('rearBumper', 'trunk', 'spoiler');
    if (localPoint.x > W * 0.34) candidates.push('rightDoor', 'rightMirror');
    if (localPoint.x < -W * 0.34) candidates.push('leftDoor', 'leftMirror');
    if (severity > 3) {
      for (const name of candidates) {
        vehicle.panelHealth[name] = (vehicle.panelHealth[name] ?? 0) + severity * (0.7 + Math.random() * 0.6);
        if (vehicle.panelHealth[name] > DAMAGE.detachAt && car.panels[name] && !car.panels[name].userData.detached) {
          this.detachPanel(vehicle, name, worldDir, severity);
          break;
        }
      }
    }

    // wheels shear off on the really big ones, or when that corner is worn
    if (severity > 26 && Math.random() < 0.55) {
      let best = null; let bestD = 1e9;
      for (const wheel of car.wheels) {
        if (!wheel.attached) continue;
        const wp = new THREE.Vector3();
        wheel.container.getWorldPosition(wp);
        const d = wp.distanceToSquared(worldPoint);
        if (d < bestD) { bestD = d; best = wheel; }
      }
      if (best && bestD < 7 * 7) this.detachWheel(vehicle, best, worldDir, severity);
    }

    if (vehicle.damage >= DAMAGE.wreckAt && !vehicle.wrecked) this.wreck(vehicle, worldDir);
  }

  /** A wall scrape: sparks and a little panel wear, no crumple. */
  applyScrape(vehicle, worldPoint, worldDir, severity) {
    if (vehicle.wrecked) return;
    vehicle.damage = Math.min(DAMAGE.max, vehicle.damage + severity * DAMAGE.scrapeScale);
    if (Math.random() < 0.65) this.effects.scrape(worldPoint, worldDir, 4);
    if (vehicle.damage >= DAMAGE.wreckAt) this.wreck(vehicle, worldDir);
  }

  detachPanel(vehicle, name, worldDir, severity) {
    const car = vehicle.car;
    const mesh = car.panels[name];
    if (!mesh || mesh.userData.detached) return;
    car.root.updateMatrixWorld(true);
    if (!mesh.userData.home) mesh.userData.home = { parent: mesh.parent, position: mesh.position.clone(), quaternion: mesh.quaternion.clone() };
    this.scene.attach(mesh);
    mesh.userData.detached = true;
    const vel = vehicle.velocity.clone().multiplyScalar(0.75);
    vel.addScaledVector(worldDir, 2 + Math.random() * 4 + severity * 0.09);
    vel.y += 2.2 + Math.random() * 3.6;
    const ang = new THREE.Vector3(
      (Math.random() - 0.5) * 12,
      (Math.random() - 0.5) * 12,
      (Math.random() - 0.5) * 12,
    );
    this.parts.push({ mesh, vel, ang, settled: false, life: 60 });
    this.effects.sparkBurst(mesh.position, worldDir, 18, 1.2);
    if (name === 'frontBumper' || name === 'rearBumper') {
      this.effects.smokePuff(mesh.position, new THREE.Vector3(0, 0.4, 0), 1.2, 0x6d6d6d);
    }
  }

  detachWheel(vehicle, wheel, worldDir, severity) {
    if (!wheel.attached) return;
    const car = vehicle.car;
    car.root.updateMatrixWorld(true);
    wheel.attached = false;
    vehicle.wheelDetached = true;
    if (!wheel.container.userData.home) wheel.container.userData.home = { parent: wheel.container.parent, position: wheel.container.position.clone(), quaternion: wheel.container.quaternion.clone() };
    this.scene.attach(wheel.container);
    const vel = vehicle.velocity.clone().multiplyScalar(0.7);
    vel.addScaledVector(worldDir, 3 + severity * 0.12);
    vel.y += 3 + Math.random() * 4;
    const ang = new THREE.Vector3(
      (Math.random() - 0.5) * 20,
      (Math.random() - 0.5) * 20,
      (Math.random() - 0.5) * 20,
    );
    this.parts.push({ mesh: wheel.container, vel, ang, settled: false, life: 60 });
    this.effects.sparkBurst(wheel.container.position, worldDir, 26, 1.4);
    this.effects.dustPuff(wheel.container.position, new THREE.Vector3(0, 1, 0), 1.5);
  }

  wreck(vehicle, worldDir) {
    vehicle.wrecked = true;
    vehicle.damage = DAMAGE.max;
    const car = vehicle.car;
    car.root.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    car.root.getWorldPosition(p);
    this.effects.sparkBurst(p.clone().setY(p.y + 0.7), worldDir, 60, 2);
    for (let i = 0; i < 24; i++) {
      this.effects.smokePuff(
        p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.6 + Math.random(), (Math.random() - 0.5) * 3)),
        new THREE.Vector3((Math.random() - 0.5) * 2, 1.4 + Math.random() * 2, (Math.random() - 0.5) * 2),
        1.6, 0x3a3734,
      );
    }
    car.paint.color.multiplyScalar(0.55);
    car.paint.roughness = 0.85;
    const fireLight = new THREE.PointLight(0xff5a1a, 24, 14, 2);
    fireLight.position.copy(p).setY(p.y + 0.9);
    this.scene.add(fireLight);
    vehicle.fireLight = fireLight;
  }

  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const part = this.parts[i];
      part.life -= dt;
      if (part.life <= 0) {
        this.scene.remove(part.mesh);
        this.parts.splice(i, 1);
        continue;
      }
      part.vel.y -= 9.81 * dt;
      part.mesh.position.addScaledVector(part.vel, dt);
      part.mesh.rotation.x += part.ang.x * dt;
      part.mesh.rotation.y += part.ang.y * dt;
      part.mesh.rotation.z += part.ang.z * dt;
      const gy = this.track.terrainHeight(part.mesh.position.x, part.mesh.position.z);
      const road = this.track.nearest(part.mesh.position.x, part.mesh.position.z, part.mesh.position.y);
      const ground = Math.abs(road.lateral) < this.track.half + 2 ? road.sample.p.y : Math.max(gy, road.sample.p.y - 2);
      if (part.mesh.position.y < ground + 0.12) {
        part.mesh.position.y = ground + 0.12;
        if (Math.abs(part.vel.y) > 1.1) {
          part.vel.y *= -0.32;
          part.vel.x *= 0.72;
          part.vel.z *= 0.72;
          part.ang.multiplyScalar(0.72);
          if (Math.random() < 0.3) this.effects.dustPuff(part.mesh.position, new THREE.Vector3(0, 0.5, 0), 0.7);
        } else {
          part.vel.set(0, 0, 0);
          part.ang.multiplyScalar(0.82);
          part.settled = true;
        }
      }
    }
  }
}
