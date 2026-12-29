import * as THREE from 'three';

export const WORLD_MOODS = {
  Happy: { c1: '#f4a261', c2: '#ff5d47', bg: '#0b0708', speed: 0.72, amp: 1.05, freq: 0.55 },
  Chill: { c1: '#38bdf8', c2: '#6366f1', bg: '#050811', speed: 0.36, amp: 0.78, freq: 0.34 },
  Sad: { c1: '#818cf8', c2: '#64748b', bg: '#070810', speed: 0.28, amp: 0.65, freq: 0.3 },
  Energetic: { c1: '#ff4d2e', c2: '#d946ef', bg: '#0c050d', speed: 1.05, amp: 1.35, freq: 0.72 },
  Focus: { c1: '#2dd4bf', c2: '#3b82f6', bg: '#050b0e', speed: 0.42, amp: 0.72, freq: 0.42 },
  Night: { c1: '#a855f7', c2: '#22d3ee', bg: '#060510', speed: 0.52, amp: 0.95, freq: 0.46 },
};

const VERT = `
  uniform float uTime;
  uniform float uAmp;
  uniform float uFreq;
  uniform float uBass;
  uniform float uMid;
  uniform float uHigh;
  uniform float uLayer;
  varying float vElev;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave1 = sin(p.x * uFreq + uTime * 1.15) * cos(p.z * uFreq * 0.72 - uTime * 0.85);
    float wave2 = sin(p.x * uFreq * 1.9 - p.z * 0.6 + uTime * 1.65) * 0.42;
    float ridge = sin(length(p.xz * vec2(0.45, 0.75)) * 1.35 - uTime * 1.35) * 0.38;
    float audioBoost = (uBass * 1.95 * (1.0 - smoothstep(0.0, 14.0, abs(p.x))))
      + (uMid * 1.15 * sin(uv.x * 18.0 + uTime) * 0.5 + uMid * 0.6)
      + (uHigh * 0.55 * wave2);
    float env = smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.84, uv.y);
    float h = (wave1 + wave2 + ridge) * uAmp * (0.72 + env * 0.45) + audioBoost * (0.55 + env * 0.75);
    if (uLayer > 0.5) h = h * 0.58 - 1.15;
    p.y += h;
    vElev = h;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAG = `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uLayer;
  uniform float uEnergy;
  varying float vElev;
  varying vec2 vUv;
  void main() {
    float t = clamp((vElev + 1.4) / 3.2, 0.0, 1.0);
    vec3 col = mix(uColorB, uColorA, t);
    float gridX = smoothstep(0.92, 1.0, abs(sin(vUv.x * 64.0 * 3.14159)));
    float gridY = smoothstep(0.86, 1.0, abs(sin(vUv.y * 28.0 * 3.14159)));
    float line = max(gridX * 0.55, gridY * 0.95);
    float edgeFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x)
                   * smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.76, vUv.y);
    float alpha = (line * (uLayer > 0.5 ? 0.36 : 0.78) + t * (uLayer > 0.5 ? 0.08 : 0.26)) * edgeFade;
    vec3 finalCol = col * (0.75 + t * 0.95 + uEnergy * 0.65);
    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.96));
  }
`;

export function createSoundWorld(canvas, opts = {}) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    opts.onFallback?.();
    return { setMood() {}, setMode() {}, setAudioLevels() {}, dispose() {} };
  }

  const getSize = () => ({
    w: Math.max(canvas.clientWidth || window.innerWidth, 1),
    h: Math.max(canvas.clientHeight || window.innerHeight, 1),
  });
  const initSize = getSize();
  let quality = 'auto';
  const pixelRatio = () => quality === 'eco' ? 1 : Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : 1.5);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(initSize.w, initSize.h, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, initSize.w / initSize.h, 0.1, 100);
  camera.position.set(0, 4.4, 11.2);
  camera.lookAt(0, -0.35, 0);

  let curMood = WORLD_MOODS[opts.mood || 'Night'] || WORLD_MOODS.Night;
  let mode = opts.mode || 'terrain';
  const audio = { bass: 0, mid: 0, high: 0, energy: 0 };

  const makeUniforms = (layer) => ({
    uTime: { value: 0 },
    uAmp: { value: curMood.amp },
    uFreq: { value: curMood.freq },
    uBass: { value: 0 },
    uMid: { value: 0 },
    uHigh: { value: 0 },
    uEnergy: { value: 0 },
    uLayer: { value: layer },
    uColorA: { value: new THREE.Color(curMood.c1) },
    uColorB: { value: new THREE.Color(curMood.c2) },
  });

  const geo1 = new THREE.PlaneGeometry(34, 20, 120, 44);
  geo1.rotateX(-Math.PI / 2);
  const mat1 = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: makeUniforms(0),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh1 = new THREE.Mesh(geo1, mat1);
  scene.add(mesh1);

  const geo2 = new THREE.PlaneGeometry(34, 20, 88, 28);
  geo2.rotateX(-Math.PI / 2);
  const mat2 = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: makeUniforms(1),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh2 = new THREE.Mesh(geo2, mat2);
  scene.add(mesh2);

  // Subtle spatial particle field reacting to high frequencies
  const P_COUNT = 520;
  const pPos = new Float32Array(P_COUNT * 3);
  for (let i = 0; i < P_COUNT; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 30;
    pPos[i * 3 + 1] = Math.random() * 7.5 - 1.0;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: new THREE.Color(curMood.c1),
    size: 0.08,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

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

  const onResize = () => {
    const { w, h } = getSize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    if (reducedMotion) renderFrame(performance.now());
  };
  window.addEventListener('resize', onResize);

  const targetA = new THREE.Color(curMood.c1);
  const targetB = new THREE.Color(curMood.c2);

  let raf = 0;
  let t = 0;
  let last = performance.now();

  function renderFrame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      if (!reducedMotion) t += dt * curMood.speed * (1 + audio.energy * 0.65);
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3.5);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3.5);

      [mat1, mat2].forEach((m) => {
        m.uniforms.uTime.value = t;
        m.uniforms.uAmp.value += (curMood.amp - m.uniforms.uAmp.value) * Math.min(1, dt * 3);
        m.uniforms.uFreq.value += (curMood.freq - m.uniforms.uFreq.value) * Math.min(1, dt * 3);
        m.uniforms.uBass.value += (audio.bass - m.uniforms.uBass.value) * Math.min(1, dt * 10);
        m.uniforms.uMid.value += (audio.mid - m.uniforms.uMid.value) * Math.min(1, dt * 10);
        m.uniforms.uHigh.value += (audio.high - m.uniforms.uHigh.value) * Math.min(1, dt * 10);
        m.uniforms.uEnergy.value += (audio.energy - m.uniforms.uEnergy.value) * Math.min(1, dt * 8);
        m.uniforms.uColorA.value.lerp(targetA, Math.min(1, dt * 3.5));
        m.uniforms.uColorB.value.lerp(targetB, Math.min(1, dt * 3.5));
      });
      pMat.color.lerp(targetA, Math.min(1, dt * 3.5));
      pMat.opacity = 0.42 + audio.high * 0.45;
      particles.rotation.y = t * 0.04;

      if (mode === 'horizon') {
        camera.position.set(pointer.x * 1.4, 1.85 - pointer.y * 0.5, 9.2);
        camera.lookAt(0, 0.25, -4);
      } else if (mode === 'vortex') {
        camera.position.set(Math.sin(t * 0.16) * 6.5, 7.6, Math.cos(t * 0.16) * 7.8);
        camera.lookAt(0, -0.4, 0);
      } else if (mode === 'echo') {
        camera.position.set(pointer.x * 2.2, 6.2 - pointer.y * 0.7, 10.6);
        camera.lookAt(0, -0.6, 0);
      } else {
        camera.position.set(pointer.x * 2.0, 4.3 - pointer.y * 0.8 + scrollFrac * 1.6, 11.2 - scrollFrac * 2.6);
        camera.lookAt(0, -0.35 - scrollFrac * 0.4, 0);
      }

      renderer.render(scene, camera);
    }
    if (!reducedMotion) raf = requestAnimationFrame(renderFrame);
  }

  renderFrame(performance.now());

  const onVis = () => {
    if (!document.hidden && !raf && !reducedMotion) {
      last = performance.now();
      raf = requestAnimationFrame(renderFrame);
    }
  };
  document.addEventListener('visibilitychange', onVis);

  return {
    setMood(id) {
      curMood = WORLD_MOODS[id] || WORLD_MOODS.Night;
      targetA.set(curMood.c1);
      targetB.set(curMood.c2);
      document.body.style.backgroundColor = curMood.bg;
      document.documentElement.style.setProperty('--mw-accent', curMood.c1);
      document.documentElement.style.setProperty('--mw-accent-2', curMood.c2);
      if (reducedMotion) renderFrame(performance.now());
    },
    setMode(next) {
      mode = next;
      if (reducedMotion) renderFrame(performance.now());
    },
    setAudioLevels(bass = 0, mid = 0, high = 0) {
      audio.bass = bass;
      audio.mid = mid;
      audio.high = high;
      audio.energy = (bass + mid + high) / 3;
      if (reducedMotion) renderFrame(performance.now());
    },
    setQuality(level = 'auto') {
      quality = level;
      onResize();
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('touchmove', onPointer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      geo1.dispose(); mat1.dispose();
      geo2.dispose(); mat2.dispose();
      pGeo.dispose(); pMat.dispose();
      renderer.dispose();
    },
  };
}
