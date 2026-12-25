import * as THREE from 'three';
import { OrbitControls } from '/vendor/three/controls/OrbitControls.js';
import { noteName } from './engine.js';

const FRETS = 18;
const NECK_LEN = 22;
const NECK_W = 3.2;
const INLAYS = [3, 5, 7, 9, 15, 17];

// Realistic non-linear fret spacing (12-TET scale length compressed for screen clarity)
function fretX(f) {
  if (f <= 0) return -NECK_LEN / 2;
  const norm = (1 - Math.pow(2, -f / 20)) / (1 - Math.pow(2, -FRETS / 20));
  return -NECK_LEN / 2 + norm * NECK_LEN;
}

function stringZ(s) {
  // s = 0 (high e) at bottom/front (+Z), s = 5 (low E) at top/back (-Z)
  return 1.25 - s * 0.5;
}

export function createFretboard3D(container, { onPluck, onHover } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    container.innerHTML = '<div class="fb3d-fallback">3D WebGL unavailable on this device — use the interactive 2D tab highway below.</div>';
    return {
      pluck() {},
      setChord() {},
      setUpcoming() {},
      setCapo() {},
      setTuning() {},
      setCamera() {},
      dispose() {},
    };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || 800, container.clientHeight || 340);
  container.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, (container.clientWidth || 800) / (container.clientHeight || 340), 0.1, 100);
  camera.position.set(0, 7.6, 8.8);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 6;
  controls.maxDistance = 24;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.target.set(0, 0, 0);

  // Lighting tailored to MoodWave's obsidian + magenta/cyan stage
  scene.add(new THREE.AmbientLight(0xdcd6f7, 0.75));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
  keyLight.position.set(4, 12, 8);
  scene.add(keyLight);

  const magentaRim = new THREE.PointLight(0xd946ef, 2.2, 26);
  magentaRim.position.set(-9, 4, -5);
  scene.add(magentaRim);

  const cyanRim = new THREE.PointLight(0x00c8ff, 1.8, 26);
  cyanRim.position.set(9, 4, 5);
  scene.add(cyanRim);

  // Rosewood fretboard + cream binding
  const boardGeo = new THREE.BoxGeometry(NECK_LEN + 0.8, 0.36, NECK_W);
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x26150e, roughness: 0.65, metalness: 0.08 });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(0.2, -0.2, 0);
  scene.add(board);

  const bindingGeo = new THREE.BoxGeometry(NECK_LEN + 0.82, 0.34, NECK_W + 0.14);
  const bindingMat = new THREE.MeshStandardMaterial({ color: 0xe6d8bc, roughness: 0.45 });
  const binding = new THREE.Mesh(bindingGeo, bindingMat);
  binding.position.set(0.2, -0.22, 0);
  scene.add(binding);

  // Nut (fret 0) + Fretwires (1..18)
  const nutMat = new THREE.MeshStandardMaterial({ color: 0xf5ebd6, roughness: 0.35 });
  const nut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, NECK_W + 0.06), nutMat);
  nut.position.set(fretX(0), 0.02, 0);
  scene.add(nut);

  const fretMat = new THREE.MeshStandardMaterial({ color: 0xc2bcb0, metalness: 0.85, roughness: 0.22 });
  for (let f = 1; f <= FRETS; f++) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, NECK_W, 10), fretMat);
    wire.rotation.x = Math.PI / 2;
    wire.position.set(fretX(f), 0.0, 0);
    scene.add(wire);
  }

  // Pearloid Inlays
  const inlayMat = new THREE.MeshStandardMaterial({ color: 0xf2eefc, emissive: 0x2a1840, roughness: 0.25, metalness: 0.2 });
  INLAYS.forEach((f) => {
    const x = (fretX(f - 1) + fretX(f)) / 2;
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), inlayMat);
    dot.position.set(x, -0.01, 0);
    scene.add(dot);
  });
  const x12 = (fretX(11) + fretX(12)) / 2;
  [-0.72, 0.72].forEach((z) => {
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), inlayMat);
    dot.position.set(x12, -0.01, z);
    scene.add(dot);
  });

  // Capo bar
  const capoMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.22, NECK_W + 0.28),
    new THREE.MeshStandardMaterial({ color: 0xffcc33, metalness: 0.6, roughness: 0.25, emissive: 0x442b00 }),
  );
  capoMesh.visible = false;
  scene.add(capoMesh);

  // 6 Strings
  const stringMeshes = [];
  const stringEnergy = new Float32Array(6);
  const stringGeo = new THREE.CylinderGeometry(1, 1, NECK_LEN + 0.8, 8);
  stringGeo.rotateZ(Math.PI / 2);

  for (let s = 0; s < 6; s++) {
    const radius = 0.016 + s * 0.0055;
    const mat = new THREE.MeshStandardMaterial({
      color: s >= 3 ? 0xd9b37c : 0xe8e6f0,
      metalness: 0.85,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(stringGeo, mat);
    mesh.scale.set(1, radius, radius);
    mesh.position.set(0.2, 0.12, stringZ(s));
    scene.add(mesh);
    stringMeshes.push(mesh);
  }

  // Note indicator pools (Chord magenta, Upcoming cyan, Active gold)
  const chordGroup = new THREE.Group();
  const upcomingGroup = new THREE.Group();
  const activeGroup = new THREE.Group();
  scene.add(chordGroup, upcomingGroup, activeGroup);

  const sphereGeo = new THREE.SphereGeometry(0.16, 18, 18);
  const ringGeo = new THREE.RingGeometry(0.18, 0.25, 24);
  ringGeo.rotateX(-Math.PI / 2);

  const chordMat = new THREE.MeshStandardMaterial({ color: 0xd946ef, emissive: 0xd946ef, emissiveIntensity: 0.7 });
  const upcomingMat = new THREE.MeshBasicMaterial({ color: 0x00c8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });

  const activePulses = [];
  let currentCapo = 0;
  let currentTuning = [64, 59, 55, 50, 45, 40];
  let currentLabels = ['e', 'B', 'G', 'D', 'A', 'E'];

  const notePosX = (f) => (f === 0 ? fretX(0) - 0.2 : (fretX(f - 1) + fretX(f)) / 2);

  // Invisible hit targets for Raycasting (6 x 19)
  const hitTargets = [];
  const hitGeo = new THREE.PlaneGeometry(1, 0.46);
  hitGeo.rotateX(-Math.PI / 2);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= FRETS; f++) {
      const w = f === 0 ? 0.65 : Math.max(0.4, fretX(f) - fretX(f - 1));
      const target = new THREE.Mesh(hitGeo, hitMat);
      target.scale.set(w, 1, 1);
      target.position.set(notePosX(f), 0.14, stringZ(s));
      target.userData = { s, f };
      scene.add(target);
      hitTargets.push(target);
    }
  }

  // Hover reticle
  const hoverMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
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
      hoverMesh.position.set(notePosX(hit.f), 0.04, stringZ(hit.s));
      const realFret = Math.max(hit.f, currentCapo);
      const midi = currentTuning[hit.s] + realFret;
      onHover?.({ string: hit.s, label: currentLabels[hit.s], fret: realFret, note: noteName(midi) });
    } else {
      hoverMesh.visible = false;
    }
  });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return; // Was an orbit drag, not a click
    const hit = pick(e.clientX, e.clientY);
    if (hit) onPluck?.(hit.s, Math.max(hit.f, currentCapo));
  });

  function pluck(s, f, technique = 'normal') {
    if (s < 0 || s > 5) return;
    const clampedFret = Math.min(Math.max(f, 0), FRETS);
    stringEnergy[s] = 1.0;

    const color = technique === 'mute' ? 0xfb7185 : technique === 'bend' ? 0x00c8ff : 0xffcc33;
    const orb = new THREE.Mesh(
      sphereGeo,
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, transparent: true, opacity: 1 }),
    );
    orb.position.set(notePosX(clampedFret), 0.16, stringZ(s));

    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    ring.position.set(notePosX(clampedFret), 0.05, stringZ(s));

    activeGroup.add(orb, ring);
    activePulses.push({ orb, ring, age: 0, life: 0.55, technique, baseZ: stringZ(s) });
  }

  function setChord(frets) {
    chordGroup.clear();
    if (!frets) return;
    frets.forEach((f, s) => {
      if (f === null || f === undefined) return;
      const orb = new THREE.Mesh(sphereGeo, chordMat);
      orb.scale.setScalar(0.85);
      orb.position.set(notePosX(Math.min(f + currentCapo, FRETS)), 0.12, stringZ(s));
      chordGroup.add(orb);
    });
  }

  function setUpcoming(notes) {
    upcomingGroup.clear();
    (notes || []).forEach((n) => {
      const ring = new THREE.Mesh(ringGeo, upcomingMat);
      ring.position.set(notePosX(Math.min(n.fret + currentCapo, FRETS)), 0.04, stringZ(n.string));
      upcomingGroup.add(ring);
    });
  }

  function setCapo(capo) {
    currentCapo = capo;
    capoMesh.visible = capo > 0;
    if (capo > 0) {
      capoMesh.position.set(fretX(capo) - 0.14, 0.14, 0);
    }
  }

  function setTuning(open, labels) {
    currentTuning = open;
    currentLabels = labels;
  }

  function setCamera(preset) {
    if (preset === 'top') {
      camera.position.set(0, 14.5, 0.5);
      controls.target.set(0, 0, 0);
    } else if (preset === 'bridge') {
      camera.position.set(11.5, 3.2, 4.2);
      controls.target.set(-2, 0, 0);
    } else {
      camera.position.set(0, 7.6, 8.8);
      controls.target.set(0, 0, 0);
    }
    controls.update();
  }

  const ro = new ResizeObserver(() => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  ro.observe(container);

  let raf = 0;
  let last = performance.now();
  function animate(now) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    // Vibrate strings
    for (let s = 0; s < 6; s++) {
      if (stringEnergy[s] > 0.005) {
        stringEnergy[s] *= Math.pow(0.08, dt);
        const vib = Math.sin(now * 0.09 + s) * 0.035 * stringEnergy[s];
        stringMeshes[s].position.z = stringZ(s) + vib;
      } else {
        stringEnergy[s] = 0;
        stringMeshes[s].position.z = stringZ(s);
      }
    }

    // Animate active note pulses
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
      if (p.technique === 'bend') {
        p.orb.position.z = p.baseZ - Math.sin(t * Math.PI) * 0.25;
      }
      p.ring.scale.setScalar(1 + t * 1.4);
      p.ring.material.opacity = 0.9 * (1 - t);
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
      controls.dispose();
      renderer.dispose();
    },
  };
}
