import * as THREE from 'three';
import { OrbitControls } from '/vendor/three/controls/OrbitControls.js';
import { RoomEnvironment } from '/vendor/three/environments/RoomEnvironment.js';
import { noteName, getMasterSpectrum } from './engine.js';

const FRETS = 18;
const NECK_LEN = 16.5;
const NUT_X = -NECK_LEN / 2;
const BODY_JOIN_X = fretX(14);
const BRIDGE_X = BODY_JOIN_X + 5.65;
const HOLE_X = BODY_JOIN_X + 2.55;
const NECK_W_NUT = 1.95;
const NECK_W_BODY = 2.65;
const INLAYS = [3, 5, 7, 9, 15, 17];

function fretX(f) {
  if (f <= 0) return -NECK_LEN / 2;
  const norm = (1 - Math.pow(2, -f / 18)) / (1 - Math.pow(2, -FRETS / 18));
  return -NECK_LEN / 2 + norm * NECK_LEN;
}

function neckHalfW(x) {
  const t = Math.max(0, Math.min(1, (x - NUT_X) / (BODY_JOIN_X - NUT_X)));
  return (NECK_W_NUT + (NECK_W_BODY - NECK_W_NUT) * t) / 2;
}

function stringZAt(s, x) {
  // s = 0 (high e) at +Z (bottom), s = 5 (low E) at -Z (top)
  const normS = 2.5 - s; // +2.5..-2.5
  const t = Math.max(0, Math.min(1.35, (x - NUT_X) / (BRIDGE_X - NUT_X)));
  const spacingNut = 0.305;
  const spacingBridge = 0.45;
  const sp = spacingNut + (spacingBridge - spacingNut) * Math.min(1, t);
  return normS * sp;
}

function makeSpruceTextures() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#c69358');
  grad.addColorStop(0.5, '#d8aa72');
  grad.addColorStop(1, '#b88248');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bg = b.getContext('2d');
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const grain = Math.sin(y * 0.42) * 0.5 + Math.cos(y * 1.15) * 0.5;
    const alpha = 0.1 + (grain + 1) * 0.09;
    g.fillStyle = grain > 0 ? `rgba(110, 62, 24, ${alpha})` : `rgba(245, 214, 168, ${alpha * 0.65})`;
    g.fillRect(0, y, 512, 1.4);

    const bv = Math.floor(120 + grain * 26);
    bg.fillStyle = `rgb(${bv},${bv},${bv})`;
    bg.fillRect(0, y, 512, 1.6);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function makeRosewoodTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2d1912';
  g.fillRect(0, 0, 512, 128);
  for (let y = 0; y < 128; y += 1.5) {
    const wave = Math.sin(y * 0.18) * 6;
    const tone = 30 + Math.floor((Math.sin(y * 0.31) + 1) * 12);
    g.strokeStyle = `rgba(${tone + 26}, ${Math.floor(tone * 0.58)}, ${Math.floor(tone * 0.36)}, 0.48)`;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 24) {
      g.lineTo(x, y + Math.sin(x * 0.02 + wave * 0.08) * 1.8);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#231b17';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    const y = i * 64;
    const shade = 26 + ((i * 13) % 14);
    g.fillStyle = `rgb(${shade + 10},${shade + 2},${shade - 4})`;
    g.fillRect(0, y + 1, 512, 62);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, y, 512, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

export function createFretboard3D(container, { onPluck, onHover } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    container.innerHTML = '<div class="fb3d-fallback">3D WebGL unavailable on this device — use the interactive 2D tab highway below.</div>';
    return { pluck() {}, setChord() {}, setUpcoming() {}, setCapo() {}, setTuning() {}, setCamera() {}, dispose() {} };
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const getSize = () => ({
    w: Math.max(container.clientWidth || 900, 260),
    h: Math.max(container.clientHeight || 380, 240),
  });
  const s0 = getSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(s0.w, s0.h, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161214);
  scene.fog = new THREE.Fog(0x161214, 28, 56);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.68;

  const camera = new THREE.PerspectiveCamera(34, s0.w / s0.h, 0.1, 100);
  camera.position.set(1.8, 12.2, 17.5);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 7;
  controls.maxDistance = 38;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.target.set(1.5, -0.4, 0);

  // Warm recording-studio lighting
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x241a18, 0.72));
  const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.25);
  keyLight.position.set(6, 16, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 42;
  keyLight.shadow.camera.left = -18;
  keyLight.shadow.camera.right = 18;
  keyLight.shadow.camera.top = 12;
  keyLight.shadow.camera.bottom = -12;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xd9e6ff, 0.75);
  fillLight.position.set(-10, 8, 6);
  scene.add(fillLight);

  const rimLight = new THREE.PointLight(0xffd2a1, 2.2, 30);
  rimLight.position.set(12, 5.5, -6.5);
  scene.add(rimLight);

  // Warm walnut studio floor & soft acoustic backdrop
  const floorTex = makeFloorTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 42),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.76, metalness: 0.08 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -2.65, -2);
  floor.receiveShadow = true;
  scene.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 26),
    new THREE.MeshStandardMaterial({ color: 0x1e1819, roughness: 0.94, metalness: 0.02 }),
  );
  backWall.position.set(0, 9.5, -14);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Realistic left & right near-field studio monitor speakers + acoustic rail beat bar
  const cabMat = new THREE.MeshPhysicalMaterial({ color: 0x141317, roughness: 0.48, metalness: 0.16, clearcoat: 0.25 });
  const cheekWalnutMat = new THREE.MeshPhysicalMaterial({ color: 0x3b2217, roughness: 0.42, clearcoat: 0.45 });
  const baffleMat = new THREE.MeshStandardMaterial({ color: 0x1b1a20, roughness: 0.62, metalness: 0.12 });
  const surroundMat = new THREE.MeshStandardMaterial({ color: 0x0d0c10, roughness: 0.88, metalness: 0.05 });
  const wooferConeMat = new THREE.MeshStandardMaterial({ color: 0x2a2521, roughness: 0.52, metalness: 0.22 });
  const domeMat = new THREE.MeshPhysicalMaterial({ color: 0x16151b, roughness: 0.24, metalness: 0.35, clearcoat: 0.6 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xf4a261, emissive: 0xf4a261, emissiveIntensity: 0.75 });
  const wooferCones = [];

  [-11.8, 14.2].forEach((mx) => {
    const mon = new THREE.Group();
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 3.0), cabMat);
    cab.castShadow = true;
    cab.receiveShadow = true;
    mon.add(cab);

    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.18, 2.94), cheekWalnutMat);
      cheek.position.set(side * 1.78, 0, -0.02);
      cheek.castShadow = true;
      mon.add(cheek);
    });

    const baffle = new THREE.Mesh(new THREE.BoxGeometry(3.08, 4.86, 0.14), baffleMat);
    baffle.position.set(0, 0, 1.5);
    mon.add(baffle);

    // Woofer surround + recessed cone + dust cap
    const surround = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.11, 12, 36), surroundMat);
    surround.position.set(0, -0.62, 1.58);
    mon.add(surround);

    const coneGroup = new THREE.Group();
    coneGroup.position.set(0, -0.62, 1.56);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.34, 0.36, 36, 1, true), wooferConeMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = -0.14;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), domeMat);
    cap.scale.set(1, 1, 0.45);
    cap.position.z = -0.16;
    coneGroup.add(cone, cap);
    mon.add(coneGroup);
    wooferCones.push(coneGroup);

    // Tweeter waveguide + silk dome
    const twGuide = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 10, 28), surroundMat);
    twGuide.position.set(0, 1.28, 1.58);
    const twDome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), domeMat);
    twDome.scale.set(1, 1, 0.52);
    twDome.position.set(0, 1.28, 1.56);
    mon.add(twGuide, twDome);

    // Bass-reflex slot & warm amber power LED
    const port = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.18, 0.16), surroundMat);
    port.position.set(0, -2.02, 1.52);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), ledMat);
    led.position.set(1.18, 2.02, 1.6);
    mon.add(port, led);

    // Acoustic isolation pad seated on the studio floor
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 3.05), surroundMat);
    pad.position.set(0, -2.72, 0);
    pad.receiveShadow = true;
    mon.add(pad);

    mon.position.set(mx, 0.19, -8.8);
    mon.rotation.y = mx < 0 ? 0.28 : -0.28;
    scene.add(mon);
  });

  // Recessed rear beat / spectrum rail between the two studio monitors
  const SPECTRUM_COUNT = 28;
  const spectrumBins = new Uint8Array(64);
  const spectrumBars = [];
  const rail = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.42, 0.85), cabMat);
  rail.position.set(1.2, -2.44, -8.85);
  rail.receiveShadow = true;
  scene.add(rail);

  const barGeo = new THREE.BoxGeometry(0.46, 1, 0.16);
  barGeo.translate(0, 0.5, 0);
  for (let i = 0; i < SPECTRUM_COUNT; i++) {
    const ratio = i / (SPECTRUM_COUNT - 1);
    const col = new THREE.Color().lerpColors(new THREE.Color(0xf4a261), new THREE.Color(0x93c5fd), ratio);
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.22, roughness: 0.34, metalness: 0.2 });
    const bar = new THREE.Mesh(barGeo, mat);
    bar.position.set(-8.2 + i * 0.7, -2.22, -8.8);
    bar.scale.y = 0.08;
    scene.add(bar);
    spectrumBars.push(bar);
  }

  // Textures & PBR Materials
  const spruce = makeSpruceTextures();
  const rosewoodTex = makeRosewoodTexture();

  const spruceMat = new THREE.MeshPhysicalMaterial({
    map: spruce.map,
    bumpMap: spruce.bumpMap,
    bumpScale: 0.028,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });
  const rosewoodBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x45261b,
    map: rosewoodTex,
    roughness: 0.32,
    metalness: 0.04,
    clearcoat: 0.76,
    clearcoatRoughness: 0.18,
  });
  const fretboardMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c1812,
    map: rosewoodTex,
    roughness: 0.44,
    metalness: 0.03,
    clearcoat: 0.25,
    clearcoatRoughness: 0.38,
  });
  const bindingMat = new THREE.MeshStandardMaterial({ color: 0xefe3ca, roughness: 0.38, metalness: 0.04 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd6, roughness: 0.32, metalness: 0.02 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6e4df, metalness: 0.94, roughness: 0.16 });
  const fretMat = new THREE.MeshStandardMaterial({ color: 0xd4d0c8, metalness: 0.92, roughness: 0.2 });
  const pearlMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f0ea, roughness: 0.2, metalness: 0.12, clearcoat: 0.9 });
  const pickguardMat = new THREE.MeshPhysicalMaterial({ color: 0x2d1610, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.12 });

  // Build authentic curved figure-8 Dreadnought acoustic guitar body
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(0, -1.35);
  bodyShape.bezierCurveTo(0.85, -3.25, 2.75, -3.45, 3.65, -2.65); // upper bout
  bodyShape.bezierCurveTo(4.25, -2.15, 4.45, -2.25, 5.15, -3.05); // waist
  bodyShape.bezierCurveTo(6.45, -4.45, 9.1, -4.2, 9.45, -1.85);   // lower bout
  bodyShape.bezierCurveTo(9.65, -0.6, 9.65, 0.6, 9.45, 1.85);     // tail
  bodyShape.bezierCurveTo(9.1, 4.2, 6.45, 4.45, 5.15, 3.05);
  bodyShape.bezierCurveTo(4.45, 2.25, 4.25, 2.15, 3.65, 2.65);
  bodyShape.bezierCurveTo(2.75, 3.45, 0.85, 3.25, 0, 1.35);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 2.15,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.09,
    bevelSegments: 4,
    curveSegments: 36,
  });
  bodyGeo.rotateX(Math.PI / 2);

  // Assign spruce top & rosewood sides/back
  const bodyMesh = new THREE.Mesh(bodyGeo, [spruceMat, rosewoodBodyMat]);
  bodyMesh.position.set(BODY_JOIN_X, -0.18, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  scene.add(bodyMesh);

  // Cream top binding strip around body rim
  const bindPts = bodyShape.getPoints(72).map((p) => new THREE.Vector3(BODY_JOIN_X + p.x, -0.11, p.y));
  const bindLoop = new THREE.CatmullRomCurve3(bindPts, true);
  const bindTube = new THREE.Mesh(new THREE.TubeGeometry(bindLoop, 96, 0.055, 8, true), bindingMat);
  scene.add(bindTube);

  // Open soundhole cavity + concentric inlaid rosette rings
  const cavity = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.12, 0.55, 40),
    new THREE.MeshStandardMaterial({ color: 0x090504, roughness: 0.98 }),
  );
  cavity.position.set(HOLE_X, -0.34, 0);
  scene.add(cavity);

  const holeDark = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 48),
    new THREE.MeshStandardMaterial({ color: 0x0b0605, roughness: 0.96 }),
  );
  holeDark.rotation.x = -Math.PI / 2;
  holeDark.position.set(HOLE_X, -0.075, 0);
  scene.add(holeDark);

  [
    { inner: 1.12, outer: 1.2, col: 0x1e130e },
    { inner: 1.2, outer: 1.28, col: 0xe6cfa8 },
    { inner: 1.28, outer: 1.38, col: 0x6b3e26 },
    { inner: 1.38, outer: 1.44, col: 0xe6cfa8 },
  ].forEach((r) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r.inner, r.outer, 56),
      new THREE.MeshStandardMaterial({ color: r.col, roughness: 0.42, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(HOLE_X, -0.072, 0);
    scene.add(ring);
  });

  // Subtle teardrop tortoiseshell pickguard below soundhole
  const pgShape = new THREE.Shape();
  pgShape.moveTo(0, 0);
  pgShape.bezierCurveTo(0.9, 0.15, 1.85, 0.95, 1.65, 1.85);
  pgShape.bezierCurveTo(1.25, 2.55, 0.15, 2.25, -0.35, 1.45);
  pgShape.bezierCurveTo(-0.7, 0.85, -0.45, 0.1, 0, 0);
  const pgGeo = new THREE.ShapeGeometry(pgShape, 24);
  pgGeo.rotateX(-Math.PI / 2);
  const pickguard = new THREE.Mesh(pgGeo, pickguardMat);
  pickguard.position.set(HOLE_X + 0.15, -0.068, 1.45);
  scene.add(pickguard);

  // Sculpted rosewood belly bridge, bone saddle, and 6 ivory bridge pins
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 3.6), fretboardMat);
  bridge.position.set(BRIDGE_X, 0.0, 0);
  bridge.castShadow = true;
  bridge.receiveShadow = true;
  scene.add(bridge);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 2.65), boneMat);
  saddle.position.set(BRIDGE_X - 0.16, 0.16, 0);
  saddle.rotation.y = 0.05;
  scene.add(saddle);

  for (let s = 0; s < 6; s++) {
    const z = stringZAt(s, BRIDGE_X);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.16, 12), boneMat);
    pin.position.set(BRIDGE_X + 0.26, 0.14, z);
    scene.add(pin);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: 0x1a1410 }));
    dot.position.set(BRIDGE_X + 0.26, 0.22, z);
    scene.add(dot);
  }

  // Tapered mahogany neck & dark rosewood fingerboard
  const neckTopShape = new THREE.Shape();
  neckTopShape.moveTo(NUT_X, -NECK_W_NUT / 2);
  neckTopShape.lineTo(BODY_JOIN_X + 1.15, -NECK_W_BODY / 2);
  neckTopShape.lineTo(BODY_JOIN_X + 1.15, NECK_W_BODY / 2);
  neckTopShape.lineTo(NUT_X, NECK_W_NUT / 2);
  neckTopShape.closePath();

  const boardGeo = new THREE.ExtrudeGeometry(neckTopShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
  boardGeo.rotateX(Math.PI / 2);
  const board = new THREE.Mesh(boardGeo, fretboardMat);
  board.position.set(0, 0.14, 0);
  board.castShadow = true;
  board.receiveShadow = true;
  scene.add(board);

  // Mahogany neck backing
  const neckBack = new THREE.Mesh(
    new THREE.BoxGeometry(BODY_JOIN_X - NUT_X + 0.6, 0.56, NECK_W_NUT + 0.28),
    rosewoodBodyMat,
  );
  neckBack.position.set((NUT_X + BODY_JOIN_X) / 2, -0.34, 0);
  neckBack.castShadow = true;
  scene.add(neckBack);

  // Bone nut + 18 crowned nickel-silver frets
  const nut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, NECK_W_NUT + 0.04), boneMat);
  nut.position.set(NUT_X, 0.19, 0);
  scene.add(nut);

  for (let f = 1; f <= FRETS; f++) {
    const x = fretX(f);
    const w = neckHalfW(x) * 2 + 0.02;
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, w, 10), fretMat);
    wire.rotation.x = Math.PI / 2;
    wire.position.set(x, 0.16, 0);
    scene.add(wire);
  }

  // Pearloid fretboard inlays
  INLAYS.forEach((f) => {
    const x = (fretX(f - 1) + fretX(f)) / 2;
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), pearlMat);
    dot.position.set(x, 0.168, 0);
    scene.add(dot);
  });
  const x12 = (fretX(11) + fretX(12)) / 2;
  [-0.56, 0.56].forEach((z) => {
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16), pearlMat);
    dot.position.set(x12, 0.168, z);
    scene.add(dot);
  });

  // Angled acoustic headstock + 6 chrome die-cast tuners with oval buttons
  const headGroup = new THREE.Group();
  headGroup.position.set(NUT_X, -0.02, 0);
  headGroup.rotation.z = 0.22;
  scene.add(headGroup);

  const headShape = new THREE.Shape();
  headShape.moveTo(0, -0.95);
  headShape.lineTo(-3.2, -1.25);
  headShape.lineTo(-3.35, 1.25);
  headShape.lineTo(0, 0.95);
  headShape.closePath();
  const headGeo = new THREE.ExtrudeGeometry(headShape, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  headGeo.rotateX(Math.PI / 2);
  const headMesh = new THREE.Mesh(headGeo, fretboardMat);
  headMesh.position.set(0, 0.12, 0);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  for (let p = 0; p < 3; p++) {
    [-1, 1].forEach((side) => {
      const px = -0.95 - p * 0.85;
      const pz = side * 0.78;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.36, 12), chromeMat);
      post.position.set(px, 0.26, pz);
      headGroup.add(post);
      const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12), chromeMat);
      bush.position.set(px, 0.15, pz);
      headGroup.add(bush);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.56, 8), chromeMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(px, -0.02, side * 1.32);
      headGroup.add(shaft);
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), chromeMat);
      button.scale.set(0.75, 0.42, 1.28);
      button.position.set(px, -0.02, side * 1.66);
      headGroup.add(button);
    });
  }

  // Capo bar
  const capoMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.2, 2.7),
    new THREE.MeshStandardMaterial({ color: 0xd4b483, metalness: 0.78, roughness: 0.26 }),
  );
  capoMesh.visible = false;
  scene.add(capoMesh);

  // 6 Individually gauged bronze/steel strings running continuously from bridge pin -> nut
  const stringMeshes = [];
  const stringEnergy = new Float32Array(6);
  const stringBasePos = [];

  for (let s = 0; s < 6; s++) {
    const zNut = stringZAt(s, NUT_X);
    const zBr = stringZAt(s, BRIDGE_X);
    const radius = 0.013 + s * 0.0046;
    const isWound = s >= 2;
    const mat = new THREE.MeshStandardMaterial({
      color: isWound ? 0xd2a36a : 0xe8e6e0,
      metalness: 0.9,
      roughness: isWound ? 0.34 : 0.18,
    });
    const curve = new THREE.LineCurve3(
      new THREE.Vector3(NUT_X, 0.24, zNut),
      new THREE.Vector3(BRIDGE_X - 0.12, 0.26, zBr),
    );
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 1, radius, 8, false), mat);
    mesh.castShadow = true;
    scene.add(mesh);
    stringMeshes.push(mesh);
    stringBasePos.push(mesh.position.clone());
  }

  // Subtle amber/ivory chord & active note markers (no garish neon!)
  const chordGroup = new THREE.Group();
  const upcomingGroup = new THREE.Group();
  const activeGroup = new THREE.Group();
  scene.add(chordGroup, upcomingGroup, activeGroup);

  const sphereGeo = new THREE.SphereGeometry(0.13, 16, 16);
  const ringGeo = new THREE.RingGeometry(0.15, 0.21, 24);
  ringGeo.rotateX(-Math.PI / 2);

  const chordMat = new THREE.MeshStandardMaterial({ color: 0xf4a261, emissive: 0x7c4514, emissiveIntensity: 0.5, roughness: 0.3 });
  const upcomingMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });

  const activePulses = [];
  let currentCapo = 0;
  let currentTuning = [64, 59, 55, 50, 45, 40];
  let currentLabels = ['e', 'B', 'G', 'D', 'A', 'E'];

  const notePosX = (f) => (f === 0 ? NUT_X - 0.18 : (fretX(f - 1) + fretX(f)) / 2);

  // Invisible raycast targets across fretboard
  const hitTargets = [];
  const hitGeo = new THREE.PlaneGeometry(1, 0.36);
  hitGeo.rotateX(-Math.PI / 2);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= FRETS; f++) {
      const x = notePosX(f);
      const w = f === 0 ? 0.55 : Math.max(0.35, fretX(f) - fretX(f - 1));
      const target = new THREE.Mesh(hitGeo, hitMat);
      target.scale.set(w, 1, 1);
      target.position.set(x, 0.24, stringZAt(s, x));
      target.userData = { s, f };
      scene.add(target);
      hitTargets.push(target);
    }
  }

  const hoverMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: 0xfff5e4, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
  );
  hoverMesh.visible = false;
  scene.add(hoverMesh);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = null;

  function pick(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);
    return hits[0]?.object?.userData || null;
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    const hit = pick(e.clientX, e.clientY);
    if (hit) {
      hoverMesh.visible = true;
      const x = notePosX(hit.f);
      hoverMesh.position.set(x, 0.18, stringZAt(hit.s, x));
      const realFret = Math.max(hit.f, currentCapo);
      const midi = currentTuning[hit.s] + realFret;
      onHover?.({ string: hit.s, label: currentLabels[hit.s], fret: realFret, note: noteName(midi) });
    } else {
      hoverMesh.visible = false;
    }
  });
  renderer.domElement.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return;
    const hit = pick(e.clientX, e.clientY);
    if (hit) onPluck?.(hit.s, Math.max(hit.f, currentCapo));
  });

  function pluck(s, f, technique = 'normal') {
    if (s < 0 || s > 5) return;
    const clampedFret = Math.min(Math.max(f, 0), FRETS);
    const x = notePosX(clampedFret);
    const z = stringZAt(s, x);
    stringEnergy[s] = 1.0;

    const color = technique === 'mute' ? 0xfb7185 : technique === 'bend' ? 0x60a5fa : 0xfbbf24;
    const orb = new THREE.Mesh(
      sphereGeo,
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, transparent: true, opacity: 1 }),
    );
    orb.position.set(x, 0.28, z);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    ring.position.set(x, 0.19, z);
    activeGroup.add(orb, ring);
    activePulses.push({ orb, ring, age: 0, life: 0.52, technique, baseZ: z });
  }

  function setChord(frets) {
    chordGroup.clear();
    if (!frets) return;
    frets.forEach((f, s) => {
      if (f === null || f === undefined) return;
      const x = notePosX(Math.min(f + currentCapo, FRETS));
      const orb = new THREE.Mesh(sphereGeo, chordMat);
      orb.scale.setScalar(0.88);
      orb.position.set(x, 0.26, stringZAt(s, x));
      chordGroup.add(orb);
    });
  }

  function setUpcoming(notes) {
    upcomingGroup.clear();
    (notes || []).forEach((n) => {
      const x = notePosX(Math.min(n.fret + currentCapo, FRETS));
      const ring = new THREE.Mesh(ringGeo, upcomingMat);
      ring.position.set(x, 0.18, stringZAt(n.string, x));
      upcomingGroup.add(ring);
    });
  }

  function setCapo(capo) {
    currentCapo = capo;
    capoMesh.visible = capo > 0;
    if (capo > 0) capoMesh.position.set(fretX(capo) - 0.14, 0.28, 0);
  }

  function setTuning(open, labels) {
    currentTuning = open;
    currentLabels = labels;
  }

  let camGoal = null;
  function setCamera(preset) {
    let pos;
    let target;
    if (preset === 'top') {
      pos = new THREE.Vector3(1.2, 19.5, 0.6);
      target = new THREE.Vector3(1.2, 0, 0);
    } else if (preset === 'bridge') {
      pos = new THREE.Vector3(HOLE_X + 6.5, 5.2, 6.2);
      target = new THREE.Vector3(HOLE_X + 1.2, -0.1, 0);
    } else if (preset === 'performance') {
      pos = new THREE.Vector3(-8.5, 7.4, 14.5);
      target = new THREE.Vector3(2.2, -0.3, 0);
    } else {
      pos = new THREE.Vector3(1.8, 12.2, 17.5);
      target = new THREE.Vector3(1.5, -0.4, 0);
    }
    if (reducedMotion) {
      camera.position.copy(pos);
      controls.target.copy(target);
      camGoal = null;
      controls.update();
    } else {
      camGoal = { pos, target };
    }
  }

  const ro = new ResizeObserver(() => {
    if (!container.clientWidth) return;
    const { w, h } = getSize();
    camera.aspect = w / h;
    camera.zoom = Math.min(1, camera.aspect / 2.55);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });
  ro.observe(container);
  let visible = true;
  const viewport = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
  viewport.observe(container);

  let raf = 0;
  let last = performance.now();
  function animate(now) {
    raf = requestAnimationFrame(animate);
    if (document.hidden) { last = now; return; }
    if (!visible) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    for (let s = 0; s < 6; s++) {
      if (stringEnergy[s] > 0.005) {
        stringEnergy[s] *= Math.pow(0.07, dt);
        stringMeshes[s].position.z = stringBasePos[s].z + Math.sin(now * 0.095 + s) * 0.032 * stringEnergy[s];
      } else {
        stringEnergy[s] = 0;
        stringMeshes[s].position.z = stringBasePos[s].z;
      }
    }

    for (let i = activePulses.length - 1; i >= 0; i--) {
      const p = activePulses[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        activeGroup.remove(p.orb, p.ring);
        p.orb.material.dispose();
        p.ring.material.dispose();
        activePulses.splice(i, 1);
        continue;
      }
      p.orb.material.opacity = 1 - t;
      p.orb.scale.setScalar(1 + t * 0.35);
      p.ring.scale.setScalar(1 + t * 1.4);
      p.ring.material.opacity = 0.85 * (1 - t);
    }

    if (camGoal) {
      const alpha = Math.min(1, dt * 6);
      camera.position.lerp(camGoal.pos, alpha);
      controls.target.lerp(camGoal.target, alpha);
      if (camera.position.distanceTo(camGoal.pos) < 0.04) camGoal = null;
    }

    // Real audio FFT spectrum bar & subtle woofer excursion (calm/flat when silent)
    const activeAudio = getMasterSpectrum(spectrumBins);
    let bassAvg = 0;
    for (let i = 0; i < 6; i++) bassAvg += activeAudio ? spectrumBins[i] / 255 : 0;
    bassAvg /= 6;
    wooferCones.forEach((cone) => {
      const targetZ = 1.56 + (reducedMotion ? 0 : bassAvg * 0.16);
      cone.position.z += (targetZ - cone.position.z) * Math.min(1, dt * 18);
    });
    for (let i = 0; i < SPECTRUM_COUNT; i++) {
      const binIdx = Math.min(spectrumBins.length - 1, Math.floor((i / SPECTRUM_COUNT) * 30));
      const raw = activeAudio ? spectrumBins[binIdx] / 255 : 0;
      const targetScale = 0.08 + (reducedMotion ? 0 : raw * 3.4);
      spectrumBars[i].scale.y += (targetScale - spectrumBars[i].scale.y) * Math.min(1, dt * 14);
      spectrumBars[i].material.emissiveIntensity = 0.18 + raw * 1.15;
    }

    controls.update();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(animate);

  return {
    pluck,
    setChord,
    setUpcoming,
    setCapo,
    setTuning,
    setCamera,
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      viewport.disconnect();
      controls.dispose();
      spruce.map.dispose();
      spruce.bumpMap.dispose();
      rosewoodTex.dispose();
      floorTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        mats.forEach((m) => m.dispose());
      });
      renderer.dispose();
    },
  };
}
