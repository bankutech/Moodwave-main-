import * as THREE from 'three';

const VERT = `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = `
  uniform float uAngle;
  uniform float uEnergy;
  uniform vec2 uLight;
  uniform vec3 uAccent;
  uniform vec3 uAccent2;

  varying vec2 vUv;
  varying vec3 vNormal;

  // Smooth spectral palette for physical thin-film CD diffraction
  vec3 spectrum(float t) {
    vec3 a = vec3(0.56, 0.54, 0.62);
    vec3 b = vec3(0.42, 0.38, 0.44);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.02, 0.34, 0.67);
    return a + b * cos(6.28318 * (c * t + d));
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0 || r < 0.255) discard;

    float theta = atan(p.y, p.x);
    float rotTheta = theta + uAngle;

    // Anti-aliased outer edge & inner clamping ring masks
    float outerEdge = 1.0 - smoothstep(0.985, 1.0, r);
    float innerEdge = smoothstep(0.255, 0.268, r);
    float alpha = outerEdge * innerEdge;

    // Disc base metallic silver-titanium polycarbonate
    vec3 baseMetal = vec3(0.16, 0.16, 0.20);
    vec3 tintMix = mix(uAccent, uAccent2, 0.5 + 0.5 * sin(rotTheta * 2.0));
    vec3 col = mix(baseMetal + vec3(0.17), tintMix * 0.48, 0.24);

    // Subtle analytic micro-groove shimmer (zero moire aliasing)
    float dataBand = smoothstep(0.32, 0.345, r) * (1.0 - smoothstep(0.94, 0.965, r));
    float groove = 0.5 + 0.5 * sin(r * 260.0);
    float fineBand = 0.5 + 0.5 * sin(r * 92.0 - 0.8);
    col += (groove * 0.018 + fineBand * 0.012) * dataBand;

    // Anisotropic butterfly diffraction lobes tied to pointer light direction
    vec2 Ldir = normalize(uLight + vec2(0.0001));
    float lAngle = atan(Ldir.y, Ldir.x);
    float rel = theta - lAngle;
    float lobe1 = pow(abs(cos(rel)), 8.0);
    float lobe2 = pow(abs(cos(rel - 1.15)), 12.0);
    float lobe3 = pow(abs(cos(rel + 0.85)), 4.2);

    vec3 disp1 = spectrum(rel * 0.48 + r * 0.85 + uAngle * 0.18);
    vec3 disp2 = spectrum(-rel * 0.32 + r * 0.55 - uAngle * 0.12 + 0.4);
    float energyBoost = 1.0 + uEnergy * 0.55;

    col += disp1 * lobe1 * 0.44 * dataBand * energyBoost;
    col += disp2 * lobe2 * 0.28 * dataBand * energyBoost;
    col += mix(uAccent, vec3(0.92, 0.96, 1.0), 0.35) * lobe3 * 0.24 * dataBand * energyBoost;

    // Studio softbox specular sweep
    float sweep = pow(max(0.0, cos(rel - 0.45)), 16.0);
    col += vec3(0.95, 0.97, 1.0) * sweep * (0.28 + uEnergy * 0.16) * dataBand;

    // Clear inner clamping ring & laser-etched border
    float clampRing = smoothstep(0.268, 0.295, r) * (1.0 - smoothstep(0.32, 0.34, r));
    col = mix(col, mix(vec3(0.75, 0.82, 0.94), uAccent, 0.28) * 0.48, clampRing * 0.65);

    // Subtle etched ring lines
    float ringA = exp(-pow(abs(r - 0.338) / 0.0055, 2.0));
    float ringB = exp(-pow(abs(r - 0.952) / 0.005, 2.0));
    col += vec3(0.92, 0.95, 1.0) * (ringA * 0.34 + ringB * 0.48);

    // Beveled clear polycarbonate rim glow
    float rim = smoothstep(0.955, 0.992, r);
    col += mix(vec3(0.92, 0.96, 1.0), uAccent, 0.32) * rim * (0.36 + uEnergy * 0.28);

    // Inner clear hub stays delicately translucent to blend with glass centre
    float innerFade = smoothstep(0.255, 0.325, r);
    alpha *= mix(0.42, 0.98, innerFade);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
  }
`;

export function createOpticalCD(container, {
  accent = '#8b6cff',
  accent2 = '#4f7cff',
  playing = false,
  baseSpeed = 0.22,
} = {}) {
  if (!container) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const getSize = () => ({
    w: Math.max(container.clientWidth || 320, 64),
    h: Math.max(container.clientHeight || 320, 64),
  });
  const s0 = getSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(s0.w, s0.h, false);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 2;

  const uniforms = {
    uAngle: { value: 0 },
    uEnergy: { value: 0 },
    uLight: { value: new THREE.Vector2(0.42, 0.68) },
    uAccent: { value: new THREE.Color(accent) },
    uAccent2: { value: new THREE.Color(accent2) },
  };

  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  let isPlaying = Boolean(playing);
  let targetEnergy = 0;
  let velocity = isPlaying ? 0.92 : baseSpeed;
  let targetLight = new THREE.Vector2(0.42, 0.68);
  let lastTs = 0;
  let raf = 0;

  function tick(ts = 0) {
    if (document.hidden) { raf = 0; return; }
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;

    const targetVel = reducedMotion ? 0 : (isPlaying ? 0.96 + targetEnergy * 0.55 : baseSpeed);
    velocity += (targetVel - velocity) * Math.min(1, dt * 3.2);
    uniforms.uAngle.value += velocity * dt;
    uniforms.uEnergy.value += (targetEnergy - uniforms.uEnergy.value) * Math.min(1, dt * 7.5);
    uniforms.uLight.value.lerp(targetLight, Math.min(1, dt * 6.0));

    renderer.render(scene, camera);
    if (!reducedMotion) raf = requestAnimationFrame(tick);
  }

  function resize() {
    const s = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(s.w, s.h, false);
    if (reducedMotion) renderer.render(scene, camera);
  }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(container);
  else window.addEventListener('resize', resize);

  const onVis = () => {
    if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; lastTs = 0; }
    else if (!document.hidden && !raf) tick();
  };
  document.addEventListener('visibilitychange', onVis);

  const onPointer = (e) => {
    const r = container.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    targetLight.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  tick();

  return {
    setMoodColors(c1, c2) {
      if (c1) uniforms.uAccent.value.set(c1);
      if (c2) uniforms.uAccent2.value.set(c2);
      if (reducedMotion) renderer.render(scene, camera);
    },
    setPlaying(flag) {
      isPlaying = Boolean(flag);
      if (reducedMotion) renderer.render(scene, camera);
    },
    setEnergy(val) {
      targetEnergy = Math.max(0, Math.min(1, Number(val) || 0));
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onPointer);
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    },
  };
}
