// Sky, sun, atmospheric light and a procedural environment map for paint reflections.
import * as THREE from 'three';
import { makeCloud } from './textures.js';

const SUN_DIR = new THREE.Vector3(-0.42, 0.52, -0.75).normalize();

export function buildSky(scene, renderer) {
  scene.fog = new THREE.FogExp2(0xd4dde0, 0.00115);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x173f6b) },
      mid: { value: new THREE.Color(0x6f9fbe) },
      horizon: { value: new THREE.Color(0xf4cfa4) },
      ground: { value: new THREE.Color(0x8a9a99) },
      sunDir: { value: SUN_DIR.clone() },
      sunColor: { value: new THREE.Color(0xfff0cf) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vDir = normalize(world.xyz - cameraPosition);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform vec3 top, mid, horizon, ground, sunColor, sunDir;
      void main() {
        float h = vDir.y;
        vec3 col;
        if (h > 0.0) {
          float a = smoothstep(0.0, 0.42, h);
          float b = smoothstep(0.28, 0.95, h);
          col = mix(horizon, mid, a);
          col = mix(col, top, b);
        } else {
          col = mix(horizon * 0.82, ground, smoothstep(0.0, -0.25, h));
        }
        float d = max(dot(vDir, sunDir), 0.0);
        col += sunColor * (pow(d, 1600.0) * 3.4 + pow(d, 90.0) * 0.20 + pow(d, 12.0) * 0.05);
        // haze band just above the sea
        col = mix(col, vec3(0.80, 0.83, 0.82), smoothstep(0.06, -0.02, h) * 0.45);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 20), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  // --- environment map, built from a tiny lit room of sky and ground ---
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({
    side: THREE.BackSide, color: 0xbcd8e8,
  }));
  envScene.add(envSky);
  const envGround = new THREE.Mesh(new THREE.CircleGeometry(18, 24), new THREE.MeshBasicMaterial({ color: 0x6a5e4a }));
  envGround.rotation.x = -Math.PI / 2;
  envGround.position.y = -1;
  envScene.add(envGround);
  const envSun = new THREE.Mesh(new THREE.CircleGeometry(2.2, 16), new THREE.MeshBasicMaterial({ color: 0xfff2d8 }));
  envSun.position.copy(SUN_DIR).multiplyScalar(17);
  envSun.lookAt(0, 0, 0);
  envScene.add(envSun);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.05).texture;
  scene.environmentIntensity = 0.95;
  pmrem.dispose();

  // --- lights ---
  const sun = new THREE.DirectionalLight(0xffe8c9, 2.8);
  sun.position.set(-140, 190, -150);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 520;
  sun.shadow.camera.left = -90;
  sun.shadow.camera.right = 90;
  sun.shadow.camera.top = 90;
  sun.shadow.camera.bottom = -90;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.35;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight(0xc7e0f2, 0x6b5a44, 1.55);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(0xa8cce8, 0.55);
  fill.position.set(180, 70, 150);
  scene.add(fill);
  const ambient = new THREE.AmbientLight(0xa8c0d4, 0.22);
  scene.add(ambient);

  // --- clouds ---
  const cloudTex = makeCloud();
  const clouds = new THREE.Group();
  for (let i = 0; i < 0; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, opacity: 0.14, depthWrite: false,
      color: 0xfff0e0, fog: false,
    }));
    const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
    const rad = 620 + Math.random() * 420;
    sprite.position.set(Math.cos(ang) * rad, 150 + Math.random() * 170, Math.sin(ang) * rad);
    const s = 260 + Math.random() * 320;
    sprite.scale.set(s, s * 0.42, 1);
    clouds.add(sprite);
  }
  scene.add(clouds);

  const tmp = new THREE.Vector3();
  return {
    sun,
    hemi,
    sky,
    update(dt, focus) {
      // Keep the shadow frustum on the player, and drift the clouds slowly.
      tmp.copy(focus);
      sun.position.set(focus.x - 140, focus.y + 190, focus.z - 150);
      sun.target.position.copy(focus);
      sun.target.updateMatrixWorld();
      clouds.rotation.y += dt * 0.0022;
      for (const c of clouds.children) c.material.opacity = 0.12 + Math.sin(c.position.x * 0.01) * 0.03;
    },
    sunDirection: SUN_DIR,
  };
}
