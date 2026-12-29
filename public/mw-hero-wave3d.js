import * as THREE from 'three';

const canvas = document.getElementById('bars');
const toneBtn = document.getElementById('heroToneBtn');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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
    toneBtn.textContent = '▶ Sound preview';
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
    analyser.smoothingTimeConstant = 0.82;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    analyser.connect(audioCtx.destination);
  }
  audioCtx.resume?.().catch(() => {});
  stopTone();
  [110, 164.81, 220, 329.63].forEach((f, idx) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(idx === 0 ? 0.08 : 0.032, audioCtx.currentTime + 0.25);
    osc.connect(gain).connect(analyser);
    osc.start();
    toneNodes.push({ osc, gain });
  });
  tonePlaying = true;
  if (toneBtn) {
    toneBtn.textContent = '⏸ Stop preview';
    toneBtn.setAttribute('aria-pressed', 'true');
  }
}

toneBtn?.addEventListener('click', () => (tonePlaying ? stopTone() : startTone()));

function drawFallback() {
  const ctx2d = canvas?.getContext('2d');
  if (!ctx2d) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx2d.clearRect(0, 0, window.innerWidth, window.innerHeight);
  const cx = window.innerWidth > 900 ? window.innerWidth * 0.72 : window.innerWidth * 0.5;
  const cy = window.innerHeight * 0.5;
  const r = Math.min(window.innerWidth, window.innerHeight) * 0.28;
  const grad = ctx2d.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.4);
  grad.addColorStop(0, 'rgba(139,108,255,0.42)');
  grad.addColorStop(0.55, 'rgba(79,124,255,0.18)');
  grad.addColorStop(1, 'rgba(9,9,13,0)');
  ctx2d.fillStyle = grad;
  ctx2d.beginPath();
  ctx2d.arc(cx, cy, r * 1.4, 0, Math.PI * 2);
  ctx2d.fill();
  ctx2d.strokeStyle = 'rgba(196,181,253,0.45)';
  ctx2d.lineWidth = 2;
  ctx2d.beginPath();
  ctx2d.ellipse(cx, cy, r, r * 0.52, -0.35, 0, Math.PI * 2);
  ctx2d.stroke();
}

function init3D() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    drawFallback();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / Math.max(window.innerHeight, 1), 0.1, 100);
  camera.position.set(0, 0.2, 9.6);

  // Motivated studio lighting for brushed liquid-chrome & violet-blue glass form
  scene.add(new THREE.AmbientLight(0xdcd8f8, 0.45));
  const key = new THREE.DirectionalLight(0xfaf6f0, 2.2);
  key.position.set(5, 7, 9);
  scene.add(key);
  const violetRim = new THREE.PointLight(0x9b7bff, 6.5, 28);
  violetRim.position.set(-5.5, 3.2, 4.5);
  scene.add(violetRim);
  const skyRim = new THREE.PointLight(0x38bdf8, 5.2, 28);
  skyRim.position.set(6.5, -2.5, 4.0);
  scene.add(skyRim);
  const copperFill = new THREE.PointLight(0xf4a261, 2.1, 22);
  copperFill.position.set(1.5, -4.5, 3.0);
  scene.add(copperFill);

  const stage = new THREE.Group();
  const updateLayout = () => {
    const wide = window.innerWidth > 900;
    stage.position.set(wide ? 2.6 : 0, wide ? -0.05 : 1.0, 0);
    stage.scale.setScalar(wide ? 1.0 : 0.62);
  };
  updateLayout();
  scene.add(stage);

  // Original fluid sculptural sound form (continuous twisting ribbon/torus knot)
  const knotGeo = new THREE.TorusKnotGeometry(1.78, 0.42, 220, 44, 2, 3);
  const basePos = new Float32Array(knotGeo.attributes.position.array);
  const knotMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8d2f8,
    metalness: 0.78,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    iridescence: 0.9,
    iridescenceIOR: 1.38,
    emissive: 0x1a1338,
    emissiveIntensity: 0.55,
  });
  const sculpture = new THREE.Mesh(knotGeo, knotMat);
  stage.add(sculpture);

  // Fine secondary harmonic halo ring
  const ringGeo = new THREE.TorusGeometry(2.95, 0.016, 12, 160);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xc4b5fd,
    emissive: 0x6366f1,
    emissiveIntensity: 0.7,
    metalness: 0.85,
    roughness: 0.2,
    transparent: true,
    opacity: 0.65,
  });
  const halo = new THREE.Mesh(ringGeo, ringMat);
  halo.rotation.x = Math.PI * 0.36;
  halo.rotation.y = -0.35;
  stage.add(halo);

  const halo2 = new THREE.Mesh(ringGeo, ringMat);
  halo2.scale.setScalar(0.84);
  halo2.rotation.x = -Math.PI * 0.28;
  halo2.rotation.y = 0.55;
  stage.add(halo2);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointer = (e) => {
    const px = e.touches ? e.touches[0].clientX : e.clientX;
    const py = e.touches ? e.touches[0].clientY : e.clientY;
    pointer.tx = (px / Math.max(window.innerWidth, 1) - 0.5) * 2;
    pointer.ty = (py / Math.max(window.innerHeight, 1) - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('touchmove', onPointer, { passive: true });

  const onResize = () => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    updateLayout();
  };
  window.addEventListener('resize', onResize);

  let raf = 0;
  let elapsed = 0;
  let last = performance.now();
  const posAttr = knotGeo.attributes.position;

  function renderFrame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      if (!reducedMotion) elapsed += dt;
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3.8);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3.8);

      let audioEnergy = 0;
      if (tonePlaying && analyser && freqData && audioCtx?.state === 'running') {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) sum += freqData[i];
        audioEnergy = sum / (freqData.length * 255);
      }

      // Subtle continuous acoustic ripple along surface
      const rippleAmp = reducedMotion ? 0 : (0.028 + audioEnergy * 0.16);
      if (rippleAmp > 0) {
        for (let i = 0; i < posAttr.count; i++) {
          const i3 = i * 3;
          const bx = basePos[i3];
          const by = basePos[i3 + 1];
          const bz = basePos[i3 + 2];
          const wave = Math.sin(bx * 2.1 + elapsed * 1.9) * Math.cos(by * 2.1 - elapsed * 1.5);
          const f = 1 + wave * rippleAmp;
          posAttr.array[i3] = bx * f;
          posAttr.array[i3 + 1] = by * f;
          posAttr.array[i3 + 2] = bz * f;
        }
        posAttr.needsUpdate = true;
        if (audioEnergy > 0.01) knotGeo.computeVertexNormals();
      }

      const scaleTarget = 1 + audioEnergy * 0.22;
      sculpture.scale.setScalar(sculpture.scale.x + (scaleTarget - sculpture.scale.x) * Math.min(1, dt * 10));
      sculpture.rotation.y = elapsed * 0.22 + pointer.x * 0.45;
      sculpture.rotation.x = Math.sin(elapsed * 0.16) * 0.18 + pointer.y * 0.3;
      halo.rotation.z = elapsed * 0.14;
      halo2.rotation.z = -elapsed * 0.18;

      violetRim.intensity = 6.5 + audioEnergy * 6.0;
      skyRim.intensity = 5.2 + audioEnergy * 5.0;

      renderer.render(scene, camera);
    }
    if (!reducedMotion || tonePlaying) raf = requestAnimationFrame(renderFrame);
  }

  renderFrame(performance.now());

  const onVisibility = () => {
    if (!document.hidden && !raf && (!reducedMotion || tonePlaying)) {
      last = performance.now();
      raf = requestAnimationFrame(renderFrame);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  window.addEventListener('pagehide', () => {
    stopTone();
    if (raf) cancelAnimationFrame(raf);
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('touchmove', onPointer);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    knotGeo.dispose();
    knotMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    renderer.dispose();
    if (audioCtx) audioCtx.close().catch(() => {});
  });
}

init3D();
