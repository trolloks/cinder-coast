// Rival drivers: a racing-line follower with corner-speed planning, overtaking offsets
// and the occasional mistake, so the field stays honest and close.
import { clamp } from './util.js';

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class RivalDriver {
  constructor(vehicle, track, { skill = 0.9, seed = 1 } = {}) {
    this.v = vehicle;
    this.track = track;
    this.skill = skill;
    this.lineBias = (seed % 5 - 2) * 0.5;
    this.mistakeTimer = 0;
    this.mistakeCooldown = 6 + (seed % 7);
    this.offset = 0;
    this.targetOffset = 0;
    this.stuckTimer = 0;
    this.reverseTimer = 0;
    this.rand = seed * 9301 + 49297;
  }

  random() {
    this.rand = (this.rand * 9301 + 49297) % 233280;
    return this.rand / 233280;
  }

  update(dt, raceTime, field) {
    const v = this.v;
    if (v.finished || v.wrecked) {
      return { throttle: 0, brake: v.wrecked ? 1 : 0.5, steer: 0, handbrake: false };
    }
    const L = this.track.length;
    const speed = Math.abs(v.speedForward);

    // look ahead down the road, further at speed
    const trackS = (this.track.startS + v.s) % this.track.length;
    const look = 9 + speed * 0.32;
    const ahead = this.track.sampleAtS(trackS + look);
    const curveAhead = this.track.sampleAtS(trackS + 26);
    const curveFar = this.track.sampleAtS(trackS + 62);

    // aim for the inside of the corner, then drift back to the racing line
    const inside = clamp(curveAhead.curvature * 190, -2.6, 2.6);
    let targetOffset = inside + this.lineBias;

    // traffic: pull around a slower car directly ahead
    for (const other of field) {
      if (other === v) continue;
      const ds = this.relativeAhead(v, other);
      if (ds > 0 && ds < 13 && Math.abs(this.lateralGap(v, other)) < 2.7) {
        targetOffset += this.lateralGap(v, other) > 0 ? -2.7 : 2.7;
        break;
      }
    }
    // stuck against a barrier: back out
    if (speed < 3 && raceTime > 5) this.stuckTimer += dt;
    else this.stuckTimer = 0;
    if (this.stuckTimer > 2.2) {
      this.reverseTimer = 1.1;
      this.stuckTimer = 0;
    }
    if (this.reverseTimer > 0) {
      this.reverseTimer -= dt;
      return { throttle: 0, brake: 1, steer: -Math.sign(v.lateral) * 0.7, handbrake: false };
    }

    this.offset += clamp(targetOffset - this.offset, -3.5 * dt, 3.5 * dt);
    const target = ahead.p.clone().addScaledVector(ahead.side, this.offset);
    const desired = Math.atan2(target.x - v.pos.x, target.z - v.pos.z);
    const diff = wrapAngle(desired - v.yaw);
    let steer = clamp(diff * 2.4, -1, 1);

    // corner speed plan: the tightest curvature in the next 70 m decides
    const curve = Math.min(
      Math.abs(this.track.sampleAtS(trackS + 18).curvature),
      Math.abs(curveAhead.curvature),
      Math.abs(curveFar.curvature) * 0.85,
      Math.abs(this.track.sampleAtS(trackS + 90).curvature) * 0.7,
    );
    const grip = v.spec.grip * (v.offroad ? 0.6 : 1);
    let cornerSpeed = Math.sqrt((grip * 9.81) / Math.max(curve, 0.00055));
    cornerSpeed = Math.min(cornerSpeed, v.spec.topSpeed);

    // rubber band: keep the pack around the player, but never teleport
    let band = 1;
    const player = field.find((c) => c.isPlayer);
    if (player && !player.finished) {
      const gap = v.progress - player.progress;
      band = clamp(1 - gap * 0.00016, 0.93, 1.07);
    }
    const targetSpeed = cornerSpeed * (0.9 + this.skill * 0.16) * band;

    // occasional mistakes, more often for the less skilled
    this.mistakeCooldown -= dt;
    if (this.mistakeCooldown <= 0 && Math.abs(curve) > 0.006 && this.random() < 0.3) {
      this.mistakeTimer = 0.6 + this.random() * 0.7;
      this.mistakeCooldown = 9 + this.random() * 14;
    }
    if (this.mistakeTimer > 0) {
      this.mistakeTimer -= dt;
      steer += (this.random() - 0.5) * 0.35;
    }

    let throttle = 0;
    let brake = 0;
    if (speed < targetSpeed - 1.5) throttle = 1;
    else if (speed > targetSpeed + 2.5) brake = clamp((speed - targetSpeed) / 8, 0.25, 1);
    else throttle = 0.45;
    if (v.offroad) throttle *= 0.6;

    return { throttle, brake, steer, handbrake: Math.abs(diff) > 0.9 && speed > 18 };
  }

  relativeAhead(a, b) {
    const dx = b.pos.x - a.pos.x;
    const dz = b.pos.z - a.pos.z;
    const f = a.forward;
    return dx * f.x + dz * f.z;
  }

  lateralGap(a, b) {
    const dx = b.pos.x - a.pos.x;
    const dz = b.pos.z - a.pos.z;
    const r = a.right;
    return dx * r.x + dz * r.z;
  }
}
