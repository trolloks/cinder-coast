// Pooled point-sprite effects: sparks, tyre smoke, dust, glass and fire, plus skid marks.
import * as THREE from 'three';
import { makeSmoke, makeSpark, makeFlame, makeSkid } from './textures.js';

class ParticlePool {
  constructor(scene, { texture, blending, max = 300, gravity = 0, drag = 0.4, grow = 0, opacity = 1, depthTest = true }) {
    this.max = max;
    this.gravity = gravity;
    this.drag = drag;
    this.grow = grow;
    this.items = [];
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.colors = new Float32Array(max * 3);
    this.alphas = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: texture },
        uScale: { value: 560 },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute vec3 aColor;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uScale;
        uniform float uOpacity;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uScale / max(-mv.z, 1.0), 1.0, 420.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map;
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(map, gl_PointCoord);
          float a = tex.a * vAlpha * uOpacity;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vColor * tex.rgb, a);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest,
      blending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.geo = geo;
    scene.add(this.points);
  }

  spawn(position, velocity, { size = 1, life = 1, colour = 0xffffff, grow = 0, gravity = null }) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({
      p: position.clone(), v: velocity.clone(), size, life, maxLife: life,
      colour: new THREE.Color(colour), grow: grow || this.grow,
      gravity: gravity === null ? this.gravity : gravity,
    });
  }

  update(dt) {
    const items = this.items;
    let n = 0;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.life -= dt;
      if (it.life <= 0) { items.splice(i, 1); continue; }
      it.v.y -= it.gravity * dt;
      it.v.multiplyScalar(1 - this.drag * dt);
      it.p.addScaledVector(it.v, dt);
      it.size += it.grow * dt;
      if (it.p.y < 0 && it.gravity > 0) { it.p.y = 0; it.v.y *= -0.25; it.v.x *= 0.7; it.v.z *= 0.7; }
    }
    for (const it of items) {
      const a = Math.max(0, Math.min(1, it.life / it.maxLife));
      this.positions[n * 3] = it.p.x;
      this.positions[n * 3 + 1] = it.p.y;
      this.positions[n * 3 + 2] = it.p.z;
      this.sizes[n] = it.size;
      this.colors[n * 3] = it.colour.r;
      this.colors[n * 3 + 1] = it.colour.g;
      this.colors[n * 3 + 2] = it.colour.b;
      this.alphas[n] = a;
      n++;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    if (this.material.uniforms.uScale.value !== window.innerHeight * 0.9) {
      this.material.uniforms.uScale.value = window.innerHeight * 0.9;
    }
  }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new ParticlePool(scene, {
      texture: makeSpark(), blending: THREE.AdditiveBlending, max: 420, gravity: 14, drag: 1.4, grow: -0.2,
    });
    this.smoke = new ParticlePool(scene, {
      texture: makeSmoke(), blending: THREE.NormalBlending, max: 460, gravity: -0.7, drag: 0.9, grow: 1.4, opacity: 0.55, depthTest: false,
    });
    this.dust = new ParticlePool(scene, {
      texture: makeSmoke(), blending: THREE.NormalBlending, max: 260, gravity: -0.4, drag: 1.2, grow: 1.8, opacity: 0.6, depthTest: false,
    });
    this.fire = new ParticlePool(scene, {
      texture: makeFlame(), blending: THREE.AdditiveBlending, max: 260, gravity: -2.2, drag: 0.4, grow: 1.1, opacity: 0.85,
    });
    this.glass = new ParticlePool(scene, {
      texture: makeSpark(), blending: THREE.AdditiveBlending, max: 240, gravity: 16, drag: 0.5, grow: 0,
    });
    this.skidTex = makeSkid();
    this.skidMat = new THREE.MeshBasicMaterial({
      map: this.skidTex, transparent: true, opacity: 0.55, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 1.25), this.skidMat, 520);
    this.skids.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.skids.count = 0;
    this.skids.frustumCulled = false;
    this.skids.renderOrder = 2;
    this.skidx = 0;
    this.skidMatrix = new THREE.Matrix4();
    this.skidQuat = new THREE.Quaternion();
    this.skidUp = new THREE.Vector3(0, 1, 0);
    scene.add(this.skids);
  }

  sparkBurst(pos, dir, amount = 14, power = 1) {
    for (let i = 0; i < amount; i++) {
      const v = dir.clone().multiplyScalar(2 + Math.random() * 9 * power);
      v.x += (Math.random() - 0.5) * 7;
      v.y += 1.5 + Math.random() * 7;
      v.z += (Math.random() - 0.5) * 7;
      this.sparks.spawn(pos, v, {
        size: 0.09 + Math.random() * 0.16, life: 0.25 + Math.random() * 0.55,
        colour: Math.random() < 0.3 ? 0xffe6a8 : 0xff8a2a,
      });
    }
  }

  scrape(pos, dir, amount = 6) {
    for (let i = 0; i < amount; i++) {
      const v = dir.clone().multiplyScalar(4 + Math.random() * 5);
      v.y += 0.5 + Math.random() * 2.5;
      this.sparks.spawn(pos, v, {
        size: 0.06 + Math.random() * 0.12, life: 0.2 + Math.random() * 0.3,
        colour: 0xffb15a,
      });
    }
  }

  glassBurst(pos, dir, amount = 18) {
    for (let i = 0; i < amount; i++) {
      const v = dir.clone().multiplyScalar(2 + Math.random() * 7);
      v.x += (Math.random() - 0.5) * 6;
      v.y += 1 + Math.random() * 6;
      v.z += (Math.random() - 0.5) * 6;
      this.glass.spawn(pos, v, {
        size: 0.05 + Math.random() * 0.12, life: 0.4 + Math.random() * 0.6,
        colour: Math.random() < 0.25 ? 0xffffff : 0xbfe6ff,
      });
    }
  }

  smokePuff(pos, velocity, size = 1.4, colour = 0x707070) {
    this.smoke.spawn(pos, velocity, {
      size: size * (0.7 + Math.random() * 0.6), life: 1.4 + Math.random() * 1.6,
      colour, grow: 1.5 + Math.random(),
    });
  }

  dustPuff(pos, velocity, size = 1.1) {
    this.dust.spawn(pos, velocity, {
      size: size * (0.7 + Math.random() * 0.7), life: 0.7 + Math.random() * 1.0,
      colour: 0xb4a98b, grow: 1.6,
    });
  }

  flame(pos, velocity, size = 0.8) {
    this.fire.spawn(pos, velocity, {
      size: size * (0.5 + Math.random()), life: 0.25 + Math.random() * 0.45,
      colour: Math.random() < 0.35 ? 0xffe8b0 : 0xff6a18, grow: 0.7,
    });
  }

  // Skid mark laid under a tyre. Called every few frames while the tyre slips.
  skid(pos, yaw) {
    this.skidQuat.setFromAxisAngle(this.skidUp, yaw);
    this.skidMatrix.compose(
      new THREE.Vector3(pos.x, pos.y + 0.035, pos.z),
      this.skidQuat,
      new THREE.Vector3(1, 1, 1),
    );
    this.skids.setMatrixAt(this.skidx, this.skidMatrix);
    this.skidx = (this.skidx + 1) % 520;
    this.skids.count = Math.min(520, this.skids.count + 1);
    this.skids.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    this.sparks.update(dt);
    this.smoke.update(dt);
    this.dust.update(dt);
    this.fire.update(dt);
    this.glass.update(dt);
  }

  clear() {
    for (const pool of [this.sparks, this.smoke, this.dust, this.fire, this.glass]) pool.items.length = 0;
    this.skids.count = 0;
    this.skidx = 0;
    this.skids.instanceMatrix.needsUpdate = true;
  }
}
