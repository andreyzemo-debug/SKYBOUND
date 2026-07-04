(function () {
'use strict';
/* ============================================================
UTILITIES
============================================================ */
function mulberry32(seed) {
return function () {
seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function makeCanvas(size) {
const c = document.createElement('canvas'); c.width = size; c.height = size;
return { c, ctx: c.getContext('2d') };
}
function glowTexture(color1, color2) {
const { c, ctx } = makeCanvas(128);
const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
g.addColorStop(0, color1); g.addColorStop(0.4, color2); g.addColorStop(1, 'rgba(0,0,0,0)');
ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
return new THREE.CanvasTexture(c);
}
function cloudTexture() {
const { c, ctx } = makeCanvas(128);
ctx.clearRect(0, 0, 128, 128);
for (let i = 0; i < 10; i++) {
const x = 20 + Math.random() * 88, y = 40 + Math.random() * 48, r = 18 + Math.random() * 26;
const g = ctx.createRadialGradient(x, y, 0, x, y, r);
g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
return new THREE.CanvasTexture(c);
}
function starTexture() {
const { c, ctx } = makeCanvas(32);
const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
return new THREE.CanvasTexture(c);
}
function waterStripeTexture() {
const { c, ctx } = makeCanvas(64);
ctx.fillStyle = '#3aa4d8'; ctx.fillRect(0, 0, 64, 64);
ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
for (let i = 0; i < 64; i += 8) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(64, i - 20); ctx.stroke(); }
const tex = new THREE.CanvasTexture(c);
tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 3);
return tex;
}
/* ============================================================
AUDIO MANAGER (fully procedural, no external files)
============================================================ */
class AudioManager {
constructor() { this.ctx = null; this.master = null; this.sfxGain = null; this.ambGain = null; this.rainSrc = null; this.windSrc = null; }
init() {
if (this.ctx) return;
const AC = window.AudioContext || window.webkitAudioContext;
this.ctx = new AC();
this.master = this.ctx.createGain(); this.master.gain.value = 0.6; this.master.connect(this.ctx.destination);
this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 1; this.sfxGain.connect(this.master);
this.ambGain = this.ctx.createGain(); this.ambGain.gain.value = 1; this.ambGain.connect(this.master);
this._startWind();
this._scheduleBirds();
}
_noiseBuffer(dur) {
const sr = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, sr * dur, sr), d = buf.getChannelData(0);
for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
return buf;
}
_startWind() {
const src = this.ctx.createBufferSource(); src.buffer = this._noiseBuffer(4); src.loop = true;
const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 500;
const gain = this.ctx.createGain(); gain.gain.value = 0.07;
src.connect(filter).connect(gain).connect(this.ambGain); src.start();
this.windSrc = src; this.windFilter = filter; this.windGain = gain;
}
setWeather(w) {
if (!this.windFilter) return;
this.windFilter.frequency.value = w === 'rain' ? 300 : (w === 'cloudy' ? 450 : 650);
this.windGain.gain.value = w === 'rain' ? 0.15 : (w === 'cloudy' ? 0.09 : 0.06);
if (w === 'rain' && !this.rainSrc) this._startRain();
if (w !== 'rain' && this.rainSrc) { try { this.rainSrc.stop(); } catch (e) {} this.rainSrc = null; }
}
_startRain() {
const src = this.ctx.createBufferSource(); src.buffer = this._noiseBuffer(4); src.loop = true;
const filter = this.ctx.createBiquadFilter(); filter.type = 'highpass'; filter.frequency.value = 1800;
const gain = this.ctx.createGain(); gain.gain.value = 0.05;
src.connect(filter).connect(gain).connect(this.ambGain); src.start();
this.rainSrc = src;
}
_scheduleBirds() {
const loop = () => {
if (this.ctx && Math.random() < 0.65) this.playBird();
this._birdTimer = setTimeout(loop, 3500 + Math.random() * 6000);
};
loop();
}
playBird() {
if (!this.ctx) return;
const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
osc.type = 'sine'; const f = 1100 + Math.random() * 900;
osc.frequency.setValueAtTime(f, t);
osc.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.09);
osc.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.18);
gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.045, t + 0.02);
gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
osc.connect(gain).connect(this.ambGain); osc.start(t); osc.stop(t + 0.24);
}
playFootstep() {
if (!this.ctx) return;
const src = this.ctx.createBufferSource(); src.buffer = this._noiseBuffer(0.08);
const filter = this.ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 700 + Math.random() * 500;
const gain = this.ctx.createGain(); gain.gain.setValueAtTime(0.22, this.ctx.currentTime);
gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.09);
src.connect(filter).connect(gain).connect(this.sfxGain); src.start(); src.stop(this.ctx.currentTime + 0.1);
}
playChime() {
if (!this.ctx) return;
const t = this.ctx.currentTime;
[0, 4, 7, 12].forEach((semi, i) => {
const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
osc.type = 'sine'; osc.frequency.value = 523.25 * Math.pow(2, semi / 12);
gain.gain.setValueAtTime(0, t + i * 0.05);
gain.gain.linearRampToValueAtTime(0.16, t + i * 0.05 + 0.02);
gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.9);
osc.connect(gain).connect(this.sfxGain); osc.start(t + i * 0.05); osc.stop(t + i * 0.05 + 1);
});
}
playClick() {
if (!this.ctx) return;
const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
osc.type = 'triangle'; osc.frequency.value = 700;
gain.gain.setValueAtTime(0.12, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
osc.connect(gain).connect(this.sfxGain); osc.start(t); osc.stop(t + 0.09);
}
playSuccess() {
if (!this.ctx) return;
const t = this.ctx.currentTime;
[0, 5, 9].forEach((semi, i) => {
const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
osc.type = 'sawtooth'; osc.frequency.value = 220 * Math.pow(2, semi / 12);
const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 1200;
gain.gain.setValueAtTime(0, t + i * 0.07);
gain.gain.linearRampToValueAtTime(0.14, t + i * 0.07 + 0.03);
gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.7);
osc.connect(filter).connect(gain).connect(this.sfxGain); osc.start(t + i * 0.07); osc.stop(t + i * 0.07 + 0.75);
});
}
setMasterVolume(v) { if (this.master) this.master.gain.value = v; }
}
/* ============================================================
SAVE MANAGER
============================================================ */
const SaveManager = {
key: 'skybound_save_v1',
save(state) { try { localStorage.setItem(this.key, JSON.stringify(state)); return true; } catch (e) { console.warn('Save failed', e); return false; } },
load() { try { const raw = localStorage.getItem(this.key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } },
clear() { try { localStorage.removeItem(this.key); } catch (e) {} },
has() { try { return !!localStorage.getItem(this.key); } catch (e) { return false; } }
};
/* ============================================================
INPUT
============================================================ */
const Input = { keys: {}, mouseDX: 0, mouseDY: 0, sensitivity: 1, invertY: false };
window.addEventListener('keydown', (e) => { Input.keys[e.code] = true; });
window.addEventListener('keyup', (e) => { Input.keys[e.code] = false; });
/* ============================================================
MAIN GAME
============================================================ */
class Game {
constructor() {
this.canvas = document.getElementById('gameCanvas');
this.audio = new AudioManager();
this.clock = new THREE.Clock();
this.collidables = [];
this.blockers = [];
this.crystals = [];
this.interactables = [];
this.platforms = [];
this.bridgeRepairPoint = null;
this.runePillars = [];
this.time = 0.32;
this.dayLength = 300;
this.weather = 'clear';
this.weatherTimer = 40;
this.autoWeather = true;
this.cameraYaw = 0;
this.cameraPitch = 0.28;
this.cameraDist = 8.5;
this.lastSafePos = new THREE.Vector3(0, 4, 0);
this.mechanismActivated = false;
this.stairwayTriggered = false;
this.flags = { talkedToElder: false, bridgeRepaired: false, relicFound: false, skyCoreFound: false };
this.runesActivated = 0;
this.collectedCrystalIds = [];
this.inventory = { relic: 0, plank: 0 };
this.achievementsUnlocked = [];
this.stamina = 100;

this.state = {
  started: false, ended: false, paused: false, settingsOpen: false,
  inventoryOpen: false, mapOpen: false, dialogueOpen: false, controlsOpen: false
};
this.settingsReturnTo = 'start';
this.dialogue = null;
this.footstepTimer = 0;

this.questsDef = [
  { id: 'awaken', title: 'Awaken the Sky', desc: 'Speak with the Old Explorer at Sunrise Hollow.' },
  { id: 'crystals', title: 'Collect Sky Crystals', desc: 'Find the scattered Sky Crystals across the islands.' },
  { id: 'bridge', title: 'Repair the Ancient Bridge', desc: 'Restore the broken bridge toward the Ancient Temple.' },
  { id: 'relic', title: 'Find the Hidden Relic', desc: 'Search the hollow caves for a lost relic.' },
  { id: 'mechanism', title: 'Activate the Ancient Mechanism', desc: 'Awaken the three rune pillars at the Temple.' },
  { id: 'skycore', title: 'Reach the Sky Core', desc: 'Ascend the awakened stairway and claim the Sky Core.' }
];
this.achievementsDef = {
  first_step: { title: 'First Steps', desc: 'Spoke with the Old Explorer.' },
  first_crystal: { title: 'A Spark of Light', desc: 'Collected your first Sky Crystal.' },
  all_crystals: { title: 'Crystal Collector', desc: 'Collected all Sky Crystals.' },
  bridge_repaired: { title: 'Bridge Builder', desc: 'Repaired the ancient bridge.' },
  relic_found: { title: 'Relic Hunter', desc: 'Found the hidden relic in the caves.' },
  mechanism: { title: 'Mechanism Master', desc: 'Activated the ancient mechanism.' },
  skycore: { title: 'Sky Kingdom Reborn', desc: 'Reached the legendary Sky Core.' }
};

this.islandsData = [
  { id: 'hub', name: 'Sunrise Hollow', x: 0, y: 0, z: 0, radius: 20, height: 12, type: 'hub' },
  { id: 'forest', name: 'Mystic Forest', x: 34, y: 1.5, z: 14, radius: 15, height: 10, type: 'forest' },
  { id: 'village', name: 'Ruined Village', x: -32, y: -1, z: 18, radius: 15, height: 10, type: 'village' },
  { id: 'bridgeIsle', name: 'Windwatch Isle', x: 26, y: 0.5, z: -20, radius: 7, height: 8, type: 'small' },
  { id: 'temple', name: 'Ancient Temple', x: 22, y: 2, z: -46, radius: 17, height: 12, type: 'temple' },
  { id: 'cave', name: 'Hollow Depths', x: -46, y: -3, z: -18, radius: 13, height: 11, type: 'cave' },
  { id: 'dock', name: 'Sky Dock', x: 55, y: 3, z: -8, radius: 11, height: 9, type: 'dock' },
  { id: 'skycore', name: 'The Sky Core', x: 20, y: 46, z: -95, radius: 15, height: 8, type: 'skycore' }
];

this.materials = {};
this.textures = {};
}
/* ---------------- INIT ---------------- */
init() {
this.setupRenderer();
this.setupScene();
this.buildMaterials();
this.buildWorld();
this.setupPlayer();
this.setupEvents();
this.setupUI();
document.getElementById('continueGameBtn').classList.toggle('hidden', !SaveManager.has());
document.getElementById('loadingBarFill').style.width = '100%';
setTimeout(() => {
document.getElementById('loadingScreen').classList.add('hidden');
document.getElementById('startScreen').classList.remove('hidden');
}, 400);
this._raycaster = new THREE.Raycaster();
requestAnimationFrame(this.animate.bind(this));
}
setupRenderer() {
this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
this.renderer.setSize(window.innerWidth, window.innerHeight);
this.renderer.outputEncoding = THREE.sRGBEncoding;
this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
this.renderer.toneMappingExposure = 1.15;
this.renderer.shadowMap.enabled = false;
}
setupScene() {
this.scene = new THREE.Scene();
this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1400);
this.camera.position.set(0, 6, 12);
this.fog = new THREE.Fog(0xbfe0ff, 60, 420);
this.scene.fog = this.fog;

this.hemi = new THREE.HemisphereLight(0xbfe0ff, 0x2a3350, 0.65);
this.scene.add(this.hemi);
this.sun = new THREE.DirectionalLight(0xfff4d6, 1.1);
this.sun.position.set(80, 120, 40);
this.scene.add(this.sun);
this.sun.target = new THREE.Object3D();
this.scene.add(this.sun.target);
this.ambient = new THREE.AmbientLight(0x8fa7ff, 0.25);
this.scene.add(this.ambient);

// Sky dome
const skyGeo = new THREE.SphereGeometry(900, 24, 16);
this.skyUniforms = {
  topColor: { value: new THREE.Color(0x3a7bd5) },
  bottomColor: { value: new THREE.Color(0xd6ecff) },
  offset: { value: 40 }, exponent: { value: 0.7 }
};
const skyMat = new THREE.ShaderMaterial({
  uniforms: this.skyUniforms,
  vertexShader: `varying vec3 vWorldPosition; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWorldPosition = wp.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform vec3 topColor; uniform vec3 bottomColor; uniform float offset; uniform float exponent; varying vec3 vWorldPosition;
    void main(){ float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y; gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h,0.0),exponent),0.0)), 1.0); }`,
  side: THREE.BackSide, fog: false
});
this.sky = new THREE.Mesh(skyGeo, skyMat);
this.scene.add(this.sky);

// Sun glow sprite
const glowTex = glowTexture('rgba(255,250,220,1)', 'rgba(255,220,150,0.5)');
this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
this.sunSprite.scale.set(90, 90, 1);
this.scene.add(this.sunSprite);
const rayTex = glowTexture('rgba(255,245,210,0.9)', 'rgba(255,230,180,0.0)');
this.godRay = new THREE.Sprite(new THREE.SpriteMaterial({ map: rayTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5, fog: false }));
this.godRay.scale.set(240, 240, 1);
this.scene.add(this.godRay);

const moonTex = glowTexture('rgba(220,230,255,1)', 'rgba(180,200,255,0.4)');
this.moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
this.moonSprite.scale.set(50, 50, 1);
this.scene.add(this.moonSprite);

// Stars
const starGeo = new THREE.BufferGeometry();
const starCount = 700; const starPos = new Float32Array(starCount * 3);
const srand = mulberry32(99);
for (let i = 0; i < starCount; i++) {
  const r = 850, theta = srand() * Math.PI * 2, phi = Math.acos(srand() * 0.9);
  starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * 0.6 + 100;
  starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
this.starsMat = new THREE.PointsMaterial({ size: 2.2, map: starTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
this.stars = new THREE.Points(starGeo, this.starsMat);
this.scene.add(this.stars);

// Clouds
this.clouds = new THREE.Group();
const ctex = cloudTexture();
const crand = mulberry32(42);
for (let i = 0; i < 46; i++) {
  const mat = new THREE.SpriteMaterial({ map: ctex, transparent: true, opacity: 0.75, depthWrite: false, fog: true });
  const s = new THREE.Sprite(mat);
  const ang = crand() * Math.PI * 2, rad = 40 + crand() * 260;
  s.position.set(Math.cos(ang) * rad, 20 + crand() * 60 - 15, Math.sin(ang) * rad);
  const sc = 30 + crand() * 45;
  s.scale.set(sc, sc * 0.55, 1);
  s.userData.speed = 0.4 + crand() * 0.8;
  this.clouds.add(s);
}
this.scene.add(this.clouds);

// Rain particles
const rainGeo = new THREE.BufferGeometry();
const rainCount = 500; const rainPos = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) {
  rainPos[i * 3] = (Math.random() - 0.5) * 60;
  rainPos[i * 3 + 1] = Math.random() * 40;
  rainPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
}
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
this.rainMat = new THREE.PointsMaterial({ color: 0xaad4ff, size: 0.15, transparent: true, opacity: 0, depthWrite: false });
this.rain = new THREE.Points(rainGeo, this.rainMat);
this.scene.add(this.rain);
}
buildMaterials() {
this.materials.rock = new THREE.MeshStandardMaterial({ color: 0x8a7866, roughness: 1, metalness: 0.02 });
this.materials.rockDark = new THREE.MeshStandardMaterial({ color: 0x5b4f43, roughness: 1 });
this.materials.grass = new THREE.MeshStandardMaterial({ color: 0x6bbf59, roughness: 0.9 });
this.materials.grassAlt = new THREE.MeshStandardMaterial({ color: 0x58a84c, roughness: 0.9 });
this.materials.stone = new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.8 });
this.materials.wood = new THREE.MeshStandardMaterial({ color: 0x8a5a35, roughness: 0.85 });
this.materials.woodDark = new THREE.MeshStandardMaterial({ color: 0x5c3a20, roughness: 0.9 });
this.materials.leaves = new THREE.MeshStandardMaterial({ color: 0x2f8f4e, roughness: 0.8, emissive: 0x0b3d1f, emissiveIntensity: 0.15 });
this.materials.cloth = new THREE.MeshStandardMaterial({ color: 0xe4e0d6, roughness: 0.7, side: THREE.DoubleSide });
this.materials.gold = new THREE.MeshStandardMaterial({ color: 0xd9b657, roughness: 0.35, metalness: 0.7, emissive: 0x442d05, emissiveIntensity: 0.2 });
this.materials.water = new THREE.MeshStandardMaterial({ map: waterStripeTexture(), transparent: true, opacity: 0.85, emissive: 0x2266aa, emissiveIntensity: 0.3 });
}
/* ---------------- WORLD BUILD ---------------- */
buildWorld() {
const rand = mulberry32(7);
this.islandGroups = {};
this.islandsData.forEach((data) => {
const group = this.createIsland(data, rand);
this.scene.add(group);
this.islandGroups[data.id] = group;
});
this.decorateHub(rand);
this.decorateForest(rand);
this.decorateVillage(rand);
this.decorateTemple(rand);
this.decorateCave(rand);
this.decorateDock(rand);
this.decorateSkyCore(rand);
this.buildBridges();
this.buildStairway();
this.buildCrystals();
this.buildFireflies(rand);
}
createIsland(data, rand) {
const group = new THREE.Group();
group.position.set(data.x, data.y, data.z);
const rTop = data.radius, rBottom = data.radius * 0.32, h = data.height;
const bodyGeo = new THREE.CylinderGeometry(rTop * 0.88, rBottom, h, 14, 1);
const body = new THREE.Mesh(bodyGeo, this.materials.rock);
body.position.y = -h / 2;
body.rotation.y = rand() * Math.PI;
group.add(body);
for (let i = 0; i < 6; i++) {
  const s = rBottom * (0.25 + rand() * 0.35);
  const bump = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), this.materials.rockDark);
  const ang = rand() * Math.PI * 2, rad = rBottom * (0.4 + rand() * 0.5);
  bump.position.set(Math.cos(ang) * rad, -h * (0.55 + rand() * 0.35), Math.sin(ang) * rad);
  bump.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
  group.add(bump);
}

const topMat = data.type === 'temple' || data.type === 'skycore' ? this.materials.stone : this.materials.grass;
const top = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rTop, 1, 24), topMat);
top.position.y = 0.5;
top.userData.isGround = true;
group.add(top);
this.collidables.push(top);
data.topY = data.y + 1;
data.topMesh = top;
data.group = group;
return group;
}
scatterProps(data, count, minR, radiusFrac, builder, rand) {
const group = data.group, rTop = data.radius * radiusFrac;
for (let i = 0; i < count; i++) {
const ang = rand() * Math.PI * 2, rad = minR + rand() * (rTop - minR);
const lx = Math.cos(ang) * rad, lz = Math.sin(ang) * rad;
const obj = builder(rand);
obj.position.set(lx, 1, lz);
obj.rotation.y = rand() * Math.PI * 2;
group.add(obj);
if (obj.userData.blockRadius) {
this.blockers.push({ x: data.x + lx, z: data.z + lz, radius: obj.userData.blockRadius });
}
}
}
makeTree(rand) {
const g = new THREE.Group();
const h = 3.2 + rand() * 2;
const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, h, 6), this.materials.wood);
trunk.position.y = h / 2; g.add(trunk);
const leafCount = 2 + Math.floor(rand() * 2);
for (let i = 0; i < leafCount; i++) {
const s = 1.1 + rand() * 0.7;
const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), this.materials.leaves);
leaf.position.set((rand() - 0.5) * 0.8, h + i * 0.9, (rand() - 0.5) * 0.8);
g.add(leaf);
}
g.userData.blockRadius = 0.6;
return g;
}
makeRock(rand) {
const s = 0.6 + rand() * 0.8;
const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), this.materials.rock);
m.position.y = s * 0.4;
m.userData.blockRadius = s * 0.7;
return m;
}
decorateHub(rand) {
const data = this.islandsData[0];
this.scatterProps(data, 10, 4, 0.85, this.makeTree.bind(this), rand);
this.scatterProps(data, 6, 3, 0.9, this.makeRock.bind(this), rand);
// small ruin arch as landmark near spawn
const arch = new THREE.Group();
const pillarGeo = new THREE.CylinderGeometry(0.5, 0.6, 4, 8);
const p1 = new THREE.Mesh(pillarGeo, this.materials.stone); p1.position.set(-2.2, 2, 0);
const p2 = new THREE.Mesh(pillarGeo, this.materials.stone); p2.position.set(2.2, 2, 0);
const top = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.6, 1), this.materials.stone); top.position.set(0, 4.1, 0);
arch.add(p1, p2, top); arch.position.set(6, data.topY, -8);
this.scene.add(arch);
this.blockers.push({ x: data.x + 6 - 2.2, z: data.z - 8, radius: 0.6 });
this.blockers.push({ x: data.x + 6 + 2.2, z: data.z - 8, radius: 0.6 });

// Old Explorer NPC
const npc = this.makeNPC(0x6fa8dc, 0xffe9a8);
npc.position.set(2, data.topY, 4);
this.scene.add(npc);
this.blockers.push({ x: data.x + 2, z: data.z + 4, radius: 0.8 });
this.npcElder = npc;
this.interactables.push({
  type: 'npc', mesh: npc, x: data.x + 2, z: data.z + 4, y: data.topY, radius: 3,
  prompt: 'Press E to talk — Old Explorer',
  onInteract: () => this.talkToElder()
});

// waterfall off the hub edge
this.createWaterfall(data.x + data.radius * 0.7, data.topY, data.z + data.radius * 0.2, 14);
}
makeNPC(bodyColor, hatColor) {
const g = new THREE.Group();
const robeMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.8 });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8b98a, roughness: 0.7 });
const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.6, emissive: 0x332200, emissiveIntensity: 0.15 });
const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.5, 8), robeMat);
body.position.y = 0.95; g.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), skinMat);
head.position.y = 1.9; g.add(head);
const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.5, 8), hatMat);
hat.position.y = 2.32; g.add(hat);
g.userData.bob = Math.random() * Math.PI * 2;
return g;
}
decorateForest(rand) {
const data = this.islandsData[1];
this.scatterProps(data, 26, 2, 0.9, this.makeTree.bind(this), rand);
this.scatterProps(data, 8, 2, 0.7, this.makeRock.bind(this), rand);
}
decorateVillage(rand) {
const data = this.islandsData[2];
this.scatterProps(data, 5, 3, 0.55, this.makeTree.bind(this), rand);
const hutBuilder = (r) => {
const g = new THREE.Group();
const base = new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, 3), this.materials.woodDark);
base.position.y = 0.9; g.add(base);
const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 4), this.materials.wood);
roof.position.y = 2.4; roof.rotation.y = Math.PI / 4; roof.rotation.z = (r() - 0.5) * 0.3;
g.add(roof);
g.userData.blockRadius = 2;
return g;
};
this.scatterProps(data, 6, 4, 0.7, hutBuilder, rand);
// ghost NPC
const ghost = this.makeNPC(0xbfd8ff, 0xdedede);
ghost.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; o.material.emissive = new THREE.Color(0x335577); o.material.emissiveIntensity = 0.4; } });
ghost.position.set(data.x - 3, data.topY, data.z + 2);
this.scene.add(ghost);
this.npcGhost = ghost;
this.interactables.push({
type: 'npc', mesh: ghost, x: data.x - 3, z: data.z + 2, y: data.topY, radius: 3,
prompt: 'Press E to talk — Wandering Spirit',
onInteract: () => this.talkToGhost()
});
}
decorateTemple(rand) {
const data = this.islandsData[4];
const templeGroup = new THREE.Group();
const steps = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 1, 16), this.materials.stone);
steps.position.y = 0.6; templeGroup.add(steps);
for (let i = 0; i < 8; i++) {
const ang = (i / 8) * Math.PI * 2;
const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 5.5, 10), this.materials.stone);
col.position.set(Math.cos(ang) * 6.5, 3.3, Math.sin(ang) * 6.5);
templeGroup.add(col);
this.blockers.push({ x: data.x + Math.cos(ang) * 6.5, z: data.z + Math.sin(ang) * 6.5, radius: 0.7 });
}
const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 3.5, 8), this.materials.gold);
roof.position.y = 7.5; templeGroup.add(roof);
templeGroup.position.set(data.x, data.topY, data.z);
this.scene.add(templeGroup);
// gate (visual reward on activation)
const gate = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.35, 10, 24), new THREE.MeshStandardMaterial({ color: 0x8fd3ff, emissive: 0x1155aa, emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.3 }));
gate.position.set(data.x, data.topY + 4.2, data.z - 12);
gate.rotation.x = Math.PI / 2;
this.scene.add(gate);
this.templeGate = gate;

// rune pillars
const runePositions = [[-4, 0, 9], [4, 0, 9], [0, 0, 12.5]];
runePositions.forEach((p, i) => {
  const pillar = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 1.6, 8), this.materials.stone);
  base.position.y = 0.8; pillar.add(base);
  const orbMat = new THREE.MeshStandardMaterial({ color: 0x9a7dff, emissive: 0x5a3dcc, emissiveIntensity: 0.6, roughness: 0.2 });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), orbMat);
  orb.position.y = 1.9; pillar.add(orb);
  pillar.position.set(data.x + p[0], data.topY, data.z + p[2]);
  this.scene.add(pillar);
  this.blockers.push({ x: data.x + p[0], z: data.z + p[2], radius: 0.7 });
  const runeObj = { group: pillar, orb, activated: false, id: 'rune' + i };
  this.runePillars.push(runeObj);
  this.interactables.push({
    type: 'rune', x: data.x + p[0], z: data.z + p[2], y: data.topY, radius: 2.6,
    prompt: () => runeObj.activated ? 'Rune already active' : 'Press E to activate Rune',
    onInteract: () => this.activateRune(runeObj)
  });
});

// sky captain style lore NPC placed here too? keep at dock instead.
this.scatterProps(data, 8, 11, 0.95, this.makeRock.bind(this), rand);
}
decorateCave(rand) {
const data = this.islandsData[5];
this.scatterProps(data, 10, 4, 0.9, this.makeRock.bind(this), rand);
this.scatterProps(data, 4, 3, 0.6, this.makeTree.bind(this), rand);
const tunnel = new THREE.Group();
const tube = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 8, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 1, side: THREE.DoubleSide }));
tube.rotation.z = Math.PI / 2; tube.position.set(0, 1.8, 0);
tunnel.add(tube);
tunnel.position.set(data.x - 5, data.topY, data.z + 3);
this.scene.add(tunnel);
this.blockers.push({ x: data.x - 5 - 3.2, z: data.z + 3, radius: 1.4 });

const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 1.2, 8), this.materials.stone);
pedestal.position.set(data.x - 9, data.topY + 0.6, data.z + 3);
this.scene.add(pedestal);

const relicMat = new THREE.MeshStandardMaterial({ color: 0xffd98f, emissive: 0xcc8a1f, emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.25 });
const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), relicMat);
relic.position.set(data.x - 9, data.topY + 1.5, data.z + 3);
this.scene.add(relic);
this.relicMesh = relic;

const relicLight = new THREE.PointLight(0x6fa8ff, 1.2, 12);
relicLight.position.set(data.x - 7, data.topY + 2, data.z + 3);
this.scene.add(relicLight);

this.interactables.push({
  type: 'relic', x: data.x - 9, z: data.z + 3, y: data.topY, radius: 2.2,
  prompt: () => this.flags.relicFound ? '' : 'Press E to take the Relic',
  onInteract: () => this.collectRelic()
});
}
decorateDock(rand) {
const data = this.islandsData[6];
this.scatterProps(data, 6, 4, 0.75, this.makeRock.bind(this), rand);
// balloon
const balloon = new THREE.Group();
const envGeo = new THREE.SphereGeometry(2.6, 14, 12);
const envMat = new THREE.MeshStandardMaterial({ color: 0xff9f7a, roughness: 0.6 });
const env = new THREE.Mesh(envGeo, envMat); env.scale.set(1, 1.25, 1); balloon.add(env);
const basket = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 1.2), this.materials.wood);
basket.position.y = -3.4; balloon.add(basket);
for (let i = 0; i < 4; i++) {
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2, 4), this.materials.woodDark);
  const ang = (i / 4) * Math.PI * 2;
  rope.position.set(Math.cos(ang) * 0.6, -2.4, Math.sin(ang) * 0.6);
  balloon.add(rope);
}
balloon.position.set(data.x - 4, data.topY + 8, data.z + 6);
this.scene.add(balloon);
this.balloon = balloon;

// ship
const ship = new THREE.Group();
const hull = new THREE.Mesh(new THREE.BoxGeometry(6, 1.4, 2.4), this.materials.wood);
ship.add(hull);
const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5, 6), this.materials.woodDark);
mast.position.set(-0.5, 3, 0); ship.add(mast);
const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3), this.materials.cloth);
sail.position.set(-0.5, 3.2, 0); sail.rotation.y = Math.PI / 2.2; ship.add(sail);
ship.position.set(data.x + 6, data.topY + 5, data.z - 8);
this.scene.add(ship);
this.ship = ship;

const captain = this.makeNPC(0x7a5cff, 0xffd98f);
captain.position.set(data.x + 2, data.topY, data.z - 2);
this.scene.add(captain);
this.blockers.push({ x: data.x + 2, z: data.z - 2, radius: 0.8 });
this.interactables.push({
  type: 'npc', mesh: captain, x: data.x + 2, z: data.z - 2, y: data.topY, radius: 3,
  prompt: 'Press E to talk — Sky Captain',
  onInteract: () => this.talkToCaptain()
});
}
decorateSkyCore(rand) {
const data = this.islandsData[7];
const base = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 2, 16), this.materials.gold);
base.position.set(data.x, data.topY + 1, data.z);
this.scene.add(base);
const coreMat = new THREE.MeshStandardMaterial({ color: 0x8fd3ff, emissive: 0x3f8fff, emissiveIntensity: 1.1, metalness: 0.4, roughness: 0.1 });
const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), coreMat);
core.position.set(data.x, data.topY + 5, data.z);
this.scene.add(core);
this.skyCoreMesh = core;

const coreGlow = new THREE.PointLight(0x8fd3ff, 2, 30);
coreGlow.position.copy(core.position);
this.scene.add(coreGlow);

const ring = new THREE.Mesh(new THREE.TorusGeometry(4, 0.15, 8, 24), coreMat.clone());
ring.position.copy(core.position); ring.rotation.x = Math.PI / 2.4;
this.scene.add(ring);
this.skyCoreRing = ring;

this.interactables.push({
  type: 'skycore', x: data.x, z: data.z, y: data.topY, radius: 4,
  prompt: () => this.flags.skyCoreFound ? '' : 'Press E to claim the Sky Core',
  onInteract: () => this.claimSkyCore()
});
}
createWaterfall(x, y, z, height) {
const geo = new THREE.PlaneGeometry(4, height, 1, 6);
const mat = this.materials.water.clone();
const mesh = new THREE.Mesh(geo, mat);
mesh.position.set(x, y - height / 2, z);
mesh.userData.scroll = true;
this.scene.add(mesh);
if (!this.waterMeshes) this.waterMeshes = [];
this.waterMeshes.push(mesh);
}
buildBridges() {
const hub = this.islandsData[0], bridgeIsle = this.islandsData[3], temple = this.islandsData[4], forest = this.islandsData[1], village = this.islandsData[2];
this.buildPlankBridge(hub.x + hub.radius * 0.7, hub.topY, hub.z + hub.radius * 0.55, forest.x - forest.radius * 0.75, forest.topY, forest.z - forest.radius * 0.55, true);
this.buildPlankBridge(hub.x - hub.radius * 0.7, hub.topY, hub.z + hub.radius * 0.55, village.x + village.radius * 0.75, village.topY, village.z - village.radius * 0.55, true);
this.buildPlankBridge(hub.x + hub.radius * 0.55, hub.topY, hub.z - hub.radius * 0.65, bridgeIsle.x - bridgeIsle.radius * 0.7, bridgeIsle.topY, bridgeIsle.z + bridgeIsle.radius * 0.5, true);
// broken bridge: bridge isle -> temple (needs repair)
const sx = bridgeIsle.x + bridgeIsle.radius * 0.6, sy = bridgeIsle.topY, sz = bridgeIsle.z - bridgeIsle.radius * 0.3;
const ex = temple.x - temple.radius * 0.75, ey = temple.topY, ez = temple.z + temple.radius * 0.55;
this.buildPlankBridge(sx, sy, sz, sx + (ex - sx) * 0.4, sy + (ey - sy) * 0.4, sz + (ez - sz) * 0.4, true);
const brokenMidStart = { x: sx + (ex - sx) * 0.4, y: sy + (ey - sy) * 0.4, z: sz + (ez - sz) * 0.4 };
const brokenMidEnd = { x: sx + (ex - sx) * 0.75, y: sy + (ey - sy) * 0.75, z: sz + (ez - sz) * 0.75 };
this.brokenBridge = this.buildPlankBridge(brokenMidEnd.x, brokenMidEnd.y, brokenMidEnd.z, ex, ey, ez, true);
this.buildPlankBridge(brokenMidStart.x, brokenMidStart.y, brokenMidStart.z, brokenMidEnd.x, brokenMidEnd.y, brokenMidEnd.z, false, true);

this.interactables.push({
  type: 'bridge', x: (brokenMidStart.x + brokenMidEnd.x) / 2, z: (brokenMidStart.z + brokenMidEnd.z) / 2, y: (brokenMidStart.y + brokenMidEnd.y) / 2, radius: 4,
  prompt: () => this.flags.bridgeRepaired ? '' : 'Press E to repair the bridge',
  onInteract: () => this.repairBridge()
});
}
buildPlankBridge(x1, y1, z1, x2, y2, z2, addCollidable, isGap) {
const group = new THREE.Group();
const dx = x2 - x1, dz = z2 - z1;
const len = Math.sqrt(dx * dx + dz * dz);
const segCount = Math.max(2, Math.round(len / 1.4));
const ang = Math.atan2(dz, dx);
const meshes = [];
for (let i = 0; i < segCount; i++) {
const t = (i + 0.5) / segCount;
const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 2.1), this.materials.wood);
plank.position.set(lerp(x1, x2, t), lerp(y1, y2, t), lerp(z1, z2, t));
plank.rotation.y = -ang;
group.add(plank);
meshes.push(plank);
}
// rope rails
for (let side = -1; side <= 1; side += 2) {
const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 5), this.materials.woodDark);
rail.position.set((x1 + x2) / 2, (y1 + y2) / 2 + 0.9, (z1 + z2) / 2 + side * 0.9 * Math.cos(ang));
rail.rotation.z = Math.PI / 2; rail.rotation.y = -ang;
group.add(rail);
}
if (isGap) { group.visible = false; group.scale.y = 0.01; }
this.scene.add(group);
if (addCollidable) meshes.forEach((m) => this.collidables.push(m));
return { group, meshes, addCollidable };
}
repairBridge() {
if (this.flags.bridgeRepaired) return;
this.flags.bridgeRepaired = true;
const br = this.brokenBridge;
br.group.visible = true;
this._tween(br.group.scale, { y: 1 }, 800, () => { br.meshes.forEach((m) => this.collidables.push(m)); });
this.audio.playSuccess();
this.unlockAchievement('bridge_repaired');
this.showToast('Bridge Repaired', 'The path to the Ancient Temple is open.');
this.updateQuestUI();
this.save();
}
buildStairway() {
const start = this.islandsData[6], end = this.islandsData[7];
const count = 16;
this.platforms = [];
for (let i = 1; i <= count; i++) {
const t = i / (count + 1);
const wobble = Math.sin(t * Math.PI * 3) * 6;
const x = lerp(start.x, end.x, t) + wobble;
const z = lerp(start.z, end.z, t) + Math.cos(t * Math.PI * 2) * 5;
const y = lerp(start.topY + 6, end.topY, t) ;
const mat = new THREE.MeshStandardMaterial({ color: 0x8fd3ff, emissive: 0x2f6fb0, emissiveIntensity: 0.5, roughness: 0.4 });
const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.5, 10), mat);
plat.position.set(x, y, z);
plat.visible = false;
plat.scale.set(0.01, 0.01, 0.01);
this.scene.add(plat);
this.platforms.push({ mesh: plat, activated: false, delay: i * 140 });
}
}
activateStairway() {
if (this.stairwayTriggered) return;
this.stairwayTriggered = true;
this.platforms.forEach((p) => {
setTimeout(() => {
p.mesh.visible = true;
this._tween(p.mesh.scale, { x: 1, y: 1, z: 1 }, 500, () => { this.collidables.push(p.mesh); });
}, p.delay);
});
}
buildCrystals() {
const positions = [
{ x: this.islandsData[0].x - 6, z: this.islandsData[0].z - 6, island: 0 },
{ x: this.islandsData[1].x + 3, z: this.islandsData[1].z - 4, island: 1 },
{ x: this.islandsData[2].x - 2, z: this.islandsData[2].z + 5, island: 2 },
{ x: this.islandsData[3].x, z: this.islandsData[3].z, island: 3 },
{ x: this.islandsData[4].x, z: this.islandsData[4].z + 6, island: 4 },
{ x: this.islandsData[6].x - 3, z: this.islandsData[6].z + 3, island: 6 }
];
const colors = [0x8fd3ff, 0xc9a8ff, 0xffd98f, 0x8fffb0, 0xff9f9f, 0x8fd3ff];
positions.forEach((p, i) => {
const island = this.islandsData[p.island];
const mat = new THREE.MeshStandardMaterial({ color: colors[i], emissive: colors[i], emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.3 });
const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
mesh.position.set(p.x, island.topY + 1.3, p.z);
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,0.9)', 'rgba(150,200,255,0.4)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
glow.scale.set(2.4, 2.4, 1);
mesh.add(glow);
this.scene.add(mesh);
this.crystals.push({ id: 'c' + i, mesh, x: p.x, z: p.z, y: island.topY + 1.3, collected: false, bob: Math.random() * Math.PI * 2 });
});
}
buildFireflies(rand) {
const data = this.islandsData[1];
const count = 34;
const geo = new THREE.BufferGeometry();
const pos = new Float32Array(count * 3);
this.fireflyBase = [];
for (let i = 0; i < count; i++) {
const ang = rand() * Math.PI * 2, rad = rand() * data.radius * 0.8;
const x = data.x + Math.cos(ang) * rad, z = data.z + Math.sin(ang) * rad, y = data.topY + 1 + rand() * 2.5;
pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
this.fireflyBase.push({ x, y, z, phase: rand() * Math.PI * 2 });
}
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
const mat = new THREE.PointsMaterial({ color: 0xd7ffb0, size: 0.35, map: starTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
this.fireflies = new THREE.Points(geo, mat);
this.scene.add(this.fireflies);
}
/* ---------------- PLAYER ---------------- */
setupPlayer() {
const g = new THREE.Group();
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3f6fd8, roughness: 0.75 });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8b98a, roughness: 0.7 });
const cloakMat = new THREE.MeshStandardMaterial({ color: 0x2a4fae, roughness: 0.8, side: THREE.DoubleSide });
const body = new THREE.Mesh(typeof THREE.CapsuleGeometry === 'function' ? new THREE.CapsuleGeometry(0.4, 1, 4, 8) : new THREE.CylinderGeometry(0.4, 0.4, 1.6, 8), bodyMat);
body.position.y = 1.1; g.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), skinMat);
head.position.y = 1.95; g.add(head);
const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 8, 1, true), cloakMat);
cloak.position.y = 1.1; cloak.position.z = -0.05; g.add(cloak);
this.playerMesh = g;
this.playerBob = 0;
this.scene.add(g);
this.player = { position: new THREE.Vector3(0, 3, 6), velocity: new THREE.Vector3(0, 0, 0), onGround: false, yaw: 0 };
}
/* ---------------- EVENTS ---------------- */
setupEvents() {
window.addEventListener('resize', () => {
this.camera.aspect = window.innerWidth / window.innerHeight;
this.camera.updateProjectionMatrix();
this.renderer.setSize(window.innerWidth, window.innerHeight);
});
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== this.canvas) return;
  if (this._uiBlocking()) return;
  const sens = Input.sensitivity * 0.0022;
  this.cameraYaw -= e.movementX * sens;
  const dy = e.movementY * sens * (Input.invertY ? -1 : 1);
  this.cameraPitch = clamp(this.cameraPitch - dy, -0.15, 1.3);
});

this.canvas.addEventListener('click', () => {
  if (this.state.started && !this.state.ended && !this._uiBlocking() && document.pointerLockElement !== this.canvas) {
    this.canvas.requestPointerLock();
  }
});

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === this.canvas;
  if (!locked && this.state.started && !this.state.ended && !this.state.dialogueOpen && !this.state.inventoryOpen && !this.state.mapOpen) {
    this.openPause();
  }
  if (locked) {
    this.state.paused = false;
    this.hidePanel('pauseMenu'); this.hidePanel('settingsPanel'); this.hidePanel('controlsPanel');
    this.state.settingsOpen = false; this.state.controlsOpen = false;
  }
});

window.addEventListener('keydown', (e) => this.handleKeydown(e));
document.addEventListener('wheel', (e) => {
  if (!this.state.started || this._uiBlocking()) return;
  this.cameraDist = clamp(this.cameraDist + e.deltaY * 0.01, 4, 15);
});
}
_uiBlocking() {
return !this.state.started || this.state.ended || this.state.paused || this.state.settingsOpen || this.state.inventoryOpen || this.state.mapOpen || this.state.dialogueOpen || this.state.controlsOpen;
}
handleKeydown(e) {
if (e.code === 'Escape') {
if (this.state.dialogueOpen) { this.closeDialogue(); return; }
if (this.state.controlsOpen) { this.closePanelGeneric('controlsPanel', 'controlsOpen'); return; }
if (this.state.settingsOpen) { this.closeSettings(); return; }
if (this.state.inventoryOpen) { this.toggleInventory(); return; }
if (this.state.mapOpen) { this.toggleMap(); return; }
if (this.state.started && !this.state.ended) { this.togglePause(); }
return;
}
if (!this.state.started || this.state.ended) return;
if (e.code === 'KeyE') {
if (this.state.dialogueOpen) { this.advanceDialogue(); return; }
if (!this._uiBlocking()) this.tryInteract();
return;
}
if (this.state.dialogueOpen) return;
if (e.code === 'KeyI' && !this.state.paused && !this.state.mapOpen) { this.toggleInventory(); return; }
if (e.code === 'KeyM' && !this.state.paused && !this.state.inventoryOpen) { this.toggleMap(); return; }
}
/* ---------------- UI SETUP ---------------- */
setupUI() {
const $ = (id) => document.getElementById(id);
$('newGameBtn').addEventListener('click', () => this.startGame(false));
$('continueGameBtn').addEventListener('click', () => this.startGame(true));
$('startSettingsBtn').addEventListener('click', () => { this.settingsReturnTo = 'start'; this.openSettings(); });
$('startControlsBtn').addEventListener('click', () => { this.state.controlsOpen = true; this.showPanel('controlsPanel'); });
$('closeControlsBtn').addEventListener('click', () => this.closePanelGeneric('controlsPanel', 'controlsOpen'));
$('pauseControlsBtn').addEventListener('click', () => { this.state.controlsOpen = true; this.showPanel('controlsPanel'); this.hidePanel('pauseMenu'); });
$('closeSettingsBtn').addEventListener('click', () => this.closeSettings());
$('sensSlider').addEventListener('input', (e) => { Input.sensitivity = parseFloat(e.target.value); $('sensValue').textContent = Input.sensitivity.toFixed(1); });
$('volumeSlider').addEventListener('input', (e) => { const v = parseFloat(e.target.value); this.audio.setMasterVolume(v); $('volumeValue').textContent = Math.round(v * 100) + '%'; });
$('invertYCheckbox').addEventListener('change', (e) => { Input.invertY = e.target.checked; });
$('autoWeatherCheckbox').addEventListener('change', (e) => { this.autoWeather = e.target.checked; });

$('resumeBtn').addEventListener('click', () => { this.audio.playClick(); this.canvas.requestPointerLock(); });
$('saveBtn').addEventListener('click', () => { this.audio.playClick(); this.save(); this.flashSaveToast(); });
$('pauseSettingsBtn').addEventListener('click', () => { this.settingsReturnTo = 'pause'; this.openSettings(); });
$('exitBtn').addEventListener('click', () => { this.audio.playClick(); this.exitToMenu(); });

$('closeInventoryBtn') && $('closeInventoryBtn').addEventListener('click', () => this.toggleInventory());
$('endingContinueBtn').addEventListener('click', () => { this.state.ended = false; this.hidePanel('endingBanner'); this.canvas.requestPointerLock(); });

document.addEventListener('click', (e) => {
  if (e.target && e.target.id === 'dialogueBox') this.advanceDialogue();
});

setTimeout(() => { const h = $('controlsHint'); if (h) h.classList.add('faded'); }, 9000);
}
showPanel(id) { document.getElementById(id).classList.remove('hidden'); }
hidePanel(id) { document.getElementById(id).classList.add('hidden'); }
closePanelGeneric(panelId, flag) { this.state[flag] = false; this.hidePanel(panelId); if (panelId === 'controlsPanel' && this.settingsReturnTo === 'pause' && this.state.started) this.showPanel('pauseMenu'); }
openSettings() {
this.audio.playClick();
this.state.settingsOpen = true;
this.showPanel('settingsPanel');
if (this.settingsReturnTo === 'pause') this.hidePanel('pauseMenu');
else this.hidePanel('startScreen');
}
closeSettings() {
this.audio.playClick();
this.state.settingsOpen = false;
this.hidePanel('settingsPanel');
if (this.settingsReturnTo === 'pause' && this.state.started) this.showPanel('pauseMenu');
else this.showPanel('startScreen');
}
togglePause() {
if (!document.pointerLockElement) { this.canvas.requestPointerLock(); return; }
document.exitPointerLock();
}
openPause() {
this.state.paused = true;
this.showPanel('pauseMenu');
}
toggleInventory() {
this.state.inventoryOpen = !this.state.inventoryOpen;
if (this.state.inventoryOpen) { this.renderInventory(); this.showPanel('inventoryPanel'); this.audio.playClick(); }
else this.hidePanel('inventoryPanel');
}
toggleMap() {
this.state.mapOpen = !this.state.mapOpen;
if (this.state.mapOpen) { this.showPanel('mapOverlay'); this.audio.playClick(); }
else this.hidePanel('mapOverlay');
}
exitToMenu() {
this.save();
document.exitPointerLock();
this.state.started = false;
this.state.paused = false;
this.hidePanel('pauseMenu'); this.hidePanel('hud');
document.getElementById('continueGameBtn').classList.toggle('hidden', !SaveManager.has());
this.showPanel('startScreen');
}
flashSaveToast() {
const t = document.getElementById('saveToast');
t.classList.remove('hidden');
t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
setTimeout(() => t.classList.add('hidden'), 1800);
}
/* ---------------- GAME START / LOAD ---------------- */
startGame(loadSave) {
this.audio.init();
this.audio.playClick();
this.hidePanel('startScreen');
this.showPanel('hud');
if (loadSave) this.applySave(SaveManager.load());
this.state.started = true;
this.updateQuestUI();
this.renderInventory();
this.canvas.requestPointerLock();
}
applySave(data) {
if (!data) return;
try {
if (data.playerPos) this.player.position.set(data.playerPos.x, data.playerPos.y, data.playerPos.z);
if (data.cameraYaw !== undefined) this.cameraYaw = data.cameraYaw;
this.flags = Object.assign(this.flags, data.flags || {});
this.collectedCrystalIds = data.collectedCrystalIds || [];
this.inventory = Object.assign(this.inventory, data.inventory || {});
this.achievementsUnlocked = data.achievements || [];
this.runesActivated = data.runesActivated || 0;
this.mechanismActivated = data.mechanismActivated || false;
this.time = data.time !== undefined ? data.time : this.time;
Input.sensitivity = data.settings ? data.settings.sensitivity : 1;
Input.invertY = data.settings ? !!data.settings.invertY : false;
this.autoWeather = data.settings ? data.settings.autoWeather !== false : true;
if (data.settings) {
this.audio.init();
this.audio.setMasterVolume(data.settings.volume !== undefined ? data.settings.volume : 0.6);
document.getElementById('sensSlider').value = Input.sensitivity;
document.getElementById('sensValue').textContent = Input.sensitivity.toFixed(1);
document.getElementById('volumeSlider').value = data.settings.volume !== undefined ? data.settings.volume : 0.6;
document.getElementById('volumeValue').textContent = Math.round((data.settings.volume !== undefined ? data.settings.volume : 0.6) * 100) + '%';
document.getElementById('invertYCheckbox').checked = Input.invertY;
document.getElementById('autoWeatherCheckbox').checked = this.autoWeather;
}
this.crystals.forEach((c) => { if (this.collectedCrystalIds.includes(c.id)) { c.collected = true; c.mesh.visible = false; } });
if (this.flags.bridgeRepaired) {
this.brokenBridge.group.visible = true; this.brokenBridge.group.scale.set(1, 1, 1);
this.brokenBridge.meshes.forEach((m) => this.collidables.push(m));
}
this.runePillars.forEach((r, i) => { if (i < this.runesActivated) { r.activated = true; r.orb.material.emissiveIntensity = 1.4; r.orb.material.color.set(0xffe9a8); } });
if (this.mechanismActivated) {
this.templeGate.material.emissiveIntensity = 1.4;
this.activateStairway();
this.platforms.forEach((p) => { p.mesh.visible = true; p.mesh.scale.set(1, 1, 1); if (!this.collidables.includes(p.mesh)) this.collidables.push(p.mesh); });
}
if (this.flags.relicFound && this.relicMesh) this.relicMesh.visible = false;
if (this.flags.skyCoreFound && this.skyCoreMesh) this.skyCoreMesh.material.emissiveIntensity = 2;
} catch (err) { console.warn('Load error', err); }
}
save() {
const data = {
playerPos: { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z },
cameraYaw: this.cameraYaw,
flags: this.flags,
collectedCrystalIds: this.collectedCrystalIds,
inventory: this.inventory,
achievements: this.achievementsUnlocked,
runesActivated: this.runesActivated,
mechanismActivated: this.mechanismActivated,
time: this.time,
currentMission: this.getCurrentQuest() ? this.getCurrentQuest().id : null,
settings: { sensitivity: Input.sensitivity, invertY: Input.invertY, volume: this.audio.master ? this.audio.master.gain.value : 0.6, autoWeather: this.autoWeather }
};
SaveManager.save(data);
}
/* ---------------- QUEST / DIALOGUE / INTERACTION LOGIC ---------------- */
talkToElder() {
if (!this.flags.talkedToElder) {
this.flags.talkedToElder = true;
this.unlockAchievement('first_step');
this.updateQuestUI();
this.save();
}
const lines = this.flags.talkedToElder && this.crystalCount() === 0
? [
'Ah, a new explorer! Welcome to Sunrise Hollow.',
'Long ago these islands were bound together by the power of the Sky Core.',
'Scattered across the kingdom you will find Sky Crystals — collect them, they hold ancient power.',
'Bridges have crumbled and gates lie sealed. Repair what you find, and activate what you discover.',
'Follow the compass, explorer. The sky remembers those who seek it.'
]
: [
'Back again? The wind speaks well of your progress.',
'Keep gathering the Sky Crystals, and seek the temple to the west once the bridge is mended.',
'The Sky Core awaits the worthy.'
];
this.openDialogue('Old Explorer', lines);
}
talkToGhost() {
const lines = [
'These halls were once full of laughter... before the sky grew silent.',
'The civilization that built this kingdom vanished when the Sky Core was sealed away.',
'Somewhere in the hollow caves to the west, a relic remains. Find it, traveler.',
'Perhaps you can finish what we could not.'
];
this.openDialogue('Wandering Spirit', lines);
}
talkToCaptain() {
const lines = this.mechanismActivated
? [
'The stairway to the Sky Core has awakened — I can feel it in the wind!',
'Climb the floating platforms beyond my dock. The kingdom is close to reborn.'
]
: [
'Ahoy! I dock my ship here between voyages across the sky.',
'The Ancient Temple to the south holds three rune pillars — activate them all to unseal the path upward.',
'Bring me good news when the sky lights up again.'
];
this.openDialogue('Sky Captain', lines);
}
openDialogue(speaker, lines) {
this.state.dialogueOpen = true;
this.dialogue = { lines, index: 0 };
document.getElementById('dialogueSpeaker').textContent = speaker;
document.getElementById('dialogueText').textContent = lines[0];
this.showPanel('dialogueBox');
this.hideInteractPrompt();
}
advanceDialogue() {
if (!this.dialogue) return;
this.dialogue.index++;
if (this.dialogue.index >= this.dialogue.lines.length) { this.closeDialogue(); return; }
document.getElementById('dialogueText').textContent = this.dialogue.lines[this.dialogue.index];
this.audio.playClick();
}
closeDialogue() {
this.state.dialogueOpen = false;
this.dialogue = null;
this.hidePanel('dialogueBox');
}
activateRune(runeObj) {
if (runeObj.activated) return;
runeObj.activated = true;
this.runesActivated++;
runeObj.orb.material.color.set(0xffe9a8);
runeObj.orb.material.emissiveIntensity = 1.4;
this.audio.playChime();
this.showToast('Rune Activated', `${this.runesActivated} / 3 runes glowing.`);
if (this.runesActivated >= 3 && !this.mechanismActivated) {
this.mechanismActivated = true;
this.templeGate.material.emissiveIntensity = 1.6;
this.unlockAchievement('mechanism');
this.showToast('Mechanism Activated', 'A stairway of light awakens near the Sky Dock!');
this.activateStairway();
}
this.updateQuestUI();
this.save();
}
collectRelic() {
if (this.flags.relicFound) return;
this.flags.relicFound = true;
this.inventory.relic++;
this.relicMesh.visible = false;
this.audio.playChime();
this.unlockAchievement('relic_found');
this.showToast('Relic Found', 'An ancient relic hums with faint power.');
this.updateQuestUI(); this.renderInventory(); this.save();
}
claimSkyCore() {
if (this.flags.skyCoreFound) return;
this.flags.skyCoreFound = true;
this.skyCoreMesh.material.emissiveIntensity = 2;
this.audio.playSuccess();
this.unlockAchievement('skycore');
this.updateQuestUI();
this.save();
this.state.ended = true;
document.exitPointerLock();
this.showPanel('endingBanner');
}
crystalCount() { return this.collectedCrystalIds.length; }
collectCrystal(c) {
c.collected = true;
c.mesh.visible = false;
this.collectedCrystalIds.push(c.id);
this.audio.playChime();
if (this.crystalCount() === 1) this.unlockAchievement('first_crystal');
if (this.crystalCount() >= this.crystals.length) this.unlockAchievement('all_crystals');
this.showToast('Sky Crystal Collected', `${this.crystalCount()} / ${this.crystals.length} crystals found.`);
this.updateQuestUI();
this.save();
}
unlockAchievement(id) {
if (this.achievementsUnlocked.includes(id)) return;
this.achievementsUnlocked.push(id);
const def = this.achievementsDef[id];
if (def) this.showToast('Achievement: ' + def.title, def.desc);
}
showToast(title, desc) {
const container = document.getElementById('achievementToasts');
const el = document.createElement('div');
el.className = 'toast glass-pill';
el.innerHTML = `<span class="t-title">${title}</span>${desc}`;
container.appendChild(el);
setTimeout(() => el.remove(), 3900);
}
getCurrentQuest() {
if (!this.flags.talkedToElder) return this.questsDef[0];
if (this.crystalCount() < this.crystals.length) return this.questsDef[1];
if (!this.flags.bridgeRepaired) return this.questsDef[2];
if (!this.flags.relicFound) return this.questsDef[3];
if (this.runesActivated < 3) return this.questsDef[4];
if (!this.flags.skyCoreFound) return this.questsDef[5];
return null;
}
isQuestComplete(id) {
switch (id) {
case 'awaken': return this.flags.talkedToElder;
case 'crystals': return this.crystalCount() >= this.crystals.length;
case 'bridge': return this.flags.bridgeRepaired;
case 'relic': return this.flags.relicFound;
case 'mechanism': return this.runesActivated >= 3;
case 'skycore': return this.flags.skyCoreFound;
default: return false;
}
}
updateQuestUI() {
const list = document.getElementById('questList');
const current = this.getCurrentQuest();
list.innerHTML = '';
this.questsDef.forEach((q) => {
const complete = this.isQuestComplete(q.id);
const li = document.createElement('li');
li.className = complete ? 'complete' : (current && current.id === q.id ? 'active' : '');
let progress = '';
if (q.id === 'crystals') progress = `${this.crystalCount()} / ${this.crystals.length}`;
if (q.id === 'mechanism') progress = `${this.runesActivated} / 3`;
li.innerHTML = `<span class="q-title">${complete ? '✓ ' : ''}${q.title}</span><span class="q-desc">${q.desc}</span>${progress ? `<span class="q-progress">${progress}</span>` : ''}`;
list.appendChild(li);
});
document.getElementById('missionBanner').textContent = current ? ('Objective: ' + current.title) : 'All objectives complete';
document.getElementById('crystalCountText').textContent = `${this.crystalCount()} / ${this.crystals.length}`;
}
renderInventory() {
const grid = document.getElementById('inventoryList');
grid.innerHTML = '';
const items = [
{ icon: '◆', name: 'Sky Crystals', count: this.crystalCount() + ' / ' + this.crystals.length },
{ icon: '⬙', name: 'Ancient Relic', count: this.inventory.relic },
{ icon: '⚑', name: 'Achievements', count: this.achievementsUnlocked.length + ' / ' + Object.keys(this.achievementsDef).length }
];
items.forEach((it) => {
const div = document.createElement('div');
div.className = 'inv-item';
div.innerHTML = `<div class="inv-icon">${it.icon}</div><div class="inv-name">${it.name}</div><div class="inv-count">${it.count}</div>`;
grid.appendChild(div);
});
const quick = document.getElementById('inventoryQuickRow');
quick.innerHTML = `<span class="quick-item">Relics: ${this.inventory.relic}</span>`;
}
/* ---------------- INTERACTION ---------------- */
tryInteract() {
const target = this._nearestInteractable;
if (target && target.onInteract) { target.onInteract(); }
}
hideInteractPrompt() { document.getElementById('interactPrompt').classList.add('hidden'); }
updateNearestInteractable() {
const p = this.player.position;
let best = null, bestDist = Infinity;
this.interactables.forEach((it) => {
const dx = p.x - it.x, dz = p.z - it.z, dy = p.y - it.y;
const d = Math.sqrt(dx * dx + dz * dz + dy * dy * 0.3);
if (d < it.radius && d < bestDist) {
const promptText = typeof it.prompt === 'function' ? it.prompt() : it.prompt;
if (promptText) { bestDist = d; best = { ...it, promptText }; }
}
});
this._nearestInteractable = best;
const el = document.getElementById('interactPrompt');
if (best) { el.textContent = best.promptText; el.classList.remove('hidden'); }
else if (!this.state.dialogueOpen) el.classList.add('hidden');
}
/* ---------------- TWEEN HELPER ---------------- */
_tween(obj, target, duration, onComplete) {
const start = {}; Object.keys(target).forEach((k) => start[k] = obj[k]);
const t0 = performance.now();
const step = () => {
const t = clamp((performance.now() - t0) / duration, 0, 1);
const e = 1 - Math.pow(1 - t, 3);
Object.keys(target).forEach((k) => { obj[k] = lerp(start[k], target[k], e); });
if (t < 1) requestAnimationFrame(step); else if (onComplete) onComplete();
};
requestAnimationFrame(step);
}
/* ---------------- UPDATE LOOP ---------------- */
animate() {
requestAnimationFrame(this.animate.bind(this));
const dt = Math.min(this.clock.getDelta(), 0.08);
this.scene.updateMatrixWorld(true);
if (this.state.started && !this._uiBlocking()) {
  this.updatePlayer(dt);
  this.updateNearestInteractable();
  this.updateDayNight(dt);
  this.updateWeather(dt);
}
this.updateVisualsAlways(dt);
this.updateCamera();
if (this.state.mapOpen) this.drawFullMap();
if (this.state.started) this.drawMinimap();

this.renderer.render(this.scene, this.camera);

if (!this._saveTimer) this._saveTimer = 0;
this._saveTimer += dt;
if (this._saveTimer > 15 && this.state.started) { this._saveTimer = 0; this.save(); }
}
updatePlayer(dt) {
const p = this.player;
const forward = new THREE.Vector3(Math.sin(this.cameraYaw), 0, Math.cos(this.cameraYaw));
const right = new THREE.Vector3(forward.z, 0, -forward.x);
let mx = 0, mz = 0;
if (Input.keys['KeyW']) mz -= 1;
if (Input.keys['KeyS']) mz += 1;
if (Input.keys['KeyA']) mx -= 1;
if (Input.keys['KeyD']) mx += 1;
const moving = mx !== 0 || mz !== 0;
let sprinting = Input.keys['ShiftLeft'] || Input.keys['ShiftRight'];
if (sprinting && this.stamina <= 0) sprinting = false;
const speed = sprinting ? 8.2 : 4.4;
if (moving) {
  const len = Math.sqrt(mx * mx + mz * mz);
  mx /= len; mz /= len;
  const moveDir = new THREE.Vector3();
  moveDir.addScaledVector(forward, -mz);
  moveDir.addScaledVector(right, mx);
  moveDir.normalize();
  let nx = p.position.x + moveDir.x * speed * dt;
  let nz = p.position.z + moveDir.z * speed * dt;
  const resolved = this.resolveBlockers(nx, nz);
  p.position.x = resolved.x; p.position.z = resolved.z;
  const targetYaw = Math.atan2(moveDir.x, moveDir.z);
  p.yaw = this._lerpAngle(p.yaw, targetYaw, 12 * dt);

  this.footstepTimer -= dt;
  if (this.footstepTimer <= 0 && p.onGround) {
    this.audio.playFootstep();
    this.footstepTimer = sprinting ? 0.26 : 0.4;
  }
  this.playerBob += dt * (sprinting ? 14 : 9);
} else {
  this.footstepTimer = 0;
  this.playerBob *= 0.9;
}

if (sprinting && moving) this.stamina = clamp(this.stamina - dt * 22, 0, 100);
else this.stamina = clamp(this.stamina + dt * 14, 0, 100);
document.getElementById('staminaFill').style.width = this.stamina + '%';

// gravity & jump
p.velocity.y -= 22 * dt;
if (Input.keys['Space'] && p.onGround) { p.velocity.y = 8.6; p.onGround = false; }
p.position.y += p.velocity.y * dt;

// ground detection
this._raycaster.set(new THREE.Vector3(p.position.x, p.position.y + 10, p.position.z), new THREE.Vector3(0, -1, 0));
this._raycaster.far = 30;
const hits = this._raycaster.intersectObjects(this.collidables, false);
if (hits.length > 0) {
  const groundY = hits[0].point.y;
  if (p.position.y - groundY < 1.3) {
    p.position.y = groundY;
    p.velocity.y = 0;
    p.onGround = true;
    this.lastSafePos.copy(p.position);
  } else {
    p.onGround = false;
  }
} else {
  p.onGround = false;
}

if (p.position.y < -60) {
  p.position.copy(this.lastSafePos);
  p.velocity.set(0, 0, 0);
}

this.playerMesh.position.copy(p.position);
this.playerMesh.rotation.y = p.yaw;
this.playerMesh.position.y += Math.sin(this.playerBob) * 0.03;
}
_lerpAngle(a, b, t) {
let diff = b - a;
while (diff > Math.PI) diff -= Math.PI * 2;
while (diff < -Math.PI) diff += Math.PI * 2;
return a + diff * clamp(t, 0, 1);
}
resolveBlockers(x, z) {
let rx = x, rz = z;
for (let i = 0; i < this.blockers.length; i++) {
const b = this.blockers[i];
const dx = rx - b.x, dz = rz - b.z;
const dist = Math.sqrt(dx * dx + dz * dz);
const minDist = b.radius + 0.45;
if (dist < minDist && dist > 0.0001) {
const push = (minDist - dist);
rx += (dx / dist) * push;
rz += (dz / dist) * push;
}
}
return { x: rx, z: rz };
}
updateCamera() {
const p = this.player.position;
const target = new THREE.Vector3(p.x, p.y + 1.6, p.z);
const dist = this.cameraDist;
const yaw = this.cameraYaw, pitch = this.cameraPitch;
const offset = new THREE.Vector3(
Math.sin(yaw) * Math.cos(pitch) * dist,
Math.sin(pitch) * dist + 1.6,
Math.cos(yaw) * Math.cos(pitch) * dist
);
const desired = target.clone().add(offset);
this._raycaster.set(target, offset.clone().normalize());
this._raycaster.far = dist;
const hits = this._raycaster.intersectObjects(this.collidables, false);
let finalPos = desired;
if (hits.length > 0 && hits[0].distance < dist) {
finalPos = target.clone().add(offset.clone().normalize().multiplyScalar(Math.max(hits[0].distance - 0.5, 1.5)));
}
this.camera.position.lerp(finalPos, 1);
this.camera.lookAt(target);
}
updateVisualsAlways(dt) {
// clouds drift
this.clouds.children.forEach((s) => { s.position.x += s.userData.speed * dt; if (s.position.x > 320) s.position.x = -320; });
// crystals bob + spin
this.crystals.forEach((c) => {
if (c.collected) return;
c.bob += dt * 2;
c.mesh.position.y = c.y + Math.sin(c.bob) * 0.25;
c.mesh.rotation.y += dt * 1.2;
const dx = this.player.position.x - c.x, dz = this.player.position.z - c.z, dy = this.player.position.y - c.mesh.position.y;
if (this.state.started && !this._uiBlocking() && Math.sqrt(dx * dx + dz * dz + dy * dy) < 1.6) this.collectCrystal(c);
});
// rune orb float
this.runePillars.forEach((r, i) => { r.orb.rotation.y += dt; r.orb.position.y = 1.9 + Math.sin(performance.now() * 0.002 + i) * 0.08; });
if (this.skyCoreMesh) { this.skyCoreMesh.rotation.y += dt * 0.4; this.skyCoreRing.rotation.z += dt * 0.6; }
if (this.templeGate) this.templeGate.rotation.z += dt * 0.15;
// balloon / ship idle motion
if (this.balloon) { this.balloon.position.y += Math.sin(performance.now() * 0.0006) * 0.004; this.balloon.rotation.y += dt * 0.05; }
if (this.ship) { this.ship.position.y += Math.sin(performance.now() * 0.0008 + 2) * 0.004; }
// water scroll
if (this.waterMeshes) this.waterMeshes.forEach((m) => { m.material.map.offset.y -= dt * 0.6; });
// fireflies
if (this.fireflies) {
const pos = this.fireflies.geometry.attributes.position;
const t = performance.now() * 0.001;
for (let i = 0; i < this.fireflyBase.length; i++) {
const b = this.fireflyBase[i];
pos.array[i * 3] = b.x + Math.sin(t + b.phase) * 0.6;
pos.array[i * 3 + 1] = b.y + Math.sin(t * 1.6 + b.phase) * 0.4;
pos.array[i * 3 + 2] = b.z + Math.cos(t + b.phase) * 0.6;
}
pos.needsUpdate = true;
}
// NPC bob
[this.npcElder, this.npcGhost].forEach((n) => { if (n) { n.userData.bob += dt * 1.5; n.position.y = (n === this.npcGhost ? this.islandsData[2].topY : this.islandsData[0].topY) + Math.sin(n.userData.bob) * 0.06; } });
// rain fall
if (this.rain.material.opacity > 0.01) {
const pos = this.rain.geometry.attributes.position;
for (let i = 0; i < pos.count; i++) {
pos.array[i * 3 + 1] -= dt * 24;
if (pos.array[i * 3 + 1] < 0) pos.array[i * 3 + 1] = 40;
}
pos.needsUpdate = true;
this.rain.position.set(this.player.position.x, 0, this.player.position.z);
}
// compass + label
const compassDeg = (-this.cameraYaw * 180 / Math.PI);
document.getElementById('compassDial').style.transform = `translateX(calc(-50% + ${compassDeg}px))`;
document.getElementById('compassLabel').textContent = this.nearestIslandName();
}
nearestIslandName() {
let best = null, bestDist = Infinity;
this.islandsData.forEach((isl) => {
const dx = this.player.position.x - isl.x, dz = this.player.position.z - isl.z;
const d = Math.sqrt(dx * dx + dz * dz);
if (d < bestDist) { bestDist = d; best = isl; }
});
return best ? best.name : '';
}
updateDayNight(dt) {
this.time += dt / this.dayLength;
if (this.time > 1) this.time -= 1;
const angle = this.time * Math.PI * 2 - Math.PI / 2;
const sunDir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0.35).normalize();
const dist = 300;
this.sun.position.copy(sunDir).multiplyScalar(dist);
this.sun.target.position.set(0, 0, 0);
this.sunSprite.position.copy(this.sun.position);
this.godRay.position.copy(this.sun.position).multiplyScalar(0.6);
this.moonSprite.position.copy(sunDir).multiplyScalar(-dist);
const dayHeight = clamp(sunDir.y, -1, 1);
const dayFactor = clamp((dayHeight + 0.15) / 0.5, 0, 1);
const nightFactor = clamp((-dayHeight + 0.15) / 0.5, 0, 1);

const dawnColor = new THREE.Color(0xffb37a);
const dayColorTop = new THREE.Color(0x3a7bd5);
const dayColorBottom = new THREE.Color(0xd6ecff);
const nightColorTop = new THREE.Color(0x0a1130);
const nightColorBottom = new THREE.Color(0x1c274a);

const topColor = new THREE.Color().copy(nightColorTop).lerp(dayColorTop, dayFactor);
const bottomColor = new THREE.Color().copy(nightColorBottom).lerp(dayColorBottom, dayFactor);
if (dayHeight > -0.2 && dayHeight < 0.25) { topColor.lerp(dawnColor, 1 - Math.abs(dayHeight) / 0.25 * 0.5); }
this.skyUniforms.topColor.value.copy(topColor);
this.skyUniforms.bottomColor.value.copy(bottomColor);

this.sun.intensity = 0.15 + dayFactor * 1.1;
this.sun.color.copy(new THREE.Color().copy(dawnColor).lerp(new THREE.Color(0xfff4d6), dayFactor));
this.hemi.intensity = 0.25 + dayFactor * 0.5;
this.ambient.intensity = 0.15 + nightFactor * 0.2;
this.sunSprite.material.opacity = dayFactor;
this.godRay.material.opacity = 0.4 * dayFactor;
this.moonSprite.material.opacity = nightFactor;
this.starsMat.opacity = nightFactor * 0.9;

this.fog.color.copy(bottomColor);
const weatherFogNear = this.weather === 'rain' ? 30 : (this.weather === 'cloudy' ? 45 : 60);
const weatherFogFar = this.weather === 'rain' ? 220 : (this.weather === 'cloudy' ? 320 : 420);
this.fog.near = lerp(this.fog.near, weatherFogNear, dt * 0.5);
this.fog.far = lerp(this.fog.far, weatherFogFar, dt * 0.5);
}
updateWeather(dt) {
if (!this.autoWeather) return;
this.weatherTimer -= dt;
if (this.weatherTimer <= 0) {
this.weatherTimer = 60 + Math.random() * 90;
const roll = Math.random();
this.weather = roll < 0.55 ? 'clear' : (roll < 0.85 ? 'cloudy' : 'rain');
this.audio.setWeather(this.weather);
}
const targetRainOpacity = this.weather === 'rain' ? 0.55 : 0;
this.rain.material.opacity = lerp(this.rain.material.opacity, targetRainOpacity, dt * 1.5);
const targetCloudOpacity = this.weather === 'clear' ? 0.7 : (this.weather === 'cloudy' ? 0.95 : 0.85);
this.clouds.children.forEach((s) => { s.material.opacity = lerp(s.material.opacity, targetCloudOpacity, dt); });
}
/* ---------------- MINIMAP / MAP ---------------- */
drawMinimap() {
const canvas = document.getElementById('minimapCanvas');
const ctx = canvas.getContext('2d');
const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2;
ctx.clearRect(0, 0, w, h);
ctx.save();
ctx.beginPath(); ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2); ctx.clip();
ctx.fillStyle = 'rgba(10,16,30,0.4)'; ctx.fillRect(0, 0, w, h);
const scale = 1.1;
const px = this.player.position.x, pz = this.player.position.z;
const yaw = this.cameraYaw;
ctx.translate(cx, cy); ctx.rotate(yaw);
this.islandsData.forEach((isl) => {
const x = (isl.x - px) * scale, y = (isl.z - pz) * scale;
ctx.fillStyle = isl.id === 'skycore' ? '#ffd98f' : '#8fd3ff';
ctx.beginPath(); ctx.arc(x, y, Math.max(3, isl.radius * scale * 0.14), 0, Math.PI * 2); ctx.fill();
});
this.crystals.forEach((c) => {
if (c.collected) return;
const x = (c.x - px) * scale, y = (c.z - pz) * scale;
ctx.fillStyle = '#ffe9a8';
ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
});
ctx.restore();
ctx.fillStyle = '#ffd98f';
ctx.beginPath();
ctx.moveTo(cx, cy - 7); ctx.lineTo(cx - 5, cy + 6); ctx.lineTo(cx + 5, cy + 6); ctx.closePath(); ctx.fill();
}
drawFullMap() {
const canvas = document.getElementById('fullMapCanvas');
const ctx = canvas.getContext('2d');
const w = canvas.width, h = canvas.height;
ctx.clearRect(0, 0, w, h);
ctx.fillStyle = 'rgba(10,16,30,0.5)'; ctx.fillRect(0, 0, w, h);
const scale = 2.6, cx = w / 2, cy = h / 2;
this.islandsData.forEach((isl) => {
const x = cx + isl.x * scale * 0.3, y = cy + isl.z * scale * 0.3;
ctx.fillStyle = isl.id === 'skycore' ? '#ffd98f' : (isl.type === 'temple' ? '#c9a8ff' : '#8fd3ff');
ctx.beginPath(); ctx.arc(x, y, Math.max(5, isl.radius * 0.5), 0, Math.PI * 2); ctx.fill();
ctx.fillStyle = '#eef2ff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
ctx.fillText(isl.name, x, y - Math.max(5, isl.radius * 0.5) - 6);
});
this.crystals.forEach((c) => {
if (c.collected) return;
const x = cx + c.x * scale * 0.3, y = cy + c.z * scale * 0.3;
ctx.fillStyle = '#ffe9a8';
ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
});
const px = cx + this.player.position.x * scale * 0.3, py = cy + this.player.position.z * scale * 0.3;
ctx.fillStyle = '#ff9f7a';
ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
}
}
/* ============================================================
BOOT
============================================================ */
window.addEventListener('DOMContentLoaded', () => {
const game = new Game();
try {
game.init();
} catch (err) {
console.error('SKYBOUND failed to initialize', err);
const tip = document.getElementById('loadingTip');
if (tip) tip.textContent = 'Something went wrong loading the sky kingdom.';
}
});
})();