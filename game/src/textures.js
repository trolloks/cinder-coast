// Procedural canvas textures. Every pixel the game shows is generated here or built from
// geometry, so the game loads no image files and makes no network request.
import * as THREE from 'three';

function canvasTexture(w, h, draw, { repeat = true, srgb = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function noise(ctx, w, h, amount, alpha = 0.5) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    d[i + 3] = Math.max(0, Math.min(255, d[i + 3] * alpha + 255 * (1 - alpha)));
  }
  ctx.putImageData(img, 0, 0);
}

export function makeAsphalt() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3a3d41';
    ctx.fillRect(0, 0, w, h);
    // aggregate and worn patches
    for (let i = 0; i < 9000; i++) {
      const g = 38 + Math.random() * 48;
      ctx.fillStyle = `rgba(${g},${g + 2},${g + 4},${0.25 + Math.random() * 0.55})`;
      const s = Math.random() * 2.6 + 0.4;
      ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(${20 + Math.random() * 20},${20 + Math.random() * 20},${22 + Math.random() * 20},.28)`;
      ctx.lineWidth = 1 + Math.random() * 3;
      ctx.beginPath();
      const x = Math.random() * w;
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 30, h * 0.3, x - 20, h * 0.7, x + 12, h);
      ctx.stroke();
    }
    // darker, polished racing line down the middle
    const line = ctx.createLinearGradient(0, 0, w, 0);
    line.addColorStop(0, 'rgba(0,0,0,0)');
    line.addColorStop(0.32, 'rgba(0,0,0,.10)');
    line.addColorStop(0.5, 'rgba(0,0,0,.18)');
    line.addColorStop(0.68, 'rgba(0,0,0,.10)');
    line.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = line;
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 26);
    // painted edge lines at the outside of the UV (the road is ~17 m wide)
    ctx.fillStyle = 'rgba(236,238,234,.92)';
    ctx.fillRect(8, 0, 5, h);
    ctx.fillRect(w - 13, 0, 5, h);
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    ctx.fillRect(13, 0, 2, h);
    ctx.fillRect(w - 15, 0, 2, h);
  });
}

export function makeKerb() {
  return canvasTexture(64, 128, (ctx, w, h) => {
    const band = h / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#c93127' : '#e7e4da';
      ctx.fillRect(0, i * band, w, band);
    }
    for (let i = 0; i < 500; i++) {
      const g = Math.random() * 40;
      ctx.fillStyle = `rgba(${g},${g},${g},.18)`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    ctx.fillRect(0, 0, 3, h);
    ctx.fillRect(w - 3, 0, 3, h);
  });
}

export function makeGrass() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5c6a3b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const g = 70 + Math.random() * 55;
      const r = g * (0.72 + Math.random() * 0.25);
      const b = g * (0.46 + Math.random() * 0.2);
      ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${0.2 + Math.random() * 0.5})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 3);
    }
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = `rgba(${90 + Math.random() * 30},${95 + Math.random() * 30},${55},.10)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const x = Math.random() * w;
      ctx.moveTo(x, Math.random() * h);
      ctx.lineTo(x + Math.random() * 40 - 20, Math.random() * h);
      ctx.stroke();
    }
    noise(ctx, w, h, 20);
  });
}

export function makeGravel() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b8374';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12000; i++) {
      const g = 95 + Math.random() * 70;
      ctx.fillStyle = `rgba(${g},${g - 6},${g - 14},${0.3 + Math.random() * 0.5})`;
      const s = 1 + Math.random() * 2.4;
      ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    noise(ctx, w, h, 22);
  });
}

export function makeChecker() {
  return canvasTexture(512, 128, (ctx, w, h) => {
    const c = 32;
    for (let y = 0; y < h / c; y++) {
      for (let x = 0; x < w / c; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#191b1d' : '#f2f0e8';
        ctx.fillRect(x * c, y * c, c, c);
      }
    }
    noise(ctx, w, h, 10);
  });
}

export function makeBanner() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0b0e12';
    ctx.fillRect(0, 0, w, h);
    const c = 22;
    for (let x = 0; x < w / c; x++) {
      for (let y = 0; y < 3; y++) {
        ctx.fillStyle = (x + y) % 2 ? '#121519' : '#e8e5da';
        ctx.fillRect(x * c, y * c, c, c);
        ctx.fillRect(x * c, h - (y + 1) * c, c, c);
      }
    }
    ctx.fillStyle = '#ffb23f';
    ctx.fillRect(0, 86, w, 3);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4f1e8';
    ctx.font = 'italic 900 86px Arial, sans-serif';
    ctx.fillText('CINDER COAST', w / 2, 168);
    ctx.fillStyle = '#ffb23f';
    ctx.font = 'italic 900 38px Arial, sans-serif';
    ctx.letterSpacing = '14px';
    ctx.fillText('F I N I S H', w / 2, 214);
    ctx.letterSpacing = '0px';
  }, { repeat: false });
}

export function makeBillboard(title, sub, accent = '#ffb23f') {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#101419';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = accent;
    ctx.fillRect(8, 8, w - 16, 12);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2efe6';
    ctx.font = 'italic 900 74px Arial, sans-serif';
    ctx.fillText(title, w / 2, 128);
    ctx.fillStyle = accent;
    ctx.font = '700 26px Arial, sans-serif';
    ctx.letterSpacing = '6px';
    ctx.fillText(sub, w / 2, 182);
    ctx.letterSpacing = '0px';
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.font = '700 17px Arial, sans-serif';
    ctx.fillText('CINDER COAST MOTORSPORT', w / 2, 222);
  }, { repeat: false });
}

export function makeBarrier() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b7b4a9';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const g = 150 + Math.random() * 70;
      ctx.fillStyle = `rgba(${g},${g - 2},${g - 8},${0.12 + Math.random() * 0.3})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    // grime at the base
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.62, 'rgba(40,38,32,0)');
    g.addColorStop(1, 'rgba(35,33,28,.42)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // red band with a white pin line
    ctx.fillStyle = '#b5352b';
    ctx.fillRect(0, h * 0.60, w, h * 0.19);
    ctx.fillStyle = 'rgba(245,240,228,.9)';
    ctx.fillRect(0, h * 0.585, w, h * 0.022);
    ctx.fillStyle = 'rgba(20,20,20,.25)';
    ctx.fillRect(0, h * 0.79, w, h * 0.02);
    // sponsor marks
    ctx.fillStyle = 'rgba(245,240,228,.78)';
    ctx.font = 'italic 900 52px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CINDER COAST', w / 2, h * 0.44);
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillStyle = 'rgba(45,45,42,.55)';
    ctx.fillText('APEX  ·  NITRO  ·  COASTLINE MOTORS', w / 2, h * 0.53);
    // expansion joints
    ctx.strokeStyle = 'rgba(55,52,45,.35)';
    ctx.lineWidth = 3;
    for (let x = 0; x < w; x += 256) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let x = 128; x < w; x += 256) {
      ctx.fillStyle = 'rgba(70,66,58,.45)';
      ctx.beginPath(); ctx.arc(x, h * 0.24, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, h * 0.88, 5, 0, Math.PI * 2); ctx.fill();
    }
  });
}

export function makeCrowd() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#141a20';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const hue = Math.random() * 360;
      ctx.fillStyle = `hsla(${hue},45%,${35 + Math.random() * 45}%,${0.5 + Math.random() * 0.5})`;
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 1.6 + Math.random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 2);
  });
}

export function makeSmoke() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.28 + Math.random() * 0.44);
      const y = h * (0.28 + Math.random() * 0.44);
      const r = w * (0.08 + Math.random() * 0.22);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.55)');
      g.addColorStop(0.5, 'rgba(255,255,255,.25)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    const img = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const a = img.data[i + 3];
      img.data[i + 3] = Math.max(0, Math.min(255, a - Math.random() * 38));
    }
    ctx.putImageData(img, 0, 0);
  }, { repeat: false, srgb: false });
}

export function makeSpark() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,224,150,.95)');
    g.addColorStop(0.55, 'rgba(255,120,30,.55)');
    g.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false, srgb: false });
}

export function makeFlame() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,235,1)');
    g.addColorStop(0.22, 'rgba(255,200,80,.95)');
    g.addColorStop(0.55, 'rgba(255,90,20,.7)');
    g.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false, srgb: false });
}

export function makeSkid() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(10,10,10,0)');
    g.addColorStop(0.3, 'rgba(8,8,8,.8)');
    g.addColorStop(0.7, 'rgba(8,8,8,.8)');
    g.addColorStop(1, 'rgba(10,10,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const v = ctx.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.2, 'rgba(0,0,0,1)');
    v.addColorStop(0.8, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false, srgb: false });
}

export function makeRoundel(number, accent = '#ffb23f') {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10,12,15,.88)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#f2efe6';
    ctx.font = '900 72px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), w / 2, h / 2 + 4);
  }, { repeat: false });
}

export function makeRoadText(text) {
  return canvasTexture(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 92px Arial, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.strokeText(text, w / 2, h / 2 + 4);
    ctx.fillStyle = 'rgba(245,242,232,.92)';
    ctx.fillText(text, w / 2, h / 2 + 4);
  }, { repeat: false });
}

export function makeSky() {
  return canvasTexture(64, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1a3a63');
    g.addColorStop(0.32, '#4d7ea8');
    g.addColorStop(0.55, '#95b4c7');
    g.addColorStop(0.72, '#e8c79a');
    g.addColorStop(0.82, '#f4b277');
    g.addColorStop(1, '#6d7f83');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false });
}

export function makeGroundDetail() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8f8f8f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      const g = 100 + Math.random() * 80;
      ctx.fillStyle = `rgba(${g},${g},${g},${0.15 + Math.random() * 0.4})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(${70 + Math.random() * 60},${70 + Math.random() * 60},${70 + Math.random() * 60},.14)`;
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      const x = Math.random() * w;
      const y = Math.random() * h;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.random() * 30 - 15, y + Math.random() * 30 - 15);
      ctx.stroke();
    }
    noise(ctx, w, h, 16);
  });
}

export function makeWater() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1d4d63';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const y = Math.random() * h;
      const len = 10 + Math.random() * 60;
      const a = 0.02 + Math.random() * 0.09;
      ctx.strokeStyle = `rgba(190,225,235,${a})`;
      ctx.lineWidth = 0.7 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, y);
      ctx.lineTo(Math.random() * w + len, y + (Math.random() - 0.5) * 3);
      ctx.stroke();
    }
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = `rgba(10,30,45,${0.05 + Math.random() * 0.12})`;
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 8 + Math.random() * 40, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function makeCloud() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.15 + Math.random() * 0.7);
      const y = h * (0.35 + Math.random() * 0.3);
      const r = 16 + Math.random() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,247,236,.42)');
      g.addColorStop(0.6, 'rgba(255,240,225,.14)');
      g.addColorStop(1, 'rgba(255,240,225,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }, { repeat: false });
}
