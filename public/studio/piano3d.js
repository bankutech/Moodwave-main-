import * as THREE from 'three';
import { RoomEnvironment } from '/vendor/three/environments/RoomEnvironment.js';
import { noteName } from './engine.js';

const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

function makeWalnutTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3b2115';
  g.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 1.5) {
    const tone = 44 + Math.floor((Math.sin(y * 0.19) + 1) * 14 + (Math.cos(y * 0.62) + 1) * 5);
    g.strokeStyle = `rgba(${tone + 26}, ${Math.floor(tone * 0.66)}, ${Math.floor(tone * 0.42)}, 0.45)`;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 24) g.lineTo(x, y + Math.sin(x * 0.032 + y * 0.06) * 2.1);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFloorTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#221a16';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    const y = i * 64;
    const s = 26 + ((i * 11) % 12);
    g.fillStyle = `rgb(${s + 10},${s + 2},${s - 4})`;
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

export function createPiano3D(container, { onNoteDown, onNoteUp, onHover } = {}) {
  if (!container) return { setKey() {}, rebuild() {}, setCamera() {}, dispose() {} };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    container.hidden = true;
    return { setKey() {}, rebuild() {}, setCamera() {}, dispose() {} };
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const getSize = () => ({
    w: Math.max(container.clientWidth || 900, 260),
    h: Math.max(container.clientHeight || 340, 220),
  });
  const s0 = getSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(s0.w, s0.h, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161214);
  scene.fog = new THREE.Fog(0x161214, 24, 48);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.72;

  const camera = new THREE.PerspectiveCamera(36, s0.w / s0.h, 0.1, 100);
  camera.position.set(1.6, 4.9, 11.4);
  camera.lookAt(0, -0.35, -0.4);

  // Warm recording-room lighting
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x201815, 0.76));
  const keyLight = new THREE.DirectionalLight(0xfff2da, 2.2);
  keyLight.position.set(4.5, 11, 8.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xd9e6ff, 0.7);
  fillLight.position.set(-7, 6, 6);
  scene.add(fillLight);

  const warmBack = new THREE.PointLight(0xffd2a1, 2.0, 24);
  warmBack.position.set(0, 4.5, -5.5);
  scene.add(warmBack);

  const walnutTex = makeWalnutTex();
  const floorTex = makeFloorTex();

  // Studio floor & warm back wall
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 34),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.76, metalness: 0.06 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -3.5, -1);
  floor.receiveShadow = true;
  scene.add(floor);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 22),
    new THREE.MeshStandardMaterial({ color: 0x1e1819, roughness: 0.94 }),
  );
  wall.position.set(0, 7.2, -5.2);
  wall.receiveShadow = true;
  scene.add(wall);

  const lacquerMat = new THREE.MeshPhysicalMaterial({ color: 0x111015, roughness: 0.14, metalness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.06 });
  const walnutMat = new THREE.MeshPhysicalMaterial({ map: walnutTex, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const soundboardMat = new THREE.MeshStandardMaterial({ color: 0xb9854c, roughness: 0.56 });
  const feltMat = new THREE.MeshStandardMaterial({ color: 0x8f1d2c, roughness: 0.96, metalness: 0.02 });
  const ivoryMatBase = new THREE.MeshPhysicalMaterial({ color: 0xf6f1e4, roughness: 0.22, metalness: 0.02, clearcoat: 0.55 });
  const ebonyMatBase = new THREE.MeshPhysicalMaterial({ color: 0x18171c, roughness: 0.3, metalness: 0.06, clearcoat: 0.5 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdcb97d, metalness: 0.92, roughness: 0.2 });

  const caseGroup = new THREE.Group();
  const keysGroup = new THREE.Group();
  scene.add(caseGroup, keysGroup);

  const keyEntries = new Map();
  let hitMeshes = [];
  const WHITE_W = 0.46;
  const WHITE_GAP = 0.026;
  const STEP = WHITE_W + WHITE_GAP;

  function buildKeyboard(baseMidi = 48, octaves = 3) {
    caseGroup.clear();
    keysGroup.clear();
    keyEntries.clear();
    hitMeshes = [];

    const whites = [];
    for (let m = baseMidi; m <= baseMidi + octaves * 12; m++) {
      if (!BLACK_OFFSETS.has(m % 12)) whites.push(m);
    }
    const totalW = whites.length * STEP;
    const startX = -totalW / 2 + STEP / 2;
    const cabW = totalW + 1.1;

    // Keybed
    const bed = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.48, 3.05), lacquerMat);
    bed.position.set(0, -0.36, -0.18);
    bed.castShadow = true;
    bed.receiveShadow = true;
    caseGroup.add(bed);

    // Full upright cabinet back body resting on the studio floor
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.1, 3.1, 1.5), lacquerMat);
    lowerBody.position.set(0, -1.96, -1.25);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    caseGroup.add(lowerBody);

    // Upper upright soundboard case
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(cabW, 2.35, 1.35), lacquerMat);
    upperBody.position.set(0, 1.02, -1.52);
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    caseGroup.add(upperBody);

    // Slight open angled top lid revealing warm spruce soundboard glow
    const interior = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.4, 0.14, 1.1), soundboardMat);
    interior.position.set(0, 2.16, -1.52);
    caseGroup.add(interior);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.16, 0.14, 1.48), walnutMat);
    lid.position.set(0, 2.42, -1.56);
    lid.rotation.x = 0.22;
    lid.castShadow = true;
    caseGroup.add(lid);

    // Music desk ledge & subtle brass maker's trim
    const desk = new THREE.Mesh(new THREE.BoxGeometry(totalW * 0.62, 0.1, 0.46), walnutMat);
    desk.position.set(0, 0.92, -0.78);
    desk.castShadow = true;
    caseGroup.add(desk);

    const brassRail = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.2, 0.05, 0.06), brassMat);
    brassRail.position.set(0, 0.44, -0.84);
    caseGroup.add(brassRail);

    // Crimson felt balance rail strip
    const felt = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.06, 0.08, 0.13), feltMat);
    felt.position.set(0, 0.08, -0.88);
    caseGroup.add(felt);

    // Walnut cheek blocks framing keyboard
    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 3.1), walnutMat);
      cheek.position.set(side * (totalW / 2 + 0.3), 0.04, -0.18);
      cheek.castShadow = true;
      cheek.receiveShadow = true;
      caseGroup.add(cheek);

      // Sculpted front console legs reaching floor
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 0.34), lacquerMat);
      leg.position.set(side * (totalW / 2 + 0.22), -1.98, 0.98);
      leg.castShadow = true;
      leg.receiveShadow = true;
      caseGroup.add(leg);

      // Brass casters
      const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 14), brassMat);
      caster.rotation.z = Math.PI / 2;
      caster.position.set(side * (totalW / 2 + 0.22), -3.44, 0.98);
      caseGroup.add(caster);
    });

    // Three brass foot pedals (soft / sostenuto / sustain)
    [-0.58, 0, 0.58].forEach((px) => {
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.52), brassMat);
      pedal.position.set(px, -3.14, -0.34);
      pedal.rotation.x = 0.08;
      pedal.castShadow = true;
      caseGroup.add(pedal);
    });

    // Authentic beveled white & ebony keys
    const whiteGeo = new THREE.BoxGeometry(WHITE_W, 0.23, 2.18);
    whiteGeo.translate(0, -0.02, 1.09);
    const blackGeo = new THREE.BoxGeometry(WHITE_W * 0.57, 0.36, 1.38);
    blackGeo.translate(0, 0.1, 0.69);

    whites.forEach((midi, i) => {
      const x = startX + i * STEP;
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.02, -0.84);
      const mat = ivoryMatBase.clone();
      const mesh = new THREE.Mesh(whiteGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { midi, isBlack: false };
      pivot.add(mesh);
      keysGroup.add(pivot);
      keyEntries.set(midi, { pivot, mat, isBlack: false, target: 0, angle: 0 });
      hitMeshes.push(mesh);

      if (BLACK_OFFSETS.has((midi + 1) % 12) && i < whites.length - 1) {
        const bm = midi + 1;
        const bpivot = new THREE.Group();
        bpivot.position.set(x + STEP * 0.5, 0.11, -0.86);
        const bmat = ebonyMatBase.clone();
        const bmesh = new THREE.Mesh(blackGeo, bmat);
        bmesh.castShadow = true;
        bmesh.receiveShadow = true;
        bmesh.userData = { midi: bm, isBlack: true };
        bpivot.add(bmesh);
        keysGroup.add(bpivot);
        keyEntries.set(bm, { pivot: bpivot, mat: bmat, isBlack: true, target: 0, angle: 0 });
        hitMeshes.push(bmesh);
      }
    });
  }

  buildKeyboard(48, window.innerWidth < 700 ? 2 : 3);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let heldMidi = null;

  const pick = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    return hits[0]?.object?.userData || null;
  };

  renderer.domElement.addEventListener('pointerdown', (e) => {
    const hit = pick(e);
    if (!hit) return;
    e.preventDefault();
    heldMidi = hit.midi;
    onNoteDown?.(hit.midi, 0.82);
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    const hit = pick(e);
    if (hit) onHover?.(noteName(hit.midi));
  });
  const releasePointer = () => {
    if (heldMidi !== null) {
      onNoteUp?.(heldMidi);
      heldMidi = null;
    }
  };
  renderer.domElement.addEventListener('pointerup', releasePointer);
  renderer.domElement.addEventListener('pointercancel', releasePointer);
  renderer.domElement.addEventListener('pointerleave', releasePointer);

  let camGoal = null;
  function setCamera(preset) {
    const pos = preset === 'top'
      ? new THREE.Vector3(0, 9.6, 2.0)
      : new THREE.Vector3(1.6, 4.9, 11.4);
    const look = preset === 'top'
      ? new THREE.Vector3(0, 0, 0.05)
      : new THREE.Vector3(0, -0.35, -0.4);
    if (reducedMotion) {
      camera.position.copy(pos);
      camera.lookAt(look);
      camGoal = null;
    } else {
      camGoal = { pos, look };
    }
  }

  const ro = new ResizeObserver(() => {
    if (!container.clientWidth) return;
    const { w, h } = getSize();
    camera.aspect = w / h;
    camera.zoom = Math.min(1, camera.aspect / 1.85);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });
  ro.observe(container);
  let visible = true;
  const viewport = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
  viewport.observe(container);

  // Subtle warm champagne active highlight (realistic, not neon purple!)
  const whiteActiveCol = new THREE.Color(0xf6d59e);
  const whiteBaseCol = new THREE.Color(0xf6f1e4);
  const blackActiveCol = new THREE.Color(0x5b4630);
  const blackBaseCol = new THREE.Color(0x18171c);

  let raf = 0;
  let last = performance.now();
  function animate(now) {
    raf = requestAnimationFrame(animate);
    if (document.hidden) { last = now; return; }
    if (!visible) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (camGoal) {
      camera.position.lerp(camGoal.pos, Math.min(1, dt * 6));
      camera.lookAt(camGoal.look);
      if (camera.position.distanceTo(camGoal.pos) < 0.05) camGoal = null;
    }

    keyEntries.forEach((entry) => {
      entry.angle += (entry.target - entry.angle) * Math.min(1, dt * 24);
      entry.pivot.rotation.x = entry.angle;
      const down = entry.target > 0.01;
      entry.mat.color.lerp(down ? (entry.isBlack ? blackActiveCol : whiteActiveCol) : (entry.isBlack ? blackBaseCol : whiteBaseCol), Math.min(1, dt * 18));
    });

    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(animate);

  return {
    setKey(midi, isDown) {
      const entry = keyEntries.get(midi);
      if (entry) entry.target = isDown ? 0.088 : 0;
    },
    rebuild(baseMidi, octaves) {
      buildKeyboard(baseMidi, octaves);
    },
    setCamera,
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      viewport.disconnect();
      walnutTex.dispose();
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
