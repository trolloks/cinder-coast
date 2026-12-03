// Vehicle physics: a light bicycle model with weight transfer through grip, braking,
// handbrake drift, surface grip, barrier impacts and car-to-car contact.
import * as THREE from 'three';
import { PHYSICS, SURFACE, DAMAGE, WORLD } from './config.js';
import { buildCar } from './car.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sign = (v) => (v < 0 ? -1 : 1);

export class Vehicle {
  constructor({ track, spec, isPlayer = false, name = 'RIVAL', number = 2, colour, accent, damage }) {
    this.track = track;
    this.spec = spec;
    this.isPlayer = isPlayer;
    this.name = name;
    this.colour = colour ?? spec.colour;
    this.accent = accent ?? spec.accent;
    this.car = buildCar(spec, { colour: this.colour, accent: this.accent, number });
    this.pos = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.handbrake = 0;
    this.speedForward = 0;
    this.speedLateral = 0;
    this.damage = 0;
    this.wrecked = false;
    this.damageSystem = damage;
    this.lap = 0;
    this.started = false;
    this.finished = false;
    this.finishTime = 0;
    this.bestLap = null;
    this.lastLap = null;
    this.cp = 0;
    this.lapDistance = 0;
    this.s = 0;
    this.prevS = 0;
    this.progress = 0;
    this.place = 1;
    this.lapStart = 0;
    this.smokeTimer = 0;
    this.skidTimer = 0;
    this.fireTimer = 0;
    this.hitTimer = 0;
    this.shake = 0;
    this.surface = SURFACE.asphalt;
    this.lateral = 0;
    this.offroad = false;
    this.rpm = 0.2;
    this.lastImpact = 0;
    this.wheelDetached = false;
    this.accelVisual = 0;
    this.up = new THREE.Vector3(0, 1, 0);
    this.f = new THREE.Vector3(0, 0, 1);
    this.r = new THREE.Vector3(1, 0, 0);
  }

  placeAt(s, lateral) {
    const sm = this.track.sampleAtS(s);
    this.pos.copy(sm.p).addScaledVector(sm.side, lateral);
    this.pos.y = sm.p.y;
    this.yaw = Math.atan2(sm.tan.x, sm.tan.z);
    this.velocity.set(0, 0, 0);
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.s = this.track.raceProgress(this.pos.x, this.pos.z, this.pos.y).s;
    this.prevS = this.s;
    this.lateral = lateral;
    this.lap = 0;
    this.started = false;
    this.finished = false;
    this.lapDistance = 0;
    this.updateVisuals(0);
  }

  get forward() {
    return this.f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  get right() {
    return this.r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  update(dt, input) {
    if (this.finished) {
      input = { throttle: 0, brake: 0.35, steer: 0, handbrake: 0 };
    }
    const dmg = this.damage / DAMAGE.max;
    const power = this.wrecked ? 0 : this.spec.accel * (1 - dmg * DAMAGE.performanceLoss);
    const grip = this.spec.grip * this.surface.grip * (1 - dmg * 0.16) * (this.wheelDetached ? 0.86 : 1);
    const handling = this.spec.handling * (1 - dmg * 0.18);

    const targetThrottle = this.wrecked ? 0 : clamp(input.throttle ?? 0, 0, 1);
    const targetBrake = this.wrecked ? 0 : clamp(input.brake ?? 0, 0, 1);
    this.throttle += (targetThrottle - this.throttle) * Math.min(1, dt * 9);
    this.brake += (targetBrake - this.brake) * Math.min(1, dt * 12);
    this.handbrake += ((input.handbrake ? 1 : 0) - this.handbrake) * Math.min(1, dt * 10);

    const f = this.forward.clone();
    const r = this.right.clone();
    let vf = this.velocity.dot(f);
    let vr = this.velocity.dot(r);

    // steering: less lock the faster you go, and the wheel itself eases over
    const steerInput = clamp(input.steer ?? 0, -1, 1);
    const speedFactor = 1 / (1 + Math.abs(vf) * 0.020);
    const targetSteer = steerInput * PHYSICS.maxSteer * speedFactor * handling;
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * PHYSICS.steerRate * 2.2);

    // engine, brake, reverse
    if (this.throttle > 0.01) {
      if (vf > -0.5) vf += power * this.throttle * dt * (1 - Math.max(0, vf) / (this.spec.topSpeed * 1.08));
      else vf += power * 1.1 * this.throttle * dt;
    }
    if (this.brake > 0.01) {
      if (vf > 0.6) vf -= this.spec.brake * this.brake * dt;
      else vf -= this.spec.accel * 0.42 * this.brake * dt;
    }
    if (this.handbrake > 0.1 && vf > 0.5) vf -= 3.2 * this.handbrake * dt;
    // reverse gear only under 4 m/s forward
    vf = clamp(vf, -13, this.spec.topSpeed * (1 - dmg * DAMAGE.performanceLoss * 0.6));
    if (Math.abs(vf) < 0.16 && this.throttle < 0.02 && this.brake < 0.02) vf = 0;

    // resistance: quadratic drag, rolling, and surface losses
    vf -= (PHYSICS.drag * vf * Math.abs(vf) + PHYSICS.roll * sign(vf) + this.surface.drag * Math.abs(vf) * 0.09) * dt;
    if (Math.abs(vf) < 0.05) vf = 0;

    // yaw from the front wheels
    const yawRate = (vf / PHYSICS.wheelbase) * Math.tan(this.steer) * (this.handbrake > 0.5 ? 1.34 : 1);
    const steerPull = this.wheelDetached ? 0.35 * Math.sin(performance.now() * 0.001) : 0;
    this.yaw += (yawRate + steerPull * dt) * dt;

    // lateral grip: scrub sideways speed; the handbrake lets the rear step out
    const gripRate = PHYSICS.lateralGrip * grip * (this.handbrake > 0.4 ? PHYSICS.handbrakeGrip : 1);
    vr *= Math.exp(-gripRate * dt);
    if (this.handbrake > 0.4) vf *= 1 - 0.16 * dt;

    // rebuild velocity in the car's frame and integrate
    const nf = this.forward.clone();
    const nr = this.right.clone();
    this.velocity.copy(nf).multiplyScalar(vf).addScaledVector(nr, vr);
    this.speedForward = vf;
    this.speedLateral = vr;
    this.pos.addScaledVector(this.velocity, dt);
    this.pos.y = this.track.nearest(this.pos.x, this.pos.z, this.pos.y).sample.p.y;

    // ---- barrier contact ----
    const near = this.track.nearest(this.pos.x, this.pos.z, this.pos.y);
    this.lateral = near.lateral;
    const limit = this.track.wall - 0.62;
    if (Math.abs(near.lateral) > limit) {
      const side = near.sample.side;
      const sgn = sign(near.lateral);
      const overflow = Math.abs(near.lateral) - limit;
      this.pos.addScaledVector(side, -sgn * overflow);
      const outward = this.velocity.dot(side) * sgn;
      if (outward > 0) {
        this.velocity.addScaledVector(side, -sgn * outward * (1 + PHYSICS.wallBounce));
        const severity = clamp(outward * 1.65, 0, 34);
        if (severity > 3) {
          const p = new THREE.Vector3(this.pos.x, this.pos.y + 0.5, this.pos.z);
          const dir = side.clone().multiplyScalar(sgn);
          if (severity > 11) {
            this.damageSystem.applyHit(this, p, dir, severity);
            this.shake = Math.max(this.shake, Math.min(1.2, severity / 20));
            this.lastImpact = performance.now();
          } else {
            this.damageSystem.applyScrape(this, p, dir, severity);
            this.shake = Math.max(this.shake, 0.18);
          }
          this.yaw += (Math.random() - 0.5) * Math.min(0.22, severity * 0.005);
        }
      }
    }

    // ---- surface ----
    const absLat = Math.abs(near.lateral);
    if (absLat <= this.track.half - 0.15) this.surface = SURFACE.asphalt;
    else if (absLat <= this.track.half + 1.1) this.surface = SURFACE.kerb;
    else this.surface = SURFACE.grass;
    this.offroad = absLat > this.track.half + 1.1;

    // ---- lap and checkpoints ----
    const wasS = this.prevS;
    this.s = this.track.raceProgress(this.pos.x, this.pos.z, this.pos.y).s;
    const L = this.track.length;
    const delta = (this.s - wasS + L) % L;
    if (delta < L * 0.5) this.lapDistance += delta;
    if (wasS > L * 0.80 && this.s < L * 0.20) {
      if (!this.started) {
        this.started = true;
        this.lap = 1;
        this.lapStart = 0;
        this.lapDistance = 0;
      } else if (this.lapDistance > L * 0.82 && !this.finished) {
        this.lap += 1;
        this.lapDistance = 0;
        this.cp = 3;
      }
    }
    if (wasS < L * 0.20 && this.s > L * 0.80 && this.started) {
      if (this.lap > 1) this.lap -= 1;
      this.lapDistance = 0;
    }
    this.prevS = this.s;
    this.progress = (this.lap - 1) * L + this.s;
    if (!this.started) this.progress = this.s - L;

    // ---- visual state ----
    this.hitTimer = Math.max(0, this.hitTimer - dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.updateVisuals(dt);
  }

  updateVisuals(dt) {
    const car = this.car;
    const ground = this.track.nearest(this.pos.x, this.pos.z, this.pos.y).sample.p.y;
    car.root.position.set(this.pos.x, ground, this.pos.z);
    car.root.rotation.y = this.yaw;
    // body roll and pitch from the tyres, for some weight
    const roll = clamp(-this.speedLateral * 0.008, -0.06, 0.06);
    const pitch = clamp((this.throttle - this.brake) * 0.012, -0.02, 0.02);
    car.hull.rotation.z = roll;
    car.root.rotation.x = pitch;

    const spin = this.speedForward / 0.35 * dt;
    for (const wheel of car.wheels) {
      if (!wheel.attached) continue;
      wheel.spin.rotation.x += spin;
      wheel.container.rotation.y = wheel.front ? this.steer : 0;
    }
    car.root.updateMatrixWorld(true);

    const speed = Math.abs(this.speedForward);
    this.rpm = clamp(0.18 + speed / this.spec.topSpeed * 0.82 + this.throttle * 0.12, 0, 1.05);

    // tyre smoke and skid marks under slip
    this.skidTimer -= dt;
    this.smokeTimer -= dt;
    const slipping = Math.abs(this.speedLateral) > 3.2 || (this.handbrake > 0.5 && speed > 4);
    if (slipping && this.smokeTimer <= 0 && speed > 5 && !this.offroad) {
      this.smokeTimer = 0.045;
      for (const wheel of car.wheels) {
        if (!wheel.attached || !wheel.front) continue;
        const wp = new THREE.Vector3();
        wheel.container.getWorldPosition(wp);
        this.damageSystem.effects.smokePuff(wp.clone().setY(ground + 0.12), new THREE.Vector3(
          (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4,
        ), 0.7 + Math.random() * 0.5, 0xd8d4cc);
      }
      if (this.skidTimer <= 0) {
        this.skidTimer = 0.028;
        for (const wheel of car.wheels) {
          if (!wheel.attached) continue;
          const wp = new THREE.Vector3();
          wheel.container.getWorldPosition(wp);
          this.damageSystem.effects.skid(wp, this.yaw);
        }
      }
    }

    // damage smoke and fire
    const dmg = this.damage / DAMAGE.max;
    if (dmg > 0.42 || this.wrecked) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = this.wrecked ? 0.05 : 0.11;
        const local = new THREE.Vector3(0, car.hullY + 0.55, car.spec.length * 0.3);
        const wp = car.root.localToWorld(local);
        if (this.wrecked || Math.random() < dmg) {
          this.damageSystem.effects.smokePuff(wp, new THREE.Vector3(
            (Math.random() - 0.5) * 0.8, 1.5 + Math.random() * 1.8, (Math.random() - 0.5) * 0.8,
          ), 1.0 + Math.random() * 1.3, this.wrecked ? 0x3d3833 : 0xa8a29a);
        }
        if (this.wrecked && Math.random() < 0.9) {
          this.damageSystem.effects.flame(wp, new THREE.Vector3(
            (Math.random() - 0.5) * 0.7, 1.9 + Math.random() * 1.5, (Math.random() - 0.5) * 0.7,
          ), 0.65 + Math.random() * 0.5);
        }
      }
    }
  }
}

/** Resolve one car-to-car contact. Returns true if metal touched. */
export function collidePair(a, b, damageSystem) {
  if (Math.abs(b.pos.y - a.pos.y) > 2.5) return false; // cars on different decks do not touch
  const dx = b.pos.x - a.pos.x;
  const dz = b.pos.z - a.pos.z;
  const dist = Math.hypot(dx, dz);
  const minDist = PHYSICS.bodyRadius * 2;
  if (dist > minDist || dist < 1e-4) return false;
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = minDist - dist;
  a.pos.x -= nx * overlap * 0.5;
  a.pos.z -= nz * overlap * 0.5;
  b.pos.x += nx * overlap * 0.5;
  b.pos.z += nz * overlap * 0.5;

  const rvx = b.velocity.x - a.velocity.x;
  const rvz = b.velocity.z - a.velocity.z;
  const closing = -(rvx * nx + rvz * nz);
  if (closing > 0) {
    const massA = a.spec.mass;
    const massB = b.spec.mass;
    const impulse = (closing * 1.35) / (1 / massA + 1 / massB);
    a.velocity.x -= (impulse / massA) * nx;
    a.velocity.z -= (impulse / massA) * nz;
    b.velocity.x += (impulse / massB) * nx;
    b.velocity.z += (impulse / massB) * nz;
    a.yaw -= nx * closing * 0.0035;
    b.yaw += nx * closing * 0.0035;

    if (closing > 2.2 && a.hitTimer <= 0 && b.hitTimer <= 0) {
      a.hitTimer = 0.22;
      b.hitTimer = 0.22;
      const severity = clamp(closing * 1.35, 1.5, 28);
      const mid = new THREE.Vector3((a.pos.x + b.pos.x) / 2, (a.pos.y + b.pos.y) / 2 + 0.55, (a.pos.z + b.pos.z) / 2);
      const dirA = new THREE.Vector3(-nx, 0.08, -nz);
      const dirB = new THREE.Vector3(nx, 0.08, nz);
      damageSystem.applyHit(a, mid, dirA, severity * (massB / massA) * 0.8);
      damageSystem.applyHit(b, mid, dirB, severity * (massA / massB) * 0.8);
      a.shake = Math.max(a.shake, clamp(severity / 30, 0.15, 1));
      b.shake = Math.max(b.shake, clamp(severity / 30, 0.15, 1));
      a.lastImpact = b.lastImpact = performance.now();
    }
  }
  return true;
}
