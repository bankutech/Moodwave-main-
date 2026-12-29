import * as THREE from 'three';
import { RoomEnvironment } from '/vendor/three/environments/RoomEnvironment.js';

const canvas = document.getElementById('galleryCanvas');
const toneBtn = document.getElementById('galleryToneBtn');
const moodButtons = document.querySelectorAll('[data-gallery-mood]');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const MOOD_ACCENTS = {
  Happy: { accent: 0xf4a261, bg: '#f2ece2', label: 'Sunrise Amber' },
  Chill: { accent: 0x3b8ea5, bg: '#e6eff2', label: 'Ocean Slate' },
  Sad: { accent: 0x5c6bc0, bg: '#e9ebf2', label: 'Periwinkle Mist' },
  Energetic: { accent: 0xff4d2e, bg: '#f1ebe7', label: 'Hot Coral' },
  Focus: { accent: 0x2f7d7d, bg: '#e7efee', label: 'Studio Teal' },
  Night: { accent: 0x4b46c8, bg: '#e8e7ef', label: 'Deep Indigo' },
};

let audioCtx = null;
let analyser = null;
let freqData = null;
let toneNodes = [];
let tonePlaying = false;

function stopTone() {
  tonePlaying = false;
  toneNodes.forEach(({ osc, gain }) => {
    try {
      if (audioCtx) gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.04);
      osc.stop((audioCtx?.currentTime || 0) + 0.16);
    } catch {}
  });
  toneNodes = [];
  if (toneBtn) {
    toneBtn.textContent = '▶ Test tone';
    toneBtn.setAttribute('aria-pressed', 'false');
  }
}

function startTone() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  if (!audioCtx) {
    audioCtx = new Ctor();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    analyser.connect(audioCtx.destination);
  }
  audioCtx.resume?.().catch(() => {});
  stopTone();
  [65.41, 130.81, 196.0, 261.63].forEach((f, idx) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = idx === 0 ? 'sine' : 'triangle';
    osc.frequency.value = f;
    gain.gain.value = idx === 0 ? 0.12 : 0.028;
    osc.connect(gain).connect(analyser);
    osc.start();
    toneNodes.push({ osc, gain });
  });
  tonePlaying = true;
  if (toneBtn) {
    toneBtn.textContent = '⏸ Stop tone';
    toneBtn.setAttribute('aria-pressed', 'true');
  }
}

toneBtn?.addEventListener('click', () => (tonePlaying ? stopTone() : startTone()));

function makeWalnutTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#3c261b';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const n = Math.sin(y * 0.11) * 14 + Math.cos(y * 0.03) * 20;
    const tone = 48 + Math.floor((Math.sin(y * 0.19) + 1) * 14);
    g.strokeStyle = `rgba(${tone + 26}, ${Math.floor(tone * 0.72)}, ${Math.floor(tone * 0.48)}, 0.45)`;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      g.lineTo(x, y + Math.sin(x * 0.015 + n * 0.08) * 3);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBrushedMetalTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d8d6d2';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const a = 0.02 + Math.abs(Math.sin(y * 12.7)) * 0.055;
    g.fillStyle = y % 2 === 0 ? `rgba(255,255,255,${a})` : `rgba(40,40,44,${a})`;
    g.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGrilleTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1b1f';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#09090b';
  for (let y = 8; y < 128; y += 12) {
    for (let x = 8; x < 128; x += 12) {
      g.beginPath();
      g.arc(x + ((y / 12) % 2) * 3, y, 2.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 1.0);
  return tex;
}

function initGallery() {
  if (!canvas) return;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    canvas.parentElement?.classList.add('no-webgl');
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.65;

  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / Math.max(window.innerHeight, 1), 0.1, 100);
  camera.position.set(1.8, 1.25, 6.9);

  // Architectural gallery daylight + crisp directional key + accent rim
  scene.add(new THREE.HemisphereLight(0xfdfbf7, 0xd8d3c9, 1.05));
  const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.1);
  keyLight.position.set(4.5, 7.5, 6.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 24;
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0xff4d2e, 4.2, 16);
  rimLight.position.set(-4.2, 1.8, 2.5);
  scene.add(rimLight);

  // Gallery floor pedestal receiving soft contact shadow
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.ShadowMaterial({ opacity: 0.2 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.65;
  floor.receiveShadow = true;
  scene.add(floor);

  const walnutTex = makeWalnutTexture();
  const metalTex = makeBrushedMetalTexture();
  const grilleTex = makeGrilleTexture();

  const walnutMat = new THREE.MeshPhysicalMaterial({
    map: walnutTex,
    roughness: 0.44,
    metalness: 0.04,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdcdad5,
    map: metalTex,
    metalness: 0.84,
    roughness: 0.26,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, metalness: 0.72, roughness: 0.34 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x161619, roughness: 0.78, metalness: 0.06 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.62, metalness: 0.14 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff4d2e,
    emissive: 0xff4d2e,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.35,
  });
  const grilleMat = new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.68, metalness: 0.45 });

  // Sculptural Hi-Fi Speaker Chamber
  const speaker = new THREE.Group();
  scene.add(speaker);

  // Dark walnut enclosure
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(2.55, 3.15, 2.05), walnutMat);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  speaker.add(cabinet);

  // 4 machined aluminum plinth feet
  const footGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.16, 20);
  [[-0.95, -0.72], [0.95, -0.72], [-0.95, 0.72], [0.95, 0.72]].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, aluminumMat);
    foot.position.set(fx, -1.58, fz);
    foot.castShadow = true;
    speaker.add(foot);
  });

  // Brushed aluminum front baffle
  const baffle = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.98, 0.14), aluminumMat);
  baffle.position.set(0, 0, 1.03);
  baffle.castShadow = true;
  baffle.receiveShadow = true;
  speaker.add(baffle);

  // Vertical chamfer trim rails
  [-1.2, 1.2].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 3.0, 0.18), darkMetalMat);
    rail.position.set(rx, 0, 1.04);
    speaker.add(rail);
  });

  // Recessed lower woofer assembly (cone + rubber surround + dust cap + machined ring)
  const wooferGroup = new THREE.Group();
  wooferGroup.position.set(0, -0.34, 1.11);
  speaker.add(wooferGroup);

  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.06, 16, 56), darkMetalMat);
  wooferGroup.add(bezel);

  const accentRing = new THREE.Mesh(new THREE.TorusGeometry(0.91, 0.016, 12, 64), accentMat);
  accentRing.position.z = 0.01;
  wooferGroup.add(accentRing);

  const coneMoving = new THREE.Group();
  wooferGroup.add(coneMoving);

  const wooferBack = new THREE.Mesh(
    new THREE.CircleGeometry(0.78, 48),
    new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.9, metalness: 0.05 }),
  );
  wooferBack.position.z = 0.005;
  wooferGroup.add(wooferBack);

  const surround = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.085, 18, 56), rubberMat);
  surround.position.z = 0.04;
  coneMoving.add(surround);

  const coneProfile = [
    new THREE.Vector2(0.18, -0.02),
    new THREE.Vector2(0.45, 0.01),
    new THREE.Vector2(0.71, 0.055),
  ];
  const coneGeo = new THREE.LatheGeometry(coneProfile, 48);
  coneGeo.rotateX(Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.castShadow = true;
  cone.receiveShadow = true;
  coneMoving.add(cone);

  const dustCap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), rubberMat);
  dustCap.rotation.x = Math.PI / 2;
  dustCap.position.z = -0.01;
  coneMoving.add(dustCap);

  // Upper tweeter waveguide + soft dome
  const twGroup = new THREE.Group();
  twGroup.position.set(0, 0.92, 1.11);
  speaker.add(twGroup);
  const twRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 14, 42), darkMetalMat);
  twGroup.add(twRing);
  const twDome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), rubberMat);
  twDome.scale.set(1, 1, 0.55);
  twGroup.add(twDome);

  // Lower perforated acoustic grille slot
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 0.04), grilleMat);
  grille.position.set(0, -1.32, 1.1);
  speaker.add(grille);

  // 3 Machined rotary knobs along the top aluminum rail
  const knobGeo = new THREE.CylinderGeometry(0.16, 0.17, 0.2, 28);
  const knobs = [];
  [-0.68, 0, 0.68].forEach((kx, idx) => {
    const kGroup = new THREE.Group();
    kGroup.position.set(kx, 1.66, 0.35);
    const body = new THREE.Mesh(knobGeo, aluminumMat);
    body.castShadow = true;
    kGroup.add(body);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.12), idx === 0 ? accentMat : darkMetalMat);
    mark.position.set(0, 0.095, 0.07);
    kGroup.add(mark);
    kGroup.rotation.y = (idx - 1) * 0.45;
    speaker.add(kGroup);
    knobs.push(kGroup);
  });

  // Recessed power indicator LED
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), accentMat);
  led.position.set(0.95, 0.92, 1.11);
  speaker.add(led);

  // Horizontal offset so speaker sits generously on the upper/right gallery stage
  const updateResponsivePlacement = () => {
    const wide = window.innerWidth > 900;
    speaker.position.set(wide ? 1.5 : 0, wide ? -0.12 : 1.48, 0);
    speaker.scale.setScalar(wide ? 0.94 : 0.54);
    camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
  updateResponsivePlacement();
  window.addEventListener('resize', updateResponsivePlacement);

  // Mood transformation
  let targetAccent = new THREE.Color(MOOD_ACCENTS.Energetic.accent);
  function applyMood(moodId) {
    const cfg = MOOD_ACCENTS[moodId] || MOOD_ACCENTS.Energetic;
    targetAccent = new THREE.Color(cfg.accent);
    document.documentElement.style.setProperty('--gallery-accent', `#${cfg.accent.toString(16).padStart(6, '0')}`);
    document.body.style.backgroundColor = cfg.bg;
    moodButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.galleryMood === moodId)));
  }
  moodButtons.forEach((b) => b.addEventListener('click', () => applyMood(b.dataset.galleryMood)));

  // Smooth pointer/touch parallax + scroll cinematic dolly
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointer = (e) => {
    const px = e.touches ? e.touches[0].clientX : e.clientX;
    const py = e.touches ? e.touches[0].clientY : e.clientY;
    pointer.tx = (px / Math.max(window.innerWidth, 1) - 0.5) * 2;
    pointer.ty = (py / Math.max(window.innerHeight, 1) - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('touchmove', onPointer, { passive: true });

  let scrollFrac = 0;
  const onScroll = () => {
    const max = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    scrollFrac = Math.min(1, Math.max(0, window.scrollY / max));
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  let raf = 0;
  let last = performance.now();
  function animate(now) {
    raf = requestAnimationFrame(animate);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (!reducedMotion) {
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4);
    }

    // Real bass FFT excursion (zero excursion in silence)
    let bass = 0;
    if (tonePlaying && analyser && freqData && audioCtx?.state === 'running') {
      analyser.getByteFrequencyData(freqData);
      bass = (freqData[0] + freqData[1] + freqData[2] + freqData[3]) / (4 * 255);
    }
    coneMoving.position.z = bass * 0.14;
    accentMat.color.lerp(targetAccent, Math.min(1, dt * 4));
    accentMat.emissive.lerp(targetAccent, Math.min(1, dt * 4));
    accentMat.emissiveIntensity = 0.45 + bass * 1.15;
    rimLight.color.lerp(targetAccent, Math.min(1, dt * 4));
    rimLight.intensity = 3.8 + bass * 3.5;

    // Gentle gallery orbit + scroll dolly into woofer close-up
    const angle = -0.34 + pointer.x * 0.32 - scrollFrac * 0.42;
    speaker.rotation.y = angle;
    speaker.rotation.x = pointer.y * 0.09 + scrollFrac * 0.08;
    const camZ = (window.innerWidth > 900 ? 8.35 : 8.6) - scrollFrac * 2.1;
    camera.position.set(1.0 + pointer.x * 0.45, 1.05 - pointer.y * 0.3 + scrollFrac * 0.2, camZ);
    camera.lookAt(window.innerWidth > 900 ? 0.35 : 0, window.innerWidth > 900 ? 0.02 - scrollFrac * 0.2 : 0.35, 0);

    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(animate);

  window.addEventListener('pagehide', () => {
    stopTone();
    cancelAnimationFrame(raf);
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('touchmove', onPointer);
    window.removeEventListener('resize', updateResponsivePlacement);
    window.removeEventListener('scroll', onScroll);
    envTex.dispose();
    pmrem.dispose();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    });
    renderer.dispose();
    if (audioCtx) audioCtx.close().catch(() => {});
  });
}

initGallery();
