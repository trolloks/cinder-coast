// The race interface: lap and position, timers, speed, damage, minimap and notices.
import { formatTime } from './util.js';

export class Hud {
  constructor(track) {
    this.track = track;
    this.el = {
      hud: document.getElementById('hud'),
      lap: document.getElementById('lap'),
      position: document.getElementById('position'),
      lapTime: document.getElementById('lapTime'),
      bestLap: document.getElementById('bestLap'),
      speed: document.getElementById('speed'),
      gear: document.getElementById('gear'),
      revs: document.getElementById('revsFill'),
      damagePct: document.getElementById('damagePct'),
      damageFill: document.getElementById('damageFill'),
      carName: document.getElementById('carName'),
      modeName: document.getElementById('modeName'),
      trackName: document.getElementById('trackName'),
      notice: document.getElementById('notice'),
      flash: document.getElementById('damageFlash'),
      wrecked: document.getElementById('wrecked'),
      minimap: document.getElementById('minimap'),
    };
    this.ctx = this.el.minimap.getContext('2d');
    this.noticeTimer = 0;
    this.flashTimer = 0;
    this.lastDamage = 0;
    this.computeMapBounds();
  }

  computeMapBounds() {
    let minX = 1e9; let maxX = -1e9; let minZ = 1e9; let maxZ = -1e9;
    for (const p of this.track.mapPath) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const pad = 14;
    const w = 176 - pad * 2; const h = 176 - pad * 2;
    const spanX = maxX - minX || 1;
    const spanZ = maxZ - minZ || 1;
    const scale = Math.min(w / spanX, h / spanZ);
    this.map = {
      scale,
      ox: pad + (w - spanX * scale) / 2 - minX * scale,
      oz: pad + (h - spanZ * scale) / 2 - minZ * scale,
    };
    // pre-project the path
    this.mapPts = this.track.mapPath.map((p) => ({
      x: p.x * scale + this.map.ox,
      y: p.z * scale + this.map.oz,
    }));
  }

  setVisible(v) {
    this.el.hud.classList.toggle('hidden', !v);
  }

  setCar(name) {
    this.el.carName.textContent = name;
  }

  showNotice(text, seconds = 2) {
    this.el.notice.textContent = text;
    this.el.notice.classList.add('show');
    this.noticeTimer = seconds;
  }

  showWrecked(v) {
    this.el.wrecked.classList.toggle('hidden', !v);
  }

  update(dt, vehicle, race) {
    if (!vehicle) return;
    const speed = Math.round(Math.abs(vehicle.speedForward) * 3.6);
    this.el.speed.textContent = String(speed);
    this.el.revs.style.width = `${Math.round(Math.min(1, vehicle.rpm) * 100)}%`;
    const gear = speed < 1 ? 1 : Math.min(6, 1 + Math.floor(speed / 44));
    this.el.gear.textContent = String(gear);

    const lap = Math.max(1, Math.min(race.laps, vehicle.lap || 1));
    this.el.lap.innerHTML = `${race.finished ? race.laps : lap}<span>/${race.laps}</span>`;
    this.el.position.innerHTML = `P${race.playerPlace ?? 1}<span>/${race.field.length}</span>`;

    const lapTime = vehicle.started && race.state === 'race' ? race.raceTime - vehicle.lapStart : 0;
    this.el.lapTime.textContent = formatTime(Math.max(0, lapTime));
    this.el.bestLap.textContent = `BEST ${formatTime(vehicle.bestLap)}`;

    const dmg = Math.round(vehicle.damage);
    this.el.damagePct.textContent = `${dmg}%`;
    this.el.damageFill.style.width = `${dmg}%`;
    this.el.damageFill.style.background = dmg > 80
      ? 'linear-gradient(90deg,#ff8a2a,#ff2d12)'
      : 'linear-gradient(90deg,#ffcf3e,#ff7a18 55%,#e8341c)';
    if (dmg > this.lastDamage + 2) {
      this.flashTimer = 0.35;
    }
    this.lastDamage = dmg;
    this.el.flash.style.opacity = this.flashTimer > 0 ? String(Math.min(0.8, this.flashTimer * 2)) : '0';
    this.flashTimer = Math.max(0, this.flashTimer - dt);

    this.showWrecked(vehicle.wrecked && race.state === 'race');
    if (race.state === 'countdown') {
      this.el.lapTime.textContent = '0:00.00';
    }

    this.noticeTimer -= dt;
    if (this.noticeTimer <= 0) this.el.notice.classList.remove('show');
    this.drawMinimap(vehicle, race.field);
  }

  drawMinimap(player, field) {
    const ctx = this.ctx;
    const W = 176; const H = 176;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6,9,13,.55)';
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W / 2 - 1, 0, Math.PI * 2);
    ctx.fill();

    const pts = this.mapPts;
    if (!pts?.length) return;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(206,222,232,.78)';
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // start / finish tick
    const s0 = this.track.raceProgress(this.track.sampleAtS(this.track.startS).p.x, this.track.sampleAtS(this.track.startS).p.z);
    const start = this.track.sampleAtS(this.track.startS);
    const sx = start.p.x * this.map.scale + this.map.ox;
    const sy = start.p.z * this.map.scale + this.map.oz;
    ctx.strokeStyle = '#ffb23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy - 5);
    ctx.lineTo(sx + 5, sy + 5);
    ctx.stroke();

    for (const car of field) {
      if (car === player) continue;
      const x = car.pos.x * this.map.scale + this.map.ox;
      const y = car.pos.z * this.map.scale + this.map.oz;
      ctx.fillStyle = car.wrecked ? 'rgba(160,160,160,.4)' : 'rgba(226,236,243,.9)';
      ctx.beginPath();
      ctx.arc(x, y, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }
    const px = player.pos.x * this.map.scale + this.map.ox;
    const py = player.pos.z * this.map.scale + this.map.oz;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-player.yaw + Math.PI);
    ctx.fillStyle = '#ffb23f';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4.6, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}
