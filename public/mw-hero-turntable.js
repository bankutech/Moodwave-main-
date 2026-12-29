import * as THREE from 'three';
import { GLTFLoader } from '/vendor/three/loaders/GLTFLoader.js';
import { RoomEnvironment } from '/vendor/three/environments/RoomEnvironment.js';
import { OrbitControls } from '/vendor/three/controls/OrbitControls.js';

const stageEl = document.getElementById('turntableStage');
const canvas = document.getElementById('turntableCanvas');
const poster = document.getElementById('turntablePoster');
const toneBtn = document.getElementById('heroToneBtn');
const statusEl = document.getElementById('deckStatus');
const viewStatus = document.getElementById('deckRenderer');
const views = document.getElementById('deckViews');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let audioCtx = null;
let toneNodes = [];
let deckPlaying = false;
let recordPivot = null;
let spinSpeed = 0;

function setPlayingUI(on) {
  deckPlaying = on;
  if (toneBtn) {
    toneBtn.textContent = on ? '⏸ Pause deck' : '▶ Play deck';
    toneBtn.setAttribute('aria-pressed', String(on));
  }
  if (statusEl) {
    statusEl.textContent = on ? '33⅓ RPM · Playing preview' : 'Deck ready · Stopped';
  }
}

function stopTone() {
  toneNodes.forEach(({ osc, gain }) => {
    try {
      if (audioCtx) gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
      osc.stop((audioCtx?.currentTime || 0) + 0.18);
    } catch {}
  });
  toneNodes = [];
  setPlayingUI(false);
}

function startTone() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (Ctor) {
    if (!audioCtx) audioCtx = new Ctor();
    audioCtx.resume?.().catch(() => {});
    stopTone();
    [130.81, 196.0, 246.94, 329.63].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.075 : 0.025, audioCtx.currentTime + 0.25);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      toneNodes.push({ osc, gain });
    });
  }
  setPlayingUI(true);
}

toneBtn?.addEventListener('click', () => (deckPlaying ? stopTone() : startTone()));

// Listen to global mini-player media state if playing
document.addEventListener('playing', () => {
  if (!deckPlaying && statusEl) statusEl.textContent = '33⅓ RPM · Playing audio';
}, true);
document.addEventListener('pause', () => {
  if (!deckPlaying && statusEl) statusEl.textContent = 'Deck ready · Stopped';
}, true);

function showFallbackOnly() {
  if (canvas) canvas.style.display = 'none';
  if (poster) poster.classList.add('is-visible');
  stageEl?.setAttribute('data-renderer', 'poster-fallback');
  if (viewStatus) viewStatus.textContent = 'Static preview · WebGL unavailable';
  if (views) views.hidden = true;
}

function initTurntable() {
  if (!canvas || !stageEl) return;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    showFallbackOnly();
    return;
  }

  const getSize = () => {
    const w = Math.max(stageEl.clientWidth || 640, 240);
    const h = Math.max(stageEl.clientHeight || 460, 220);
    return { w, h };
  };

  const { w: initW, h: initH } = getSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initW, initH, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(32, initW / initH, 0.1, 100);
  camera.position.set(0.0, 2.35, 5.2);
  camera.lookAt(0, 0.05, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.14;
  controls.enablePan = false;
  controls.minPolarAngle = 0.18;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 2.65;
  controls.maxDistance = 10.5;
  controls.enabled = false;
  let cameraBase = 5.2;
  let viewTarget = null;
  let modelReady = false;
  let needsRender = true;
  let contextLost = false;
  controls.addEventListener('change',()=>{needsRender=true;});
  let currentView = 'hero';
  const presets = { hero: [0.26,0.52,1], top: [0.08,1.37,1.12], side: [-0.83,0.28,1.1], detail: [0.55,0.66,.76] };
  function chooseView(name, immediate = false) {
    if (!modelReady || !presets[name]) return;
    currentView = name;
    const [yaw,elev,distance] = presets[name];
    const r = cameraBase * distance;
    viewTarget = new THREE.Vector3(Math.sin(yaw)*Math.cos(elev)*r, Math.sin(elev)*r, Math.cos(yaw)*Math.cos(elev)*r).add(controls.target);
    if (immediate || reducedMotion) { camera.position.copy(viewTarget); viewTarget = null; controls.update(); needsRender=true; }
    views?.querySelectorAll('[data-deck-view]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.deckView===name)));
  }
  views?.addEventListener('click', e => {const b=e.target.closest('[data-deck-view]');if(b)chooseView(b.dataset.deckView);});
  controls.addEventListener('start',()=>{viewTarget=null;views?.querySelectorAll('[data-deck-view]').forEach(b=>b.setAttribute('aria-pressed','false'));});
  const onKeys = e => {if(e.key==='r'||e.key==='R'){e.preventDefault();chooseView('hero');}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const offset=camera.position.clone().sub(controls.target);offset.applyAxisAngle(new THREE.Vector3(0,1,0),e.key==='ArrowLeft'?0.22:-0.22);camera.position.copy(controls.target).add(offset);controls.update();}};
  canvas.addEventListener('keydown',onKeys);
  const onLost = e => {e.preventDefault();contextLost=true;controls.enabled=false;showFallbackOnly();};
  canvas.addEventListener('webglcontextlost',onLost);

  // Motivated lighting matching moodwave-turntable-preview.png
  scene.add(new THREE.HemisphereLight(0xd8dcff, 0x181822, 0.38));
  const keyLight = new THREE.DirectionalLight(0xfaf3e8, 2.1);
  keyLight.position.set(-4.2, 6.8, 4.8);
  keyLight.shadow.radius = 3;
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const violetRim = new THREE.PointLight(0x8b6cff, 4.5, 22);
  violetRim.position.set(-4.5, 2.6, -2.8);
  scene.add(violetRim);

  const coolRim = new THREE.PointLight(0x60a5fa, 3.8, 22);
  coolRim.position.set(4.8, 2.4, -2.2);
  scene.add(coolRim);

  // Soft studio contact floor receiving shadow
  const shadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.ShadowMaterial({ opacity: 0.42 }),
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -0.01;
  shadowFloor.receiveShadow = true;
  scene.add(shadowFloor);

  const root = new THREE.Group();
  scene.add(root);

  let model = null;
  const loader = new GLTFLoader();
  loader.load(
    '/assets/moodwave-turntable.glb',
    (gltf) => {
      model = gltf.scene;
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
        if (obj.name === 'MW_Record') recordPivot = obj;
      });

      // Normalize scale and center bounding box to frame deck + headphones cleanly
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const scale = 3.85 / maxDim;
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      shadowFloor.position.y = 0;

      root.add(model);
      controls.target.set(0,size.y*scale*.32,0);
      modelReady = true;
      controls.enabled = true;
      const fitCamera = () => {
        const { w, h } = getSize();
        camera.aspect = w / h;
        cameraBase = camera.aspect < 1.05 ? 6.65 : camera.aspect < 1.35 ? 5.85 : 5.05;
        camera.updateProjectionMatrix();
        renderer.setSize(w,h,false);
        chooseView(currentView,true);
      };
      fitCamera();
      if (!reducedMotion) {
        const end = camera.position.clone();
        const offset = end.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0,1,0),-0.42);
        camera.position.copy(controls.target).add(offset);viewTarget=end;controls.update();
      }
      stageEl.setAttribute('data-renderer','webgl-glb');
      if (viewStatus) viewStatus.textContent = 'Interactive 3D · Drag to orbit';
      if (views) views.hidden = false;
      canvas.classList.add('is-ready');
      poster?.classList.add('is-hidden');
      renderer.render(scene,camera);
      window.addEventListener('resize',fitCamera);
      window.addEventListener('pagehide',()=>window.removeEventListener('resize',fitCamera),{once:true});
    },
    undefined,
    () => {
      showFallbackOnly();
    },
  );

  let raf = 0;
  let last = performance.now();
  function animate(now) {
    raf = requestAnimationFrame(animate);
    if (document.hidden || contextLost) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (model && viewTarget) {
      camera.position.lerp(viewTarget, reducedMotion ? 1 : Math.min(1,dt*5));
      needsRender=true;
      if(camera.position.distanceTo(viewTarget)<.015){camera.position.copy(viewTarget);viewTarget=null;}
    }
    controls.update();
    const activeAudio = deckPlaying || Boolean(document.querySelector('audio') && !document.querySelector('audio').paused);
    const targetSpeed = activeAudio ? (33+1/3)*2*Math.PI/60 : 0;
    spinSpeed += (targetSpeed - spinSpeed) * Math.min(1, dt * 3.8);
    if (recordPivot && Math.abs(spinSpeed) > 0.002) {
      recordPivot.rotation.y -= spinSpeed * dt;
      needsRender=true;
    }

    if (modelReady && needsRender) { renderer.render(scene,camera); needsRender=false; }
  }
  raf = requestAnimationFrame(animate);

  window.addEventListener('pagehide', () => {
    stopTone();
    cancelAnimationFrame(raf);
    canvas.removeEventListener('keydown',onKeys);
    canvas.removeEventListener('webglcontextlost',onLost);
    controls.dispose();
    envTex.dispose();
    pmrem.dispose();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        if (m.normalMap) m.normalMap.dispose();
        if (m.roughnessMap) m.roughnessMap.dispose();
        if (m.metalnessMap) m.metalnessMap.dispose();
        m.dispose();
      });
    });
    renderer.dispose();
    if (audioCtx) audioCtx.close().catch(() => {});
  });
}

initTurntable();
