import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const canvas = document.querySelector('#webgl');
const loaderScreen = document.querySelector('#loader');
const progressBar = document.querySelector('.progress span');
const panels = [...document.querySelectorAll('.panel')];

const scene = new THREE.Scene();
scene.fog = null;
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 160);
camera.position.set(0, 0.8, 9);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});

renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.72;
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const modelGroup = new THREE.Group();
scene.add(modelGroup);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(6, 6, 6);
keyLight.castShadow = true;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
rimLight.position.set(-7, 3, -5);
scene.add(rimLight);

const fillLight = new THREE.HemisphereLight(0xffffff, 0x000000, 0.45);
scene.add(fillLight);

let engine = null;
let meshes = [];
let modelReady = false;

let introDone = false;
let introStarted = false;

const modelState = {
  section: 0,
  explode: 0,
  float: 0,
  target: new THREE.Vector3(),
};

const PART_STAGES = [
  { keys: ['engine block', 'main bloc', 'surface block', 'the main bloc'], stage: 1, power: 0.18, mode: 'core' },
  { keys: ['turbo', 'intake', 'injection', 'filter'], stage: 2, power: 1.55, mode: 'right' },
  { keys: ['exhaust', 'hose', 'carrier'], stage: 2, power: 1.35, mode: 'back' },
  { keys: ['fuel', 'oil', 'drain', 'lubricator', 'input'], stage: 3, power: 1.9, mode: 'down' },
  { keys: ['cover', 'screw', 'mount', 'gear', 'lamella', 'steel', 'carrying', 'bearing', 'other side', 'reduction', 'plastic', 'metal'], stage: 4, power: 2.15, mode: 'out' },
];

const sectionLooks = [
  { body: 'theme-0', cam: [0.0, 0.72, 8.8], target: [2.72, -0.04, 0], pos: [5.00, -0.18, 0], rot: [0.04, -0.72, 0], scale: 0.82, explode: 0.0, exposure: 1.05, fog: 0.014 },
  { body: 'theme-1', cam: [0.0, 0.85, 8.2], target: [-2.5, -0.02, 0], pos: [-4.00, -0.16, 0], rot: [0.1, 0.92, -0.03], scale: 0.9, explode: 0.12, exposure: 1.1, fog: 0.016 },
  { body: 'theme-2', cam: [0.0, 0.74, 7.4], target: [2.6, 0.0, 0], pos: [4.00, -0.2, 0], rot: [-0.02, 2.25, 0.04], scale: 1.0, explode: 0.34, exposure: 1.16, fog: 0.017 },
  { body: 'theme-3', cam: [0.0, 0.82, 7.2], target: [-2.42, 0.0, 0], pos: [-3.08, -0.21, 0], rot: [0.12, 3.62, -0.08], scale: 1.02, explode: 0.72, exposure: 1.22, fog: 0.018 },
  { body: 'theme-4', cam: [0.0, 1.05, 8.0], target: [0, 0.03, 0], pos: [0.0, -0.22, 0], rot: [0.08, 5.9, 0], scale: 0.94, explode: 1.08, exposure: 1.12, fog: 0.015 },
];

function getPartStage(name) {
  const n = String(name || '').toLowerCase();

  return PART_STAGES.find(group => group.keys.some(key => n.includes(key))) || {
    stage: 4,
    power: 1.25,
    mode: 'out',
  };
}

function axisBoostForMode(mode, dir) {
  if (mode === 'core') return new THREE.Vector3(dir.x * 0.15, dir.y * 0.08, dir.z * 0.15);
  if (mode === 'right') return new THREE.Vector3(Math.abs(dir.x) + 0.65, dir.y * 0.35 + 0.15, dir.z * 0.45);
  if (mode === 'back') return new THREE.Vector3(dir.x * 0.35, dir.y * 0.35, dir.z - 0.85);
  if (mode === 'down') return new THREE.Vector3(dir.x * 0.45, dir.y - 0.75, dir.z * 0.45);

  return new THREE.Vector3(dir.x * 1.05, dir.y * 0.75 + 0.18, dir.z * 1.05);
}

function sectionRevealAmount(stage) {
  const x = modelState.section - (stage - 1.15);
  const v = THREE.MathUtils.clamp(x, 0, 1);

  return v * v * (3 - 2 * v);
}

function loadEngine() {
  const gltfLoader = new GLTFLoader();
  const draco = new DRACOLoader();

  draco.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/');
  gltfLoader.setDRACOLoader(draco);

  gltfLoader.load(
    './assets/engine2.glb',

    (gltf) => {
      engine = gltf.scene;

      normalizeModel(engine);
      prepareMeshes(engine);

      modelGroup.add(engine);
      modelReady = true;

      setInitialIntroPose();
      loaderScreen.classList.add('hide');
      requestAnimationFrame(playIntroAnimation);
    },

    undefined,

    () => {
      createFallbackEngine();

      modelReady = true;

      setInitialIntroPose();
      loaderScreen.classList.add('hide');
      requestAnimationFrame(playIntroAnimation);

      console.warn('Nije pronađen ./assets/engine2.glb. Prikazan je fallback model.');
    }
  );
}

function normalizeModel(object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  box.getSize(size);
  box.getCenter(center);

  object.position.sub(center);

  const maxAxis = Math.max(size.x, size.y, size.z);
  object.scale.setScalar(4.25 / maxAxis);
  object.rotation.y = Math.PI * 0.15;
}

function collectHierarchyName(object) {
  const names = [];
  let current = object;

  while (current) {
    if (current.name) names.push(current.name);
    current = current.parent;
  }

  return names.join(' / ');
}

function findEnginePartsRoot(object) {
  let root = null;

  object.traverse((child) => {
    const n = String(child.name || '').toLowerCase();

    if (!root && (n.includes('engine parts') || n === 'engine parts')) {
      root = child;
    }
  });

  return root || object;
}

function prepareMeshes(object) {
  meshes = [];

  const root = findEnginePartsRoot(object);
  const center = new THREE.Vector3();

  new THREE.Box3().setFromObject(object).getCenter(center);

  const animatedParts = root.children.length ? root.children : object.children;

  animatedParts.forEach((part, index) => {
    const box = new THREE.Box3().setFromObject(part);
    const world = new THREE.Vector3();

    box.getCenter(world);

    let dir = world.clone().sub(center);

    if (dir.lengthSq() < 0.0001) {
      dir.set(
        Math.cos(index),
        Math.sin(index * 1.7) * 0.4,
        Math.sin(index)
      );
    }

    dir.normalize();

    const hierarchyName = collectHierarchyName(part);
    const stageInfo = getPartStage(hierarchyName);
    const boosted = axisBoostForMode(stageInfo.mode, dir).normalize();

    part.userData.basePosition = part.position.clone();
    part.userData.baseRotation = part.rotation.clone();
    part.userData.hierarchyName = hierarchyName;
    part.userData.revealStage = stageInfo.stage;
    part.userData.power = stageInfo.power;
    part.userData.explodeDir = boosted.multiplyScalar(stageInfo.power * (0.9 + (index % 5) * 0.11));

    part.userData.spin = new THREE.Vector3(
      (Math.random() - 0.5) * 0.42,
      (Math.random() - 0.5) * 0.55,
      (Math.random() - 0.5) * 0.38
    );

    meshes.push(part);
  });

  object.traverse((child) => {
    if (!child.isMesh) return;

    child.castShadow = true;
    child.receiveShadow = true;

    if (child.material) {
      child.material = child.material.clone();
      child.material.metalness = Math.min(child.material.metalness ?? 0.45, 0.75);
      child.material.roughness = Math.max(child.material.roughness ?? 0.55, 0.55);
      child.material.envMapIntensity = 0.15;

      if (child.material.color) {
        child.material.color.multiplyScalar(0.78);
      }

      child.material.needsUpdate = true;
    }
  });

  console.table(
    meshes.map(part => ({
      part: part.name,
      stage: part.userData.revealStage,
      power: part.userData.power,
    }))
  );
}

function createFallbackEngine() {
  engine = new THREE.Group();

  const dark = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.75,
    roughness: 0.28,
  });

  const blue = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.55,
    roughness: 0.25,
  });

  const orange = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    metalness: 0.45,
    roughness: 0.32,
  });

  const parts = [
    new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.2), dark),
    new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.2, 48), blue),
    new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.08, 16, 80), orange),
    new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.6, 32), dark),
    new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 1.9), blue),
  ];

  parts[1].rotation.z = Math.PI / 2;
  parts[2].position.set(0, 0.05, 0.78);
  parts[3].rotation.x = Math.PI / 2;
  parts[3].position.set(0, -0.65, 0);
  parts[4].position.set(0.95, 0.05, 0);

  parts.forEach((part, index) => {
    part.position.x += (index - 2) * 0.08;
    engine.add(part);
  });

  normalizeModel(engine);
  prepareMeshes(engine);
  modelGroup.add(engine);
}

function setInitialIntroPose() {
  const introPosition = new THREE.Vector3(0, 4.4, 0);
  const introRotation = new THREE.Euler(-0.45, Math.PI, 0);
  const introScale = 0.95;

  const introCamera = new THREE.Vector3(0, 0.9, 8.2);
  const introTarget = new THREE.Vector3(0, 0, 0);

  modelGroup.position.copy(introPosition);
  modelGroup.rotation.copy(introRotation);
  modelGroup.scale.setScalar(introScale);

  camera.position.copy(introCamera);
  modelState.target.copy(introTarget);
  camera.lookAt(modelState.target);

  renderer.toneMappingExposure = 1.15;
  renderer.render(scene, camera);
}

function playIntroAnimation() {
  if (introStarted || !engine) return;

  introStarted = true;

  const heroLook = sectionLooks[0];

  document.body.classList.add('intro-active');

  const startPosition = new THREE.Vector3(0, 4.4, 0);
  const startRotation = new THREE.Euler(-0.45, Math.PI, 0);
  const startScale = 0.95;

  const finalPosition = new THREE.Vector3(...heroLook.pos);
  const finalRotation = heroLook.rot;
  const finalScale = heroLook.scale;

  const startCamera = new THREE.Vector3(0, 0.9, 8.2);
  const finalCamera = new THREE.Vector3(...heroLook.cam);

  const startTarget = new THREE.Vector3(0, 0, 0);
  const finalTarget = new THREE.Vector3(...heroLook.target);

  const duration = 4200;
  const startTime = performance.now();

  function easeInOutCubic(x) {
    return x < 0.5
      ? 4 * x * x * x
      : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function introFrame(now) {
    const elapsed = now - startTime;
    const progress = THREE.MathUtils.clamp(elapsed / duration, 0, 1);
    const moveProgress = easeInOutCubic(progress);

    modelGroup.position.lerpVectors(startPosition, finalPosition, moveProgress);

    modelGroup.rotation.x = THREE.MathUtils.lerp(
      startRotation.x,
      finalRotation[0],
      moveProgress
    );

    modelGroup.rotation.y = THREE.MathUtils.lerp(
      startRotation.y,
      finalRotation[1],
      moveProgress
    );

    modelGroup.rotation.z = THREE.MathUtils.lerp(
      startRotation.z,
      finalRotation[2],
      moveProgress
    );

    modelGroup.scale.setScalar(
      THREE.MathUtils.lerp(startScale, finalScale, moveProgress)
    );

    camera.position.lerpVectors(startCamera, finalCamera, moveProgress);

    modelState.target.lerpVectors(startTarget, finalTarget, moveProgress);
    camera.lookAt(modelState.target);

    renderer.toneMappingExposure = THREE.MathUtils.lerp(
      1.15,
      heroLook.exposure,
      moveProgress
    );

    if (progress < 1) {
      requestAnimationFrame(introFrame);
      return;
    }

    introDone = true;

    modelGroup.position.copy(finalPosition);
    modelGroup.rotation.set(finalRotation[0], finalRotation[1], finalRotation[2]);
    modelGroup.scale.setScalar(finalScale);

    camera.position.copy(finalCamera);
    modelState.target.copy(finalTarget);
    camera.lookAt(modelState.target);

    document.body.classList.remove('intro-active');
    document.body.classList.add('intro-finished');

    updateScrollState();
    revealPanel(panels[0]);
  }

  requestAnimationFrame(introFrame);
}

function updateScrollState() {
  if (!introDone) return;

  const scrollTop = scrollY;
  const maxScroll = document.body.scrollHeight - innerHeight;
  const totalProgress = maxScroll > 0 ? scrollTop / maxScroll : 0;

  if (progressBar) {
    progressBar.style.width = `${totalProgress * 100}%`;
  }

  const stepFloat = totalProgress * (sectionLooks.length - 1);
  const base = Math.floor(stepFloat);
  const next = Math.min(base + 1, sectionLooks.length - 1);
  const local = stepFloat - base;
  const smooth = local * local * (3 - 2 * local);

  const a = sectionLooks[base];
  const b = sectionLooks[next];

  modelState.section = stepFloat;
  modelState.explode = THREE.MathUtils.lerp(a.explode, b.explode, smooth);

  applyTheme(Math.round(stepFloat));

  camera.position.lerpVectors(
    new THREE.Vector3(...a.cam),
    new THREE.Vector3(...b.cam),
    smooth
  );

  modelState.target.lerpVectors(
    new THREE.Vector3(...a.target),
    new THREE.Vector3(...b.target),
    smooth
  );

  camera.lookAt(modelState.target);

  modelGroup.position.lerpVectors(
    new THREE.Vector3(...a.pos),
    new THREE.Vector3(...b.pos),
    smooth
  );

  modelGroup.rotation.x = THREE.MathUtils.lerp(a.rot[0], b.rot[0], smooth);
  modelGroup.rotation.y = THREE.MathUtils.lerp(a.rot[1], b.rot[1], smooth);
  modelGroup.rotation.z = THREE.MathUtils.lerp(a.rot[2], b.rot[2], smooth);

  const scale = THREE.MathUtils.lerp(a.scale, b.scale, smooth);
  modelGroup.scale.setScalar(scale);

  renderer.toneMappingExposure = THREE.MathUtils.lerp(a.exposure, b.exposure, smooth);

  if (scene.fog) {
    scene.fog.density = THREE.MathUtils.lerp(a.fog, b.fog, smooth);
  }
}

function applyTheme(index) {
  document.body.classList.remove('theme-1', 'theme-2', 'theme-3', 'theme-4');

  if (index > 0) {
    document.body.classList.add(`theme-${index}`);
  }
}

function animate(time = 0) {
  requestAnimationFrame(animate);

  if (introDone) {
    updateScrollState();
  }

  const t = time * 0.001;

  if (modelReady && engine) {
    if (introDone) {
      modelGroup.position.y += Math.sin(t * 1.4) * 0.004;
      modelGroup.rotation.y += 0.0012;
    }

    meshes.forEach((part, index) => {
      const base = part.userData.basePosition;
      const baseRot = part.userData.baseRotation;
      const dir = part.userData.explodeDir;

      const pulse = Math.sin(t * 1.8 + index * 0.37) * 0.018;
      const stagedReveal = sectionRevealAmount(part.userData.revealStage);
      const partExplode = modelState.explode * stagedReveal;

      part.position.x = THREE.MathUtils.lerp(
        part.position.x,
        base.x + dir.x * partExplode + pulse,
        0.095
      );

      part.position.y = THREE.MathUtils.lerp(
        part.position.y,
        base.y + dir.y * partExplode + pulse * 0.55,
        0.095
      );

      part.position.z = THREE.MathUtils.lerp(
        part.position.z,
        base.z + dir.z * partExplode,
        0.095
      );

      part.rotation.x = THREE.MathUtils.lerp(
        part.rotation.x,
        baseRot.x + part.userData.spin.x * partExplode,
        0.08
      );

      part.rotation.y = THREE.MathUtils.lerp(
        part.rotation.y,
        baseRot.y + part.userData.spin.y * partExplode,
        0.08
      );

      part.rotation.z = THREE.MathUtils.lerp(
        part.rotation.z,
        baseRot.z + part.userData.spin.z * partExplode,
        0.08
      );
    });
  }

  renderer.render(scene, camera);
}

function prepareTextReveals() {
  const revealElements = [...document.querySelectorAll('.typewriter')];

  revealElements.forEach((element) => {
    if (element.dataset.prepared === 'true') return;

    const text = element.textContent.trim();

    element.dataset.prepared = 'true';
    element.innerHTML = `<span class="reveal-inner">${text}</span>`;
  });
}

function revealPanel(panel) {
  if (!panel || panel.classList.contains('is-visible')) return;

  panel.classList.add('is-visible');

  const elements = [...panel.querySelectorAll('.typewriter')];

  elements.forEach((element, index) => {
    setTimeout(() => {
      element.classList.add('is-revealed');
    }, index * 160);
  });
}

function setupSectionReveals() {
  prepareTextReveals();

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!introDone) return;

        if (entry.isIntersecting) {
          revealPanel(entry.target);
        }
      });
    },
    {
      threshold: 0.45,
    }
  );

  panels.forEach((panel) => observer.observe(panel));
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
});

panels.forEach((panel, index) => {
  panel.addEventListener('mouseenter', () => {
    if (introDone) applyTheme(index);
  });
});

setupSectionReveals();
loadEngine();
animate();