// Cameras: a spring chase cam that reads speed and impacts, a hood view, and fixed
// poses for the screenshot and intro cinematics.
import * as THREE from 'three';
import { clamp } from './util.js';

export class ChaseCamera {
  constructor(camera, track) {
    this.camera = camera;
    this.track = track;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.mode = 0; // 0 chase, 1 hood, 2 far
    this.frozen = false;
    this.shake = 0;
    this.time = 0;
    this.baseFov = 58;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  cycle() {
    this.mode = (this.mode + 1) % 3;
  }

  snapTo(vehicle) {
    this.compute(vehicle, 1);
    this.pos.copy(this.desired);
    this.look.copy(this.target);
    this.apply();
  }

  compute(vehicle, dt) {
    const f = vehicle.forward.clone();
    const r = vehicle.right.clone();
    const speed = Math.abs(vehicle.speedForward);
    const vp = new THREE.Vector3(vehicle.pos.x, vehicle.pos.y, vehicle.pos.z);
    if (this.mode === 1) {
      this.desired.copy(vp).addScaledVector(f, 0.55).addScaledVector(r, 0.22);
      this.desired.y += 1.16;
      this.target.copy(vp).addScaledVector(f, 22);
      this.target.y += 1.1;
      this.baseFov = 68;
    } else {
      const dist = this.mode === 2 ? 13.2 : 7.8;
      const height = this.mode === 2 ? 5.0 : 3.05;
      this.desired.copy(vp).addScaledVector(f, -dist - speed * 0.012);
      this.desired.addScaledVector(r, 1.45 + clamp(-vehicle.steer * 0.8, -0.6, 0.6));
      this.desired.y += height + speed * 0.0035;
      this.target.copy(vp).addScaledVector(f, 10 + speed * 0.06);
      this.target.y += 1.25;
      this.baseFov = this.mode === 2 ? 64 : 58;
    }
    // keep the camera above the road/terrain
    const near = this.track.nearest(this.desired.x, this.desired.z, vehicle.pos.y);
    const ground = Math.max(this.track.terrainHeight(this.desired.x, this.desired.z), near.sample.p.y - 1);
    this.desired.y = Math.max(this.desired.y, ground + 1.1);
  }

  update(dt, vehicle) {
    this.time += dt;
    this.shake = Math.max(this.shake * Math.exp(-dt * 5), vehicle.shake ?? 0);
    if (this.frozen) return;
    this.compute(vehicle, dt);
    const k = 1 - Math.exp(-7.5 * dt);
    const kLook = 1 - Math.exp(-11 * dt);
    this.pos.lerp(this.desired, k);
    this.look.lerp(this.target, kLook);
    const targetFov = this.baseFov + Math.abs(vehicle.speedForward) * 0.17;
    this.camera.fov += (clamp(targetFov, 50, 86) - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
    this.apply();
  }

  apply() {
    this.camera.position.copy(this.pos);
    if (this.shake > 0.001) {
      const s = this.shake * 0.22;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
    }
    this.camera.lookAt(this.look);
  }

  setPose(position, target, fov, shake = 0) {
    this.frozen = true;
    this.pos.copy(position);
    this.look.copy(target);
    this.camera.position.copy(position);
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    if (shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }
    this.camera.lookAt(target);
  }

  unfreeze() {
    this.frozen = false;
  }

  intro(dt, focus, length) {
    this.time += dt * 0.06;
    const a = this.time + 0.6;
    const radius = 44 + Math.sin(this.time * 0.6) * 5;
    this.camera.position.set(
      focus.x + Math.cos(a) * radius,
      focus.y + 12 + Math.sin(this.time * 0.4) * 2.5,
      focus.z + Math.sin(a) * radius,
    );
    this.camera.lookAt(focus.x, focus.y + 1.2, focus.z);
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
  }
}
