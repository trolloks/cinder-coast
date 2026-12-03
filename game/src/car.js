// Car construction. The body is an extruded side profile with cut wheel arches, so the
// silhouette reads as a car from any angle; panels and wheels can tear off, and the hull
// keeps a deformable copy of its vertices for crash damage.
import * as THREE from 'three';
import { makeRoundel } from './textures.js';

function paintMaterial(colour) {
  return new THREE.MeshStandardMaterial({
    color: colour, metalness: 0.12, roughness: 0.52, envMapIntensity: 0.7,
  });
}

function darkMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0x090b0e, metalness: 0.15, roughness: 0.62 });
}

function glassMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x020507, metalness: 0.0, roughness: 0.55, envMapIntensity: 0.05, side: THREE.DoubleSide,
  });
}

function profileShape(L, H, klass) {
  const front = L / 2;
  const wheelZ = L * (klass === 'MUSCLE' ? 0.335 : 0.32);
  const roofY = H;
  const beltY = H * 0.66;
  const deckY = H * (klass === 'MUSCLE' ? 0.72 : 0.68);
  const noseY = H * 0.48;
  const shape = new THREE.Shape();
  const wheelR = 0.54;
  const floor = H * 0.17;

  shape.moveTo(front, floor);
  shape.lineTo(front + 0.01, noseY * 0.88);
  shape.lineTo(front * 0.86, noseY);
  if (klass === 'MUSCLE') {
    shape.lineTo(front * 0.55, beltY * 0.96);
    shape.lineTo(front * 0.30, beltY);
    shape.lineTo(front * 0.17, roofY * 0.94);
    shape.lineTo(-front * 0.24, roofY);
    shape.lineTo(-front * 0.42, roofY * 0.99);
    shape.lineTo(-front * 0.70, beltY * 1.02);
    shape.lineTo(-front * 0.92, deckY);
  } else if (klass === 'RALLY') {
    shape.lineTo(front * 0.8, beltY * 0.92);
    shape.lineTo(front * 0.42, beltY);
    shape.lineTo(front * 0.12, roofY);
    shape.lineTo(-front * 0.42, roofY);
    shape.lineTo(-front * 0.76, beltY * 1.02);
    shape.lineTo(-front * 0.94, deckY);
  } else {
    shape.lineTo(front * 0.74, beltY * 0.80);
    shape.lineTo(front * 0.46, beltY * 0.92);
    shape.lineTo(front * 0.18, roofY * 0.90);
    shape.lineTo(-front * 0.16, roofY);
    shape.lineTo(-front * 0.45, roofY * 0.97);
    shape.lineTo(-front * 0.72, beltY * 1.00);
    shape.lineTo(-front * 0.90, deckY);
  }
  shape.lineTo(-front, deckY * 0.82);
  shape.lineTo(-front - 0.01, floor);
  // rear wheel arch, then the floor, then the front wheel arch
  shape.lineTo(-wheelZ - wheelR, floor);
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI;
    shape.lineTo(-wheelZ + Math.cos(a) * wheelR, floor + Math.sin(a) * wheelR);
  }
  shape.lineTo(wheelZ - wheelR, floor);
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI;
    shape.lineTo(wheelZ + Math.cos(a) * wheelR, floor + Math.sin(a) * wheelR);
  }
  shape.lineTo(front, floor);
  return shape;
}

function hullGeometry(spec) {
  const shape = profileShape(spec.length, spec.height, spec.klass);
  const width = spec.width - 0.16;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width, steps: 1, curveSegments: 10,
    bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2 + 0.04, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildCar(spec, options = {}) {
  const colour = options.colour ?? spec.colour;
  const accent = options.accent ?? spec.accent;
  const number = options.number ?? 7;
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const wheelR = spec.klass === 'RALLY' ? 0.37 : 0.35;
  const wheelZ = L * (spec.klass === 'MUSCLE' ? 0.335 : 0.32);
  const floor = H * 0.17;
  const wheelY = wheelR;

  const root = new THREE.Group();
  root.name = `car-${spec.id}-${number}`;
  const paint = paintMaterial(colour);
  const trim = darkMaterial();
  const glass = glassMaterial();

  // ---- body shell ----
  const hullGeo = hullGeometry(spec);
  const hull = new THREE.Mesh(hullGeo, paint);
  hull.castShadow = true;
  hull.receiveShadow = true;
  hull.userData.base = Float32Array.from(hullGeo.attributes.position.array);
  root.add(hull);

  // ---- black rocker panel and underbody ----
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.11, L * 0.44), trim);
  rocker.position.set(0, floor + 0.02, -L * 0.02);
  root.add(rocker);
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, L * 0.34), trim);
    skirt.position.set(sx * (W * 0.47), floor + 0.04, -L * 0.01);
    root.add(skirt);
  }

  // ---- wheel arch trim ----
  const archGeo = new THREE.TorusGeometry(0.55, 0.055, 5, 12, Math.PI);
  for (const sx of [-1, 1]) {
    for (const sz of [1, -1]) {
      const arch = new THREE.Mesh(archGeo, trim);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(sx * (W / 2 - 0.01), floor, sz * wheelZ);
      arch.castShadow = true;
      root.add(arch);
    }
  }

  // ---- glasshouse ----
  const belt = H * 0.63;
  const roofZfront = spec.klass === 'MUSCLE' ? L * 0.10 : spec.klass === 'RALLY' ? L * 0.08 : L * 0.06;
  const roofZrear = spec.klass === 'MUSCLE' ? -L * 0.28 : spec.klass === 'RALLY' ? -L * 0.34 : -L * 0.24;
  // side windows
  for (const sx of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.02, H * 0.26, (roofZfront - roofZrear) * 0.94), trim);
    frame.position.set(sx * (W / 2 + 0.006), belt + H * 0.13, (roofZfront + roofZrear) / 2 - L * 0.01);
    root.add(frame);
    const side = new THREE.Mesh(new THREE.PlaneGeometry((roofZfront - roofZrear) * 0.88, H * 0.21), glass);
    side.position.set(sx * (W / 2 + 0.012), belt + H * 0.135, (roofZfront + roofZrear) / 2 - L * 0.01);
    side.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(side);
    // B pillar
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.024, H * 0.235, 0.055), paint);
    b.position.set(sx * (W / 2 + 0.014), belt + H * 0.125, (roofZfront + roofZrear) / 2 - L * 0.02);
    root.add(b);
  }
  // windshield and rear window, angled over the body
  const wsLen = Math.hypot(roofZfront - L * 0.34, H * 0.30) * 0.86;
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.80, wsLen), glass);
  windshield.position.set(0, H * 0.755, L * 0.13);
  windshield.rotation.x = -0.50;
  root.add(windshield);
  const rearLen = Math.hypot(roofZrear + L * 0.40, H * 0.26);
  const rearWindow = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.74, rearLen), glass);
  rearWindow.position.set(0, H * 0.83, -L * 0.34);
  rearWindow.rotation.x = 0.55;
  root.add(rearWindow);
  // painted roof panel over the glass (the shell's top is already paint; this adds a seam)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, 0.03, (roofZfront - roofZrear) * 0.84), trim);
  roof.position.set(0, H + 0.005, (roofZfront + roofZrear) / 2 - L * 0.015);
  roof.castShadow = true;
  root.add(roof);

  // ---- nose and tail furniture ----
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.07, 0.36), trim);
  splitter.position.set(0, floor + 0.03, L * 0.5);
  root.add(splitter);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.38, H * 0.13, 0.06), trim);
  grille.position.set(0, H * 0.30, L * 0.515);
  root.add(grille);
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfffbe8, emissive: 0xfff3cf, emissiveIntensity: 1.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x5c0f08, emissive: 0xff1e0a, emissiveIntensity: 1.5 });
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.10, 0.05), lightMat);
    lamp.position.set(sx * W * 0.29, H * 0.38, L * 0.525);
    lamp.rotation.z = sx * 0.10;
    root.add(lamp);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.085, 0.05), tailMat);
  tail.position.set(0, H * 0.50, -L * 0.531);
  root.add(tail);
  for (const sx of [-1, 1]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 0.06), tailMat);
    corner.position.set(sx * W * 0.40, H * 0.44, -L * 0.532);
    root.add(corner);
  }
  const rearVent = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, H * 0.16, 0.025), trim);
  rearVent.position.set(0, H * 0.66, -L * 0.523);
  root.add(rearVent);
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(W * 0.76, H * 0.18, 0.02), trim);
  rearPanel.position.set(0, H * 0.37, -L * 0.529);
  root.add(rearPanel);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xe8e4d8 }),
  );
  plate.position.set(0, H * 0.33, -L * 0.541);
  plate.rotation.y = Math.PI;
  root.add(plate);
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.02, 0.12), trim);
    slat.position.set(0, H * 0.735, -L * 0.28 - i * 0.16);
    root.add(slat);
  }
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.12, 0.34), trim);
  diffuser.position.set(0, floor + 0.02, -L * 0.525);
  root.add(diffuser);
  const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a6, metalness: 0.95, roughness: 0.25 });
  for (const sx of [-1, 1]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10, 1, true), exhaustMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(sx * W * 0.33, floor + 0.09, -L * 0.545);
    root.add(ex);
  }

  // ---- mirrors, door handles, roundels, stripes ----
  const mirrors = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), trim);
    arm.position.set(sx * (W * 0.5 + 0.045), belt + H * 0.15, L * 0.075);
    root.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.17), paint);
    mirror.position.set(sx * (W * 0.5 + 0.10), belt + H * 0.15, L * 0.075);
    mirror.castShadow = true;
    mirror.userData.part = sx < 0 ? 'leftMirror' : 'rightMirror';
    root.add(mirror);
    mirrors.push(mirror);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.2), trim);
    handle.position.set(sx * (W * 0.5 + 0.01), belt - H * 0.03, -L * 0.02);
    root.add(handle);
    const doorLine = new THREE.Mesh(new THREE.BoxGeometry(0.012, H * 0.38, 0.012), trim);
    doorLine.position.set(sx * (W * 0.5 + 0.006), H * 0.35, L * 0.09);
    root.add(doorLine);
  }
  const roundelTex = makeRoundel(number, '#ffb23f');
  const roundelMat = new THREE.MeshBasicMaterial({ map: roundelTex, transparent: true });
  for (const sx of [-1, 1]) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), roundelMat);
    badge.position.set(sx * (W / 2 + 0.025), belt - H * 0.15, -L * 0.075);
    badge.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(badge);
  }
  for (const sx of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.42), trim);
    vent.position.set(sx * W * 0.24, H * 0.665, L * 0.18);
    vent.rotation.x = -0.08;
    root.add(vent);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.04, H * 0.11, L * 0.13), trim);
    intake.position.set(sx * (W / 2 + 0.008), H * 0.40, -L * 0.15);
    root.add(intake);
  }
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: accent, metalness: 0.2, roughness: 0.45, clearcoat: 0.3, envMapIntensity: 0.8,
  });
  for (const sx of [-0.17, 0.17]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.015, L * 0.38), stripeMat);
    stripe.position.set(sx * W, H * 0.652, L * 0.13);
    stripe.rotation.x = -0.035;
    root.add(stripe);
    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, (roofZfront - roofZrear) * 0.82), stripeMat);
    roofStripe.position.set(sx, H + 0.022, (roofZfront + roofZrear) / 2 - L * 0.015);
    root.add(roofStripe);
  }

  // ---- spoilers ----
  let spoiler = null;
  if (spec.spoiler === 'wing') {
    spoiler = new THREE.Group();
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.05, 0.46), trim);
    wing.position.y = 0.30;
    wing.castShadow = true;
    spoiler.add(wing);
    for (const sx of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.2), trim);
      strut.position.set(sx * W * 0.35, 0.14, 0);
      spoiler.add(strut);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.44), paint);
      plate.position.set(sx * W * 0.47, 0.30, 0);
      spoiler.add(plate);
    }
    spoiler.position.set(0, H * 0.78, -L * 0.44);
    root.add(spoiler);
  } else if (spec.spoiler === 'roofwing') {
    spoiler = new THREE.Group();
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.055, 0.36), trim);
    wing.position.y = 0.34;
    spoiler.add(wing);
    for (const sx of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.1), trim);
      strut.position.set(sx * W * 0.31, 0.17, 0);
      spoiler.add(strut);
    }
    spoiler.position.set(0, H + 0.02, roofZrear + 0.02);
    root.add(spoiler);
  } else {
    spoiler = new THREE.Group();
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.66, 0.06, 0.26), trim);
    spoiler.add(lip);
    spoiler.position.set(0, H * 0.72, -L * 0.46);
    root.add(spoiler);
  }

  // ---- detachable bumpers, hood, trunk, doors ----
  const panels = {};
  const addPanel = (name, mesh) => {
    mesh.userData.part = name;
    mesh.castShadow = true;
    root.add(mesh);
    panels[name] = mesh;
  };
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.22, 0.28), paint);
  bumperF.position.set(0, H * 0.28, L * 0.5);
  addPanel('frontBumper', bumperF);
  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.24, 0.28), paint);
  bumperR.position.set(0, H * 0.30, -L * 0.53);
  addPanel('rearBumper', bumperR);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.035, L * 0.22), paint);
  hood.position.set(0, H * 0.635, L * 0.25);
  hood.rotation.x = -0.08;
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(W * 0.3, 0.02, L * 0.1), trim);
  hoodVent.position.set(0, 0.03, -0.1);
  hood.add(hoodVent);
  addPanel('hood', hood);
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.035, L * 0.15), paint);
  trunk.position.set(0, H * 0.705, -L * 0.36);
  addPanel('trunk', trunk);
  for (const sx of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.035, H * 0.34, L * 0.22), paint);
    door.position.set(sx * (W / 2 + 0.012), H * 0.40, -L * 0.04);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.02, H * 0.13, L * 0.15), glass);
    doorGlass.position.set(0, H * 0.2, -0.05);
    door.add(doorGlass);
    addPanel(sx < 0 ? 'leftDoor' : 'rightDoor', door);
  }
  panels.spoiler = spoiler;

  // ---- wheels ----
  const wheels = [];
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.95, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc4c9ce, metalness: 0.95, roughness: 0.2 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.7, roughness: 0.4 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd33a24, metalness: 0.3, roughness: 0.5 });
  for (const sx of [-1, 1]) {
    for (const sz of [1, -1]) {
      const container = new THREE.Group();
      const spin = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.29, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      spin.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.64, wheelR * 0.64, 0.31, 18), rimMat);
      rim.rotation.z = Math.PI / 2;
      spin.add(rim);
      for (let k = 0; k < 5; k++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.065, wheelR * 1.05), rimMat);
        spoke.rotation.x = (k / 5) * Math.PI;
        spin.add(spoke);
      }
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.5, wheelR * 0.5, 0.035, 16), brakeMat);
      disc.rotation.z = Math.PI / 2;
      spin.add(disc);
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.16), caliperMat);
      caliper.position.set(0, wheelR * 0.2, -wheelR * 0.5);
      spin.add(caliper);
      container.add(spin);
      container.position.set(sx * (W / 2 - 0.005), wheelY, sz * wheelZ);
      root.add(container);
      wheels.push({ container, spin, front: sz > 0, sx, radius: wheelR, attached: true });
    }
  }

  root.userData.car = true;
  return {
    root, spec, colour, accent, number,
    hull, panels, wheels, paint, trim, glass,
    tailLights: tailMat, headLights: lightMat,
    wheelBase: wheelZ * 2,
    trackWidth: W,
    hullY: H * 0.5,
    damage: 0,
  };
}

// Push the hull vertices in at a local impact point; the dent stays for the rest of the race.
export function crumpleHull(car, worldPoint, worldDir, radius, strength) {
  const mesh = car.hull;
  mesh.updateWorldMatrix(true, false);
  const local = mesh.worldToLocal(worldPoint.clone());
  const q = mesh.getWorldQuaternion(new THREE.Quaternion()).invert();
  const dir = worldDir.clone().applyQuaternion(q).normalize();
  const base = mesh.userData.base;
  const pos = mesh.geometry.attributes.position;
  const arr = pos.array;
  for (let i = 0; i < arr.length; i += 3) {
    const bx = base[i]; const by = base[i + 1]; const bz = base[i + 2];
    const dx = bx - local.x; const dy = by - local.y; const dz = bz - local.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > radius) continue;
    const f = Math.pow(1 - d / radius, 1.6);
    const k = strength * f;
    arr[i] = bx - dir.x * k + (Math.random() - 0.5) * k * 0.3;
    arr[i + 1] = by - dir.y * k + (Math.random() - 0.5) * k * 0.3;
    arr[i + 2] = bz - dir.z * k + (Math.random() - 0.5) * k * 0.3;
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  car.paint.color.multiplyScalar(0.99);
}
