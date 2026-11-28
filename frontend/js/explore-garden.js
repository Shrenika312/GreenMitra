import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// ============================================================
// Constants & State
// ============================================================
const API_BASE = "http://localhost:5000/api";

const PART_ICONS = {
  root: "🌱",
  roots: "🌱",
  stem: "🌿",
  leaf: "🍃",
  leaves: "🍃",
  flower: "🌸",
  flowers: "🌸",
  fruit: "🍎",
  fruits: "🍎",
  seed: "🌰",
  seeds: "🌰",
  bark: "🌳",
  whole_plant: "🪴",
};

// Normalize part names to handle plural/singular variations
const normalizePartName = (name) => {
  if (!name) return name;
  const lower = name.toLowerCase().trim();
  const mapping = {
    'leaves': 'leaf',
    'roots': 'root',
    'flowers': 'flower',
    'fruits': 'fruit',
    'seeds': 'seed',
  };
  return mapping[lower] || lower;
};

const PART_COLORS = {
  root: 0x8b5a2b,
  stem: 0x2d7a3a,
  leaf: 0x3a9d4d,
  leaves: 0x3a9d4d,
  flower: 0xe91e63,
  fruit: 0xe65100,
  seed: 0x795548,
  bark: 0x6b4423,
  whole_plant: 0x2d7a3a,
};

// State
let plants = [];
let currentPlant = null;
let plantParts = [];
let selectedPart = null;
let hoveredPart = null;
let autoRotate = true;
let isFullscreen = false;
let isMobile = window.innerWidth < 992;

// DOM Elements
const canvas = document.getElementById("plantCanvas");
const viewerContainer = document.getElementById("viewerContainer");
const loadingOverlay = document.getElementById("loadingOverlay");
const errorOverlay = document.getElementById("errorOverlay");
const errorMessage = document.getElementById("errorMessage");
const emptyState = document.getElementById("emptyState");
const partTooltip = document.getElementById("partTooltip");
const plantSelect = document.getElementById("plantSelect");
const partsList = document.getElementById("partsList");
const plantMiniCardWrap = document.getElementById("plantMiniCardWrap");
const plantDescriptionText = document.getElementById("plantDescriptionText");
const infoPanel = document.getElementById("infoPanel");
const infoPanelMobile = document.getElementById("infoPanelMobile");
const welcomeCard = document.getElementById("welcomeCard");
const welcomeCardMobile = document.getElementById("welcomeCardMobile");
const btnAutoRotate = document.getElementById("btnAutoRotate");
const btnReset = document.getElementById("btnReset");
const btnFullscreen = document.getElementById("btnFullscreen");

// ============================================================
// Three.js Setup
// ============================================================
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
camera.position.set(0, 2.5, 7);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Lights
const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(ambientLight);

const mainLight = new THREE.DirectionalLight(0xfff5e6, 1.4);
mainLight.position.set(4, 6, 5);
mainLight.castShadow = true;
mainLight.shadow.mapSize.width = 1024;
mainLight.shadow.mapSize.height = 1024;
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0x88ccff, 0.4);
fillLight.position.set(-4, 2, -3);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 0.5);
rimLight.position.set(0, 3, -5);
scene.add(rimLight);

// Ground
const groundGeometry = new THREE.CircleGeometry(3.2, 48);
const groundMaterial = new THREE.MeshStandardMaterial({
  color: 0x7cb342,
  roughness: 0.9,
  metalness: 0,
  transparent: true,
  opacity: 0.85,
});
const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.02;
ground.receiveShadow = true;
scene.add(ground);

// Ground ring decoration
const ringGeometry = new THREE.RingGeometry(2.6, 3.0, 48);
const ringMaterial = new THREE.MeshBasicMaterial({
  color: 0x4caf50,
  transparent: true,
  opacity: 0.25,
  side: THREE.DoubleSide,
});
const groundRing = new THREE.Mesh(ringGeometry, ringMaterial);
groundRing.rotation.x = -Math.PI / 2;
groundRing.position.y = -0.01;
scene.add(groundRing);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.5;
controls.maxDistance = 14;
controls.maxPolarAngle = Math.PI * 0.85;
controls.target.set(0, 1.6, 0);
controls.autoRotate = true;
controls.autoRotateSpeed = 1.2;

// Plant group
let plantGroup = new THREE.Group();
scene.add(plantGroup);

// Raycaster
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const clickableMeshes = [];

// ============================================================
// Procedural Plant Model Builder
// ============================================================
function createLeafShape() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.35, 0.18, 0.5, 0);
  shape.quadraticCurveTo(0.35, -0.18, 0, 0);
  return shape;
}

function createLeafMesh(scale = 1, color = 0x3a9d4d) {
  const shape = createLeafShape();
  const geometry = new THREE.ShapeGeometry(shape);
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.5,
    metalness: 0.05,
    side: THREE.DoubleSide,
    emissive: 0x000000,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.set(scale, scale, scale);
  mesh.castShadow = true;
  mesh.userData.partName = "leaf";
  return mesh;
}

function createFlowerMesh(scale = 1) {
  const group = new THREE.Group();
  const petalMaterial = new THREE.MeshStandardMaterial({
    color: 0xe91e63,
    roughness: 0.4,
    metalness: 0.1,
    emissive: 0x000000,
    side: THREE.DoubleSide,
  });
  const centerMaterial = new THREE.MeshStandardMaterial({
    color: 0xffeb3b,
    roughness: 0.3,
    metalness: 0.1,
    emissive: 0x000000,
  });

  // Petals
  for (let i = 0; i < 5; i++) {
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.quadraticCurveTo(0.12, 0.22, 0, 0.4);
    petalShape.quadraticCurveTo(-0.12, 0.22, 0, 0);
    const petalGeo = new THREE.ShapeGeometry(petalShape);
    const petal = new THREE.Mesh(petalGeo, petalMaterial);
    petal.rotation.z = (i * Math.PI * 2) / 5;
    petal.position.y = 0.12;
    petal.castShadow = true;
    petal.userData.partName = "flower";
    group.add(petal);
  }

  // Center
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), centerMaterial);
  center.position.y = 0.1;
  center.userData.partName = "flower";
  group.add(center);

  group.scale.set(scale, scale, scale);
  group.userData.partName = "flower";
  return group;
}

function createSeedMesh(scale = 1) {
  const material = new THREE.MeshStandardMaterial({
    color: 0x795548,
    roughness: 0.7,
    metalness: 0.1,
    emissive: 0x000000,
  });
  const seed = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), material);
  seed.scale.set(1, 1.3, 1);
  seed.castShadow = true;
  seed.userData.partName = "seed";
  seed.scale.multiplyScalar(scale);
  return seed;
}

function createRootMesh() {
  const group = new THREE.Group();
  const rootMaterial = new THREE.MeshStandardMaterial({
    color: 0x8b5a2b,
    roughness: 0.85,
    metalness: 0.05,
    emissive: 0x000000,
  });

  // Main root base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.5, 8), rootMaterial);
  base.position.y = -0.25;
  base.castShadow = true;
  base.userData.partName = "root";
  group.add(base);

  // Branching roots
  const rootBranches = [
    { angle: 0, len: 0.5, tilt: 0.5 },
    { angle: Math.PI * 0.5, len: 0.45, tilt: 0.55 },
    { angle: Math.PI, len: 0.55, tilt: 0.45 },
    { angle: Math.PI * 1.5, len: 0.4, tilt: 0.6 },
  ];

  rootBranches.forEach((branch) => {
    const rootGeo = new THREE.CylinderGeometry(0.05, 0.09, branch.len, 6);
    const root = new THREE.Mesh(rootGeo, rootMaterial);
    root.position.set(
      Math.cos(branch.angle) * 0.12,
      -0.1 - branch.len * 0.3,
      Math.sin(branch.angle) * 0.12
    );
    root.rotation.z = Math.cos(branch.angle) * branch.tilt;
    root.rotation.x = Math.sin(branch.angle) * branch.tilt;
    root.castShadow = true;
    root.userData.partName = "root";
    group.add(root);
  });

  group.userData.partName = "root";
  return group;
}

function createStemMesh(height = 2.2, radius = 0.1) {
  const group = new THREE.Group();
  const stemMaterial = new THREE.MeshStandardMaterial({
    color: 0x2d7a3a,
    roughness: 0.6,
    metalness: 0.05,
    emissive: 0x000000,
  });

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.7, radius, height, 10), stemMaterial);
  stem.position.y = height / 2;
  stem.castShadow = true;
  stem.userData.partName = "stem";
  group.add(stem);

  // Small branch nodes
  const nodeCount = 4;
  for (let i = 0; i < nodeCount; i++) {
    const y = 0.4 + (i * (height - 0.8)) / (nodeCount - 1);
    const node = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.1, 8, 8), stemMaterial);
    node.position.y = y;
    node.userData.partName = "stem";
    group.add(node);
  }

  group.userData.partName = "stem";
  return group;
}

function createBarkMesh(height = 2.2, radius = 0.12) {
  const group = new THREE.Group();
  const barkMaterial = new THREE.MeshStandardMaterial({
    color: 0x6b4423,
    roughness: 0.9,
    metalness: 0.05,
    emissive: 0x000000,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.8, radius * 1.2, height, 10), barkMaterial);
  trunk.position.y = height / 2;
  trunk.castShadow = true;
  trunk.userData.partName = "bark";
  group.add(trunk);

  // Texture bumps
  for (let i = 0; i < 8; i++) {
    const y = 0.3 + (i * (height - 0.6)) / 7;
    const angle = (i * 0.8) % (Math.PI * 2);
    const bump = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.25, 6, 6),
      barkMaterial
    );
    bump.position.set(Math.cos(angle) * radius * 0.7, y, Math.sin(angle) * radius * 0.7);
    bump.userData.partName = "bark";
    group.add(bump);
  }

  group.userData.partName = "bark";
  return group;
}

function buildPlantModel(plant) {
  // Clear previous model
  clearPlantModel();

  const plantName = (plant.name || plant.plant_name || "").toLowerCase();
  const isTree = plantName.includes("neem") || plantName.includes("tree");
  const isSucculent = plantName.includes("aloe");
  const isClimber = plantName.includes("giloy");

  const stemHeight = isTree ? 2.6 : isSucculent ? 0.8 : 2.0;
  const stemRadius = isTree ? 0.14 : isSucculent ? 0.35 : 0.1;

  // ===== ROOT =====
  const rootGroup = createRootMesh();
  plantGroup.add(rootGroup);

  // ===== STEM / BARK =====
  let stemGroup;
  if (isTree) {
    stemGroup = createBarkMesh(stemHeight, stemRadius);
  } else if (isSucculent) {
    // Aloe-like thick leaves from base
    stemGroup = new THREE.Group();
    const succulentMaterial = new THREE.MeshStandardMaterial({
      color: 0x4caf50,
      roughness: 0.4,
      metalness: 0.1,
      emissive: 0x000000,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, 0);
      leafShape.quadraticCurveTo(0.18, 0.5, 0, 1.1);
      leafShape.quadraticCurveTo(-0.18, 0.5, 0, 0);
      const leafGeo = new THREE.ShapeGeometry(leafShape);
      const leaf = new THREE.Mesh(leafGeo, succulentMaterial);
      leaf.position.set(Math.cos(angle) * 0.15, 0.1, Math.sin(angle) * 0.15);
      leaf.rotation.y = -angle;
      leaf.rotation.z = 0.15;
      leaf.castShadow = true;
      leaf.userData.partName = "leaf";
      stemGroup.add(leaf);
    }
    stemGroup.userData.partName = "leaf";
  } else {
    stemGroup = createStemMesh(stemHeight, stemRadius);
  }
  plantGroup.add(stemGroup);

  // ===== LEAVES =====
  const leafGroup = new THREE.Group();
  leafGroup.userData.partName = "leaf";

  if (isSucculent) {
    // Leaves already added as succulent
  } else if (isClimber) {
    // Giloy: heart-shaped leaves along a climbing stem
    const leafCount = 10;
    for (let i = 0; i < leafCount; i++) {
      const t = i / (leafCount - 1);
      const y = 0.3 + t * (stemHeight - 0.4);
      const angle = i * 1.1;
      const leaf = createLeafMesh(0.55, 0x43a047);
      leaf.position.set(Math.cos(angle) * 0.35, y, Math.sin(angle) * 0.35);
      leaf.rotation.y = -angle;
      leaf.rotation.z = 0.3;
      leafGroup.add(leaf);
    }
  } else {
    // Standard: leaves at nodes along the stem
    const leafCount = isTree ? 12 : 8;
    const levels = isTree ? 4 : 3;
    const leavesPerLevel = Math.ceil(leafCount / levels);

    for (let level = 0; level < levels; level++) {
      const y = 0.5 + (level * (stemHeight - 1.0)) / (levels - 1);
      for (let i = 0; i < leavesPerLevel; i++) {
        const angle = (i / leavesPerLevel) * Math.PI * 2 + level * 0.7;
        const leaf = createLeafMesh(0.5 + level * 0.08, level % 2 === 0 ? 0x3a9d4d : 0x43a047);
        leaf.position.set(
          Math.cos(angle) * (0.3 + level * 0.05),
          y,
          Math.sin(angle) * (0.3 + level * 0.05)
        );
        leaf.rotation.y = -angle;
        leaf.rotation.z = 0.25 + level * 0.05;
        leafGroup.add(leaf);
      }
    }
  }
  plantGroup.add(leafGroup);

  // ===== FLOWERS =====
  const flowerGroup = new THREE.Group();
  flowerGroup.userData.partName = "flower";

  if (!isSucculent) {
    const flowerCount = isTree ? 6 : 4;
    for (let i = 0; i < flowerCount; i++) {
      const angle = (i / flowerCount) * Math.PI * 2 + 0.5;
      const y = stemHeight - 0.15 - (i % 2) * 0.2;
      const flower = createFlowerMesh(0.7);
      flower.position.set(Math.cos(angle) * 0.4, y, Math.sin(angle) * 0.4);
      flower.rotation.y = -angle;
      flowerGroup.add(flower);
    }
  }
  plantGroup.add(flowerGroup);

  // ===== SEEDS =====
  const seedGroup = new THREE.Group();
  seedGroup.userData.partName = "seed";

  if (!isSucculent) {
    const seedCount = 5;
    for (let i = 0; i < seedCount; i++) {
      const angle = (i / seedCount) * Math.PI * 2 + 1.2;
      const y = 0.35 + (i % 3) * 0.15;
      const seed = createSeedMesh(0.8);
      seed.position.set(Math.cos(angle) * 0.22, y, Math.sin(angle) * 0.22);
      seedGroup.add(seed);
    }
  }
  plantGroup.add(seedGroup);

  // ===== FRUIT (for tree plants) =====
  if (isTree) {
    const fruitGroup = new THREE.Group();
    fruitGroup.userData.partName = "fruit";
    const fruitMaterial = new THREE.MeshStandardMaterial({
      color: 0xe65100,
      roughness: 0.4,
      metalness: 0.1,
      emissive: 0x000000,
    });
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + 0.8;
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), fruitMaterial);
      fruit.position.set(Math.cos(angle) * 0.35, 1.2 + (i % 2) * 0.3, Math.sin(angle) * 0.35);
      fruit.castShadow = true;
      fruit.userData.partName = "fruit";
      fruitGroup.add(fruit);
    }
    plantGroup.add(fruitGroup);
  }

  // Center the plant
  plantGroup.position.y = 0;
  plantGroup.position.x = 0;
  plantGroup.position.z = 0;

  // Collect clickable meshes
  collectClickableMeshes();
}

function clearPlantModel() {
  // Dispose geometries and materials
  plantGroup.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }
  });
  plantGroup.clear();
  clickableMeshes.length = 0;
}

function collectClickableMeshes() {
  plantGroup.traverse((child) => {
    if (child.isMesh && child.userData.partName) {
      clickableMeshes.push(child);
    }
  });
}

// ============================================================
// Highlighting
// ============================================================
function highlightPart(partName, intensity = 0.35) {
  plantGroup.traverse((child) => {
    if (child.isMesh && child.userData.partName === partName) {
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((mat) => {
          if (mat.emissive) {
            mat.emissive.setHex(PART_COLORS[partName] || 0x4caf50);
            mat.emissiveIntensity = intensity;
          }
        });
      }
    }
  });
}

function clearHighlight() {
  plantGroup.traverse((child) => {
    if (child.isMesh && child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((mat) => {
        if (mat.emissive) {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      });
    }
  });
}

function applySelectionHighlight(partName) {
  clearHighlight();
  if (partName) {
    highlightPart(partName, 0.5);
  }
}

// ============================================================
// Camera Focus Animation
// ============================================================
let cameraAnim = null;

function focusCameraOnPart(partName) {
  // Find the bounding box of the part
  const partMeshes = [];
  plantGroup.traverse((child) => {
    if (child.isMesh && child.userData.partName === partName) {
      partMeshes.push(child);
    }
  });

  if (partMeshes.length === 0) return;

  const box = new THREE.Box3();
  partMeshes.forEach((mesh) => {
    mesh.updateWorldMatrix(true, false);
    const meshBox = new THREE.Box3().setFromObject(mesh);
    box.union(meshBox);
  });

  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.3);

  // Calculate target camera position
  const direction = camera.position.clone().sub(controls.target).normalize();
  const targetPos = center.clone().add(direction.multiplyScalar(maxDim * 2.2));

  // Animate
  const startPos = camera.position.clone();
  const startTarget = controls.target.clone();
  const duration = 800;
  const startTime = performance.now();

  cameraAnim = {
    startPos,
    startTarget,
    targetPos,
    targetCenter: center,
    duration,
    startTime,
  };
}

function updateCameraAnimation() {
  if (!cameraAnim) return;

  const { startPos, startTarget, targetPos, targetCenter, duration, startTime } = cameraAnim;
  const elapsed = performance.now() - startTime;
  const t = Math.min(elapsed / duration, 1);
  const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic

  camera.position.lerpVectors(startPos, targetPos, eased);
  controls.target.lerpVectors(startTarget, targetCenter, eased);
  controls.update();

  if (t >= 1) {
    cameraAnim = null;
  }
}

// ============================================================
// Part Selection & Info Display
// ============================================================
function selectPart(partName) {
  selectedPart = partName;
  applySelectionHighlight(partName);

  // Update parts list - normalize for comparison
  const normalizedSelected = normalizePartName(partName);
  document.querySelectorAll(".part-item").forEach((item) => {
    const itemPart = item.dataset.part || "";
    const normalizedItem = normalizePartName(itemPart);
    const isActive = normalizedItem === normalizedSelected || itemPart.toLowerCase() === partName.toLowerCase();
    item.classList.toggle("active", isActive);
    item.setAttribute("aria-selected", isActive ? "true" : "false");
  });

  // Hide empty state
  if (emptyState) emptyState.style.display = "none";

  // Focus camera
  focusCameraOnPart(partName);

  // Fetch and display info
  fetchPartInfo(partName);
}

async function fetchPartInfo(partName) {
  if (!currentPlant) return;

  const partKey = partName.toLowerCase();
  const normalizedKey = normalizePartName(partKey);
  
  const partData = plantParts.find(
    (p) => {
      const pName = (p.part_name || "").toLowerCase();
      const normalizedPName = normalizePartName(pName);
      return pName === partKey || normalizedPName === normalizedKey || normalizedPName === partKey;
    }
  );

  if (!partData) {
    console.log(`No part data found for: ${partName} (key: ${partKey}, normalized: ${normalizedKey})`);
    console.log('Available parts:', plantParts.map(p => p.part_name));
    renderPartInfoUnavailable(partName);
    return;
  }

  console.log('Found part data:', partData);
  renderPartInfo(partData);
}

function renderPartInfo(partData) {
  const partName = partData.part_name;
  const icon = PART_ICONS[partName.toLowerCase()] || "🌿";

  const html = `
    <div class="d-flex align-items-center justify-content-between mb-2">
      <span class="part-badge"><span>${icon}</span> ${escapeHtml(partName)}</span>
    </div>

    ${partData.medicinal_uses ? `
      <div class="info-section">
        <h6><i class="bi bi-capsule me-1"></i> Medicinal Uses</h6>
        <p>${escapeHtml(partData.medicinal_uses)}</p>
      </div>
    ` : ""}

    ${partData.benefits ? `
      <div class="info-section">
        <h6><i class="bi bi-stars me-1"></i> Benefits</h6>
        <ul class="benefits-list">
          ${partData.benefits.split(/[,;]/).map((b) => `<li>${escapeHtml(b.trim())}</li>`).join("")}
        </ul>
      </div>
    ` : ""}

    ${partData.traditional_uses ? `
      <div class="info-section">
        <h6><i class="bi bi-book me-1"></i> Traditional Applications</h6>
        <p>${escapeHtml(partData.traditional_uses)}</p>
      </div>
    ` : ""}

    ${partData.preparation ? `
      <div class="info-section">
        <h6><i class="bi bi-mortarboard me-1"></i> How It Is Used</h6>
        <p>${escapeHtml(partData.preparation)}</p>
      </div>
    ` : ""}

    ${partData.safety_information ? `
      <div class="safety-note">
        <i class="bi bi-shield-exclamation me-1"></i>
        <strong>Safety / Caution:</strong> ${escapeHtml(partData.safety_information)}
      </div>
    ` : ""}
  `;

  // Desktop panel
  if (infoPanel) {
    infoPanel.innerHTML = html;
  }

  // Mobile panel
  if (infoPanelMobile) {
    infoPanelMobile.innerHTML = html;
  }

  // Show mobile modal on small screens
  if (isMobile && window.innerWidth < 576) {
    const modalEl = document.getElementById("partInfoModal");
    if (modalEl) {
      const modalBadge = document.getElementById("modalPartBadge");
      const modalContent = document.getElementById("modalPartContent");
      if (modalBadge) modalBadge.innerHTML = `<span>${icon}</span> ${escapeHtml(partName)}`;
      if (modalContent) modalContent.innerHTML = html;
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      modal.show();
    }
  }
}

function renderPartInfoUnavailable(partName) {
  const icon = PART_ICONS[partName.toLowerCase()] || "🌿";
  const html = `
    <div class="d-flex align-items-center justify-content-between mb-2">
      <span class="part-badge"><span>${icon}</span> ${escapeHtml(partName)}</span>
    </div>
    <p class="part-info-unavailable mt-3">
      <i class="bi bi-info-circle me-1"></i>
      Information for this plant part is currently unavailable.
    </p>
  `;

  if (infoPanel) infoPanel.innerHTML = html;
  if (infoPanelMobile) infoPanelMobile.innerHTML = html;
}

function escapeHtml(value) {
  const chars = {
    "&": "&" + "amp;",
    "<": "&" + "lt;",
    ">": "&" + "gt;",
    '"': "&" + "quot;",
    "'": "&" + "#39;",
  };
  return String(value ?? "").replace(/[&<>"']/g, (char) => chars[char]);
}

// ============================================================
// Parts List Rendering
// ============================================================
function renderPartsList() {
  if (!plantParts.length) {
    partsList.innerHTML = `
      <div class="text-muted small text-center py-3">
        <i class="bi bi-inbox me-1"></i> No part information available.
      </div>
    `;
    return;
  }

  partsList.innerHTML = plantParts
    .map((part) => {
      const key = part.part_name.toLowerCase();
      const icon = PART_ICONS[key] || "🌿";
      return `
        <div
          class="part-item"
          data-part="${escapeHtml(part.part_name)}"
          role="option"
          aria-selected="false"
          tabindex="0"
          title="View ${escapeHtml(part.part_name)} information"
        >
          <span class="part-icon">${icon}</span>
          <span>${escapeHtml(part.part_name)}</span>
          <span class="part-check"><i class="bi bi-check-circle-fill"></i></span>
        </div>
      `;
    })
    .join("");

  // Add event listeners
  document.querySelectorAll(".part-item").forEach((item) => {
    item.addEventListener("click", () => {
      selectPart(item.dataset.part);
    });
    item.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectPart(item.dataset.part);
      }
    });
  });
}

// ============================================================
// Plant Loading
// ============================================================
async function loadPlants() {
  try {
    const response = await fetch(`${API_BASE}/plants?limit=100`);
    if (!response.ok) throw new Error("Failed to load plants");
    const payload = await response.json();
    const data = payload.data || payload;
    plants = Array.isArray(data) ? data : (data.items || []);

    // Populate select
    plantSelect.innerHTML = plants
      .map(
        (p) =>
          `<option value="${p.id}">${escapeHtml(p.name || p.plant_name)} — ${escapeHtml(p.scientific_name || "")}</option>`
      )
      .join("");

    if (plants.length > 0) {
      // Try to load from URL param or localStorage
      const urlParams = new URLSearchParams(window.location.search);
      const plantId = urlParams.get("plant") || localStorage.getItem("selectedPlantId");
      const initialPlant = plants.find((p) => String(p.id) === String(plantId)) || plants[0];
      plantSelect.value = initialPlant.id;
      await loadPlant(initialPlant.id);
    } else {
      hideLoading();
      showError("No plants available in the garden.");
    }
  } catch (error) {
    console.error("Failed to load plants:", error);
    hideLoading();
    showError("Unable to load plants from the server. Please make sure the backend is running.");
  }
}

async function loadPlant(plantId) {
  // Show loading
  showLoading("Loading 3D Plant…");
  hideError();
  selectedPart = null;
  plantParts = [];

  try {
    // Fetch plant details
    const plantResponse = await fetch(`${API_BASE}/plants/${plantId}`);
    if (!plantResponse.ok) throw new Error("Failed to load plant details");
    const plantPayload = await plantResponse.json();
    currentPlant = plantPayload.data || plantPayload;

    // Fetch plant parts by plant ID first
    let partsResponse = await fetch(`${API_BASE}/plant-parts/plant/${plantId}`);
    plantParts = [];
    
    if (partsResponse.ok) {
      const partsPayload = await partsResponse.json();
      plantParts = partsPayload.data || [];
    } 
    
    // If no parts found by ID, try fetching by scientific name
    if (!plantParts.length && currentPlant.scientific_name) {
      const encodedScientificName = encodeURIComponent(currentPlant.scientific_name);
      const partsBySciName = await fetch(`${API_BASE}/plant-parts/scientific/${encodedScientificName}`);
      if (partsBySciName.ok) {
        const partsPayload = await partsBySciName.json();
        plantParts = partsPayload.data || [];
      }
    }

    // Update UI
    updatePlantMiniCard(currentPlant);
    plantDescriptionText.textContent =
      currentPlant.description || "Select a plant part to learn more.";

    // Build 3D model
    setTimeout(() => {
      buildPlantModel(currentPlant);
      renderPartsList();
      hideLoading();

      // Reset selection
      applySelectionHighlight(null);
      if (emptyState) emptyState.style.display = "block";

      // Reset camera
      resetCamera();
    }, 300);
  } catch (error) {
    console.error("Failed to load plant:", error);
    hideLoading();
    showError("3D model is currently unavailable. Please try another plant.");
  }
}

function updatePlantMiniCard(plant) {
  const imageUrl = plant.image_url || "assets/tulasi.avif";
  plantMiniCardWrap.innerHTML = `
    <div class="plant-mini-card">
      <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(plant.name)}" class="plant-thumb"
           onerror="this.src='assets/tulasi.avif'">
      <div>
        <div class="plant-name">${escapeHtml(plant.name || plant.plant_name)}</div>
        <div class="plant-sci">${escapeHtml(plant.scientific_name || "")}</div>
        <span class="plant-category">${escapeHtml(plant.category || "Ayurveda")}</span>
      </div>
    </div>
  `;
}

// ============================================================
// Loading / Error States
// ============================================================
function showLoading(text = "Loading 3D Plant…") {
  const loadingText = document.getElementById("loadingText");
  if (loadingText) loadingText.textContent = text;
  loadingOverlay.classList.remove("hidden");
}

function hideLoading() {
  loadingOverlay.classList.add("hidden");
}

function showError(message) {
  errorMessage.textContent = message || "Unable to load the 3D plant model.";
  errorOverlay.classList.add("visible");
}

function hideError() {
  errorOverlay.classList.remove("visible");
}

// ============================================================
// Camera / Controls
// ============================================================
function resetCamera() {
  cameraAnim = null;
  camera.position.set(0, 2.5, 7);
  controls.target.set(0, 1.6, 0);
  controls.update();
}

// ============================================================
// Pointer Events (Hover + Click)
// ============================================================
function onPointerMove(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const intersects = raycaster.intersectObjects(clickableMeshes, false);

  if (intersects.length > 0) {
    const mesh = intersects[0].object;
    const partName = mesh.userData.partName;

    if (hoveredPart !== partName) {
      // Clear previous hover highlight
      if (hoveredPart && hoveredPart !== selectedPart) {
        clearHighlight();
        if (selectedPart) highlightPart(selectedPart, 0.5);
      }
      hoveredPart = partName;

      // Hover highlight
      if (partName !== selectedPart) {
        highlightPart(partName, 0.25);
      }

      // Show tooltip
      const tooltipName = partName.charAt(0).toUpperCase() + partName.slice(1);
      partTooltip.textContent = tooltipName;
      partTooltip.style.left = `${event.clientX - rect.left}px`;
      partTooltip.style.top = `${event.clientY - rect.top}px`;
      partTooltip.classList.add("visible");

      // Cursor
      canvas.classList.add("hovering-part");
    } else {
      // Update tooltip position
      partTooltip.style.left = `${event.clientX - rect.left}px`;
      partTooltip.style.top = `${event.clientY - rect.top}px`;
    }
  } else {
    if (hoveredPart) {
      hoveredPart = null;
      partTooltip.classList.remove("visible");
      canvas.classList.remove("hovering-part");
      clearHighlight();
      if (selectedPart) highlightPart(selectedPart, 0.5);
    }
  }
}

function onPointerClick(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const intersects = raycaster.intersectObjects(clickableMeshes, false);

  if (intersects.length > 0) {
    const mesh = intersects[0].object;
    const partName = mesh.userData.partName;
    selectPart(partName);
  }
}

// ============================================================
// Fullscreen
// ============================================================
function toggleFullscreen() {
  if (!document.fullscreenElement) {
    viewerContainer.requestFullscreen().catch(() => {});
    isFullscreen = true;
    btnFullscreen.classList.add("active");
    btnFullscreen.innerHTML = '<i class="bi bi-fullscreen-exit"></i>';
  } else {
    document.exitFullscreen().catch(() => {});
    isFullscreen = false;
    btnFullscreen.classList.remove("active");
    btnFullscreen.innerHTML = '<i class="bi bi-arrows-fullscreen"></i>';
  }
}

document.addEventListener("fullscreenchange", () => {
  isFullscreen = !!document.fullscreenElement;
  if (!isFullscreen) {
    btnFullscreen.classList.remove("active");
    btnFullscreen.innerHTML = '<i class="bi bi-arrows-fullscreen"></i>';
  }
  // Resize renderer after fullscreen change
  setTimeout(resizeRenderer, 100);
});

// ============================================================
// Resize
// ============================================================
function resizeRenderer() {
  const width = viewerContainer.clientWidth;
  const height = viewerContainer.clientHeight;
  if (width === 0 || height === 0) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

// ============================================================
// Keyboard Shortcuts
// ============================================================
function handleKeydown(event) {
  // Don't trigger when typing in inputs/selects
  if (event.target.tagName === "INPUT" || event.target.tagName === "SELECT" || event.target.tagName === "TEXTAREA") {
    return;
  }

  switch (event.key.toLowerCase()) {
    case "a":
      toggleAutoRotate();
      break;
    case "r":
      resetCamera();
      break;
    case "f":
      toggleFullscreen();
      break;
    case "escape":
      if (selectedPart) {
        selectedPart = null;
        applySelectionHighlight(null);
        if (emptyState) emptyState.style.display = "block";
        document.querySelectorAll(".part-item").forEach((item) => {
          item.classList.remove("active");
          item.setAttribute("aria-selected", "false");
        });
        // Reset info panel
        if (infoPanel) infoPanel.innerHTML = welcomeCard ? welcomeCard.outerHTML : "";
        if (infoPanelMobile) infoPanelMobile.innerHTML = welcomeCardMobile ? welcomeCardMobile.outerHTML : "";
      }
      break;
  }
}

function toggleAutoRotate() {
  autoRotate = !autoRotate;
  controls.autoRotate = autoRotate;
  btnAutoRotate.classList.toggle("active", autoRotate);
}

// ============================================================
// Animation Loop
// ============================================================
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  updateCameraAnimation();
  renderer.render(scene, camera);
}

// ============================================================
// Event Listeners
// ============================================================
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("click", onPointerClick);

// Prevent context menu on right-click for panning
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

btnAutoRotate.addEventListener("click", toggleAutoRotate);
btnReset.addEventListener("click", resetCamera);
btnFullscreen.addEventListener("click", toggleFullscreen);

plantSelect.addEventListener("change", (e) => {
  if (e.target.value) {
    loadPlant(e.target.value);
  }
});

window.addEventListener("resize", () => {
  isMobile = window.innerWidth < 992;
  resizeRenderer();
});

window.addEventListener("keydown", handleKeydown);

// ============================================================
// Init
// ============================================================
resizeRenderer();
animate();
loadPlants();

// Notify the safety-net watchdog in explore-garden.html that the app
// initialized successfully (stops the fallback error timer).
if (typeof window.__gardenReady === "function") {
  window.__gardenReady();
}
