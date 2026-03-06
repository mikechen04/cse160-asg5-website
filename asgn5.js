import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';

// basic three.js fp scene for asgn5
// keeping it pretty straightforward, not trying to be fancy

const hud = document.getElementById('hud');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');

const scene = new THREE.Scene();

// renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// camera
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1500
);
camera.position.set(0, 1.65, 6);

// controls (mouse look + pointer lock)
const controls = new PointerLockControls(camera, document.body);

startBtn.addEventListener('click', () => {
  controls.lock();
});

controls.addEventListener('lock', () => {
  overlay.style.display = 'none';
});

controls.addEventListener('unlock', () => {
  overlay.style.display = '';
});

// skybox (cubemap) - day mode
const skyboxUrls = [
  'https://threejs.org/examples/textures/cube/Bridge2/posx.jpg',
  'https://threejs.org/examples/textures/cube/Bridge2/negx.jpg',
  'https://threejs.org/examples/textures/cube/Bridge2/posy.jpg',
  'https://threejs.org/examples/textures/cube/Bridge2/negy.jpg',
  'https://threejs.org/examples/textures/cube/Bridge2/posz.jpg',
  'https://threejs.org/examples/textures/cube/Bridge2/negz.jpg'
];
const daySkybox = new THREE.CubeTextureLoader().load(skyboxUrls);
scene.background = daySkybox;

// night mode: dark sky and dimmer lights
const nightBackground = new THREE.Color(0x0a0a1e);
let isNight = false;

function applyLightingMode() {
  if (isNight) {
    scene.background = nightBackground;
    ambientLight.intensity = 0.06;
    hemiLight.color.setHex(0x1a2a4a);
    hemiLight.groundColor.setHex(0x050510);
    hemiLight.intensity = 0.2;
    dirLight.intensity = 0.12;
    dirLight.color.setHex(0xaaccff);
    if (movingLightOn) {
      movingPointLight.intensity = 1.4;
      movingPointLight.color.setHex(0xffdd99);
    }
  } else {
    scene.background = daySkybox;
    ambientLight.intensity = 0.32;
    hemiLight.color.setHex(0xaad7ff);
    hemiLight.groundColor.setHex(0x2a1a0a);
    hemiLight.intensity = 0.55;
    dirLight.intensity = 1.0;
    dirLight.color.setHex(0xffffff);
    if (movingLightOn) {
      movingPointLight.intensity = 0.9;
      movingPointLight.color.setHex(0xffbb88);
    }
  }
}

// lights (at least 3 types)
const ambientLight = new THREE.AmbientLight(0xffffff, 0.32);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xaad7ff, 0x2a1a0a, 0.55);
hemiLight.position.set(0, 20, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(12, 18, 6);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 80;
dirLight.shadow.camera.left = -30;
dirLight.shadow.camera.right = 30;
dirLight.shadow.camera.top = 30;
dirLight.shadow.camera.bottom = -30;
scene.add(dirLight);

const movingPointLight = new THREE.PointLight(0xffbb88, 0.9, 60, 2);
movingPointLight.position.set(-6, 3, -6);
movingPointLight.castShadow = true;
scene.add(movingPointLight);

// flashlight (spot light) attached to camera
const flashlight = new THREE.SpotLight(0xffffff, 1.8, 45, Math.PI / 8, 0.35, 1);
flashlight.position.set(0, 0, 0);
flashlight.target.position.set(0, 0, -1);
flashlight.castShadow = true;
flashlight.visible = true;
camera.add(flashlight);
camera.add(flashlight.target);
scene.add(camera);

let flashlightOn = true;
// there's a moving point light that orbits the scene; can be toggled with L
let movingLightOn = true;
// wow thing state: tower and its light only wake up after you grab all orbs
let towerActivated = false;
let towerLight = null;
let tower = null;
// toggle tower beacon on/off after it's been activated (only matters once all orbs collected)
let towerLightOn = true;

// textures
const textureLoader = new THREE.TextureLoader();

// ground texture
const grassTex = textureLoader.load('https://threejs.org/examples/textures/terrain/grasslight-big.jpg');
grassTex.wrapS = THREE.RepeatWrapping;
grassTex.wrapT = THREE.RepeatWrapping;
grassTex.repeat.set(25, 25);
grassTex.anisotropy = 4;

// textured cube (counts as "at least one textured primary shape")
const brickTex = textureLoader.load('https://threejs.org/examples/textures/brick_diffuse.jpg');
brickTex.wrapS = THREE.RepeatWrapping;
brickTex.wrapT = THREE.RepeatWrapping;
brickTex.repeat.set(1, 1);

// ground
const groundGeo = new THREE.PlaneGeometry(200, 200);
const groundMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1.0, metalness: 0.0 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// walls / props area (lots of primary shapes)
const objects = [];

function addSolid(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  objects.push(mesh);
  return mesh;
}

// 20+ primary shapes, at least 3 kinds (box/sphere/cylinder/torus knot)
// making a little "town" vibe with blocks
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.2, 18);
const sphereGeo = new THREE.SphereGeometry(0.45, 18, 18);

const boxMat = new THREE.MeshStandardMaterial({ color: 0x8aa0b8, roughness: 0.8 });
const cylMat = new THREE.MeshStandardMaterial({ color: 0x9c7f66, roughness: 0.9 });
const sphereMat = new THREE.MeshStandardMaterial({ color: 0x3c82ff, roughness: 0.35, metalness: 0.1 });

// textured animated cube
const texCubeMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.95, metalness: 0.0 });
const animatedCube = addSolid(new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), texCubeMat));
animatedCube.position.set(0, 1.1, 0);

// simple tower that will light up as a beacon when you finish collecting all orbs
const towerGeo = new THREE.CylinderGeometry(0.9, 1.1, 6, 20);
const towerMat = new THREE.MeshStandardMaterial({
  color: 0x333344,
  roughness: 0.6,
  metalness: 0.15,
  emissive: 0x000000,
  emissiveIntensity: 0.0
});
tower = addSolid(new THREE.Mesh(towerGeo, towerMat));
// move the tower off to its own corner so it is separated from other props
tower.position.set(12, 3.0, 10);

towerLight = new THREE.PointLight(0x88ffdd, 0, 40, 2);
tower.add(towerLight);
towerLight.position.set(0, 1.3, 0);

// a bunch of boxes (buildings)
for (let i = 0; i < 10; i++) {
  const b = addSolid(new THREE.Mesh(boxGeo, boxMat));
  const x = -10 + i * 2.2;
  const z = -6 + (i % 2) * 3.3;
  const h = 1.2 + (i % 4) * 0.65;
  b.scale.set(1.4, h, 1.4);
  b.position.set(x, h / 2, z);
}

// cylinders (trees/trunks)
for (let i = 0; i < 6; i++) {
  const c = addSolid(new THREE.Mesh(cylGeo, cylMat));
  const x = -8 + i * 2.6;
  const z = 6 + (i % 2) * 2.2;
  c.position.set(x, 0.6, z);

  // add a leafy sphere on top (still a primary shape)
  const leaf = addSolid(new THREE.Mesh(new THREE.SphereGeometry(0.85, 18, 18), new THREE.MeshStandardMaterial({
    color: 0x2faa44, roughness: 0.95
  })));
  leaf.position.set(x, 1.65, z);
}

// some spheres (rocks / decorations)
for (let i = 0; i < 8; i++) {
  const s = addSolid(new THREE.Mesh(sphereGeo, sphereMat));
  s.position.set(6 + (i % 4) * 1.4, 0.45, -8 + Math.floor(i / 4) * 2.1);
}

// extra geometry type (torus knot) just to mix it up
const knot = addSolid(new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.55, 0.18, 110, 16),
  new THREE.MeshStandardMaterial({ color: 0xff66cc, roughness: 0.3, metalness: 0.2 })
));
knot.position.set(4.3, 1.5, 2.0);

// custom 3d model (obj + mtl)
const objGroup = new THREE.Group();
scene.add(objGroup);

const mtlLoader = new MTLLoader();
mtlLoader.load(
  './models/twist.mtl',
  (mtl) => {
    // preload so textures are ready
    mtl.preload();

    const objLoader = new OBJLoader();
    objLoader.setMaterials(mtl);

    objLoader.load(
      './models/twist.obj',
      (root) => {
        // use a simple brick material so the model clearly looks textured
        const twistMaterial = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: brickTex,
          roughness: 0.55,
          metalness: 0.1,
          side: THREE.DoubleSide
        });

        root.traverse((child) => {
          if (child && child.isMesh) {
            child.material = twistMaterial;
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        root.scale.setScalar(0.9);
        root.position.set(-3.5, 0.0, 2.5);
        objGroup.add(root);

        if (hud) hud.textContent = 'custom obj + mtl loaded';
      },
      (p) => {
        // progress can be weird (total is sometimes 0) so just be safe
        if (hud) {
          const percent = p.total > 0 ? Math.floor((p.loaded / p.total) * 100) : 0;
          hud.textContent = 'loading model... ' + percent + '%';
        }
      },
      (e) => {
        console.log('obj load failed', e);
        if (hud) hud.textContent = 'model load failed (check console)';
      }
    );
  },
  undefined,
  (e) => {
    console.log('mtl load failed', e);
    if (hud) hud.textContent = 'mtl load failed (check console)';
  }
);

// wow point: collect glowing orbs with raycast
const raycaster = new THREE.Raycaster();
const collectibles = [];
let collectedCount = 0;

function makeOrb(x, y, z, color) {
  const m = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.7,
    roughness: 0.25
  });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 18), m);
  orb.position.set(x, y, z);
  orb.castShadow = true;
  scene.add(orb);
  collectibles.push(orb);
}

for (let i = 0; i < 8; i++) {
  const x = -2 + (i % 4) * 2.5;
  const z = -2 - Math.floor(i / 4) * 3.2;
  makeOrb(x, 1.2, z, new THREE.Color().setHSL(i / 8, 0.85, 0.6));
}

window.addEventListener('mousedown', () => {
  if (!controls.isLocked) return;

  // shoot from center of screen
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = raycaster.intersectObjects(collectibles, false);
  if (hits.length > 0) {
    const hit = hits[0].object;
    const idx = collectibles.indexOf(hit);
    if (idx >= 0) collectibles.splice(idx, 1);
    scene.remove(hit);
    collectedCount += 1;
  }
});

// movement (wasd + simple gravity-ish hop)
const keys = {
  forward: false,
  back: false,
  left: false,
  right: false,
  sprint: false
};

let canJump = true;
let yVelocity = 0;
const player = {
  speed: 5.5,
  sprintMult: 1.7,
  height: 1.65
};

document.addEventListener('keydown', (e) => {
  if (e.code === 'KeyW') keys.forward = true;
  if (e.code === 'KeyS') keys.back = true;
  if (e.code === 'KeyA') keys.left = true;
  if (e.code === 'KeyD') keys.right = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.sprint = true;

  if (e.code === 'Space') {
    if (controls.isLocked && canJump) {
      yVelocity = 5.0;
      canJump = false;
    }
  }

  if (e.code === 'KeyF') {
    flashlightOn = !flashlightOn;
    flashlight.visible = flashlightOn;
  }

  if (e.code === 'KeyN') {
    isNight = !isNight;
    applyLightingMode();
  }

  if (e.code === 'KeyL') {
    movingLightOn = !movingLightOn;
    if (movingLightOn) {
      applyLightingMode();
    } else {
      movingPointLight.intensity = 0;
    }
  }

  // toggle tower beacon light on/off (only does something after all orbs collected)
  if (e.code === 'KeyT' && towerActivated && towerLight && tower) {
    towerLightOn = !towerLightOn;
    if (!towerLightOn) {
      towerLight.intensity = 0;
      tower.material.emissiveIntensity = 0;
    } else {
      tower.material.emissiveIntensity = 2.0;
    }
  }
});

document.addEventListener('keyup', (e) => {
  if (e.code === 'KeyW') keys.forward = false;
  if (e.code === 'KeyS') keys.back = false;
  if (e.code === 'KeyA') keys.left = false;
  if (e.code === 'KeyD') keys.right = false;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.sprint = false;
});

// resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// animate
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // animate at least one object
  animatedCube.rotation.y += dt * 1.2;
  animatedCube.rotation.x += dt * 0.35;
  animatedCube.position.y = 1.1 + Math.sin(t * 2.0) * 0.15;

  knot.rotation.y += dt * 0.9;
  knot.rotation.z += dt * 0.25;

  // point light floats around
  movingPointLight.position.x = Math.cos(t * 0.65) * 10;
  movingPointLight.position.z = Math.sin(t * 0.65) * 10;
  movingPointLight.position.y = 2.6 + Math.sin(t * 1.3) * 0.4;

  // if the tower is active, pulse its light and spin it (unless user toggled light off)
  if (towerActivated && towerLight && tower) {
    tower.rotation.y += dt * 0.5;
    if (towerLightOn) {
      const pulse = 0.5 + Math.sin(t * 3.5) * 0.5;
      towerLight.intensity = 2.7 + pulse * 1.6;
    } else {
      towerLight.intensity = 0;
    }
  }

  // bob the orbs a bit so they look alive
  for (let i = 0; i < collectibles.length; i++) {
    collectibles[i].position.y = 1.2 + Math.sin(t * 2.2 + i) * 0.12;
  }

  // movement update
  if (controls.isLocked) {
    const speed = player.speed * (keys.sprint ? player.sprintMult : 1.0);

    const forward = Number(keys.forward) - Number(keys.back);
    const right = Number(keys.right) - Number(keys.left);

    if (forward !== 0) controls.moveForward(forward * speed * dt);
    if (right !== 0) controls.moveRight(right * speed * dt);

    // keep in a decent area so you don't walk away forever
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -90, 90);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -90, 90);

    // super simple "jump + gravity"
    yVelocity -= 12.0 * dt;
    camera.position.y += yVelocity * dt;

    if (camera.position.y <= player.height) {
      camera.position.y = player.height;
      yVelocity = 0;
      canJump = true;
    }
  } else {
    // if we aren't locked, just reset jump state so it doesn't feel weird
    yVelocity = 0;
    canJump = true;
  }

  // hud text
  const totalOrbs = 8;
  const done = collectedCount >= totalOrbs;

  // once all orbs are collected, light up the tower as a beacon
  if (done && !towerActivated && towerLight && tower) {
    towerActivated = true;
    towerLight.intensity = 7.0;
    // make the tower mesh itself glow a bit too
    tower.material.emissive = new THREE.Color(0x88ffdd);
    tower.material.emissiveIntensity = 2.0;
  }

  if (hud) {
    const towerHint = towerActivated ? ' | t: tower light ' + (towerLightOn ? 'on' : 'off') : '';
    hud.innerHTML =
      'orbs: <b>' + collectedCount + '/' + totalOrbs + '</b>' +
      (done ? ' <span style="color:#88ffdd">(all collected! tower beacon lit)</span>' : '') +
      '<br/>mouse: look (click start) | wasd: move | space: hop | shift: sprint | f: flashlight | n: ' + (isNight ? 'day' : 'night') + ' | l: orbit light ' + (movingLightOn ? 'on' : 'off') + towerHint;
  }

  renderer.render(scene, camera);
}

// little helper grid so you can see scale better
scene.add(new THREE.GridHelper(200, 200, 0x2f2f3a, 0x1c1c22));

// start loop
animate();
