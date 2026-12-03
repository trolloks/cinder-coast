// The Cinder Coast circuit: a closed coastal loop, its road surface, kerbs, barriers,
// start gantry, grandstand, lighthouse, rock arch and the landscape around it.
import * as THREE from 'three';
import { TRACK, WORLD, START } from './config.js';
import {
  makeAsphalt, makeKerb, makeGrass, makeGravel, makeChecker, makeBanner, makeBillboard,
  makeCrowd, makeGroundDetail, makeWater, makeRoadText, makeBarrier,
} from './textures.js';

const UP = new THREE.Vector3(0, 1, 0);

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise2(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

export class Track {
  constructor(scene, renderer) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'CinderCoast';
    this.N = WORLD.roadSegments;
    this.half = WORLD.trackHalfWidth;
    this.wall = this.half + WORLD.wallOffset;
    this.rand = mulberry32(20261203);
    this.mapPath = [];
    this.landmarks = [];

    const pts = TRACK.points.map(([x, z, y]) => new THREE.Vector3(x, y, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    this.length = this.curve.getLength();
    this.samples = this.makeSamples();
    this.startS = this.findStart();
    this.build(scene, renderer);
    scene.add(this.group);
  }

  makeSamples() {
    const out = [];
    const ds = this.length / this.N;
    let prevTan = null;
    for (let i = 0; i < this.N; i++) {
      const u = i / this.N;
      const p = this.curve.getPointAt(u);
      const tan = this.curve.getTangentAt(u).normalize();
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      let curvature = 0;
      if (prevTan) {
        const cross = prevTan.x * tan.z - prevTan.z * tan.x;
        const dot = prevTan.x * tan.x + prevTan.z * tan.z;
        curvature = Math.atan2(cross, dot) / ds;
      }
      out.push({ p, tan, side, s: i * ds, curvature, y: p.y });
      prevTan = tan;
    }
    out[0].curvature = out[out.length - 1].curvature;
    return out;
  }

  findStart() {
    let best = 0; let bestD = 1e9;
    for (let i = 0; i < this.N; i++) {
      const p = this.samples[i].p;
      const d = (p.x - START.x) ** 2 + (p.z - START.z) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return this.samples[best].s;
  }

  // index of the sample nearest to a world position; y keeps a bridge and the road under it apart
  nearest(x, z, y) {
    let best = 0; let bestD = 1e18; let bestFlat = 1e18;
    for (let i = 0; i < this.N; i++) {
      const p = this.samples[i].p;
      const dx = x - p.x; const dz = z - p.z;
      const flat = dx * dx + dz * dz;
      const dy = y === undefined ? 0 : y - p.y;
      const d = flat + dy * dy * 4;
      if (d < bestD) { bestD = d; bestFlat = flat; best = i; }
    }
    const sm = this.samples[best];
    const lateral = (x - sm.p.x) * sm.side.x + (z - sm.p.z) * sm.side.z;
    return { i: best, sample: sm, lateral, distance: Math.sqrt(bestFlat) };
  }

  sampleAtS(s) {
    const norm = ((s % this.length) + this.length) % this.length;
    const f = (norm / this.length) * this.N;
    const i = Math.floor(f) % this.N;
    const a = this.samples[i];
    const b = this.samples[(i + 1) % this.N];
    const t = f - Math.floor(f);
    return {
      p: a.p.clone().lerp(b.p, t),
      tan: a.tan.clone().lerp(b.tan, t).normalize(),
      side: a.side.clone().lerp(b.side, t).normalize(),
      curvature: a.curvature * (1 - t) + b.curvature * t,
      s: norm,
    };
  }

  /** distance around the lap, from the finish line, in [0,length) */
  raceProgress(x, z, y) {
    const n = this.nearest(x, z, y);
    return { s: (n.sample.s - this.startS + this.length) % this.length, lateral: n.lateral, i: n.i };
  }

  terrainHeight(x, z) {
    // flattened crest under the road, falling away to coastal benches and the sea
    let bestD = 1e9; let ty = 0; let lowY = Infinity;
    const carve = this.half + 13;
    for (let i = 0; i < this.N; i += 5) {
      const p = this.samples[i].p;
      const dx = x - p.x; const dz = z - p.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; ty = p.y; }
      if (d < carve * carve && p.y < lowY) lowY = p.y;
    }
    // a lower road passing under a higher one keeps its cutting open
    if (lowY < ty - 4) ty = lowY;
    const d = Math.sqrt(bestD);
    let h;
    if (d < 14) h = ty - 0.3;
    else {
      h = ty - 0.3 - (d - 14) * 0.052;
      h += noise2(x * 0.045, z * 0.045) * Math.min(7.5, (d - 14) * 0.28);
      h += noise2(x * 0.012 + 4, z * 0.012) * Math.min(11, (d - 30) * 0.16);
      if (h < -6.4) h = -6.4 + noise2(x * 0.2, z * 0.2) * 0.25;
    }
    // the open sea to the east and south
    if (x > 430 || z > 360 || x < -330 || z < -320) h = Math.min(h, -6.8);
    return h;
  }

  build(scene, renderer) {
    const g = this.group;

    // ---- road / shoulder / kerbs ----
    const asphalt = makeAsphalt(); asphalt.repeat.set(1, 1);
    const road = this.ribbon(-this.half, this.half, 0.02, asphalt, 0.94, 12);
    road.name = 'asphalt';
    g.add(road);

    const gravel = makeGravel();
    const shoulderMat = new THREE.MeshStandardMaterial({ map: gravel, roughness: 0.98, color: 0x9e9788 });
    g.add(this.ribbon(this.half, this.half + WORLD.shoulderWidth, -0.01, gravel, 0.98, 9, shoulderMat));
    g.add(this.ribbon(-this.half, -this.half - WORLD.shoulderWidth, -0.01, gravel, 0.98, 9, shoulderMat));

    const kerbTex = makeKerb();
    const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.8 });
    g.add(this.ribbon(this.half - 0.05, this.half + 1.05, 0.045, kerbTex, 0.8, 2.2, kerbMat));
    g.add(this.ribbon(-this.half + 0.05, -this.half - 1.05, 0.045, kerbTex, 0.8, 2.2, kerbMat));

    this.buildBarriers();
    this.buildTerrain();
    this.buildOcean();
    this.buildStart();
    this.buildGrandstand();
    this.buildStartVillage();
    this.buildLighthouse();
    this.buildRockArch();
    this.buildBillboards();
    this.buildTrees();
    this.buildRocks();
    this.buildMountains();
    this.buildTireWalls();

    // minimap outline
    this.mapPath = this.samples.filter((_, i) => i % 6 === 0).map((s) => ({ x: s.p.x, z: s.p.z }));
  }

  ribbon(inner, outer, lift, texture, roughness, vScale, material = null) {
    if (inner > outer) { const t = inner; inner = outer; outer = t; }
    const N = this.N;
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= N; i++) {
      const sm = this.samples[i % N];
      const p0 = sm.p.clone().addScaledVector(sm.side, inner);
      const p1 = sm.p.clone().addScaledVector(sm.side, outer);
      pos.push(p0.x, p0.y + lift, p0.z, p1.x, p1.y + lift, p1.z);
      const v = sm.s / vScale;
      uv.push(0, v, 1, v);
      if (i < N) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = material ?? new THREE.MeshStandardMaterial({ map: texture, roughness, metalness: 0.02 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  buildBarriers() {
    const tex = makeBarrier();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.FrontSide });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x39434b, roughness: 0.45, metalness: 0.7, side: THREE.DoubleSide });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x8b8b84, roughness: 0.9, side: THREE.DoubleSide });
    for (const sign of [1, -1]) {
      const pos = [];
      const uv = [];
      const idx = [];
      const capPos = [];
      const capIdx = [];
      const railPos = [];
      const railIdx = [];
      for (let i = 0; i <= this.N; i++) {
        const sm = this.samples[i % this.N];
        const p = sm.p.clone().addScaledVector(sm.side, this.wall * sign);
        const u = (sign > 0 ? -sm.s : sm.s) / 5.5;
        // vertical wall face
        pos.push(p.x, p.y - 0.12, p.z, p.x, p.y + 0.92, p.z);
        uv.push(u, 0, u, 1);
        // top cap
        const inP = p.clone().addScaledVector(sm.side, -0.22 * sign);
        const outP = p.clone().addScaledVector(sm.side, 0.22 * sign);
        capPos.push(inP.x, p.y + 0.92, inP.z, outP.x, p.y + 0.92, outP.z);
        // steel rail
        const railP = p.clone().addScaledVector(sm.side, -0.24 * sign);
        railPos.push(railP.x, p.y + 1.02, railP.z, railP.x, p.y + 1.16, railP.z);
        if (i < this.N) {
          const a = i * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          capIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          railIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const make = (p2, i2, material) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3));
        geo.setIndex(i2);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
      };
      const wallGeo = new THREE.BufferGeometry();
      wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      wallGeo.setIndex(idx);
      wallGeo.computeVertexNormals();
      if (sign < 0) {
        const idx2 = [];
        for (let i = 0; i < idx.length; i += 3) idx2.push(idx[i], idx[i + 2], idx[i + 1]);
        wallGeo.setIndex(idx2);
        wallGeo.computeVertexNormals();
      }
      const wall = new THREE.Mesh(wallGeo, mat);
      wall.castShadow = wall.receiveShadow = true;
      this.group.add(wall);
      make(capPos, capIdx, capMat);
      make(railPos, railIdx, railMat);
    }
  }

  buildTerrain() {
    const sizeX = 860; const sizeZ = 820;
    const cx = 90; const cz = 30;
    const seg = 106;
    const geo = new THREE.PlaneGeometry(sizeX, sizeZ, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx;
      const z = pos.getZ(i) + cz;
      const y = this.terrainHeight(x, z);
      pos.setX(i, x); pos.setZ(i, z); pos.setY(i, y);
      // colour by height and slope: grass over rock, sand at the shore
      const n = noise2(x * 0.03, z * 0.03) * 0.5 + 0.5;
      if (y < -5.6) c.setRGB(0.42, 0.38, 0.30);
      else if (y < -2) c.setRGB(0.36 + n * 0.09, 0.33 + n * 0.07, 0.26 + n * 0.05);
      else c.setRGB(0.27 + n * 0.12, 0.32 + n * 0.11, 0.16 + n * 0.05);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const detail = makeGroundDetail();
    detail.repeat.set(90, 90);
    const mat = new THREE.MeshStandardMaterial({
      map: detail, vertexColors: true, roughness: 1, metalness: 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.terrainMesh = mesh;
  }

  buildOcean() {
    const water = makeWater();
    water.repeat.set(70, 70);
    const geo = new THREE.PlaneGeometry(2600, 2600, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: water, color: 0x8fb9c9, roughness: 0.18, metalness: 0.35,
      envMapIntensity: 1.4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(260, -6.5, 160);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.water = water;
    this.ocean = mesh;
  }

  buildStart() {
    const sm = this.sampleAtS(this.startS);
    const yaw = Math.atan2(sm.tan.x, sm.tan.z);
    const group = new THREE.Group();
    group.position.copy(sm.p);
    group.position.y = sm.p.y + 0.02;
    group.rotation.y = yaw;
    this.group.add(group);

    const checker = makeChecker();
    checker.repeat.set(10, 2);
    const lineMat = new THREE.MeshStandardMaterial({ map: checker, roughness: 0.85 });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(this.half * 2, 3.2), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.13;
    line.material.polygonOffset = true;
    line.material.polygonOffsetFactor = -3;
    line.material.polygonOffsetUnits = -3;
    line.receiveShadow = true;
    group.add(line);

    const roadText = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 3.4),
      new THREE.MeshBasicMaterial({ map: makeRoadText('FINISH'), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5 }),
    );
    roadText.rotation.x = -Math.PI / 2;
    roadText.rotation.z = Math.PI;
    roadText.position.set(0, 0.16, -12);
    group.add(roadText);

    // start grid boxes
    const gridMat = new THREE.MeshBasicMaterial({ color: 0xe8e2d5, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 6; i++) {
      const z = -8 - i * 9;
      for (const x of [-2.5, 2.5]) {
        const box = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.16), gridMat);
        box.rotation.x = -Math.PI / 2;
        box.position.set(x, 0.05, z);
        group.add(box);
      }
    }

    // gantry towers and truss
    const steel = new THREE.MeshStandardMaterial({ color: 0x22282e, roughness: 0.45, metalness: 0.8 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xffb23f, roughness: 0.5, metalness: 0.3 });
    for (const x of [-(this.half + 1.8), this.half + 1.8]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.85, 8.2, 0.85), steel);
      tower.position.set(x, 4.1, 0);
      tower.castShadow = true;
      group.add(tower);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 2.2), trim);
      foot.position.set(x, 0.25, 0);
      group.add(foot);
    }
    const beamA = new THREE.Mesh(new THREE.BoxGeometry(this.half * 2 + 4.5, 0.36, 0.36), steel);
    beamA.position.y = 8.0; group.add(beamA);
    const beamB = beamA.clone(); beamB.position.y = 8.8; group.add(beamB);
    for (let i = 0; i < 12; i++) {
      const x = -(this.half + 2) + (i / 11) * (this.half * 2 + 4);
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), steel);
      diag.position.set(x, 8.4, 0); diag.rotation.z = i % 2 ? 0.7 : -0.7;
      group.add(diag);
    }
    const bannerTex = makeBanner();
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(this.half * 2 + 2.8, 2.55),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x2a1a06, emissiveIntensity: 0.25 }),
    );
    banner.position.set(0, 6.35, -0.05);
    banner.rotation.y = Math.PI;
    group.add(banner);

    // starting lights
    this.startLights = [];
    for (let i = 0; i < 5; i++) {
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x330a06, emissive: 0xff2200, emissiveIntensity: 0.8 }),
      );
      lamp.position.set(-2 + i, 4.55, -0.3);
      group.add(lamp);
      this.startLights.push(lamp);
    }

    // pit wall and start marshal post
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xdad5c9, roughness: 0.9 });
    const pit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 70), wallMat);
    pit.position.set(-(this.half + 4.2), 0.55, -32);
    pit.castShadow = true;
    group.add(pit);
  }

  buildGrandstand() {
    const s = this.startS - 52;
    const sm = this.sampleAtS(s);
    const yaw = Math.atan2(sm.tan.x, sm.tan.z);
    const group = new THREE.Group();
    const side = sm.side.clone().multiplyScalar(-(this.half + 27));
    group.position.copy(sm.p).add(side);
    group.rotation.y = yaw + Math.PI / 2;
    this.group.add(group);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(46, 3, 16),
      new THREE.MeshStandardMaterial({ color: 0x5b6066, roughness: 0.9 }),
    );
    base.position.y = 1.5; base.castShadow = base.receiveShadow = true;
    group.add(base);

    const crowd = makeCrowd();
    crowd.repeat.set(5, 1);
    for (let i = 0; i < 5; i++) {
      const stepMat = new THREE.MeshStandardMaterial({
        map: i === 2 ? crowd : null, color: i === 2 ? 0xffffff : 0x8b8f94, roughness: 0.95,
      });
      const step = new THREE.Mesh(new THREE.BoxGeometry(44, 1.15, 2.6), stepMat);
      step.position.set(0, 3.4 + i * 1.1, -6 + i * 2.4);
      step.castShadow = step.receiveShadow = true;
      group.add(step);
      if (i !== 2) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(44, 0.08, 0.1), new THREE.MeshStandardMaterial({ color: 0x9da5ab }));
        rail.position.set(0, 4.0 + i * 1.1, -4.8 + i * 2.4);
        group.add(rail);
      }
    }
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(48, 0.35, 19),
      new THREE.MeshStandardMaterial({ color: 0x333a41, roughness: 0.5, metalness: 0.5 }),
    );
    roof.position.y = 11.2; roof.rotation.x = -0.06; roof.castShadow = true;
    group.add(roof);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(48, 0.45, 0.5), new THREE.MeshStandardMaterial({ color: 0xffb23f }));
    roofTrim.position.set(0, 11.1, -10.3);
    group.add(roofTrim);
    for (const x of [-22, 0, 22]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 11, 0.4), new THREE.MeshStandardMaterial({ color: 0x2c3238 }));
      post.position.set(x, 5.5, -9.5);
      group.add(post);
    }
    // flags
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xffb23f, side: THREE.DoubleSide, roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 6), new THREE.MeshStandardMaterial({ color: 0x9aa3aa }));
      pole.position.set(-20 + i * 8, 14, 8);
      group.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2, 4, 2), flagMat);
      flag.position.set(-19 + i * 8, 16.2, 8);
      flag.rotation.y = Math.PI / 2;
      group.add(flag);
    }
  }


  buildStartVillage() {
    // A pit lane and a second grandstand frame the start/finish straight.
    const stand = this.sampleAtS(this.startS + 30);
    const syaw = Math.atan2(stand.tan.x, stand.tan.z);
    const standGroup = new THREE.Group();
    standGroup.position.copy(stand.p).addScaledVector(stand.side, this.half + 27);
    standGroup.rotation.y = syaw + Math.PI / 2;
    this.group.add(standGroup);
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(52, 2.4, 17), new THREE.MeshStandardMaterial({ color: 0x555b60, roughness: 0.9 }));
    standBase.position.y = 1.2; standBase.castShadow = standBase.receiveShadow = true; standGroup.add(standBase);
    const crowdTex = makeCrowd(); crowdTex.repeat.set(6, 1);
    const crowd = new THREE.Mesh(new THREE.PlaneGeometry(50, 7.4), new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 1, side: THREE.DoubleSide }));
    crowd.position.set(0, 5.8, -8.2); standGroup.add(crowd);
    for (let i = 0; i < 4; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(50, 1.2, 2.4), new THREE.MeshStandardMaterial({ color: 0x7c8287, roughness: 0.95 }));
      step.position.set(0, 2.7 + i * 1.25, -6.0 + i * 2.6);
      step.castShadow = step.receiveShadow = true; standGroup.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(54, 0.4, 20), new THREE.MeshStandardMaterial({ color: 0x2f363c, metalness: 0.4, roughness: 0.5 }));
    roof.position.y = 11.0; roof.castShadow = true; standGroup.add(roof);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(54, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: 0xffb23f }));
    trim.position.set(0, 10.9, -9.9); standGroup.add(trim);
    for (const x of [-24, 0, 24]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 10, 0.45), new THREE.MeshStandardMaterial({ color: 0x2c3238 }));
      post.position.set(x, 5.2, -8.9); standGroup.add(post);
    }

    const pit = this.sampleAtS(this.startS + 26);
    const pyaw = Math.atan2(pit.tan.x, pit.tan.z);
    const pitGroup = new THREE.Group();
    pitGroup.position.copy(pit.p).addScaledVector(pit.side, -(this.half + 26));
    pitGroup.rotation.y = pyaw + Math.PI / 2;
    this.group.add(pitGroup);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(66, 4.4, 12), new THREE.MeshStandardMaterial({ color: 0x9a9d9a, roughness: 0.85 }));
    wall.position.y = 2.2; wall.castShadow = wall.receiveShadow = true; pitGroup.add(wall);
    const pitRoof = new THREE.Mesh(new THREE.BoxGeometry(68, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0x353c42, metalness: 0.4, roughness: 0.5 }));
    pitRoof.position.y = 4.6; pitRoof.castShadow = true; pitGroup.add(pitRoof);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x1b2025, metalness: 0.3, roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x2c4b60, metalness: 0.4, roughness: 0.2, emissive: 0x0c1b24 });
    for (let i = 0; i < 8; i++) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.1, 0.18), doorMat);
      door.position.set(-27 + i * 7.7, 1.65, -6.12);
      pitGroup.add(door);
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(64, 0.85, 0.14), glassMat);
    band.position.set(0, 3.9, -6.15); pitGroup.add(band);
    const signTex = makeBillboard('PIT LANE', 'CINDER COAST', '#ffb23f');
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.2), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x151008 }));
    sign.position.set(0, 5.5, -6.2); sign.rotation.y = Math.PI; pitGroup.add(sign);
    for (const x of [-30, 30]) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.5, 0.3), new THREE.MeshStandardMaterial({ color: 0x2c3238 }));
      mast.position.set(x, 5.2, -6.2); pitGroup.add(mast);
    }
  }

  buildLighthouse() {
    const s = this.startS + this.length * 0.46;
    const sm = this.sampleAtS(s);
    const side = sm.side.clone().multiplyScalar(this.half + 30);
    const pos = sm.p.clone().add(side);
    const ground = this.terrainHeight(pos.x, pos.z);
    const group = new THREE.Group();
    group.position.set(pos.x, Math.max(ground, sm.p.y - 6), pos.z);
    this.group.add(group);
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(11, 0),
      new THREE.MeshStandardMaterial({ color: 0x6f6a5e, roughness: 1, flatShading: true }),
    );
    rock.scale.set(1.2, 0.72, 1.1);
    rock.position.y = 2.5; rock.castShadow = rock.receiveShadow = true;
    group.add(rock);

    const red = new THREE.MeshStandardMaterial({ color: 0xb8392e, roughness: 0.75 });
    const white = new THREE.MeshStandardMaterial({ color: 0xe4dfd2, roughness: 0.8 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.1, 3.2, 18), white);
    base.position.y = 6.2; base.castShadow = true; group.add(base);
    let y = 7.8;
    for (let i = 0; i < 5; i++) {
      const h = 3.3;
      const r0 = 3.05 - i * 0.18;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 + 0.16, h, 18), i % 2 ? white : red);
      seg.position.y = y + h / 2; seg.castShadow = true;
      group.add(seg);
      y += h;
    }
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.5, 18), new THREE.MeshStandardMaterial({ color: 0x24292e, metalness: 0.6, roughness: 0.4 }));
    deck.position.y = y + 0.25; group.add(deck);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 2.2, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xffe3a0, emissive: 0xffcf70, emissiveIntensity: 2.2, side: THREE.DoubleSide }),
    );
    glass.position.y = y + 1.35; group.add(glass);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.7, 16), red);
    cap.position.y = y + 3.2; cap.castShadow = true; group.add(cap);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0x22262a, metalness: 0.8 }));
    finial.position.y = y + 4.2; group.add(finial);

    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe6ab, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(5, 55, 14, 1, true), beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(23, y + 1.4, 0);
    group.add(beam);
    const light = new THREE.PointLight(0xffd27a, 30, 60, 2);
    light.position.y = y + 1.4;
    group.add(light);
    this.beacon = { beam, light, baseY: y + 1.4, group };
    this.landmarks.push(group);
  }

  buildRockArch() {
    const s = this.startS + this.length * 0.2;
    const sm = this.sampleAtS(s);
    const yaw = Math.atan2(sm.tan.x, sm.tan.z);
    const group = new THREE.Group();
    group.position.copy(sm.p);
    group.rotation.y = yaw;
    this.group.add(group);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x74695a, roughness: 1, flatShading: true });
    for (const x of [-(this.half + 3.4), this.half + 3.4]) {
      const pillar = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2, 1), rockMat);
      pillar.scale.set(0.95, 2.6, 1.1);
      pillar.position.set(x, 7.8, 0);
      pillar.castShadow = pillar.receiveShadow = true;
      group.add(pillar);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(this.half + 3.4, 1.5, 8, 28, Math.PI), rockMat);
    arch.position.y = 12.6;
    arch.castShadow = true;
    group.add(arch);
    // vegetation on the arch
    const ivy = new THREE.MeshStandardMaterial({ color: 0x42552b, roughness: 1, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.8, 0), ivy);
      const a = Math.random() * Math.PI;
      leaf.position.set(Math.cos(a) * (this.half + 3.4), 12.6 + Math.sin(a) * (this.half + 3.4), (Math.random() - 0.5) * 2);
      group.add(leaf);
    }
  }

  buildBillboards() {
    const marks = [
      [0.07, 'APEX TYRES', 'GRIP WITHOUT LIMITS', '#ffb23f'],
      [0.3, 'NITRO FUEL', 'BURN CLEANER', '#48c7ff'],
      [0.58, 'COASTLINE MOTORS', 'BUILT ON THE COAST', '#ff6b3d'],
      [0.83, 'CINDER COAST', 'COASTAL CLASH', '#ffb23f'],
    ];
    for (const [frac, title, sub, accent] of marks) {
      const sm = this.sampleAtS(this.startS + this.length * frac);
      const sign = new THREE.Group();
      const off = sm.side.clone().multiplyScalar(this.half + 7);
      sign.position.copy(sm.p).add(off);
      sign.position.y = sm.p.y;
      const toTrack = sm.p.clone().sub(sign.position);
      sign.rotation.y = Math.atan2(toTrack.x, toTrack.z);
      const tex = makeBillboard(title, sub, accent);
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(8.4, 4.2),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, side: THREE.DoubleSide, emissive: 0x111111 }),
      );
      panel.position.y = 5.6; panel.castShadow = true;
      sign.add(panel);
      for (const x of [-3.2, 3.2]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.6, 0.22), new THREE.MeshStandardMaterial({ color: 0x30363b, metalness: 0.6, roughness: 0.5 }));
        pole.position.set(x, 2.8, 0); pole.castShadow = true;
        sign.add(pole);
      }
      this.group.add(sign);
    }
  }

  buildTrees() {
    const rnd = mulberry32(77123);
    const spots = [];
    for (let i = 0; i < 390; i++) {
      const sm = this.samples[Math.floor(rnd() * this.N)];
      const dist = this.half + 7 + rnd() * 68;
      const sign = rnd() < 0.5 ? 1 : -1;
      const p = sm.p.clone().addScaledVector(sm.side, dist * sign);
      p.x += (rnd() - 0.5) * 14; p.z += (rnd() - 0.5) * 14;
      const y = this.terrainHeight(p.x, p.z);
      if (y < -3.2) continue;
      const near = this.nearest(p.x, p.z);
      if (near.distance < this.half + 5.5) continue;
      if (Math.hypot(p.x - START.x, p.z - (START.z - 25)) < 32) continue;
      spots.push({ x: p.x, y, z: p.z, s: 0.65 + rnd() * 1.25, rot: rnd() * Math.PI * 2 });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 2.6, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2b, roughness: 1 });
    const leafGeo = new THREE.IcosahedronGeometry(1.45, 1);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x6b7d52, roughness: 1, flatShading: false });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, spots.length * 4);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    spots.forEach((sp, i) => {
      q.setFromAxisAngle(UP, sp.rot);
      m.compose(new THREE.Vector3(sp.x, sp.y + 1.3 * sp.s, sp.z), q, new THREE.Vector3(sp.s, sp.s, sp.s));
      trunks.setMatrixAt(i, m);
      const dark = 0.11 + Math.random() * 0.10;
      col.setRGB(dark * 0.58, dark + 0.055, dark * 0.32);
      const blobs = [
        [0, 3.5, 0, 1.15, 1.0, 1.15],
        [-1.0, 4.7, 0.5, 0.9, 0.85, 0.9],
        [0.95, 4.4, -0.45, 0.85, 0.8, 0.85],
        [0.1, 5.7, 0.15, 0.7, 0.7, 0.7],
      ];
      blobs.forEach((b, k) => {
        const cc = col.clone().multiplyScalar(0.9 + k * 0.055);
        leaves.setColorAt(i * 4 + k, cc);
        m.compose(new THREE.Vector3(sp.x + b[0] * sp.s, sp.y + b[1] * sp.s, sp.z + b[2] * sp.s), q, new THREE.Vector3(sp.s * b[3], sp.s * b[4], sp.s * b[5]));
        leaves.setMatrixAt(i * 4 + k, m);
      });
    });
    trunks.castShadow = true; leaves.castShadow = true; leaves.receiveShadow = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    this.group.add(trunks, leaves);
  }

  buildRocks() {
    const rnd = mulberry32(4411);
    const count = 110;
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    let n = 0;
    for (let i = 0; i < count * 3 && n < count; i++) {
      const sm = this.samples[Math.floor(rnd() * this.N)];
      const dist = this.half + 9 + rnd() * 90;
      const p = sm.p.clone().addScaledVector(sm.side, dist * (rnd() < 0.5 ? 1 : -1));
      const y = this.terrainHeight(p.x, p.z);
      if (y < -5.4) continue;
      const s = 0.6 + rnd() * 2.2;
      q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3));
      m.compose(new THREE.Vector3(p.x, y + s * 0.35, p.z), q, new THREE.Vector3(s, s * 0.8, s * 1.2));
      mesh.setMatrixAt(n, m);
      const g = 0.36 + rnd() * 0.14;
      col.setRGB(g, g * 0.95, g * 0.86);
      mesh.setColorAt(n, col);
      n++;
    }
    mesh.count = n;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  buildMountains() {
    // A distant coastal ridge: two jagged rings, faded by the fog, so the horizon
    // reads as mountains instead of a wall of polygons.
    const rings = [
      { r: 1320, base: 24, amp: 44, colour: 0x8fa2aa, seg: 112 },
      { r: 980, base: 10, amp: 30, colour: 0x748a83, seg: 96 },
      { r: 720, base: -2, amp: 18, colour: 0x657a6f, seg: 80 },
    ];
    for (const ring of rings) {
      const pos = [];
      const idx = [];
      const rnd = mulberry32(ring.r);
      for (let i = 0; i <= ring.seg; i++) {
        const a = (i / ring.seg) * Math.PI * 2;
        const h = ring.base + Math.sin(a * 5.3) * ring.amp * 0.4
          + Math.sin(a * 2.1 + 1.7) * ring.amp * 0.5
          + Math.sin(a * 11.7) * ring.amp * 0.12
          + rnd() * ring.amp * 0.2;
        const x = Math.cos(a) * ring.r;
        const z = Math.sin(a) * ring.r;
        pos.push(x, -14, z, x, Math.max(2, h), z);
        if (i < ring.seg) {
          const k = i * 2;
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({ color: ring.colour, side: THREE.DoubleSide, fog: true });
      const mesh = new THREE.Mesh(geo, mat);
      this.group.add(mesh);
    }
  }

  buildTireWalls() {
    const hairpin = this.startS + this.length * 0.47;
    const sm = this.sampleAtS(hairpin);
    const red = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.95 });
    for (let i = -4; i <= 4; i++) {
      const p = sm.p.clone().addScaledVector(sm.tan, i * 2.4).addScaledVector(sm.side, this.half + 1.9);
      for (let k = 0; k < 4; k++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.12, 6, 12), k === 1 ? red : dark);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(p.x, sm.p.y + 0.13 + k * 0.23, p.z);
        tire.castShadow = true;
        this.group.add(tire);
      }
    }
  }

  update(dt) {
    if (this.water) this.water.offset.x += dt * 0.004;
    if (this.beacon) {
      this.beacon.beam.rotation.y += dt * 0.7;
      this.beacon.light.intensity = 24 + Math.sin(performance.now() * 0.003) * 6;
    }
  }
}
