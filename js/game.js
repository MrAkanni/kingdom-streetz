// Kingdom Streetz — main game
import * as THREE from 'three';
import { WH, districtAt, DISTRICTS, DISTRICT_SUB, ponds, SHORE_OBST } from './config.js';
import { makeHuman, disposeHuman, SKIN_TONES, HAIR_COLS, CLOTH_COLS, HAIR_STYLES, OUTFITS, PATTERNS, randomLook } from './human.js';
import { STATIONS } from './music.js';
import { buildChristmas, isChristmasSeason } from './season.js';
import { Online, PHRASES, FLAT, EMOTES } from './online.js';
import { T, MW, MH, SIZE, R, SW, GR, BL, TR, PZ, FN, MUD, WA, CENTERS, map, DOORS, signs as MAP_SIGNS, HUNGRY_POS, CURBS, SCROLL_POS, SCROLL_VERSES, clamp, lerp, dist, angDiff, pick, blocked, pedOK, tileAt, heightAt, SITES, SEA, PIER, FLAGS, SEA_T, inSea, onPier } from './config.js';
import { buildSea, waveY } from './sea.js';
import { Weather } from './weather.js';
import { buildArk, buildWall, buildYard, buildMarket, brickLoad, makeCoin } from './sites.js';
import { makeDog, makeUmbrella } from './models.js';
import { makePerson, animatePerson, poseLying, makeCar, makeSheep, makePig, makeLabel, makeBubble, setBubble, makeBeam, makeArrow, makeScroll, glowTexture, SHIRTS, QUALITY } from './models.js';
import { GTAOPass } from '../lib/jsm/postprocessing/GTAOPass.js';
import { EffectComposer } from '../lib/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../lib/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../lib/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../lib/jsm/postprocessing/OutputPass.js';
import { FX } from './fx.js';
import { route } from './route.js';
import { buildWorld, updateSky, setLights } from './world.js';
import { KIT, makeKitPerson, animateKitPerson, KIT_NAMES } from './kit.js';
import { QUIZ, memVerse } from './bible.js';
import { voice } from './voice.js';
import { Audio } from './audio.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
document.body.classList.toggle('touch', isTouch);

/* ---------------- settings & save ---------------- */
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
// Android phones and tablets (Samsung, Huawei, etc.) start on light graphics unless they have plenty of memory
const weakDevice = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (isTouch && (navigator.hardwareConcurrency || 8) <= 4) || (isTouch && /Android|HarmonyOS|HUAWEI/i.test(navigator.userAgent) && (navigator.deviceMemory || 4) < 8);
const settings = Object.assign({ quality: weakDevice ? 'low' : isTouch ? 'medium' : 'high', sound: true, radio: true, time: 'cycle', music: 0.5, footMusic: true, station: 'fm', snow: true }, store.get('ks-settings', {}));
const PRESETS = {
  low: { shadows: false, shadowSize: 1024, pr: 1, peds: 34, cars: 14, view: 80, aa: false, bloom: false, grass: 0, city: 0, toy: 12 },
  medium: { shadows: true, shadowSize: 1024, pr: Math.min(1.5, devicePixelRatio || 1), peds: 62, cars: 22, view: 110, aa: true, bloom: false, grass: 4000, city: 14, toy: 18 },
  high: { shadows: true, shadowSize: 2048, pr: Math.min(2, devicePixelRatio || 1), peds: 92, cars: 32, view: 160, aa: true, bloom: true, grass: 10000, ao: true, city: 30, toy: 24 },
};
const Q = PRESETS[settings.quality] || PRESETS.medium;
const save0 = store.get('ks-save', null);
// Saved progress is checked field by field, so a damaged or hand-edited save can never stop the game from loading.
const SAVE_TYPES = { grace: 'n', deeds: 'n', rides: 'n', hour: 'n', tut: 'n', emergencies: 'n', photos: 'n', fishTotal: 'n', harvests: 'n', gTotal: 'n', giftStreak: 'n',
  cur: 's', quiz: 'o', learned: 'o', done: 'a', scrolls: 'a', fruits: 'a', visited: 'a', garden: 'a', best: 'o', fish: 'o', ach: 'o', look: 'o', car: 'o', pet: 'o', daily: 'o', wp: 'o', name: 's' };
function cleanSave(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const r = {};
  for (const k in o) {
    const v = o[k], t = SAVE_TYPES[k];
    if (!t) { r[k] = v; continue; }
    if (t === 'n' ? typeof v === 'number' && isFinite(v) : t === 'a' ? Array.isArray(v) : t === 's' ? typeof v === 'string' : v === null || (typeof v === 'object' && !Array.isArray(v))) r[k] = v;
  }
  if (r.done) r.done = r.done.filter(x => typeof x === 'string');
  if (r.daily && !Array.isArray(r.daily.list)) delete r.daily;
  if (r.garden) r.garden = r.garden.map(x => x && typeof x === 'object' && ['tomato', 'carrot', 'cabbage', 'pumpkin'].includes(x.crop) ? x : null);
  if (r.pet && !(typeof r.pet.col === 'string' && typeof r.pet.name === 'string')) r.pet = null;
  if (r.car && !(typeof r.car.col === 'string' && typeof r.car.type === 'string')) delete r.car;
  if (r.wp && !(isFinite(r.wp.x) && isFinite(r.wp.z))) r.wp = null;
  if (r.pos && !(isFinite(r.pos.x) && isFinite(r.pos.z))) delete r.pos;
  if (r.hour !== undefined) r.hour = ((r.hour % 24) + 24) % 24;
  return r;
}
const S = Object.assign({ grace: 0, deeds: 0, done: [], scrolls: [], rides: 0, hour: 8, tut: 0, fruits: [], emergencies: 0 }, cleanSave(save0));
const XMAS = settings.xmas !== undefined ? settings.xmas : isChristmasSeason();
const has = id => (S.fruits || []).includes(id);
const done = new Set(S.done), scrollsGot = new Set(S.scrolls);
const saveGame = () => {
  S.done = [...done]; S.scrolls = [...scrollsGot]; S.hour = hour;
  try { S.cur = M && !M.replay ? M.def.id : null; if (playing && !P.car && !P.onWater && pedOK(P.x, P.z)) S.pos = { x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10 }; } catch (e) { }
  store.set('ks-save', S);
};

/* ---------------- renderer ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: Q.aa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Q.pr); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = Q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 4200);
QUALITY.physical = settings.quality !== 'low';
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null, envHour = -99;
let composer = null, bloom = null, gtao = null;
if (Q.bloom) {
  const rt = new THREE.WebGLRenderTarget(innerWidth * Q.pr, innerHeight * Q.pr, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt); composer.setPixelRatio(Q.pr); composer.addPass(new RenderPass(scene, camera));
  if (Q.ao) { gtao = new GTAOPass(scene, camera, innerWidth, innerHeight); gtao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12, distanceFallOff: 1 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 }); gtao.blendIntensity = 0.85; composer.addPass(gtao); }
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.3, 0.55, 0.9); composer.addPass(bloom); composer.addPass(new OutputPass());
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer && composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
const Wd = buildWorld(scene, Q);
const weather = new Weather(scene, Wd, { low: 900, medium: 1600, high: 2400 }[settings.quality] || 1600); weather.setMode(settings.weather || 'auto');
const audio = new Audio(); audio.xmas = XMAS; audio.setMuted(!settings.sound); audio.station = settings.station; audio.footMusic = settings.footMusic; audio.musicVol = settings.music; audio.radioOn = settings.station !== 'off';
const vfx = new FX(scene);

/* ---------------- player ---------------- */
const DEFAULT_LOOK = { body: 'm', skin: '#8d5524', hair: '#141010', hairStyle: 'short', outfit: 'tshirt', top: '#3a86ff', bottom: '#1d3557', shoes: '#f2f2f2', beard: false, pattern: 'plain', glasses: false, earrings: false, bag: false, watch: false };
const playerLook = () => Object.assign({}, DEFAULT_LOOK, S.look || {});
const P = { x: 31.8 * T, z: 34.2 * T, y: 0, vy: 0, a: 0, car: null, speed: 0, model: makePlayerModel() };
// The player is either a custom-built person or one of the cartoon townspeople (look.kit = which one)
function makePlayerModel() { const L = playerLook(); return Number.isInteger(L.kit) && KIT.people ? makeKitPerson(L.kit) : makeHuman({ ...L, hd: true }); }
function animatePlayer(m, sp, dt) { if (m.userData.kit) animateKitPerson(m, sp, dt, false); else animatePerson(m, sp, dt); }
function rebuildPlayer() { const vis = P.model.visible; scene.remove(P.model); disposeHuman(P.model); P.model = makePlayerModel(); P.model.visible = vis; scene.add(P.model); if (typeof LOAD !== 'undefined') { P.model.add(LOAD); P.model.userData.carry = LOAD.visible; } if (window.__online) window.__online.lookDirty = true; }
scene.add(P.model);
const halo = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32), new THREE.MeshBasicMaterial({ color: '#ffd46b', transparent: true, opacity: 0.55, depthWrite: false }));
halo.rotation.x = -Math.PI / 2; scene.add(halo);

/* ---------------- cars ---------------- */
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DIRA = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const CARCOLS = ['#d62828', '#f77f00', '#fcbf49', '#3a86ff', '#8338ec', '#2a9d8f', '#e5e5e5', '#222831', '#6a994e', '#9d0208', '#adb5bd', '#264653'];
const cars = [];
function addCar(o) {
  const m = makeCar(o.col, o.type || 'sedan'); scene.add(m);
  m.rotation.order = 'YXZ';
  const c = Object.assign({ v: 0, vx: 0, vz: 0, steer: 0, m, len: m.userData.len, state: 'drive', decided: false, wait: 0, ghost: 0, spin: 0, pitch: 0, roll: 0, prevFwd: 0, fxT: 0 }, o);
  cars.push(c); return c;
}
const myCar = addCar({ x: 33.6 * T, z: 33.6 * T, a: 0, col: (S.car && S.car.col) || '#1f6feb', type: (S.car && S.car.type) || 'sedan', own: true, name: 'your car' });
const coachCar = addCar({ x: 57.6 * T, z: 21.6 * T, a: Math.PI, col: '#e63946', type: 'hatch', own: false, name: "Coach Paul's car" });
for (const sp of Wd.parkSpots.sort(() => Math.random() - 0.5).slice(0, 9)) addCar({ ...sp, col: ['#d62828', '#3a86ff', '#e5e5e5', '#222831', '#6a994e', '#f77f00', '#adb5bd'][Math.floor(Math.random() * 7)], type: ['sedan', 'hatch', 'van', 'pickup', 'suv', 'sports'][Math.floor(Math.random() * 6)], parked: true });
const ambCar = addCar({ x: 27.6 * T, z: 57.5 * T, a: Math.PI / 2, col: '#f4f4f4', type: 'ambulance', parked: true, name: 'the ambulance' });
const laneOf = (d, C) => (d === 0 ? C + 2 : d === 2 ? C - 2 : d === 1 ? C - 2 : C + 2);
function spawnAI() {
  for (let k = 0; k < 50; k++) {
    const d = Math.floor(Math.random() * 4), ci = Math.floor(Math.random() * CENTERS.length), band = CENTERS[ci];
    const si = Math.floor(Math.random() * (CENTERS.length - 1)), along = CENTERS[si] + 9 + Math.random() * (CENTERS[si + 1] - CENTERS[si] - 18);
    const x = d % 2 === 0 ? along : laneOf(d, band), z = d % 2 === 0 ? laneOf(d, band) : along;
    if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 9)) continue;
    const type = Math.random() < 0.12 ? 'taxi' : pick(['sedan', 'sedan', 'hatch', 'van', 'pickup', 'suv', 'suv', 'sports']);
    addCar({ x, z, a: DIRA[d], d, band, ai: true, col: type === 'taxi' ? '#f6c90e' : pick(CARCOLS), type, v: 8 });
    return;
  }
}
for (let i = 0; i < Q.cars; i++) spawnAI();

/* ---------------- pedestrians & animals ---------------- */
const peds = [];
function spawnPed(kind, x0, z0, x1, z1) {
  for (let k = 0; k < 300; k++) {
    const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0);
    if (!pedOK(x, z, kind)) continue;
    const kid = Math.random() < 0.12, model = kind === 'sheep' ? makeSheep() : kind === 'pig' ? makePig() : KIT.people && !kid ? makeKitPerson() : makePerson({ kid });
    scene.add(model);
    const p = { x, z, a: Math.floor(Math.random() * 4) * Math.PI / 2, kind, model, t: 0, mv: true, sp: 0, needy: null, bubble: null, down: 0, role: 'walk' };
    if (kind === 'ped' && Math.random() < 0.45) { p.umb = makeUmbrella(pick(['#1d3557', '#c1121f', '#2a9d8f', '#f3a712', '#222', '#6a4c93'])); model.add(p.umb); }
    peds.push(p); return p;
  }
}
for (let i = 0; i < Q.peds; i++) spawnPed('ped', 0, 0, SIZE, SIZE);
for (let i = 0; i < 7; i++) spawnPed('sheep', 64 * T, 4 * T, 70 * T, 10 * T);
for (let i = 0; i < 6; i++) spawnPed('pig', 64 * T, 40 * T, 70 * T, 46 * T);
/* ---- ambient city life: bench sitters, bus queues, joggers, chatting friends, dog walkers, shoppers, beach goers ---- */
const LIFE = Q.peds / 62;
function placePed(x, z, a, role, look) { const model = KIT.people && role !== 'sit' && !look ? makeKitPerson() : makePerson(look || {}); scene.add(model); const p = { x, z, a, kind: 'ped', model, t: 2 + Math.random() * 4, mv: false, sp: 0, needy: null, bubble: null, down: 0, role, hx: x, hz: z }; peds.push(p); return p; }
for (const [bx, bz, r] of Wd.benches) if (Math.random() < 0.65) { const k = Math.random() < 0.3 ? 2 : 1; for (let i = 0; i < k; i++) { const off = k === 2 ? (i ? 0.45 : -0.45) : 0, x = bx + (r ? 0 : off), z = bz + (r ? off : 0); const p = placePed(x - (r ? 0.12 : 0), z - (r ? 0 : 0.12), r ? 0 : Math.PI / 2, 'sit'); p.a = r ? (Math.random() < 0.5 ? 0 : Math.PI) : (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2); p.model.userData.sit = true; } }
for (const st of Wd.busStops) { const n = Math.random() * 3 * LIFE | 0; for (let i = 0; i < n; i++) for (const dz of [-1.4, -2, -2.6, 0.6, 1.2]) { const x = st.x + (i - 1) * 0.9, z = st.z + dz; if (pedOK(x, z, 'ped')) { placePed(x, z, Math.PI / 2 + (Math.random() - 0.5), 'wait'); break; } } }
for (let i = 0; i < 8 * LIFE; i++) for (let k = 0; k < 60; k++) { const x = Math.random() * SIZE, z = Math.random() * SIZE; if (!pedOK(x, z, 'ped') || !pedOK(x + 1, z, 'ped')) continue; const a = placePed(x, z, 0, 'chat'), b = placePed(x + 1, z, Math.PI, 'chat'); a.pal = b; b.pal = a; break; }
for (let i = 0; i < 6 * LIFE; i++) { const p = spawnPed('ped', 0, 0, SIZE, SIZE); if (p) { p.role = 'jog'; if (!p.model.userData.kit) { scene.remove(p.model); p.model = makePerson({ outfit: 'jersey', look: { outfit: 'jersey', shoes: '#f2f2f2', pattern: 'plain' } }); scene.add(p.model); } } }
for (let i = 0; i < 6 * LIFE; i++) { const p = spawnPed('ped', 0, 0, SIZE, SIZE); if (!p) continue; p.role = 'walk'; const dm = makeDog(pick(['#8b5a2b', '#e8d4a8', '#2b2b2b', '#c68642', '#f4f1ea'])); scene.add(dm); peds.push({ x: p.x + 1, z: p.z, a: 0, kind: 'dog', model: dm, t: 0, mv: false, sp: 0, needy: null, bubble: null, down: 0, role: 'dog', owner: p }); }
if (SITES.market) for (const st of SITES.market.stalls) for (let i = 0; i < Math.max(1, 2 * LIFE | 0); i++) { for (let k = 0; k < 12; k++) { const a = Math.random() * 6.28, x = st.x + Math.cos(a) * 3.2, z = st.z + Math.sin(a) * 3.2; if (pedOK(x, z, 'ped')) { placePed(x, z, Math.atan2(st.z - z, st.x - x), 'browse'); break; } } }
for (let i = 0; i < 7 * LIFE; i++) for (let k = 0; k < 80; k++) { const x = SEA.cx + (Math.random() - 0.5) * SEA.rx * 1.6, z = SIZE + 2 + Math.random() * 14; if (tileAt(x, z) !== 10 || !pedOK(x, z, 'ped')) continue; const p = placePed(x, z, Math.random() * 6, Math.random() < 0.5 ? 'walk' : 'sit', { outfit: pick(['tshirt', 'jersey', 'dress']), look: { pattern: pick(['floral', 'plain', 'ankara', 'stripes']) } }); if (p.role === 'sit') { p.model.userData.sit = true; p.beach = true; p.a = Math.PI / 2; } else p.mv = true; break; }

/* ---------------- mission NPCs ---------------- */
const NPC = {}, npcs = [];
function mkNPC(id, name, x, z, o = {}) {
  const kind = o.kind || 'person';
  const model = kind === 'sheep' ? makeSheep() : kind === 'goat' ? makeSheep('#9a6a3e', '#3b2416') : kind === 'pig' ? makePig() : makePerson(o.look || {});
  scene.add(model);
  const n = Object.assign({ id, name, x, z, a: Math.PI / 2, kind, model, hidden: false, follow: false, riding: false, carried: false, speed: 3.2, stuck: 0, hx: x, hz: z, pose: 'stand', mv: 0 }, o);
  const animal = kind !== 'person'; n.animal = animal;
  if (name && o.tag !== false) { n.label = makeLabel(name, 0.4); n.label.position.y = animal ? 1.6 : 2.3; model.add(n.label); }
  n.bubble = makeBubble('⭐', '#ffd46b'); n.bubble.position.y = animal ? 2.3 : 3.0; n.bubble.visible = false; model.add(n.bubble);
  if (n.pose === 'lying') poseLying(model, true);
  if (o.sit) model.userData.sit = true;
  NPC[id] = n; npcs.push(n); return n;
}
const off = (p, dx, dz) => ({ x: p.x + dx, z: p.z + dz });
mkNPC('wounded', 'Wounded traveller', 2.5 * T, 43 * T, { pose: 'lying', speed: 2.3, a: 0, look: { shirt: '#b33', pants: '#5c4b3a', skin: '#c68642', robe: '#a83232' } });
mkNPC('boy', 'Young boy', 43 * T, 31 * T, { look: { shirt: '#e07a2f', pants: '#3d405b', skin: '#8d5524', kid: true, style: 'm', hairStyle: 'short' } });
mkNPC('shepherd', 'Shepherd Eli', 67 * T, 11.5 * T, { look: { shirt: '#8a6b3d', robe: '#8a6b3d', skin: '#e0ac69', headcloth: '#e9e1cf', beard: '#5a4632', staff: true } });
mkNPC('sheep', 'Lost sheep', 19 * T, 43 * T, { kind: 'sheep', hidden: true });
mkNPC('widow', 'Naomi', DOORS.widowh.x, DOORS.widowh.z, { speed: 1.7, look: { shirt: '#7a5c9e', robe: '#5e4580', skin: '#c68642', hair: '#d9d9d9' } });
mkNPC('father', 'The Father', DOORS.father.x, DOORS.father.z, { look: { shirt: '#6b4f2a', robe: '#6b4f2a', skin: '#e0ac69', hair: '#d9d9d9', beard: '#cfcfcf' } });
mkNPC('son', 'The younger son', 67 * T, 44.5 * T, { hidden: true, speed: 4, look: { shirt: '#6c6c6c', pants: '#3a2a1a', skin: '#e0ac69' } });
mkNPC('martha', 'Lydia the baker', DOORS.bakery.x, DOORS.bakery.z, { look: { shirt: '#f5f5f5', pants: '#6b705c', skin: '#ffdbac', hair: '#6b4423' } });
mkNPC('coach', 'Coach Paul', DOORS.school.x, DOORS.school.z, { look: { shirt: '#e63946', pants: '#1d3557', skin: '#5c3a1e' } });
// --- new mission characters
mkNPC('zacchaeus', 'Zacchaeus', 16.5 * T + 1.5, 40.5 * T + 0.4, { y: 1.75, sit: true, a: 0, speed: 3.4, look: { kid: false, shirt: '#7b2cbf', robe: '#7b2cbf', skin: '#e0ac69', beard: '#2b1a10', hair: '#2b1a10' } });
NPC.zacchaeus.model.scale.multiplyScalar(0.82);
{ const br = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 2.0, 7), new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 0.9 })); br.rotation.z = Math.PI / 2.6; br.position.set(16.5 * T + 0.9, 2.15, 40.5 * T + 0.4); br.castShadow = true; scene.add(br); }
const VICTIMS = [[19.5, 35.5, 'Widow Anna'], [11.5, 30.5, 'Farmer Simon'], [19.5, 14.5, 'Fisherman Andrew'], [7.5, 47.5, 'Old Miriam']].map((p, i) => mkNPC('v' + i, p[2], p[0] * T, p[1] * T, { hidden: true, a: Math.random() * 6 }));
mkNPC('ruth', 'Ruth', 55 * T, 9.2 * T, { a: Math.PI / 2, look: { style: 'f', shirt: '#b5651d', robe: '#9c6644', headcloth: '#e9d8a6', skin: '#c68642' } });
mkNPC('luke', 'Doctor Luke', DOORS.hospital.x + 2.4, DOORS.hospital.z, { look: { shirt: '#f5f5f5', pants: '#2a9d8f', skin: '#e0ac69', hair: '#6b4423' } });
const AMBP = [0, 1, 2].map(i => mkNPC('ap' + i, ['Collapsed jogger', 'Dizzy grandpa', 'Injured cyclist'][i], 0, 0, { hidden: true, pose: 'lying', speed: 2 }));
mkNPC('captain', 'Captain Tarshish', 55 * T, 52.4 * T, { look: { shirt: '#1d3557', pants: '#f5f5f5', skin: '#a86b3c', beard: '#d9d9d9', hairStyle: 'cap' } });
mkNPC('jonah', 'Jonah', 58 * T, 52.4 * T, { hidden: true, speed: 6.4, look: { style: 'm', shirt: '#6c757d', robe: '#8d99ae', skin: '#c68642', beard: '#3b2416' } });
mkNPC('marthaB', 'Martha of Bethany', 19.5 * T, 59.5 * T, { a: -Math.PI / 2, look: { style: 'f', shirt: '#9d0208', dress: '#9d0208', skin: '#8d5524', hairStyle: 'wrap' } });
mkNPC('mary', 'Mary of Bethany', 21 * T, 59.5 * T, { sit: true, a: -Math.PI / 2, look: { style: 'f', shirt: '#4361ee', dress: '#4361ee', skin: '#8d5524', hairStyle: 'long' } });
const VENDORS = [[43.5, 50.5, 'Fish seller', '🐟'], [38.5, 43.5, 'Olive oil seller', '🫒'], [43.5, 11.5, 'Grape seller', '🍇']].map((p, i) => { const n = mkNPC('vd' + i, p[2], p[0] * T, p[1] * T, { a: Math.PI / 2 }); n.vendE = p[3]; return n; });
for (const v of VENDORS) { const st = new THREE.Group(); st.position.set(v.x + 1.2, 0.18, v.z); const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 2.2), new THREE.MeshStandardMaterial({ color: '#8b5a2b' })); top.position.y = 0.9; st.add(top); const aw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 2.5), new THREE.MeshStandardMaterial({ color: '#e63946' })); aw.position.y = 2.2; st.add(aw); for (const [x, z] of [[-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.06), new THREE.MeshStandardMaterial({ color: '#5a3a1a' })); l.position.set(x, 1.1, z); st.add(l); } const lab = makeLabel(v.vendE + ' ' + v.name.split(' ')[0], 0.45); lab.position.set(0, 2.6, 0); st.add(lab); scene.add(st); }
const SHEAVES = []; { let k = 0; while (SHEAVES.length < 8 && k++ < 400) { const x = (51.5 + Math.random() * 7) * T, z = (3.5 + Math.random() * 7) * T; if (SHEAVES.some(q => Math.hypot(q.x - x, q.z - z) < 5)) continue; const m = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 1.0, 10), new THREE.MeshStandardMaterial({ color: '#e9c46a', emissive: '#a07a20', emissiveIntensity: 0.3 })); b.position.y = 0.6; m.add(b); const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), new THREE.MeshStandardMaterial({ color: '#8b5a2b' })); tie.position.y = 0.6; m.add(tie); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffd46b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(2.4, 2.4, 1); gl.position.y = 0.7; m.add(gl); m.position.set(x, 0.18, z); m.visible = false; scene.add(m); SHEAVES.push({ x, z, m, got: false }); } }
const HUNGRY = HUNGRY_POS.map((p, i) => mkNPC('h' + i, '', p[0] * T, p[1] * T, { hidden: true, tag: false, a: Math.random() * 6 }));
const PATIENTS = [[30, 57.6], [32.4, 58.6], [34.2, 57.6]].map((p, i) => mkNPC('pt' + i, '', p[0] * T, p[1] * T, { hidden: true, tag: false, a: -Math.PI / 2, look: { shirt: '#9ad1f0', pants: '#9ad1f0' } }));

/* ---------------- mission sites (Noah, Nehemiah, the lost coin) ---------------- */
buildArk(scene, SITES.ark); const WALL = buildWall(scene, SITES.wall); buildYard(scene, SITES.yard); buildMarket(scene, SITES.market);
mkNPC('noah', 'Noah', DOORS.ark.x + 4.5, DOORS.ark.z + 0.4, { a: Math.PI, look: { look: { body: 'm', outfit: 'robe', robeCol: '#7f5539', hairStyle: 'headcloth', clothCol: '#e9e1cf', skin: '#a86b3c', beard: true, beardCol: '#e6e6e6', hair: '#e6e6e6' } } });
const ANIMALS = ['sheep', 'sheep', 'pig', 'pig', 'goat', 'goat'].map((k, i) => mkNPC('an' + i, ['Ewe', 'Ram', 'Sow', 'Boar', 'Nanny goat', 'Billy goat'][i], 0, 0, { kind: k, hidden: true, speed: 3.4 }));
const ANIMAL_SPOTS = [[46.5, 69.5], [39.5, 69.5], [51.5, 52.5], [58.5, 57.5], [27.5, 53.5], [34.5, 54.5], [63.5, 65.5], [70.5, 66.5], [52.5, 58.5]];
function spotNear(tx, tz) { for (let r = 0; r < 4; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const x = (tx + dx * 0.5) * T, z = (tz + dz * 0.5) * T; if (pedOK(x, z, 'sheep')) return { x, z }; } return { x: tx * T, z: tz * T }; }
mkNPC('nehemiah', 'Nehemiah', (SITES.wall.ox + 3.5) * T, (SITES.wall.oy + 6.4) * T, { a: -Math.PI / 2, look: { look: { body: 'm', outfit: 'robe', robeCol: '#1d4e89', hairStyle: 'headcloth', clothCol: '#f1e3c2', skin: '#c68642', beard: true, beardCol: '#2b1a10' } } });
mkNPC('hannah', 'Hannah', 46.5 * T, 23.6 * T, { a: -Math.PI / 2, look: { style: 'f', look: { body: 'f', outfit: 'dress', dressCol: '#2a9d8f', hairStyle: 'wrap', top: '#2a9d8f', skin: '#8d5524' } } });
const COIN = { m: makeCoin(), x: 0, z: 0, ping: 0 }; COIN.m.visible = false; scene.add(COIN.m);
const LOAD = brickLoad(); LOAD.position.set(0.5, 1.12, 0); LOAD.visible = false; P.model.add(LOAD);
/* ---------------- Sea of Galilee ---------------- */
const SEAW = buildSea(scene);
const PIER_END = { x: PIER.x1 + 3.2, z: PIER.z1 - 5 }, PIER_FOOT = { x: (PIER.x0 + PIER.x1) / 2, z: PIER.z0 + 6 };
const harbourBoat = addCar({ x: PIER.x1 + 2.9, z: PIER.z0 + 20, a: Math.PI / 2, col: '#2a6f97', type: 'boat', own: true, boat: true, parked: true, name: 'your boat' });
const THOMAS_HOME = { x: SEA.cx - 70, z: SEA.cz + 30, a: 0.4 };
const thomasBoat = addCar({ ...THOMAS_HOME, col: '#9c6644', type: 'boat', own: false, boat: true, parked: true, name: "Thomas's boat" });
const flipped = addCar({ x: SEA.cx + 70, z: SEA.cz + 40, a: 1.2, col: '#bc4749', type: 'boat', own: false, boat: true, parked: true, name: 'an overturned boat', hidden: true }); flipped.flip = true;
harbourBoat.m.add(SEAW.fish); SEAW.fish.position.set(-0.6, -0.1, 0);
const FISHER = (robe, skin, extra = {}) => ({ look: Object.assign({ body: 'm', outfit: 'robe', robeCol: robe, hairStyle: 'headcloth', clothCol: '#efe6d2', skin, beard: true, beardCol: '#2b1a10' }, extra) });
mkNPC('peter', 'Peter', PIER.x0 - 2.4, PIER.z0 + 4, { a: 0, look: FISHER('#6b4f3a', '#a86b3c') });
mkNPC('zebedee', 'Zebedee', SEA.cx + 22, PIER.z0 + 5, { a: Math.PI / 2, look: FISHER('#3d5a80', '#c68642', { beardCol: '#dcdcdc', hair: '#dcdcdc' }) });
mkNPC('james', 'James', (PIER.x0 + PIER.x1) / 2, PIER.z0 + 9, { a: Math.PI / 2, look: FISHER('#588157', '#8d5524') });
mkNPC('thomas', 'Thomas', THOMAS_HOME.x, THOMAS_HOME.z, { a: 0, look: FISHER('#9d4edd', '#6f4a2a'), y: 0.45 }); NPC.thomas.model.userData.sit = true;
const SWIM = [[SEA.cx + 60, SEA.cz + 30], [SEA.cx + 82, SEA.cz + 52], [SEA.cx + 92, SEA.cz + 24]];
const SWIMMERS = SWIM.map((p, i) => mkNPC('sw' + i, ['Jude', 'Simon', 'Nathan'][i], p[0], p[1], { hidden: true, look: { body: 'm', outfit: ['tee', 'tee', 'hoodie'][i], top: ['#e63946', '#f4a261', '#2a9d8f'][i], skin: ['#8d5524', '#c68642', '#5c3a21'][i] } }));
const SHOAL = { x: SEA.cx + 118, z: SEA.cz + 6 };
SEAW.shoal.position.set(SHOAL.x, 0, SHOAL.z);
// courage lights for walking on water
const ORB_TEX = glowTexture();
const ORBS = []; for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ORB_TEX, color: '#ffe9a8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(1.6); sp.visible = false; scene.add(sp); ORBS.push({ s: sp, x: 0, z: 0, got: true }); }
function placeOrbs() { const a = PIER_END, b = THOMAS_HOME; ORBS.forEach((o, i) => { const f = (i + 1) / (ORBS.length + 1); o.x = a.x + (b.x - a.x) * f + Math.sin(i * 2.1) * 7; o.z = a.z + (b.z - a.z) * f + Math.cos(i * 1.7) * 5; o.got = false; o.s.visible = true; o.s.position.set(o.x, 1.2, o.z); }); }
function clearOrbs() { ORBS.forEach(o => { o.got = true; o.s.visible = false; }); }
P.faith = 100; let waterMission = false, sinkT = 0;
const canWaterWalk = () => !P.car && (S.waterWalk || waterMission) && P.faith > 0;
function sink() {
  vfx.sparkle(P.x, 0.3, P.z, '#ffffff', 20); for (let i = 0; i < 6; i++) SEAW.foam(P.x + (Math.random() - 0.5), P.z + (Math.random() - 0.5), 0.3, 3, 1.5);
  audio.noise(0.8, 600, 0.25, 'lowpass'); P.y = 0; P.vy = 0; P.x = PIER_FOOT.x; P.z = PIER_FOOT.z; P.faith = 100; cam.lastDrag = -99;
  if (M && M.def.id === 'water') { failMission(); toast('You doubted and began to sink, but a hand pulled you out. “Why did you doubt?” (Matthew 14:31)', 6000); }
  else toast('You began to sink, and found yourself safe on the pier. Keep your eyes up! 🌊', 4500);
}
// Joseph's grain run + blind Bartimaeus
const findWalk = (x, z) => { for (let r = 0; r < 6; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (pedOK(px, pz, 'ped')) return { x: px, z: pz }; } return { x, z }; };
{ const j = findWalk(DOORS.bakery.x + 3, DOORS.bakery.z + 1.5); mkNPC('joseph', 'Joseph', j.x, j.z, { a: Math.PI / 2, look: { look: { body: 'm', outfit: 'robe', robeCol: '#b5179e', hairStyle: 'short', skin: '#c68642', beard: true, beardCol: '#2b1a10', pattern: 'kente' } } }); }
{ const b = findWalk(10.5 * T, 26.5 * T); mkNPC('bart', 'Bartimaeus', b.x, b.z, { a: Math.PI / 2, look: { look: { body: 'm', outfit: 'robe', robeCol: '#8d7b68', hairStyle: 'headcloth', clothCol: '#d8cdb8', skin: '#8d5524', beard: true, beardCol: '#cfcfcf', staff: true, glasses: true } } }); NPC.bart.model.userData.sit = true; }
const GRAIN = { stops: [], k: 0 };
/* ---- Gather the Disciples: five friends scattered and in trouble ---- */
{ const j = findWalk(DOORS.church.x + 3, DOORS.church.z + 2.5); mkNPC('john', 'John', j.x, j.z, { a: -Math.PI / 2, look: { look: { body: 'm', outfit: 'robe', robeCol: '#e63946', hairStyle: 'long', hair: '#4a2c18', skin: '#d9a066', beard: false } } }); }
const DLOOK = (robe, skin, hs, extra = {}) => ({ look: Object.assign({ body: 'm', outfit: 'robe', robeCol: robe, hairStyle: hs, skin, beard: true, beardCol: '#2b1a10', clothCol: '#efe6d2' }, extra) });
const pond = ponds[0] || { x: 200, z: 200, w: 16, d: 16 };
const parkFree = Wd.parkSpots.find(sp => cars.every(c => dist(c, sp) > 5)) || Wd.parkSpots[0];
const stalled = addCar({ ...parkFree, col: '#e9c46a', type: 'hatch', parked: true, name: 'a broken-down car', hidden: true });
const LH = SHORE_OBST[0], ISLE = { x: SEA.cx - 120, z: SEA.cz - 8 };
{ const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), new THREE.MeshStandardMaterial({ color: '#7d7468', roughness: 1, flatShading: true })); rock.scale.set(1.3, 0.35, 1.1); rock.position.set(ISLE.x, 0.2, ISLE.z); rock.castShadow = rock.receiveShadow = true; scene.add(rock); const palm = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.4, 7), new THREE.MeshStandardMaterial({ color: '#4f772d', roughness: 0.9, flatShading: true })); palm.position.set(ISLE.x - 1.5, 2.2, ISLE.z - 1); scene.add(palm); }
const DISC = [
  { id: 'andrew', name: 'Andrew', at: { x: pond.x + 4.2, z: pond.z + pond.d / 2 }, look: DLOOK('#457b9d', '#c68642', 'short'), where: 'Jordan River Park', label: 'Pull him out 🛟', foot: true, r: 6.5,
    setup(n) { n.swim = true; }, done: 'Andrew: “I slipped on the wet stones and couldn’t get out. Thank you!”' },
  { id: 'philip', name: 'Philip', at: { x: SITES.yard.x - 2, z: SITES.yard.z + 2 }, look: DLOOK('#2a9d8f', '#8d5524', 'headcloth'), where: 'the Brickyard', label: 'Lift the bricks 🧱', foot: true, r: 3,
    setup(n) { n.pose = 'lying'; poseLying(n.model, true); n.model.add(DISC_LOAD); DISC_LOAD.position.set(-0.6, 0.35, 0); DISC_LOAD.visible = true; }, after(n) { poseLying(n.model, false); n.pose = 'stand'; DISC_LOAD.visible = false; }, done: 'Philip: “A stack of bricks fell on my leg! Nothing broken, praise God.”' },
  { id: 'matthew', name: 'Matthew', at: { x: LH.x, z: LH.z - 4.2 }, look: DLOOK('#6a4c93', '#eab68a', 'fade', { beard: false, glasses: true }), where: 'the lighthouse', label: 'Force the jammed door 🚪', foot: true, r: 3,
    setup(n) { n.hidden = true; }, after(n) { n.hidden = false; }, done: 'Matthew: “The wind slammed the door and it jammed. I was stuck in there all night!”' },
  { id: 'nathan', name: 'Nathanael', at: { x: ISLE.x + 0.5, z: ISLE.z }, look: DLOOK('#bc6c25', '#5a3518', 'locs'), where: 'a rock in the lake', label: 'Bring him aboard ⛵', boat: true, r: 8,
    setup(n) { n.y = 0.85; n.model.userData.wave = true; }, after(n) { n.y = 0; n.model.userData.wave = false; }, done: 'Nathanael: “My boat drifted off in the storm and left me on this rock!”' },
  { id: 'thad', name: 'Thaddeus', at: { x: parkFree.x + 2.2, z: parkFree.z + 1.6 }, look: DLOOK('#606c38', '#a86b3c', 'cap', { outfit: 'hoodie', top: '#606c38' }), where: 'a smoking car', label: 'Open the stuck car door 🚗', foot: true, r: 3.5,
    setup(n) { n.hidden = true; stalled.hidden = false; }, after(n) { n.hidden = false; }, done: 'Thaddeus: “The engine died and the doors locked. I couldn’t breathe with all that smoke. Thank you!”' },
];
const DISC_LOAD = brickLoad(); DISC_LOAD.visible = false; DISC_LOAD.scale.setScalar(1.6);
for (const d of DISC) { const n = mkNPC(d.id, d.name, d.at.x, d.at.z, { hidden: true, ...d.look }); d.n = n; d.zone = { x: d.at.x + (Math.random() - 0.5) * 30, z: d.at.z + (Math.random() - 0.5) * 30 }; }
const discNear = d => dist(P, d.at) < 24;
function resetDisc() { for (const d of DISC) { const n = d.n; n.hidden = true; n.swim = false; n.y = 0; n.follow = n.riding = false; poseLying(n.model, false); n.pose = 'stand'; n.model.userData.wave = false; d.saved = false; } DISC_LOAD.visible = false; stalled.hidden = true; }

const warmth = d => d < 3 ? 'Burning hot! 🔥🔥' : d < 7 ? 'Hot! 🔥' : d < 12 ? 'Warmer… ♨️' : d < 18 ? 'Warm' : d < 26 ? 'Cool' : 'Cold ❄️';

/* ---------------- scrolls ---------------- */
const scrolls = SCROLL_POS.map((p, i) => { const m = makeScroll(); m.position.set(p.x, 0.35, p.z); m.rotation.set(0, Math.random() * 6, 0.25); m.visible = !scrollsGot.has(i); scene.add(m); return { ...p, i, m, sp: 0 }; });

/* ---------------- markers ---------------- */
const giverBeams = {};
const objBeam = makeBeam('#5ec8ff', 2, 40); objBeam.visible = false; scene.add(objBeam);
const nextBeam = makeBeam('#5ec8ff', 1.4, 18); nextBeam.visible = false; nextBeam.children[0].material = nextBeam.children[0].material.clone(); nextBeam.children[0].material.opacity = 0.35; scene.add(nextBeam);
const rideBeam = makeBeam('#5cff8f', 1.6, 30); rideBeam.visible = false; scene.add(rideBeam);
const arrow = makeArrow(); arrow.visible = false; scene.add(arrow);
const headSpot = new THREE.SpotLight('#fff3d0', 0, 55, 0.6, 0.5, 1.2); headSpot.position.set(1.5, 1, 0); headSpot.target.position.set(14, -1, 0); myCar.m.add(headSpot); myCar.m.add(headSpot.target);

/* ---------------- floating texts ---------------- */
const floats = [];
function floatAt(p, text) { const s = makeLabel(text, 0.55, { bg: 'rgba(20,30,15,.85)', fg: '#ffd46b', border: '#ffd46b' }); s.position.set(p.x, 2.8, p.z); scene.add(s); floats.push({ s, t: 1.8 }); }

/* ---------------- HUD helpers ---------------- */
let toastTimer = 0;
function toast(msg, ms = 3400) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), ms); }
let bannerTimer = 0;
function banner(big, small, cls = '') { const el = $('banner'); el.className = 'on ' + cls; el.innerHTML = `<b>${big}</b><span>${small || ''}</span>`; clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el.className = '', 2600); }
let verseTimer = 0;
function verseCard(text, ref, ms = 6500) { const el = $('versecard'); el.innerHTML = `“${text}”<cite>${ref} (WEB)</cite>`; el.classList.add('on'); clearTimeout(verseTimer); verseTimer = setTimeout(() => el.classList.remove('on'), ms); }
let sayTimer = 0;
function say(name, text, ms = 3800) { if (name) speakAs(name, text); const el = $('subtitle'); el.innerHTML = (name ? `<b>${name}:</b> ` : '') + text; el.classList.add('on'); clearTimeout(sayTimer); sayTimer = setTimeout(() => el.classList.remove('on'), ms); }
let hintTxt = null;
function hint(t) { if (t === hintTxt) return; hintTxt = t; const el = $('hint'); if (!t) { el.classList.remove('on'); return; } el.textContent = t; el.classList.add('on'); }
/* ---------------- cutscenes ---------------- */
let cine = null;
function cutscene(title, lines, npc, choices) {
  paused = true; cine = { title, lines, i: 0, ch: 0, npc, choices, shown: -1 };
  const t = P.car || P; npc.a = Math.atan2(t.z - npc.z, t.x - npc.x); if (!P.car) P.a = Math.atan2(npc.z - P.z, npc.x - P.x);
  document.body.classList.add('cine'); $('dialog').classList.remove('hide'); renderCine();
}
function cineTalk() { for (const n of npcs) n.model.userData.talk = false; P.model.userData.talk = false; if (!cine) return; const sp = cine.lines[cine.i][0]; if (sp === 'You') P.model.userData.talk = true; else if (sp) { const n = npcs.find(q => q.name === sp && !q.hidden); if (n) n.model.userData.talk = true; } }
// read a line aloud in the speaker's own voice
function speakAs(name, text) {
  if (settings.voices === false) return;
  let body = 'm', kid = false;
  if (name === 'You') { const L = playerLook(); body = Number.isInteger(L.kit) ? (['Kate', 'Lily', 'Grandma Rose'].includes(KIT_NAMES[L.kit]) ? 'f' : 'm') : L.body || 'm'; }
  else if (name) { const n = npcs.find(q => q.name === name); const lk = n && n.model.userData.look; if (lk) { body = lk.body || 'm'; kid = !!lk.kid; } }
  voice.setVolume((settings.master ?? 1) * (settings.sound === false ? 0 : 1)); voice.say(text, name || 'narrator', body, kid);
}
function cineLast() { return cine.i === cine.lines.length - 1 && cine.ch >= cine.lines[cine.i][1].length; }
function renderCine() {
  const [name, text] = cine.lines[cine.i], n = Math.min(text.length, Math.floor(cine.ch));
  const key = cine.i * 1000 + n; if (key === cine.shown) return; cine.shown = key; cineTalk();
  if (cine.spoken !== cine.i) { cine.spoken = cine.i; speakAs(name, text); }
  const last = cineLast(), d = $('dialog');
  d.innerHTML = `<div class="dk">${cine.title}</div>${name ? `<b class="${name === 'You' ? 'you' : ''}">${name === 'You' ? (S.name || 'You') : name}</b>` : ''}<p>${text.slice(0, n)}${last ? '' : '<span class="cur">▼</span>'}</p>` + (last ? '<div class="btns">' + cine.choices.map((c, i) => `<button class="btn${c.ghost ? ' ghost' : ''}" data-c="${i}">${c.label}</button>`).join('') + '</div>' : '');
  if (last) d.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); endCine(+b.dataset.c); }));
}
function advanceCine() { if (!cine) return; const len = cine.lines[cine.i][1].length; if (cine.ch < len) cine.ch = len; else if (cine.i < cine.lines.length - 1) { cine.i++; cine.ch = 0; audio.tone(660, 0.05, 'sine', 0.05); } renderCine(); }
function endCine(k) { const c = cine.choices[k]; cine = null; voice.stop(); cineTalk(); document.body.classList.remove('cine'); $('dialog').classList.add('hide'); paused = false; c && c.fn && c.fn(); }
$('dialog').addEventListener('click', advanceCine);
/* ---------------- big map ---------------- */
let bigOpen = false;
function openBig() { if (!playing || paused) return; bigOpen = true; paused = true; $('bigmap').classList.remove('hide'); }
function closeBig() { bigOpen = false; paused = false; $('bigmap').classList.add('hide'); }
$('bigmap').addEventListener('click', e => {
  if (e.target.tagName !== 'CANVAS') { closeBig(); return; }
  const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * SIZE, z = (e.clientY - r.top) / r.height * MAPH;
  if (S.wp && Math.hypot(S.wp.x - x, S.wp.z - z) < 10) { S.wp = null; toast('📍 Waypoint cleared', 1800); }
  else { S.wp = { x, z, label: '' }; routeCache = null; toast('📍 Waypoint set: follow the purple route', 2200); }
  audio.tone(880, 0.05, 'sine', 0.05); saveGame();
});
$('radar').addEventListener('click', openBig);
const addGrace = (n, at) => { S.grace = Math.max(0, S.grace + n); if (at) floatAt(at, (n > 0 ? '+' : '') + n + ' Grace'); saveGame(); };

/* ---------------- modal ---------------- */
let paused = true, playing = false;
function modal(html, btns, opts = {}) {
  paused = true; const card = $('card');
  card.className = 'card ' + (opts.cls || '');
  card.innerHTML = html + '<div class="btns">' + btns.map((b, i) => `<button class="btn${b.ghost ? ' ghost' : ''}" data-i="${i}">${b.label}</button>`).join('') + '</div>';
  $('modal').className = opts.cls === 'title' ? 'clear' : '';
  card.querySelectorAll('.btn').forEach(el => el.addEventListener('click', () => { const b = btns[+el.dataset.i]; if (!b.keep) { $('modal').classList.add('hide'); paused = false; } audio.init(); b.fn && b.fn(); }));
  const f = card.querySelector('.btn'); f && f.focus({ preventScroll: true });
}
const closeModal = () => { $('modal').classList.add('hide'); paused = false; };

/* ---------------- missions ---------------- */
function release(id, pos) { const n = NPC[id]; n.follow = n.carried = n.riding = false; n.x = pos.x; n.z = pos.z; n.hidden = false; n.pose = 'stand'; poseLying(n.model, false); }
const RACE = [[220, 100], [244, 124], [244, 172], [220, 196], [172, 196], [124, 196], [100, 172], [100, 124], [100, 76], [124, 52], [172, 52], [196, 76]].map(([x, z]) => ({ x, z }));
const MISSIONS = [
  { id: 'samaritan', talk: [['', 'A man lies bleeding by the Jericho Road. Cars speed past him.'], ['Wounded traveller', 'Please… robbers… they took everything… help me…'], ['You', 'Hold on, friend. I won’t walk past you.']], title: 'The Good Samaritan', giver: 'wounded',
    intro: 'A traveller on the Jericho Road was robbed, beaten and left half-dead. A priest walked past. A Levite walked past. Will you stop?',
    verse: 'But a certain Samaritan, as he travelled, came where he was. When he saw him, he was moved with compassion, came to him, and bound up his wounds, pouring on oil and wine.', ref: 'Luke 10:33-34',
    steps: [
      { text: 'Get out and tend to the wounded man', npc: 'wounded', label: 'Bandage wounds', do() { const n = NPC.wounded; release('wounded', n); n.follow = true; toast('You poured on oil and wine and bandaged his wounds.'); } },
      { text: 'Take him to the Good Rest Inn', dest: () => DOORS.inn, need: ['wounded'], arrive() { release('wounded', off(DOORS.inn, 3, 0)); say('Innkeeper', 'Don’t you worry. I’ll look after him like family.'); } },
    ], after() { release('wounded', off(DOORS.inn, 3, 0)); } },
  { id: 'loaves', replay: true, talk: [['Young boy', 'Everyone in the park is so hungry, and all the shops are shut!'], ['Young boy', 'I only have five little loaves and two fish… but you can have them.'], ['You', 'In God’s hands, a little goes a long way.']], title: 'Loaves & Fishes', giver: 'boy',
    intro: 'A crowd around Galilee Park has had nothing to eat all day. A young boy has a small lunch. Is it enough?',
    verse: 'They all ate, and were filled. They took up twelve baskets full of that which remained left over from the broken pieces.', ref: 'Matthew 14:20',
    start() { HUNGRY.forEach(n => { n.hidden = false; n.hungry = true; n.happy = false; }); },
    steps: [
      { text: 'Talk to the boy', npc: 'boy', label: 'Talk', do() { toast('He offers 5 loaves and 2 fish. You give thanks, and the basket never runs out! 🧺'); } },
      { text: d => `Feed the hungry (${d.fed || 0}/${HUNGRY.length})`, many: () => HUNGRY.filter(n => n.hungry), label: 'Share food', do(n, d) { n.hungry = false; n.happy = true; d.fed = (d.fed || 0) + 1; floatAt(n, '🍞 Thank you!'); audio.pickup(); }, done: d => d.fed >= HUNGRY.length },
    ], after() { HUNGRY.forEach(n => { n.hidden = true; n.hungry = false; }); } },
  { id: 'sheep', talk: [['Shepherd Eli', 'Ninety-nine of my sheep are safe in the field, but one has wandered into the city!'], ['Shepherd Eli', 'She was last seen in Olive Grove Park. Go gently, she’s terrified of cars.'], ['You', 'I’ll bring her home, Eli.']], title: 'The Lost Sheep', giver: 'shepherd',
    intro: '“I have a hundred sheep, and one has wandered off into the city! Please find her. She was last seen in Olive Grove Park. Go gently, though. She’s frightened of cars.”',
    verse: 'Rejoice with me, for I have found my sheep which was lost!', ref: 'Luke 15:6',
    start() { const s = NPC.sheep; s.hidden = false; s.x = s.hx; s.z = s.hz; },
    steps: [
      { text: 'Find the lost sheep in Olive Grove Park (approach on foot)', npc: 'sheep', label: 'Pick her up', do() { const s = NPC.sheep; s.follow = true; s.carried = true; toast('You lift her onto your shoulders. 🐑'); } },
      { text: 'Carry her back to Shepherd Eli', dest: () => NPC.shepherd, need: ['sheep'], arrive() { release('sheep', { x: 67 * T, z: 6 * T }); say('Shepherd Eli', 'You found her! Rejoice with me, everyone!'); } },
    ], after() { release('sheep', { x: 67 * T, z: 6 * T }); } },
  { id: 'widow', talk: [['Naomi', 'Oh dear, the service starts soon and my legs are so tired today.'], ['Naomi', 'Since my husband passed, nobody drives me anymore.'], ['You', 'Then today, I’ll drive you. Let’s go!']], title: 'Sunday Ride', giver: 'widow',
    intro: 'Naomi is a widow. Her legs are tired, and the service at Kingdom Church starts very soon. She has no one to take her.',
    verse: 'Pure religion and undefiled before our God and Father is this: to visit the fatherless and widows in their affliction.', ref: 'James 1:27',
    steps: [
      { text: 'Offer Naomi a ride', npc: 'widow', label: 'Offer a ride', do() { NPC.widow.follow = true; say('Naomi', 'Bless you! But we must hurry, your car will be quicker!'); } },
      { text: 'Get Naomi to Kingdom Church before the service', dest: () => DOORS.church, need: ['widow'], timer: 50, arrive() { release('widow', off(DOORS.church, 3, 0)); say('Naomi', 'Just in time for the first hymn! God bless you, child. 🎶'); },
        fail() { release('widow', DOORS.widowh); toast('The service started without her. Walk back into her marker to try again.', 4500); } },
    ], after() { release('widow', off(DOORS.church, 3, 0)); } },
  { id: 'prodigal', talk: [['The Father', 'Every day I watch this road, hoping to see my son coming home.'], ['The Father', 'He spent everything in a far country. They say he’s feeding pigs now.'], ['The Father', 'Tell him… tell him his father is waiting.']], title: 'The Prodigal Son', giver: 'father',
    intro: 'An old father keeps watching the road. “My younger son took his inheritance to a far country. If you find him, just bring him home.”',
    verse: 'But while he was still far off, his father saw him, and was moved with compassion, and ran, and fell on his neck, and kissed him.', ref: 'Luke 15:20',
    start() { NPC.son.hidden = false; },
    steps: [
      { text: 'Find the son at the Far Country Pig Farm', npc: 'son', label: 'Talk', do() { NPC.son.follow = true; say('The younger son', 'I’m no longer worthy to be called his son… but I’ll go home.', 4500); } },
      { text: 'Bring the son home', dest: () => DOORS.father, need: ['son'], arrive() { release('son', off(DOORS.father, 1.6, 0)); NPC.father.a = 0; say('The Father', 'My son was lost, and now he is found! Bring the best robe, let’s feast! 🎉', 5000); } },
    ], after() { release('son', off(DOORS.father, 1.6, 0)); } },
  { id: 'sick', replay: true, talk: [['Lydia the baker', 'I’ve baked fresh bread for the patients at Mercy Hospital.'], ['Lydia the baker', 'But I can’t leave the shop. Could you take it, and stay a while with them?'], ['You', 'Of course. Nobody should be lonely when they’re sick.']], title: 'I Was Sick', giver: 'martha',
    intro: 'Lydia the baker has packed fresh bread and fruit for the patients at Mercy Hospital, but she can’t leave the shop. Will you take it and visit them?',
    verse: 'I was naked, and you clothed me. I was sick, and you visited me.', ref: 'Matthew 25:36',
    start() { PATIENTS.forEach(n => { n.hidden = false; n.sick = true; n.happy = false; }); },
    steps: [
      { text: 'Collect the care package from Martha', npc: 'martha', label: 'Take package', do() { toast('🧺 Warm bread, fruit and get-well cards.'); } },
      { text: 'Take the package to Mercy Hospital', dest: () => DOORS.hospital, arrive() { say('Nurse', 'Oh, how kind! They would love a visitor.'); } },
      { text: d => `Visit and pray with the patients (${d.v || 0}/3)`, many: () => PATIENTS.filter(n => n.sick), label: 'Visit & pray', do(n, d) { n.sick = false; n.happy = true; d.v = (d.v || 0) + 1; floatAt(n, '🙏 Thank you!'); audio.pickup(); }, done: d => d.v >= 3 },
    ], after() { PATIENTS.forEach(n => { n.hidden = true; n.sick = false; }); } },
  { id: 'race', replay: true, talk: [['Coach Paul', 'Our rally team needs a test driver, and I hear you’re good behind the wheel!'], ['Coach Paul', 'Take my red car around the course. Hit every checkpoint before the clock runs out.'], ['Coach Paul', 'Run in such a way that you may win!']], title: 'Run the Race', giver: 'coach',
    intro: 'Coach Paul is training the Kingdom Academy rally team. “Run in such a way that you may win! Take my red car around the course. Hit every checkpoint before time runs out.”',
    verse: 'Don’t you know that those who run in a race all run, but one receives the prize? Run like that, that you may win.', ref: '1 Corinthians 9:24',
    start() { coachCar.own = true; },
    steps: [
      { text: 'Get in Coach Paul’s red car', custom: true, target: () => coachCar, check: () => P.car === coachCar },
      { text: d => `Hit the checkpoints (${(d.cp || 0)}/${RACE.length})`, custom: true, timer: 100, enter(d) { d.cp = 0; banner('GO!', 'Hit every checkpoint'); }, target: d => RACE[d.cp || 0], next: d => RACE[(d.cp || 0) + 1],
        check(d) { if (dist(P, RACE[d.cp]) < 8) { d.cp++; audio.pickup(); if (d.cp >= RACE.length) return true; } return false; },
        fail() { toast('Out of time! Walk into Coach Paul’s marker to try again.', 4500); } },
    ], after() { coachCar.own = true; } },
  { id: 'zacchaeus', replay: true, title: 'Up a Sycamore Tree', giver: 'zacchaeus',
    talk: [['Zacchaeus', 'Up here! I’m too short to see over the crowd, so I climbed this tree.'], ['Zacchaeus', 'I’ve been a greedy tax collector. I cheated people all over town…'], ['Zacchaeus', 'Today that changes! I want to pay back everyone I cheated, four times over. Will you take me to them?']],
    verse: 'Behold, Lord, half of my goods I give to the poor. If I have wrongfully exacted anything of anyone, I restore four times as much.', ref: 'Luke 19:8',
    start() { VICTIMS.forEach(n => { n.hidden = false; n.owed = true; n.happy = false; }); },
    steps: [
      { text: 'Help Zacchaeus down from the tree', npc: 'zacchaeus', label: 'Help him down', do() { const z = NPC.zacchaeus; z.y = 0; z.model.userData.sit = false; z.x += 0.8; z.follow = true; say('Zacchaeus', 'Thank you! Now, let’s make things right.'); } },
      { text: d => `Take Zacchaeus to repay the people he cheated (${d.p || 0}/4)`, many: () => VICTIMS.filter(n => n.owed), need: ['zacchaeus'], label: 'Repay ×4', do(n, d) { n.owed = false; n.happy = true; d.p = (d.p || 0) + 1; floatAt(n, '💰 Paid back ×4!'); vfx.sparkle(n.x, 1.6, n.z); audio.chime(); say(n.name, pick(['Four times over? Praise God!', 'I never thought I’d see this money again!', 'Zacchaeus… you’ve really changed!', 'Now I can pay my rent! Thank you!'])); }, done: d => d.p >= 4 },
    ], after() { VICTIMS.forEach(n => { n.hidden = true; n.owed = false; }); release('zacchaeus', { x: 18.5 * T, z: 40.5 * T }); } },
  { id: 'ruth', replay: true, title: 'Ruth’s Harvest', giver: 'ruth',
    talk: [['Ruth', 'My mother-in-law Naomi and I came to Bethlehem with nothing.'], ['Ruth', 'Boaz lets me gather the barley the harvesters leave behind. Will you help me before sunset?'], ['You', 'Of course. Let’s gather it together.']],
    verse: 'May Yahweh repay your work, and a full reward be given to you from Yahweh, the God of Israel, under whose wings you have come to take refuge.', ref: 'Ruth 2:12',
    start() { SHEAVES.forEach(q => { q.got = false; q.m.visible = true; }); },
    steps: [
      { text: d => `Gather leftover barley in Boaz’s field (${d.g || 0}/${SHEAVES.length})`, custom: true, target: () => { let b = null, bd = 1e9; for (const q of SHEAVES) if (!q.got) { const dd = dist(q, P); if (dd < bd) { bd = dd; b = q; } } return b; },
        check(d) { for (const q of SHEAVES) if (!q.got && dist(q, P) < (P.car ? 4 : 2.4)) { q.got = true; q.m.visible = false; d.g = (d.g || 0) + 1; audio.pickup(); vfx.sparkle(q.x, 1, q.z); } return (d.g || 0) >= SHEAVES.length; } },
      { text: 'Bring the barley to Ruth', dest: () => NPC.ruth, arrive() { say('Ruth', 'So much! Naomi and I will have bread for weeks. God bless you, and Boaz!'); } },
    ], after() { SHEAVES.forEach(q => q.m.visible = false); } },
  { id: 'ambulance', replay: true, title: 'Capernaum Ambulance', giver: 'luke',
    talk: [['Doctor Luke', 'Thank goodness you’re here! Three people have collapsed across the city.'], ['Doctor Luke', 'Our ambulance driver is off sick. Take the ambulance, pick them up one at a time and rush them back here.'], ['Doctor Luke', 'Hurry, but drive safely. People are praying for them!']],
    verse: 'He healed many who were sick with various diseases.', ref: 'Mark 1:34',
    start() { ambCar.own = true; const far = CURBS.filter(p => dist(p, DOORS.hospital) > 70).sort(() => Math.random() - 0.5); const pts = []; for (const p of far) { if (pts.every(q => dist(q, p) > 60)) pts.push(p); if (pts.length === 3) break; } AMBP.forEach((n, i) => { n.x = pts[i].x; n.z = pts[i].z; n.hidden = false; n.pose = 'lying'; poseLying(n.model, true); }); },
    steps: [
      { text: 'Get in the ambulance outside Mercy Hospital', custom: true, target: () => ambCar, check: () => P.car === ambCar },
      { text: d => (d.st || 'pickup') === 'pickup' ? `Pick up patient ${(d.k || 0) + 1} of 3` : `Rush patient ${(d.k || 0) + 1} to Mercy Hospital`, custom: true, timer: 180,
        target: d => (d.st || 'pickup') === 'pickup' ? AMBP[d.k || 0] : DOORS.hospital,
        check(d) {
          d.k = d.k || 0; d.st = d.st || 'pickup'; if (P.car !== ambCar) return false; const sp = Math.abs(P.speed);
          if (d.st === 'pickup') { const n = AMBP[d.k]; if (dist(P, n) < 7.5 && sp < 2.5) { n.hidden = true; d.st = 'drop'; audio.pickup(); say(n.name, 'Thank you… please hurry…'); } }
          else if (dist(P, DOORS.hospital) < 10 && sp < 3) { const n = AMBP[d.k]; release(n.id, off(DOORS.hospital, -3 + d.k * 2.2, 2.5)); n.a = Math.PI / 2; d.k++; d.st = 'pickup'; audio.chime(); say('Doctor Luke', d.k < 3 ? 'Got them! Go, go, the next one needs you!' : 'All three are safe. Well done!'); if (d.k >= 3) return true; M.timer += 20; }
          return false;
        }, fail() { AMBP.forEach(n => n.hidden = true); toast('Out of time! Doctor Luke’s team took over. Try again at the hospital.', 4500); } },
    ], after() { AMBP.forEach(n => n.hidden = true); ambCar.own = true; } },
  { id: 'jonah', replay: true, title: 'Jonah, Come Back!', giver: 'captain',
    talk: [['Captain Tarshish', 'A man called Jonah paid to sail far away… but God sent a storm, and we ended up back here!'], ['Captain Tarshish', 'He says God told him to go to Nineveh, but he keeps running away. There he goes!'], ['Captain Tarshish', 'Catch him, on foot, mind. He dodges cars. Then put him on the bus to Nineveh.']],
    verse: 'So Jonah arose, and went to Nineveh, according to Yahweh’s word.', ref: 'Jonah 3:3',
    start() { const j = NPC.jonah; j.hidden = false; j.x = 58 * T; j.z = 52.4 * T; j.follow = false; },
    steps: [
      { text: 'Catch Jonah! (chase him on foot)', custom: true, target: () => NPC.jonah, check() { const j = NPC.jonah; if (!P.car && dist(P, j) < 2.3) { j.follow = true; j.speed = 3.6; say('Jonah', 'Alright, alright! I’ll go to Nineveh… I’m tired of running.'); audio.chime(); return true; } return false; } },
      { text: 'Take Jonah to the bus stop for Nineveh', dest: () => busStop(), need: ['jonah'], arrive() { release('jonah', busStop()); NPC.jonah.hidden = true; say('Jonah', 'Thank you for not giving up on me. Nineveh, here I come!'); } },
    ], after() { NPC.jonah.hidden = true; } },
  { id: 'feast', replay: true, title: 'Martha’s Big Dinner', giver: 'marthaB',
    talk: [['Martha of Bethany', 'Jesus is coming to dinner tonight and I have so much to do!'], ['Martha of Bethany', 'My sister Mary just sits there listening to Him… Could you fetch fish, olive oil and grapes from the market sellers?'], ['Mary of Bethany', 'Martha, come and sit with us for a moment…']],
    verse: 'Martha, Martha, you are anxious and troubled about many things, but one thing is needed. Mary has chosen the good part, which will not be taken away from her.', ref: 'Luke 10:41-42',
    start() { VENDORS.forEach(v => { v.bought = false; }); },
    steps: [
      { text: d => `Buy food from the market sellers (${d.b || 0}/3)`, many: () => VENDORS.filter(v => !v.bought), label: 'Buy', do(n, d) { n.bought = true; d.b = (d.b || 0) + 1; floatAt(n, n.vendE + ' Bought!'); audio.pickup(); say(n.name, pick(['Freshest in town! Enjoy your feast!', 'For Martha? Then I’ll add a little extra!', 'God bless your dinner!'])); }, done: d => d.b >= 3 },
      { text: 'Bring the food back to Martha in Bethany', dest: () => NPC.marthaB, arrive() { say('Martha of Bethany', 'Thank you! You know… maybe I’ll sit down and listen too, like Mary.', 5000); NPC.marthaB.model.userData.sit = true; NPC.marthaB.x = NPC.mary.x + 1.4; } },
    ], after() { NPC.marthaB.model.userData.sit = true; NPC.marthaB.x = NPC.mary.x + 1.4; } },
  { id: 'noah', replay: true, title: 'Two by Two', giver: 'noah',
    talk: [['Noah', 'Look at those clouds! A great storm is coming, and the animals are scattered all over the city.'], ['Noah', 'God told me to bring them in two by two: sheep, pigs and goats. My old legs are too slow!'], ['Noah', 'Lead them to the ark on foot before the storm breaks. Animals won’t get in a car!'], ['You', 'Leave it to me, Noah. Two by two!']],
    verse: 'I do set my rainbow in the cloud, and it will be a sign of a covenant between me and the earth.', ref: 'Genesis 9:13',
    start() { const sp = ANIMAL_SPOTS.slice().sort(() => Math.random() - 0.5); ANIMALS.forEach((n, i) => { const p = spotNear(sp[i][0], sp[i][1]); release(n.id, p); n.hx = p.x; n.hz = p.z; n.noCar = true; n.a = Math.random() * 6; }); weather.storm(true); say('Noah', 'Hurry! I can feel the first drops already!'); },
    steps: [
      { text: d => `Find the animals and lead them, on foot (${d.n || 0}/6)`, many: () => ANIMALS.filter(n => !n.follow), label: 'Lead 🐾', timer: 150,
        do(n, d) { n.follow = true; d.n = (d.n || 0) + 1; floatAt(n, ['🐑 Baa!', '🐖 Oink!', '🐐 Meh-eh!'][['sheep', 'pig', 'goat'].indexOf(n.kind)]); audio.pickup(); if (d.n === 6) say('Noah', 'That’s all of them! Now bring them to the ark!'); }, done: d => d.n >= 6,
        fail() { ANIMALS.forEach(n => { n.follow = false; n.hidden = true; }); weather.storm(false); toast('The animals scattered in the storm! Talk to Noah to try again.', 4500); } },
      { text: 'Lead the animals up the ramp into the ark', dest: () => DOORS.ark, need: ANIMALS.map(n => n.id), timer: 60,
        arrive() { ANIMALS.forEach(n => { n.follow = false; n.hidden = true; }); vfx.sparkle(DOORS.ark.x, 2, DOORS.ark.z - 3, '#fff1c4', 30); say('Noah', 'All safe inside! The Lord shut the door. Now we wait for the rain to pass…', 5000); setTimeout(() => weather.storm(false), 20000); },
        fail() { ANIMALS.forEach(n => { n.follow = false; n.hidden = true; }); weather.storm(false); toast('Out of time! Talk to Noah to try again.', 4500); } },
    ], after() { ANIMALS.forEach(n => { n.follow = false; n.hidden = true; }); } },
  { id: 'coin', replay: true, title: 'The Lost Coin', giver: 'hannah',
    talk: [['Hannah', 'I had ten silver coins, my wedding gift, and now there are only nine!'], ['Hannah', 'I was shopping in Cana Market Square. It must have rolled away somewhere between the stalls.'], ['Hannah', 'Please help me look! Search on foot. I’ll shout if you’re getting warmer.']],
    verse: 'Rejoice with me, for I have found the drachma which I had lost.', ref: 'Luke 15:9',
    start() { const ms = SITES.market; let p = null; for (let k = 0; k < 200 && !p; k++) { const x = (ms.ox + 1 + Math.random() * 8) * T, z = (ms.oy + 1 + Math.random() * 8) * T; if (tileAt(x, z) === PZ && !blocked(x, z, 0.5) && dist({ x, z }, ms) > 6) p = { x, z }; } p = p || { x: ms.x + 9, z: ms.z + 9 }; COIN.x = p.x; COIN.z = p.z; COIN.m.position.set(p.x, 0.18, p.z); COIN.m.visible = true; COIN.got = false; },
    steps: [
      { text: () => { if (P.car) return 'Park and search Cana Market Square on foot'; const d = dist(P, COIN); return d > 40 ? 'Search Cana Market Square on foot' : `Search the square for the coin: ${warmth(d)}`; }, custom: true,
        target: () => dist(P, SITES.market) > 34 || P.car ? SITES.market : null,
        check() { if (P.car) return false; const d = dist(P, COIN); COIN.ping -= 1 / 60; if (d < 30 && COIN.ping <= 0) { COIN.ping = clamp(d / 12, 0.22, 2.2); audio.tone(clamp(1400 - d * 30, 500, 1400), 0.05, 'sine', 0.04); } if (d < 1.5) { COIN.got = true; COIN.m.visible = false; vfx.sparkle(COIN.x, 0.6, COIN.z, '#ffffff', 24); audio.chime(); say('', '🪙 You found the silver coin!'); return true; } return false; } },
      { text: 'Take the coin back to Hannah', dest: () => NPC.hannah, arrive() { vfx.confetti(NPC.hannah.x, NPC.hannah.z); say('Hannah', 'My coin! Everyone, come and rejoice with me! I’ve found it!', 5000); } },
    ], after() { COIN.m.visible = false; } },
  { id: 'wall', replay: true, title: 'Rebuild the Wall', giver: 'nehemiah',
    talk: [['Nehemiah', 'The wall of Jerusalem lies in ruins, and its gates have been burned.'], ['Nehemiah', 'Come, let us rebuild it! Fetch bricks from the Brickyard next door. Your car can carry two loads at once.'], ['Nehemiah', 'Our enemies laugh at us, but the God of heaven will give us success!'], ['You', 'Let’s rise up and build!']],
    verse: 'So the wall was finished… When all our enemies heard of it… they perceived that this work was done by our God.', ref: 'Nehemiah 6:15-16',
    start() { WALL.reset(); },
    steps: [
      { text: d => d.carry ? `Carry the bricks to the wall (${d.k || 0}/6 built)` : `Collect bricks from the Brickyard (${d.k || 0}/6 built)`, custom: true, timer: 170,
        target: d => d.carry ? (s => ({ x: s.x, z: s.z + 4.6 }))(SITES.wall.segs[d.k || 0]) : DOORS.yard,
        next: d => d.carry ? null : (s => s && ({ x: s.x, z: s.z + 4.6 }))(SITES.wall.segs[d.k || 0]),
        check(d) {
          d.k = d.k || 0; const sp = Math.abs(P.speed);
          if (!d.carry && dist(P, DOORS.yard) < (P.car ? 8 : 4) && sp < 3) { d.carry = P.car ? Math.min(2, 6 - d.k) : 1; audio.pickup(); toast(P.car ? '🧱 Two loads of bricks in the car!' : '🧱 You pick up a load of bricks.', 1800); if (!P.car) { P.model.add(LOAD); LOAD.visible = true; P.model.userData.carry = true; } }
          const s = SITES.wall.segs[d.k];
          if (d.carry && s && Math.hypot(P.x - s.x, P.z - (s.z + 4.6)) < (P.car ? 8 : 4.2) && sp < 3) {
            while (d.carry > 0 && d.k < 6) { WALL.build(d.k); d.k++; d.carry--; } d.carry = 0; LOAD.visible = false; P.model.userData.carry = false;
            audio.chime(); vfx.dust(s.x, s.z + 1); floatAt(P, `🧱 ${d.k}/6`);
            if (d.k >= 6) return true;
            say('Nehemiah', pick(['The work is great, but our God is greater!', 'Keep going! Every stone counts!', 'They said a fox could knock it down. Not anymore!', 'Half the wall is joined together!']), 2600);
          }
          return false;
        },
        fail() { WALL.reset(); LOAD.visible = false; P.model.userData.carry = false; toast('Out of time! Talk to Nehemiah to try again.', 4500); } },
      { text: 'Report back to Nehemiah', dest: () => NPC.nehemiah, arrive() { vfx.confetti(NPC.nehemiah.x, NPC.nehemiah.z); say('Nehemiah', 'The wall is finished! This work was done by our God. Let’s celebrate!', 5000); } },
    ], after() { WALL.complete(); LOAD.visible = false; P.model.userData.carry = false; } },
  { id: 'net', replay: true, title: 'The Right Side', giver: 'peter',
    talk: [['Peter', 'We fished all night on the Sea of Galilee and caught nothing. Not one fish!'], ['Peter', 'At dawn a stranger on the shore called out: “Cast the net on the right side of the boat, and you will find some.”'], ['Peter', 'Will you take me out in your boat? It’s moored by the pier.'], ['You', 'Climb aboard, Peter. Let’s go fishing!']],
    verse: 'He said to them, “Cast the net on the right side of the boat, and you will find some.” They cast it therefore, and now they weren’t able to draw it in for the multitude of fish.', ref: 'John 21:6',
    start() { SEAW.shoal.visible = true; SEAW.showFish(0); },
    steps: [
      { text: 'Ask Peter to come with you', npc: 'peter', label: 'Come along 🎣', do() { NPC.peter.follow = true; say('Peter', 'Lead the way. Your boat is on the right side of the pier.'); } },
      { text: 'Board your boat with Peter', custom: true, target: () => P.car === harbourBoat ? PIER_END : harbourBoat, check: () => P.car === harbourBoat && NPC.peter.riding },
      { text: 'Sail out to where the gulls are circling', dest: () => SHOAL, need: ['peter'], arrive() { say('Peter', 'Here! Stop the boat. Now cast the net on the right side!'); } },
      { text: d => d.cast ? `Hauling in the net… ${d.fish | 0} fish!` : 'Stop the boat and cast the net on the right side', custom: true, target: () => SHOAL,
        act: d => !d.cast && P.car === harbourBoat && dist(P, SHOAL) < 12 && Math.abs(P.speed) < 2.5 ? { label: 'Cast the net 🕸️', fn: () => { d.cast = true; d.fish = 0; audio.noise(0.6, 1200, 0.15, 'bandpass'); for (let i = 0; i < 10; i++) SEAW.foam(P.x + Math.cos(P.a + Math.PI / 2) * 3 + (Math.random() - 0.5) * 3, P.z + Math.sin(P.a + Math.PI / 2) * 3 + (Math.random() - 0.5) * 3, 0.4, 2.5, 1.4); } } : null,
        check(d) { if (!d.cast) return false; const f0 = d.fish | 0; d.fish = Math.min(153, d.fish + 60 / 60); if ((d.fish | 0) !== f0) { SEAW.showFish(d.fish | 0); if ((d.fish | 0) % 12 === 0) audio.tone(600 + d.fish * 4, 0.05, 'sine', 0.05); } if (d.fish >= 153) { vfx.sparkle(P.x, 1.2, P.z, '#bfe9ff', 30); say('Peter', '153 fish! And the net isn’t even torn! Let’s get back to shore.', 4500); SEAW.shoal.visible = false; return true; } return false; } },
      { text: 'Bring the catch back to the pier', dest: () => PIER_END, need: ['peter'], arrive() { vfx.confetti(P.x, P.z); say('Peter', 'Wait till the others see this! Breakfast on the beach, everyone!', 4500); } },
    ], after() { SEAW.shoal.visible = false; SEAW.showFish(0); NPC.peter.follow = NPC.peter.riding = false; NPC.peter.x = PIER.x0 - 2.4; NPC.peter.z = PIER.z0 + 4; },
    fail() { SEAW.shoal.visible = false; SEAW.showFish(0); NPC.peter.follow = NPC.peter.riding = false; NPC.peter.x = PIER.x0 - 2.4; NPC.peter.z = PIER.z0 + 4; } },
  { id: 'storm', replay: true, title: 'Peace, Be Still', giver: 'zebedee',
    talk: [['Zebedee', 'A furious squall just came down on the lake! Waves are breaking over the boats!'], ['Zebedee', 'My crew’s boat overturned out there. Jude, Simon and Nathan are in the water!'], ['Zebedee', 'Take your boat and pull them out before the waves wear them out. Hurry!'], ['You', 'I’m going! Hold on, lads!']],
    verse: 'He awoke, and rebuked the wind, and said to the sea, “Peace! Be still!” The wind ceased, and there was a great calm.', ref: 'Mark 4:39',
    start() { weather.storm(true); flipped.hidden = false; SWIMMERS.forEach((n, i) => { release(n.id, { x: SWIM[i][0], z: SWIM[i][1] }); n.swim = true; }); },
    steps: [
      { text: d => P.car === harbourBoat ? `Pull the crew out of the water (${d.n || 0}/3). Pull alongside and stop.` : 'Get in your boat at the pier', boat: true, many: () => SWIMMERS.filter(n => n.swim), label: 'Pull aboard 🛟', timer: 170,
        do(n, d) { n.swim = false; n.follow = true; n.riding = true; d.n = (d.n || 0) + 1; audio.pickup(); floatAt(P, `🛟 ${d.n}/3`); say(n.name, pick(['Thank God you came!', 'I couldn’t hold on much longer!', 'The waves… I thought I was finished!'])); }, done: d => d.n >= 3,
        fail() { weather.storm(false); flipped.hidden = true; SWIMMERS.forEach(n => { n.swim = false; n.hidden = true; n.follow = n.riding = false; }); toast('The crew drifted to shore on the wreck. Talk to Zebedee to try again.', 4500); } },
      { text: 'Bring the crew safely back to the pier', dest: () => PIER_END, need: SWIMMERS.map(n => n.id), timer: 120,
        arrive() { say('Zebedee', 'All three safe! And look… the wind has died down. A great calm!', 5000); setTimeout(() => weather.storm(false), 1500); vfx.confetti(P.x, P.z); },
        fail() { weather.storm(false); flipped.hidden = true; SWIMMERS.forEach(n => { n.swim = false; n.hidden = true; n.follow = n.riding = false; }); } },
    ], after() { weather.storm(false); flipped.hidden = true; SWIMMERS.forEach((n, i) => { n.swim = false; n.follow = n.riding = false; n.hidden = false; n.x = PIER.x0 - 4 - i * 1.2; n.z = PIER.z0 + 7; n.happy = true; }); } },
  { id: 'water', replay: true, title: 'Walk on Water', giver: 'james',
    talk: [['James', 'Thomas went fishing at dawn. Now his motor’s dead out there, and the wind is too strong for another boat.'], ['James', 'Remember when Peter stepped out of the boat and walked on the water? He only sank when he looked at the waves.'], ['James', 'Step off the end of this pier and walk to Thomas. Keep moving and keep your eyes up. If you stand still and doubt, you’ll sink.'], ['James', 'Grab the lights of courage on the way. They’ll lift your faith.'], ['You', 'By faith… here I go!']],
    verse: 'He said, “Come!” Peter stepped down from the boat and walked on the waters to come to Jesus.', ref: 'Matthew 14:29',
    start() { waterMission = true; P.faith = 100; placeOrbs(); weather.target = 0.55; Object.assign(thomasBoat, THOMAS_HOME); thomasBoat.own = false; NPC.thomas.hidden = false; NPC.thomas.x = THOMAS_HOME.x; NPC.thomas.z = THOMAS_HOME.z; },
    steps: [
      { text: () => P.onWater ? `Walk to Thomas’s boat. Faith ${P.faith | 0}% ✨` : 'Walk off the end of the pier, onto the water, towards Thomas', custom: true, timer: 150, target: () => thomasBoat,
        check() { if (P.car || dist(P, thomasBoat) > 5) return false; say('Thomas', 'You… walked here? On the water?! I can hardly believe my eyes!', 4500); NPC.thomas.hidden = true; NPC.thomas.follow = true; thomasBoat.own = true; clearOrbs(); audio.passed(); return true; },
        fail() { waterMission = false; clearOrbs(); weather.target = 0; } },
      { text: 'Get into Thomas’s boat with him', custom: true, target: () => thomasBoat, check: () => { if (P.car === thomasBoat) { NPC.thomas.hidden = false; NPC.thomas.riding = true; NPC.thomas.model.userData.sit = true; return true; } return false; } },
      { text: 'Row Thomas’s boat back to the pier', dest: () => PIER_END, need: ['thomas'], arrive() { say('Thomas', 'I doubted… but now I believe. Thank you, friend!', 4500); vfx.confetti(P.x, P.z); weather.target = 0; } },
    ], after() { waterMission = false; clearOrbs(); weather.target = 0; S.waterWalk = true; saveGame(); thomasBoat.own = false; NPC.thomas.follow = NPC.thomas.riding = false; NPC.thomas.hidden = true; setTimeout(() => modal('<h2>🌊 New ability: Walk on Water</h2><p>Step off any beach, pier or boat and walk across the Sea of Galilee. Keep moving to keep your faith up. Stand still too long and you’ll start to sink!</p>', [{ label: 'Amazing!' }]), 6500); } },
  { id: 'grain', replay: true, title: "Joseph's Storehouse", giver: 'joseph',
    talk: [['Joseph', 'The harvest failed in the hill villages, and families are going hungry.'], ['Joseph', 'Years ago God helped me store grain for a famine. Now let’s share it!'], ['Joseph', 'Load these sacks into your car and get them to five homes before nightfall. Drive safely, but hurry!'], ['You', 'Five homes, fresh grain. Let’s go!']],
    verse: 'The famine was over all the surface of the earth. Joseph opened all the store houses, and sold to the Egyptians.', ref: 'Genesis 41:56',
    start() { const pool = CURBS.filter(c => dist(c, NPC.joseph) > 60).sort(() => Math.random() - 0.5); GRAIN.stops = []; for (const c of pool) { if (GRAIN.stops.every(o => dist(o, c) > 45)) GRAIN.stops.push({ x: c.x, z: c.z }); if (GRAIN.stops.length === 5) break; } GRAIN.k = 0; },
    steps: [
      { text: 'Get in your car to load the grain', custom: true, target: () => myCar, check: () => P.car === myCar ? (toast('🌾 Five sacks of grain loaded!', 2000), true) : false },
      { text: d => `Deliver grain to the hungry homes (${GRAIN.k}/5)`, custom: true, timer: 210, target: () => GRAIN.stops[GRAIN.k], next: () => GRAIN.stops[GRAIN.k + 1],
        check() { const st = GRAIN.stops[GRAIN.k]; if (st && dist(P, st) < (P.car ? 8 : 4) && Math.abs(P.speed) < 3) { GRAIN.k++; audio.pickup(); floatAt(P, `🌾 ${GRAIN.k}/5`); vfx.sparkle(st.x, 1, st.z, '#ffd46b', 16); addGrace(5, P); say('', pick(['“God bless you! The children will eat tonight.”', '“Grain! Thank you, thank you!”', '“We were praying for this very thing!”', '“You’re an answer to prayer.”'])); } return GRAIN.k >= 5; },
        fail() { toast('Some families are still waiting. Talk to Joseph to try again.', 4000); } },
      { text: 'Return to Joseph at the bakery', dest: () => NPC.joseph, arrive() { vfx.confetti(NPC.joseph.x, NPC.joseph.z); say('Joseph', 'What man meant for evil, God meant for good. Thank you, friend!', 4500); } },
    ] },
  { id: 'disciples', replay: true, title: 'Gather the Disciples', giver: 'john',
    talk: [['John', 'Last night’s storm scattered our friends all over the city, and none of them came to prayer this morning.'], ['John', 'Andrew, Philip, Matthew, Nathanael and Thaddeus are all missing. I’m afraid some of them are in trouble.'], ['John', 'I only know roughly where each was heading. Search those areas, listen for cries for help, and rescue them.'], ['John', 'Send them here to the church. Like a shepherd, let’s gather the flock!'], ['You', 'I won’t stop until all five are found.']],
    verse: 'As a shepherd seeks out his flock in the day that he is among his sheep that are scattered abroad, so I will seek out my sheep.', ref: 'Ezekiel 34:12',
    start() { resetDisc(); for (const d of DISC) { const n = d.n; n.hidden = false; n.x = d.at.x; n.z = d.at.z; n.a = Math.random() * 6; d.setup(n); } },
    steps: [
      { text: () => { const left = DISC.filter(d => !d.saved), k = 5 - left.length, near = left.find(discNear); const inBoat = P.car && P.car.boat; if (near) return near.boat && !inBoat ? `${near.name} is stranded out on the lake! Take your boat from the pier (${k}/5 found)` : `${near.name} is calling for help! (${k}/5 found)`; const nb = left.sort((a, b) => dist(P, a.zone) - dist(P, b.zone))[0]; if (nb.boat && !inBoat) return `${nb.name} is somewhere out on the lake. Take your boat from the pier (${k}/5 found)`; return `Search near ${nb.where} for ${nb.name}. Listen for cries for help (${k}/5 found)`; }, custom: true,
        target: () => { const left = DISC.filter(d => !d.saved), near = left.find(discNear), inBoat = P.car && P.car.boat; if (near) return near.boat && !inBoat ? harbourBoat : near.at; const nb = left.sort((a, b) => dist(P, a.zone) - dist(P, b.zone))[0]; if (nb && nb.boat && !inBoat) return harbourBoat; return nb ? Object.assign({ zone: true }, nb.zone) : null; },
        act: () => { for (const d of DISC) { if (d.saved) continue; if (d.boat ? !(P.car && P.car.boat && dist(P, d.at) < d.r && Math.abs(P.speed) < 5.5) : (P.car || dist(P, d.at) > d.r)) continue; return { label: d.label, fn: () => { d.saved = true; const n = d.n; d.after && d.after(n); n.swim = false; vfx.sparkle(d.at.x, 1.4, d.at.z, '#ffd46b', 26); audio.passed(); addGrace(10, P); dailyEvent('deed'); say('', d.done, 4500); floatAt(P, `🙏 ${DISC.filter(x => x.saved).length}/5`); setTimeout(() => { if (!n.follow) n.hidden = true; }, 4500); } }; } return null; },
        check() { const t = performance.now() / 1000; for (const d of DISC) if (!d.saved) { const dd = dist(P, d.at); if (dd < 30 && (d.cry = (d.cry || 0) - 1 / 60) <= 0) { d.cry = 2.6; floatAt(d.n.hidden ? d.at : d.n, pick(['Help!', 'Over here!', 'Somebody help!', 'Please help me!'])); audio.tone(520 + Math.random() * 120, 0.08, 'triangle', 0.035 * (1 - dd / 30)); } if (d.id === 'thad' && Math.random() < 0.08) vfx.smoke(stalled.x, stalled.z, 1); } return DISC.every(d => d.saved); } },
      { text: 'Meet all five disciples at Kingdom Church', dest: () => NPC.john, arrive() { DISC.forEach((d, i) => { const n = d.n, a = -Math.PI / 2 + (i - 2) * 0.45; n.hidden = false; n.x = NPC.john.x + Math.cos(a) * 3.2; n.z = NPC.john.z - 1 + Math.sin(a) * 3.2; n.a = Math.atan2(P.z - n.z, P.x - n.x); n.happy = true; n.model.userData.cheer = true; setTimeout(() => n.model.userData.cheer = false, 5000); }); vfx.confetti(NPC.john.x, NPC.john.z); say('John', 'All five, safe and sound! The flock is together again. Let’s give thanks!', 5500); } },
    ], after() { stalled.hidden = true; DISC.forEach(d => { d.n.swim = false; d.n.y = 0; }); },
    fail() { resetDisc(); } },
  { id: 'bart', replay: true, title: 'Bartimaeus Sees', giver: 'bart',
    talk: [['Bartimaeus', 'Who’s there? I can’t see you. I’ve been blind since I was a boy.'], ['Bartimaeus', 'They say the eye doctors at Mercy Hospital can help people like me, but I can’t find my way there alone.'], ['Bartimaeus', 'Will you walk with me? Slowly, please. Cars frighten me, so I’d rather go on foot.'], ['You', 'Take my arm, Bartimaeus. We’ll go together.']],
    verse: 'Jesus said to him, “Go your way. Your faith has made you well.” Immediately he received his sight.', ref: 'Mark 10:52',
    start() { NPC.bart.model.userData.sit = false; NPC.bart.noCar = true; NPC.bart.speed = 2.6; },
    steps: [
      { text: 'Offer Bartimaeus your arm', npc: 'bart', label: 'Take my arm 🤝', do() { NPC.bart.follow = true; say('Bartimaeus', 'Thank you. Lead on, and tell me when there’s a kerb!'); } },
      { text: () => P.car ? 'Bartimaeus won’t ride in a car. Walk with him!' : 'Walk Bartimaeus to Mercy Hospital, on foot', dest: () => DOORS.hospital, need: ['bart'], arrive() { NPC.bart.follow = false; NPC.bart.happy = true; vfx.sparkle(NPC.bart.x, 1.8, NPC.bart.z, '#ffffff', 40); say('Bartimaeus', 'I can see! I can SEE! The sky… the trees… your face! Praise God!', 5500); NPC.bart.model.userData.cheer = true; setTimeout(() => NPC.bart.model.userData.cheer = false, 6000); } },
    ], after() { NPC.bart.follow = false; NPC.bart.noCar = false; NPC.bart.model.userData.glasses = false; } },
];
const XM = XMAS ? buildChristmas(scene, Wd, T) : null;
if (XMAS) {
  const magiLooks = [{ robe: '#7b2cbf', clothCol: '#ffd60a', skin: '#8d5524', beard: '#d9d9d9' }, { robe: '#c1121f', clothCol: '#f4f1de', skin: '#e0ac69', beard: '#3b2416' }, { robe: '#1d6fb8', clothCol: '#e9c46a', skin: '#5c3a1e', beard: '#141010' }];
  ['caspar', 'melchior', 'balthazar'].forEach((id, i) => mkNPC(id, ['Caspar', 'Melchior', 'Balthazar'][i], 71.5 * T, (55.5 + i * 1.5) * T, { a: Math.PI, speed: 3.3, look: { look: { body: 'm', outfit: 'robe', robeCol: magiLooks[i].robe, hairStyle: 'headcloth', clothCol: magiLooks[i].clothCol, skin: magiLooks[i].skin, beard: true, beardCol: magiLooks[i].beard } } }));
  MISSIONS.push({ id: 'magi', title: 'Follow the Star', giver: 'melchior',
    talk: [['Melchior', 'We have travelled from the East, following a wonderful star.'], ['Caspar', 'It has stopped over Bethlehem, where the King has been born!'], ['Balthazar', 'We bring gifts: gold, frankincense and myrrh. Will you lead us to Him?'], ['You', 'Follow me. It’s at the shepherds’ field in Bethlehem!']],
    verse: 'When they saw the star, they rejoiced with exceedingly great joy. They came into the house and saw the young child with Mary, his mother, and they fell down and worshiped him.', ref: 'Matthew 2:10-11',
    steps: [
      { text: 'Greet the wise men', npc: 'melchior', label: 'Lead the way', do() { for (const id of ['caspar', 'melchior', 'balthazar']) NPC[id].follow = true; say('Caspar', 'Lead on! We will follow you, as we followed the star.'); } },
      { text: 'Lead the three wise men to the stable in Bethlehem', dest: () => XM.stable, need: ['caspar', 'melchior', 'balthazar'], arrive() { ['caspar', 'melchior', 'balthazar'].forEach((id, i) => { release(id, { x: XM.stable.x - 2 + i * 2, z: XM.stable.z + 1.2 }); NPC[id].a = -Math.PI / 2; NPC[id].model.userData.sit = true; }); say('Melchior', 'We have found Him! Glory to God in the highest!', 5000); vfx.sparkle(XM.stable.x, 2, XM.stable.z, '#fff1c4', 40); } },
    ], after() { ['caspar', 'melchior', 'balthazar'].forEach((id, i) => { release(id, { x: XM.stable.x - 2 + i * 2, z: XM.stable.z + 1.2 }); NPC[id].a = -Math.PI / 2; NPC[id].model.userData.sit = true; }); } });
}
function busStop() { const st = (Wd.busStops || []).slice().sort((a, b) => dist(b, DOORS.inn) - dist(a, DOORS.inn)); return st[0] || DOORS.church; }
for (const m of MISSIONS) {
  const b = makeBeam('#ffd46b', 1.8, 45); scene.add(b); giverBeams[m.id] = b;
}
let M = null;
const curStep = () => M ? M.def.steps[M.i] : null;
function startMission(m, replay) { if (RIDES.active) endRides(); if (S.wp && dist(S.wp, NPC[m.giver]) < 12) S.wp = null; M = { def: m, i: 0, data: {}, timer: null, el: 0, replay: !!replay }; m.start && m.start(); enterStep(); banner(m.title, 'Mission started', 'start'); }
function enterStep() { const s = curStep(); M.timer = s.timer ? s.timer * (has('patience') ? 1.3 : 1) : null; s.enter && s.enter(M.data); if (s.timer) toast(`⏱ You have ${s.timer} seconds!`); }
function advance() { M.i++; if (M.i >= M.def.steps.length) completeMission(); else { audio.chime(); enterStep(); } }
function completeMission() {
  const m = M.def, el = M.el, replay = M.replay, first = !done.has(m.id); M = null; done.add(m.id); saveGame(); try { m.after && m.after(); } catch (e) { reportError(e, 'after ' + m.id); }
  const g = replay && !first ? 20 : 50; S.grace += g; S.best = S.best || {}; let rec = '';
  if (TIMED[m.id]) { const prev = S.best[m.id]; if (!prev || el < prev) { S.best[m.id] = el; rec = prev ? `<p class="rec">🏁 New best time: <b>${fmtT(el)}</b> (was ${fmtT(prev)})</p>` : `<p class="rec">🏁 Time: <b>${fmtT(el)}</b></p>`; } else rec = `<p class="rec">🏁 Time: <b>${fmtT(el)}</b> · Best: ${fmtT(prev)}</p>`; }
  saveGame(); audio.passed(); fruitHint(); vfx.confetti(P.x, P.z); vfx.sparkle(P.x, 1.5, P.z, '#ffd46b', 30);
  banner('MISSION PASSED', `+${g} Grace`);
  const after = () => { if (first && done.size === MISSIONS.length) finale(); };
  setTimeout(() => modal(`<h2>${m.title}</h2>${rec}<blockquote>“${m.verse}”<cite>${m.ref} (WEB)</cite></blockquote>${QUIZ[m.id] ? '<p class="small">Take the 3-question Bible quiz for bonus Grace!</p>' : ''}`, QUIZ[m.id] ? [{ label: '📝 Take the quiz', fn: () => runQuiz(m, after) }, { label: 'Later', ghost: true, fn: after }] : [{ label: 'Continue', fn: after }]), 2300);
}
/* ---------------- Bible quizzes, memory verses and the Bible Book ---------------- */
// Quiz: three questions about the story. Each answer right first time earns Grace once.
const gainGrace = g => { S.grace += g; };
function runQuiz(m, then) {
  const qs = QUIZ[m.id]; if (!qs) { then && then(); return; }
  let i = 0, score = 0;
  const ask = () => {
    const q = qs[i];
    modal(`<h2>📝 ${m.title}</h2><p class="small">Question ${i + 1} of ${qs.length}</p><p class="qq">${q.q}</p><div class="qa">${q.a.map((a, k) => `<button class="qbtn" data-a="${k}">${a}</button>`).join('')}</div>`, [{ label: 'Stop quiz', ghost: true, fn: then }], { cls: 'quiz' });
    speakAs('', q.q);
    $('card').querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const k = +b.dataset.a, ok = k === q.c;
      $('card').querySelectorAll('[data-a]').forEach(x => { x.disabled = true; if (+x.dataset.a === q.c) x.classList.add('right'); });
      if (ok) { score++; audio.tone(880, 0.08, 'sine', 0.06); audio.tone(1320, 0.12, 'sine', 0.05, 0.08); } else { b.classList.add('wrong'); audio.tone(220, 0.18, 'square', 0.04); }
      speakAs('', ok ? 'Correct!' : 'The answer is ' + q.a[q.c]);
      setTimeout(() => { i++; if (i < qs.length) ask(); else finish(); }, ok ? 900 : 1700);
    });
  };
  const finish = () => {
    S.quiz = S.quiz || {}; const prev = S.quiz[m.id] || 0, gain = Math.max(0, score - prev) * 10;
    if (score > prev) S.quiz[m.id] = score; if (gain) gainGrace(gain); saveGame();
    const mv = memVerse(m), msg = score === 3 ? 'Perfect! 🌟' : score === 2 ? 'Great job!' : score === 1 ? 'Good try!' : 'Keep learning!';
    modal(`<h2>${msg}</h2><p class="qscore">${'⭐'.repeat(score)}${'☆'.repeat(qs.length - score)} &nbsp; ${score}/${qs.length}</p>${gain ? `<p class="rec">+${gain} Grace</p>` : ''}<h3 class="sub">Memory verse</h3><blockquote>“${mv.text}”<cite>${mv.ref} (WEB)</cite></blockquote>`,
      [{ label: '🧩 Learn this verse', fn: () => verseGame(m, then) }, { label: 'Done', ghost: true, fn: then }]);
    speakAs('', msg);
  };
  ask();
}
// Verse game: tap the words in the right order to build the memory verse.
function verseGame(m, then) {
  const mv = memVerse(m), words = mv.text.split(/\s+/);
  const order = words.map((w, k) => ({ w, k })).sort(() => Math.random() - 0.5);
  let next = 0, slips = 0;
  modal(`<h2>🧩 Learn the verse</h2><p class="small">Tap the words in the right order. ${mv.ref}</p><div class="vbuilt" id="vb"></div><div class="vwords">${order.map(o => `<button class="vw" data-k="${o.k}">${o.w}</button>`).join('')}</div>`,
    [{ label: '🔊 Hear it', ghost: true, keep: true, fn: () => speakAs('', mv.text + '. ' + mv.ref.replace(':', ', verse ')) }, { label: 'Close', ghost: true, fn: then }], { cls: 'quiz' });
  $('card').querySelectorAll('.vw').forEach(b => b.onclick = () => {
    const k = +b.dataset.k;
    if (words[k] === words[next]) { // repeated words can go in any of their places
      b.disabled = true; b.classList.add('used'); $('vb').textContent += (next ? ' ' : '') + words[next]; next++; audio.tone(600 + next * 25, 0.05, 'sine', 0.04);
      if (next === words.length) {
        S.learned = S.learned || {}; const first = !S.learned[m.id]; S.learned[m.id] = true; if (first) gainGrace(15); saveGame();
        vfx.sparkle(P.x, 1.6, P.z, '#ffd46b', 24); audio.passed();
        setTimeout(() => modal(`<h2>You learned it! 🎉</h2><blockquote>“${mv.text}”<cite>${mv.ref} (WEB)</cite></blockquote>${first ? '<p class="rec">+15 Grace</p>' : ''}${slips ? '' : '<p class="small">No mistakes!</p>'}`, [{ label: 'Continue', fn: then }]), 500);
        speakAs('', mv.text);
      }
    } else { slips++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); audio.tone(200, 0.12, 'square', 0.03); }
  });
}
// Bible Book: every verse from finished missions, with its quiz and verse game.
function bibleBook() {
  const got = MISSIONS.filter(m => done.has(m.id) && QUIZ[m.id]), learned = got.filter(m => S.learned && S.learned[m.id]).length;
  const rows = MISSIONS.filter(m => QUIZ[m.id]).map(m => {
    if (!done.has(m.id)) return `<div class="bb lock"><b>🔒 ${m.title}</b><span class="small">Finish this mission to unlock</span></div>`;
    const mv = memVerse(m), q = (S.quiz && S.quiz[m.id]) || 0;
    return `<div class="bb"><b>${S.learned && S.learned[m.id] ? '✅' : '📜'} ${m.title}</b><span class="bbv">“${mv.text}” <i>${mv.ref}</i></span><span class="bbs">${'⭐'.repeat(q)}${'☆'.repeat(3 - q)}</span><span class="bbb"><button class="chip" data-bq="${m.id}">📝 Quiz</button><button class="chip" data-bv="${m.id}">🧩 Learn</button><button class="chip" data-bh="${m.id}">🔊</button></span></div>`;
  }).join('');
  modal(`<h2>📖 Bible Book</h2><p class="small">${got.length} verse${got.length === 1 ? "" : "s"} collected · ${learned} learned · finish missions to collect more.</p><div class="bblist">${rows}</div>`, [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, { label: 'Done' }], { cls: 'menu' });
  const back = () => bibleBook(), byId = id => MISSIONS.find(m => m.id === id);
  $('card').querySelectorAll('[data-bq]').forEach(b => b.onclick = () => runQuiz(byId(b.dataset.bq), back));
  $('card').querySelectorAll('[data-bv]').forEach(b => b.onclick = () => verseGame(byId(b.dataset.bv), back));
  $('card').querySelectorAll('[data-bh]').forEach(b => b.onclick = () => { const mv = memVerse(byId(b.dataset.bh)); speakAs('', mv.text + '. ' + mv.ref.replace(':', ', verse ')); });
}
const TIMED = { race: 1, ambulance: 1, noah: 1, wall: 1 };
const fmtT = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function finale() { modal(`<h2>Well done, good and faithful servant!</h2><p>You’ve finished every story mission in Kingdom Streetz. Keep exploring: find all 12 hidden scrolls, give Good Neighbour rides, and help anyone with a bubble over their head.</p><blockquote>“…because you did it to one of the least of these my brothers, you did it to me.”<cite>Matthew 25:40 (WEB)</cite></blockquote>`, [{ label: 'Keep exploring' }]); }
function failMission() { const s = curStep(), m = M.def; M = null; s.fail && s.fail(); m.fail && m.fail(); m.cool = true; audio.fail(); banner('MISSION FAILED', 'Try again', 'fail'); }
const withPlayer = n => n.riding || n.carried || (!P.car && dist(n, P) < 10);
// In a boat, if the pier is between you and the target, guide the player round the end of the pier first.
function segHitsBox(ax, az, bx, bz, x0, z0, x1, z1) {
  for (let k = 0; k <= 24; k++) { const t = k / 24, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (x > x0 && x < x1 && z > z0 && z < z1) return true; }
  return false;
}
function objective() {
  let o = objective0();
  // heading somewhere on land while in a boat: sail back to the pier first
  if (o && o.tgt && P.car && P.car.boat && !inSea(o.tgt.x, o.tgt.z, 0) && !onPier(o.tgt.x, o.tgt.z, 0) && dist(P.car, o.tgt) > 25) o = Object.assign({}, o, { tgt: PIER_END, via: true, text: o.text + ' (sail back to the pier first)' });
  if (o && o.tgt && P.car && P.car.boat && segHitsBox(P.car.x, P.car.z, o.tgt.x, o.tgt.z, PIER.x0 - 1.5, PIER.z0 - 2, PIER.x1 + 1.5, PIER.z1 + 1.5)) {
    const c = P.car, mid = (PIER.x0 + PIER.x1) / 2, sideOf = x => x > mid ? PIER.x1 + 7 : PIER.x0 - 7;
    const v = c.z < PIER.z1 + 5 ? { x: sideOf(c.x), z: PIER.z1 + 10 } : { x: sideOf(o.tgt.x), z: PIER.z1 + 10 };
    o = Object.assign({}, o, { tgt: v, via: true });
  }
  return o;
}
function objective0() {
  if (!M) {
    if (EV) return evObjective();
    if (RIDES.active && RIDES.fare) return RIDES.state === 'pickup' ? { text: 'Pick up the person waving 🙋', tgt: RIDES.fare, title: 'Good Neighbour Rides', ride: 1 } : { text: `Drive them to ${RIDES.destName}`, tgt: RIDES.dest, title: 'Good Neighbour Rides', ride: 1 };
    if (S.wp) return { text: S.wp.label ? `Head to ${S.wp.label}` : 'Head to your waypoint 📍', tgt: S.wp, title: 'GPS', wp: 1 };
    return null;
  }
  const s = curStep(), title = M.def.title;
  if (s.dest) { for (const id of s.need || []) { const n = NPC[id]; if (!withPlayer(n)) return { text: `Go back for ${n.name}${P.car ? ' (stop beside them)' : ''}`, tgt: n, title }; } return { text: typeof s.text === 'function' ? s.text(M.data) : s.text, tgt: s.dest(), title }; }
  if (s.many) { for (const id of s.need || []) { const n = NPC[id]; if (!withPlayer(n)) return { text: `Go back for ${n.name}${P.car ? ' (stop beside them)' : ''}`, tgt: n, title }; } if (s.boat && !(P.car && P.car.boat)) return { text: s.text(M.data), tgt: harbourBoat, title }; let best = null, bd = 1e9; for (const n of s.many()) { const d = dist(n, P); if (d < bd) { bd = d; best = n; } } return { text: s.text(M.data), tgt: best, title }; }
  if (s.custom) return { text: typeof s.text === 'function' ? s.text(M.data) : s.text, tgt: s.target(M.data), next: s.next && s.next(M.data), title };
  return { text: typeof s.text === 'function' ? s.text(M.data) : s.text, tgt: NPC[s.npc], title };
}

/* ---------------- Good Neighbour Rides (side mission) ---------------- */
const DOOR_NAMES = { father: "the Father's House", bakery: 'the Bakery', school: 'Kingdom Academy', church: 'Kingdom Church', hospital: 'Mercy Hospital', widowh: "Naomi's House", inn: 'the Good Rest Inn' };
const RIDES = { active: false, fare: null, state: 'none', dest: null, destName: '', wait: 0 };
function toggleRides() {
  if (M) { toast('Finish your current mission first.'); return; }
  if (!P.car || !P.car.own || P.car.boat) { toast('Get in your own car first.'); return; }
  if (RIDES.active) { endRides(); toast('Good Neighbour Rides ended.'); return; }
  RIDES.active = true; banner('GOOD NEIGHBOUR RIDES', 'Give free lifts to people waving 🙋', 'start'); spawnFare();
}
function spawnFare() {
  const c = CURBS.filter(p => { const d = dist(p, P); return d > 45 && d < 170; });
  const p = pick(c.length ? c : CURBS);
  const model = makePerson(); scene.add(model);
  const bub = makeBubble('🙋', '#9cffb5'); bub.position.y = 2.9; model.add(bub);
  RIDES.fare = { x: p.x, z: p.z, a: 0, model }; RIDES.state = 'pickup';
}
function removeFare() { if (RIDES.fare) { scene.remove(RIDES.fare.model); RIDES.fare = null; } }
function endRides() {
  if (RIDES.state === 'drop' && RIDES.fare) { RIDES.fare.x = P.x + 2; RIDES.fare.z = P.z; toast('“Thanks anyway, I’ll walk from here!”'); }
  removeFare(); RIDES.active = false; RIDES.state = 'none'; rideBeam.visible = false;
}
function updateRides(dt) {
  if (!RIDES.active) return;
  if (!P.car) { endRides(); return; }
  const f = RIDES.fare; if (!f) { RIDES.wait -= dt; if (RIDES.wait <= 0) spawnFare(); return; }
  const sp = Math.abs(P.speed);
  if (RIDES.state === 'pickup') {
    f.a = Math.atan2(P.z - f.z, P.x - f.x);
    if (dist(P, f) < 7 && sp < 3) {
      f.model.visible = false; RIDES.state = 'drop';
      const opts = Object.keys(DOORS).filter(k => dist(DOORS[k], P) > 90);
      const k = pick(opts.length ? opts : Object.keys(DOORS)); RIDES.dest = DOORS[k]; RIDES.destName = DOOR_NAMES[k];
      audio.pickup(); toast(`“Thank you! Could you take me to ${RIDES.destName}?”`);
    }
  } else if (RIDES.state === 'drop') {
    f.x = P.x; f.z = P.z;
    if (dist(P, RIDES.dest) < 9 && sp < 3.5) {
      S.rides++; S.deeds++; addGrace(has('goodness') ? 20 : 10, P); audio.chime(); dailyEvent('ride');
      toast(pick(['“God bless you!”', '“You’re a true neighbour!”', '“That was so kind, thank you!”', '“Free? Really? Thank you!”']) + `  (Rides: ${S.rides})`);
      removeFare(); RIDES.state = 'wait'; RIDES.wait = 2.5;
    }
  }
}

/* ---------------- deeds for random people ---------------- */
const NEEDS = [
  { e: '🛍️', t: 'You carried her heavy shopping bags home.' }, { e: '💧', t: 'You gave a cup of cold water. (Matthew 10:42)' },
  { e: '🙏', t: 'You stopped and prayed with him.' }, { e: '🚲', t: 'You helped fix his bicycle chain.' },
  { e: '🥪', t: 'You shared your lunch.' }, { e: '🗺️', t: 'You gave directions and walked her there.' },
  { e: '💬', t: 'You spoke a kind, encouraging word. (Proverbs 16:24)' }, { e: '📄', t: 'You helped pick up all his dropped papers.' },
  { e: '😢', t: 'You sat with her and listened. (Romans 12:15)' }, { e: '🔑', t: 'You helped him find his lost keys.' },
];
function helpPed(p) { vfx.sparkle(p.x, 1.6, p.z); toast(p.needy.t); p.needy = null; p.bubble.visible = false; S.deeds++; addGrace(has('love') ? 10 : 5, p); audio.chime(); dailyEvent('deed'); }

/* ---------------- input ---------------- */
const keys = {}; let actionQ = false;
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase(); if (keys[k]) { if (k.startsWith('arrow') || k === ' ') e.preventDefault(); return; }
  keys[k] = true; audio.init();
  if (!playing) return;
  if (photo.on) { if (k === 'escape') closePhoto(); if (k === ' ' || k === 'enter') photo.shot = true; return; }
  if (garaging) { if (k === 'escape') closeGarage(); return; }
  if (cine) { if (k === 'e' || k === 'enter' || k === ' ') { e.preventDefault(); if (cineLast()) endCine(0); else advanceCine(); } if (k === 'escape') endCine(cine.choices.length - 1); return; }
  if (bigOpen) { if (k === 'm' || k === 'escape') closeBig(); return; }
  if (k === 'm' && !paused) { openBig(); return; }
  if (k === 'escape' || k === 'p') { if ($('modal').classList.contains('hide')) pauseMenu(); else if (paused && $('card').classList.contains('menu')) closeModal(); }
  if (paused) return;
  if (k === 'e' || k === 'f' || k === 'enter') { actionQ = true; e.preventDefault(); }
  if (k === 'h') audio.horn(); if (k === 'g' && settings.autoDrive !== false) toggleAuto(); if (k === 'x' && playing && !paused) toggleEmotes();
  if (k === 'r') nextStation();
  if (k === 't') toggleRides();
  if (k === 'y' && online.state === 'online') toggleQuick();
  if (k === 'o') onlineMenu();
  if (k === 'c') cam.lastDrag = -99;
  if (k === ' ' && !P.car) doJump();
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const joy = { id: null, bx: 0, by: 0, x: 0, y: 0 }, look = { id: null, lx: 0, ly: 0 };
const cv = $('c');
cv.addEventListener('pointerdown', e => {
  audio.init(); if (paused && !photo.on && !garaging) return;
  if (!photo.on && !garaging && e.pointerType !== 'mouse' && (settings.lefty ? e.clientX > innerWidth * 0.55 : e.clientX < innerWidth * 0.45) && joy.id === null) {
    joy.id = e.pointerId; joy.bx = e.clientX; joy.by = e.clientY; joy.x = joy.y = 0;
    const jb = $('joy'); jb.style.left = e.clientX + 'px'; jb.style.top = e.clientY + 'px'; jb.classList.add('on'); $('knob').style.transform = 'translate(-50%,-50%)';
  } else if (look.id === null) { look.id = e.pointerId; look.lx = e.clientX; look.ly = e.clientY; }
  try { cv.setPointerCapture(e.pointerId); } catch (_) { }
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId === joy.id) {
    let dx = e.clientX - joy.bx, dy = e.clientY - joy.by; const m = Math.hypot(dx, dy), RR = 56;
    if (m > RR) { dx *= RR / m; dy *= RR / m; } joy.x = dx / RR; joy.y = dy / RR;
    $('knob').style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  } else if (e.pointerId === look.id) {
    const sens = (e.pointerType === 'mouse' ? 0.006 : 0.008) * (settings.sens || 1);
    cam.yaw += (e.clientX - look.lx) * sens; cam.pitch = clamp(cam.pitch + (e.clientY - look.ly) * 0.005 * (settings.sens || 1) * (settings.invert ? -1 : 1), 0.05, 1.25);
    look.lx = e.clientX; look.ly = e.clientY; cam.lastDrag = performance.now() / 1000;
  }
});
const endPtr = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; $('joy').classList.remove('on'); } if (e.pointerId === look.id) look.id = null; };
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('wheel', e => { if (photo.on) photo.r = clamp(photo.r * (e.deltaY > 0 ? 1.1 : 0.9), 2.2, 40); else cam.zoom = clamp(cam.zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.55, 1.8); e.preventDefault(); }, { passive: false });
function nextStation() { const i = STATIONS.findIndex(x => x.id === audio.station); const st = STATIONS[(i + 1) % STATIONS.length]; audio.station = st.id; audio.radioOn = st.id !== 'off'; settings.station = st.id; store.set('ks-settings', settings); toast('📻 ' + st.name + (st.sub ? ' · ' + st.sub : ''), 1800); }
const hold = {};
for (const id of ['act', 'brake', 'horn', 'jump', 'rides', 'menuBtn', 'autoBtn', 'emoBtn']) {
  const el = $(id);
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); audio.init(); hold[id] = true;
    if (id === 'act') actionQ = true; if (id === 'horn') audio.horn(); if (id === 'jump' && !P.car) doJump();
    if (id === 'rides') toggleRides(); if (id === 'menuBtn' && playing && !paused) pauseMenu(); if (id === 'autoBtn') toggleAuto(); if (id === 'emoBtn') toggleEmotes();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => hold[id] = false);
}
function input() {
  let x = 0, y = 0;
  if (keys.a || keys.arrowleft) x--; if (keys.d || keys.arrowright) x++; if (keys.w || keys.arrowup) y--; if (keys.s || keys.arrowdown) y++;
  if (joy.id !== null && Math.hypot(joy.x, joy.y) > 0.12) { x = joy.x; y = joy.y; }
  return { x, y, run: keys.shift || Math.hypot(joy.x, joy.y) > 0.92, brake: keys[' '] || hold.brake };
}

/* ---------------- camera ---------------- */
const cam = { yaw: 0, pitch: 0.3, dist: 6, zoom: 1, lastDrag: -99, shake: 0, tx: P.x, ty: 1.5, tz: P.z };

/* ---------------- actions ---------------- */
function enterCar(c) {
  audio.door(); P.car = c; P.model.visible = !!c.boat; halo.visible = false; c.m.add(headSpot); c.m.add(headSpot.target); audio.init();
  for (const n of npcs) if (n.follow && !n.carried && !n.noCar && dist(n, P) < 12) n.riding = true;
  cam.lastDrag = -99;
}
function boatExitSpot(c) {
  for (const r of [2.4, 3.4, 4.6]) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; if (!blocked(x, z, 0.4)) return { x, z }; }
  return null;
}
function exitCar() {
  if (P.car && P.car.boat) {
    const c = P.car; let sp = boatExitSpot(c);
    if (!sp && (S.waterWalk || waterMission)) { const a = c.a + Math.PI / 2; sp = { x: c.x + Math.cos(a) * 2.2, z: c.z + Math.sin(a) * 2.2 }; P.faith = Math.max(P.faith, 60); toast('You step out onto the water… keep moving, eyes up! 🌊', 3500); }
    if (!sp) { toast('Sail to the pier or the beach to get out.', 2500); return; }
    audio.door(); P.x = sp.x; P.z = sp.z; c.vx = c.vz = 0; P.speed = 0; P.car = null; P.model.visible = true; P.model.userData.sit = false; halo.visible = true;
    let k = 0; for (const n of npcs) if (n.riding && !n.carried) { n.riding = false; const q = boatExitSpot(c) || sp; n.x = q.x + (k % 2) * 0.8; n.z = q.z + Math.floor(k / 2) * 0.8; n.model.userData.sit = false; n.swim = false; k++; }
    return;
  }
  audio.door(); const c = P.car, s = Math.sin(c.a), co = Math.cos(c.a); let ok = false;
  for (const [ox, oz] of [[s, -co], [-s, co], [-co, -s], [co, s]]) { const x = c.x + ox * 2.2, z = c.z + oz * 2.2; if (!blocked(x, z, 0.4)) { P.x = x; P.z = z; ok = true; break; } }
  if (!ok) { P.x = c.x; P.z = c.z; }
  c.vx = c.vz = c.v = 0; P.speed = 0; P.car = null; P.model.visible = true; halo.visible = true;
  let k = 0; for (const n of npcs) if (n.riding && !n.carried) { n.riding = false; const a = c.a + Math.PI / 2 + (k++) * 0.9; n.x = c.x + Math.cos(a) * 2.4; n.z = c.z + Math.sin(a) * 2.4; if (blocked(n.x, n.z, 0.4)) { n.x = P.x; n.z = P.z; } }
  for (const n of npcs) if (n.carried) n.riding = false;
}
function candidate() {
  const s = curStep();
  if (s && s.act) { const a = s.act(M.data); if (a) return a; }
  if (P.car && P.car.boat && canFishHere() && !(s && s.many && s.boat)) return fishing.on ? { label: fishing.bite > 0 ? 'Reel in! 🎣' : 'Reel in', fn: reelIn } : { label: 'Fish 🎣', fn: startFishing };
  if (P.car && P.car.boat && s && s.many && s.boat && Math.abs(P.speed) < 5.5) for (const n of s.many()) if (dist(n, P) < 7) return { label: s.label, fn: () => { s.do(n, M.data); if (s.done(M.data)) advance(); } };
  if (P.car) return Math.abs(P.speed) < (P.car.boat ? 3 : 7) ? (P.car.boat ? (boatExitSpot(P.car) || S.waterWalk || waterMission ? { label: boatExitSpot(P.car) ? 'Get out' : 'Step onto the water', fn: exitCar } : null) : { label: 'Exit car', fn: exitCar }) : null;
  if (s && s.npc) { const n = NPC[s.npc]; if (!n.follow && !n.hidden && dist(n, P) < 2.8) return { label: s.label, fn: () => { s.do(M.data); advance(); } }; }
  if (s && s.many && !s.boat && (s.need || []).every(id => withPlayer(NPC[id]))) for (const n of s.many()) if (dist(n, P) < 2.8) return { label: s.label, fn: () => { s.do(n, M.data); if (s.done(M.data)) advance(); } };
  const ec = evCandidate(); if (ec) return ec;
  const gc = gardenCandidate(); if (gc) return gc;
  if (!M && dist(P, NPC.noah) < 3 && !NPC.noah.hidden) return { label: S.pet ? 'Puppy options 🐶' : 'Adopt a puppy 🐶', fn: adoptMenu };
  if (canFishHere()) return fishing.on ? { label: fishing.bite > 0 ? 'Reel in! 🎣' : 'Reel in', fn: reelIn } : { label: 'Fish 🎣', fn: startFishing };
  if (XMAS && XM && !S.knelt && dist(P, XM.stable) < 4) return { label: 'Kneel & worship', fn: () => { S.knelt = true; verseCard('For there is born to you today, in David’s city, a Savior, who is Christ the Lord.', 'Luke 2:11', 8000); addGrace(25, P); vfx.sparkle(XM.stable.x, 1.5, XM.stable.z, '#fff1c4', 30); audio.passed(); } };
  for (const p of peds) if (p.needy && !p.down && dist(p, P) < 2.6) return { label: 'Help ' + p.needy.e, fn: () => helpPed(p) };
  for (const c of cars) if (c.boat && !c.hidden && dist(c, P) < 5) return c.own ? { label: 'Board boat ⛵', fn: () => enterCar(c) } : { label: 'Board boat', fn: () => toast(`That’s ${c.name}. Ask before you borrow it!`, 2500) };
  for (const c of cars) if (!c.ai && !c.boat && !c.hidden && dist(c, P) < 4.3) return c.own ? { label: 'Enter car', fn: () => enterCar(c) } : { label: 'Take car', fn: () => toast(c === coachCar ? '“You shall not steal.” (Exodus 20:15) Ask Coach Paul first! 😄' : '“You shall not steal.” (Exodus 20:15) Use your own blue car! 😄', 3500) };
  for (const c of cars) if (c.ai && dist(c, P) < 3.2) return { label: 'Take car', fn: () => toast('“You shall not steal.” (Exodus 20:15) Use your own blue car! 😄', 3500) };
  return null;
}

/* ---------------- movement helpers ---------------- */
function moveEnt(e, dx, dz, r) { let hit = false; if (!blocked(e.x + dx, e.z, r)) e.x += dx; else hit = true; if (!blocked(e.x, e.z + dz, r)) e.z += dz; else hit = true; return hit; }
function carBlocked(x, z, a, len) {
  const c = Math.cos(a), s = Math.sin(a), hl = len / 2 - 0.25, hw = 0.82;
  for (const [f, l] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw], [0, hw], [0, -hw], [hl, 0]]) { if (blocked(x + c * f - s * l, z + s * f + c * l, 0.12)) return true; }
  return false;
}
const circles = c => { const co = Math.cos(c.a), s = Math.sin(c.a), o = c.len / 2 - 1; return [{ x: c.x + co * o, z: c.z + s * o }, { x: c.x - co * o, z: c.z - s * o }]; };

/* ---------------- update ---------------- */
let hour = settings.time === 'night' ? 22 : settings.time === 'day' ? 11 : (S.hour || 8);
let lightT = 0, phase = '', crashCool = 0, needyT = 2, sheepHint = false, cand = null, night = 0, saveT = 0;
function lightPhase(t) { t %= 26; return t < 10 ? 'ewG' : t < 12.5 ? 'ewY' : t < 13 ? 'allR' : t < 23 ? 'nsG' : t < 25.5 ? 'nsY' : 'allR'; }
const goFor = (d, toC) => { const ax = d % 2 === 0 ? 'ew' : 'ns'; return phase === ax + 'G' || (phase === ax + 'Y' && toC < 7.5); };

let kbMove = false;
function updatePlayerFoot(dt, iv) {
  FLAGS.waterWalk = canWaterWalk();
  const mag = Math.min(1, Math.hypot(iv.x, iv.y));
  let sp = 0;
  if (joy.id === null && mag > 0.1) {
    // keyboard: arrow keys turn the character and walk forward/back; camera follows behind
    kbMove = true; P.a += iv.x * 2.9 * dt;
    const f = -iv.y;
    if (Math.abs(f) > 0.1) { const dir = f > 0 ? 1 : -0.55; sp = (iv.run && f > 0 ? 7.6 : 4.3) * Math.abs(dir) * (has('joy') ? 1.2 : 1); moveEnt(P, Math.cos(P.a) * sp * dt * Math.sign(dir), Math.sin(P.a) * sp * dt * Math.sign(dir), 0.38); if (P.y === 0) { P.stepT = (P.stepT || 0) - dt * sp; if (P.stepT <= 0) { audio.step(); P.stepT = 1.6; } } }
  } else if (mag > 0.1) {
    kbMove = false;
    const fx = Math.cos(cam.yaw), fz = Math.sin(cam.yaw), rx = -fz, rz = fx;
    let mx = fx * -iv.y + rx * iv.x, mz = fz * -iv.y + rz * iv.x; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    sp = (iv.run ? 7.6 : 4.3) * (joy.id !== null ? Math.max(0.45, mag) : 1) * (has('joy') ? 1.2 : 1);
    const ta = Math.atan2(mz, mx); P.a += clamp(angDiff(ta, P.a), -12 * dt, 12 * dt);
    moveEnt(P, mx * sp * dt, mz * sp * dt, 0.38);
    if (P.y === 0) { P.stepT = (P.stepT || 0) - dt * sp; if (P.stepT <= 0) { audio.step(); P.stepT = 1.6; } }
  }
  P.speed = sp; distAcc.walk += sp * dt; if (distAcc.walk > 25) { dailyEvent('walk', Math.floor(distAcc.walk)); distAcc.walk = 0; }
  FLAGS.waterWalk = false;
  // walking on water: faith drains when you stand still or the storm roars, refills on land
  const onWater = tileAt(P.x, P.z) === SEA_T; P.onWater = onWater;
  if (onWater) {
    const drain = (sp < 0.6 ? 9 : 1.6) + weather.rain * 3.5 - (has('faith') ? 0.8 : 0);
    P.faith = Math.max(0, P.faith - drain * dt);
    if (sp > 0.6 && Math.random() < dt * 6) SEAW.foam(P.x, P.z, 0.25, 1.4, 1);
    for (const o of ORBS) if (!o.got && Math.hypot(o.x - P.x, o.z - P.z) < 2) { o.got = true; o.s.visible = false; P.faith = Math.min(100, P.faith + 35); audio.chime(); floatAt(P, '✨ Courage!'); vfx.sparkle(o.x, 1.2, o.z, '#ffe9a8', 16); }
    if (P.faith <= 0) { sinkT += dt; if (sinkT > 0.8) { sinkT = 0; sink(); return; } } else sinkT = 0;
  } else P.faith = Math.min(100, P.faith + 30 * dt);
  if (P.jumpT > 0) { P.jumpT -= dt; if (P.jumpT <= 0) { P.jumpT = 0; P.model.userData.crouch = false; P.vy = 5.6; P.dbl = false; audio.noise(0.06, 500, 0.05, 'lowpass'); } }
  { const wasUp = P.y > 0, vy0 = P.vy; P.vy -= (P.vy > 0 ? 13.5 : 19) * dt; P.y = Math.max(0, P.y + P.vy * dt);
    if (P.y === 0) { if (wasUp) { if (vy0 < -3) cam.shake = Math.max(cam.shake || 0, 0.08); P.dbl = false; if (!P.onWater) for (let k = 0; k < 4; k++) vfx.dust(P.x + (Math.random() - 0.5) * 0.8, P.z + (Math.random() - 0.5) * 0.8); audio.step(); } P.vy = 0; } }
  for (const c of cars) if (!c.hidden) for (const k of circles(c)) { const d = Math.hypot(P.x - k.x, P.z - k.z); if (d < 1.5 && d > 0.001) moveEnt(P, (P.x - k.x) / d * (1.5 - d), (P.z - k.z) / d * (1.5 - d), 0.38); }
}
function updatePlayerCar(dt, iv) {
  const c = P.car;
  if (c.boat) { updateBoat(c, dt, iv); return; }
  const fx = Math.cos(c.a), fz = Math.sin(c.a), rx = -fz, rz = fx;
  let fwd = c.vx * fx + c.vz * fz, lat = c.vx * rx + c.vz * rz;
  const thr = -iv.y, steerIn = iv.x, hb = iv.brake;
  const SC = has('self');
  if (thr > 0.05) { if (fwd < -0.5) fwd += 22 * dt * thr; else fwd += 11 * thr * dt * Math.max(0.15, 1 - fwd / (SC ? 38 : 34)); }
  else if (thr < -0.05) { if (fwd > 0.5) fwd -= (SC ? 31 : 24) * dt * -thr; else fwd = Math.max(-10, fwd - 7 * dt * -thr); }
  else { fwd -= fwd * 0.3 * dt; fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), 1.4 * dt); }
  if (hb) fwd -= fwd * 2.2 * dt;
  const slip = Math.abs(lat);
  lat *= Math.exp(-(hb ? 1.4 : SC ? 13 : 9) * (1 - weather.wet * 0.3) * dt);
  const skidding = (slip > 2.2 && Math.abs(fwd) > 5) || (hb && Math.abs(fwd) > 6) || (thr < -0.05 && fwd > 11);
  audio.screech(skidding ? Math.min(1, (slip + Math.abs(fwd) * 0.1) / 8) : 0);
  c.fxT -= dt;
  if (c.fxT <= 0) {
    c.fxT = 0.035; const co = Math.cos(c.a), sn = Math.sin(c.a), rb = -(c.len / 2 - 0.85);
    if (skidding) { for (const sd of [-0.85, 0.85]) vfx.addSkid(c.x + co * rb - sn * sd, c.z + sn * rb + co * sd, c.a); if (Math.random() < 0.5) vfx.smoke(c.x + co * rb, c.z + sn * rb, 1); }
    const tt = tileAt(c.x, c.z); if ((tt === GR || tt === MUD || tt === TR) && Math.abs(fwd) > 6 && Math.random() < 0.6) vfx.dust(c.x + co * rb, c.z + sn * rb);
  }
  c.steer += (steerIn - c.steer) * Math.min(1, dt * 7);
  const maxS = 0.58 - Math.min(0.33, Math.abs(fwd) / 85);
  const yaw = (fwd / 2.7) * Math.tan(c.steer * maxS) * (hb ? 1.45 : 1);
  const na = c.a + yaw * dt;
  if (!carBlocked(c.x, c.z, na, c.len)) c.a = na;
  const nfx = Math.cos(c.a), nfz = Math.sin(c.a);
  let vx = nfx * fwd - nfz * lat, vz = nfz * fwd + nfx * lat;
  const sp0 = Math.hypot(vx, vz); let hit = false;
  if (!carBlocked(c.x + vx * dt, c.z, c.a, c.len)) c.x += vx * dt; else { vx *= -0.25; hit = true; }
  if (!carBlocked(c.x, c.z + vz * dt, c.a, c.len)) c.z += vz * dt; else { vz *= -0.25; hit = true; }
  if (hit && sp0 > 7) { audio.bump(); cam.shake = Math.min(1, sp0 / 25); }
  for (const o of cars) {
    if (o === c || o.hidden) continue;
    if (Math.abs(o.x - c.x) > 7 || Math.abs(o.z - c.z) > 7) continue;
    for (const a of circles(c)) for (const b of circles(o)) {
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < 2.1 && d > 0.001) {
        const nx = (a.x - b.x) / d, nz = (a.z - b.z) / d, pen = 2.1 - d;
        if (!carBlocked(c.x + nx * pen, c.z + nz * pen, c.a, c.len)) { c.x += nx * pen; c.z += nz * pen; }
        const vn = vx * nx + vz * nz; if (vn < 0) { vx -= 1.4 * vn * nx; vz -= 1.4 * vn * nz; }
        if (sp0 > 6 && crashCool <= 0) { audio.bump(); cam.shake = 0.7; crashCool = 2; if (o.ai) { toast(`Crash!${penalty(2)} Love your neighbour: drive gently.`, 2400); } }
      }
    }
  }
  c.vx = vx; c.vz = vz; P.speed = fwd; P.x = c.x; P.z = c.z; P.a = c.a;
  distAcc.drive += Math.abs(fwd) * dt; if (distAcc.drive > 50) { dailyEvent('drive', Math.floor(distAcc.drive)); distAcc.drive = 0; }
  const acc = (fwd - c.prevFwd) / Math.max(dt, 0.001); c.prevFwd = fwd;
  c.pitch += (clamp(acc * 0.005, -0.06, 0.045) - c.pitch) * Math.min(1, dt * 6);
  c.roll += (clamp(-c.steer * Math.abs(fwd) * 0.0045 - lat * 0.01, -0.07, 0.07) - c.roll) * Math.min(1, dt * 6);
  audio.engine(true, fwd, Math.max(0, thr));
  c.m.userData.tail.emissiveIntensity = (hb || (thr < -0.05 && fwd > 0.5)) ? 3 : 0.3 + night * 1.2;
}
function boatBlocked(x, z, a, len) {
  const co = Math.cos(a), sn = Math.sin(a), hl = len / 2;
  for (const [f, l] of [[hl, 0], [-hl, 0], [0, 1.1], [0, -1.1], [hl * 0.5, 0.9], [hl * 0.5, -0.9]]) { const px = x + co * f - sn * l, pz = z + sn * f + co * l; if (!inSea(px, pz, 1) || onPier(px, pz, 0.6)) return true; }
  return false;
}
let lastObj = null;
function updateBoat(c, dt, iv) {
  let fwd = c.vx * Math.cos(c.a) + c.vz * Math.sin(c.a), lat = -c.vx * Math.sin(c.a) + c.vz * Math.cos(c.a);
  const thr = -iv.y, storm = weather.rain;
  // Gentle, easy-to-control boat: lower top speed, water drag that stops you when you let go,
  // and an automatic slow-down near the current mission target so pickups are easy.
  const tg = lastObj && lastObj.tgt && lastObj.tgt !== c && !lastObj.tgt.riding && !lastObj.wp && !lastObj.via ? lastObj.tgt : null, dT = tg ? Math.hypot(tg.x - c.x, tg.z - c.z) : 1e9;
  const top = dT < 16 ? lerp(4.5, 9, clamp((dT - 6) / 10, 0, 1)) : (has('self') ? 12 : 10);
  if (thr > 0.05) fwd += 5.2 * thr * dt * Math.max(0, 1 - fwd / top); else if (thr < -0.05) fwd = Math.max(-3.5, fwd - 5 * dt * -thr);
  if (fwd > top) fwd = lerp(fwd, top, Math.min(1, dt * 2.5));
  fwd -= fwd * ((thr > 0.05 ? 0.05 : 0.9) + (iv.brake ? 2.8 : 0)) * dt; if (Math.abs(fwd) < 0.05 && Math.abs(thr) < 0.05) fwd = 0;
  lat *= Math.exp(-4.5 * dt);
  c.steer += (iv.x - c.steer) * Math.min(1, dt * 6);
  const turn = c.steer * 1.05 * clamp(Math.abs(fwd) / 4, 0.45, 1) * (fwd < -0.2 ? -1 : 1);
  const na = c.a + turn * dt;
  if (!boatBlocked(c.x, c.z, na, c.len)) c.a = na;
  else if (Math.abs(turn) > 0.05) { // ease away from the pier or shore so the boat can still turn
    for (let k = 0; k < 8; k++) { const ang = k / 8 * Math.PI * 2, nx = c.x + Math.cos(ang) * 0.12, nz = c.z + Math.sin(ang) * 0.12; if (!boatBlocked(nx, nz, na, c.len) && !boatBlocked(nx, nz, c.a, c.len)) { c.x = nx; c.z = nz; c.a = na; break; } }
  }
  // storm pushes the boat around
  const gust = storm * Math.sin(performance.now() / 1300) * 0.8;
  let vx = Math.cos(c.a) * fwd - Math.sin(c.a) * lat + gust * 0.6, vz = Math.sin(c.a) * fwd + Math.cos(c.a) * lat + gust * 0.3;
  const sp0 = Math.hypot(vx, vz);
  if (!boatBlocked(c.x + vx * dt, c.z + vz * dt, c.a, c.len)) { c.x += vx * dt; c.z += vz * dt; }
  else if (sp0 < 7 && !boatBlocked(c.x + vx * dt, c.z, c.a, c.len)) { c.x += vx * dt; vz = 0; fwd *= 0.97; } // glide along the pier or shore
  else if (sp0 < 7 && !boatBlocked(c.x, c.z + vz * dt, c.a, c.len)) { c.z += vz * dt; vx = 0; fwd *= 0.97; }
  else { vx *= -0.3; vz *= -0.3; fwd *= -0.3; if (sp0 > 4) { audio.bump(); cam.shake = 0.4; } }
  c.vx = vx; c.vz = vz; P.speed = fwd; P.x = c.x; P.z = c.z; P.a = c.a;
  c.roll += (clamp(-c.steer * Math.abs(fwd) * 0.012, -0.12, 0.12) - c.roll) * Math.min(1, dt * 3);
  c.pitch += (clamp(fwd * 0.004, -0.02, 0.06) - c.pitch) * Math.min(1, dt * 3);
  c.fxT -= dt; if (c.fxT <= 0 && Math.abs(fwd) > 1.2) { c.fxT = 0.06; const co = Math.cos(c.a), sn = Math.sin(c.a); SEAW.foam(c.x - co * 3.6, c.z - sn * 3.6, 0.5, 1.6 + Math.abs(fwd) * 0.12, 2.2); if (Math.abs(fwd) > 6) for (const sd of [-1, 1]) SEAW.foam(c.x + co * 3 - sn * sd * 1.1, c.z + sn * 3 + co * sd * 1.1, 0.25, 1.2, 0.9); }
  audio.engine(true, Math.abs(fwd) * 0.8, Math.max(0, thr));
  distAcc.drive += Math.abs(fwd) * dt * 0.5;
}
function updateAI(c, dt) {
  const [dx, dz] = DIRS[c.d], sgn = dx || dz;
  let target = 11;
  if (c.state === 'drive') {
    const along = dx ? c.x : c.z;
    let toC = 1e9; for (const C of CENTERS) { const dd = (C - along) * sgn; if (dd > 1 && dd < toC) toC = dd; }
    if (toC < 1e8 && toC < 8.5) {
      const Cn = along + toC * sgn;
      if (!goFor(c.d, toC) && toC > 5.4) target = Math.max(0, (toC - 6.2) * 1.8);
      else {
        const ix = dx ? Cn : c.band, iz = dx ? c.band : Cn;
        const ok = nd => { const [ex, ez] = DIRS[nd]; const nx = ix + ex * 48, nz = iz + ez * 48; return nx > 0 && nz > 0 && nx < SIZE && nz < SIZE; };
        const opts = [];
        if (ok(c.d)) opts.push(c.d, c.d); if (ok((c.d + 1) % 4)) opts.push((c.d + 1) % 4); if (ok((c.d + 3) % 4)) opts.push((c.d + 3) % 4);
        const nd = pick(opts); const [ex, ez] = DIRS[nd];
        c.exitD = nd; c.ix = ix; c.iz = iz;
        c.tx = ix + ex * 7 + -ez * 2; c.tz = iz + ez * 7 + ex * 2;
        c.state = 'turn';
      }
    }
    // stay in lane
    const want = DIRA[c.d]; c.a += clamp(angDiff(want, c.a), -2 * dt, 2 * dt);
    if (dx) c.z += (laneOf(c.d, c.band) - c.z) * Math.min(1, dt * 3); else c.x += (laneOf(c.d, c.band) - c.x) * Math.min(1, dt * 3);
  } else {
    const ta = Math.atan2(c.tz - c.z, c.tx - c.x);
    c.a += clamp(angDiff(ta, c.a), -2.6 * dt, 2.6 * dt);
    target = c.exitD === c.d ? 10 : 6;
    const [ex, ez] = DIRS[c.exitD];
    if (Math.hypot(c.tx - c.x, c.tz - c.z) < 1.6 || (c.tx - c.x) * ex + (c.tz - c.z) * ez < 0) {
      c.d = c.exitD; c.a = DIRA[c.d]; c.band = c.d % 2 === 0 ? c.iz : c.ix; c.state = 'drive';
    }
  }
  // look ahead
  if (c.ghost > 0) c.ghost -= dt;
  else {
    const fx = Math.cos(c.a), fz = Math.sin(c.a), look = 9 + c.v * 0.5;
    const test = (ox, oz, wid) => { const rx = ox - c.x, rz = oz - c.z; if (Math.abs(rx) > 22 || Math.abs(rz) > 22) return; const fw = rx * fx + rz * fz; if (fw > 1 && fw < look && Math.abs(rx * fz - rz * fx) < wid) target = Math.min(target, Math.max(0, (fw - 5.5) * 1.3)); };
    for (const o of cars) if (o !== c) test(o.x, o.z, 1.9);
    if (!P.car) test(P.x, P.z, 1.6);
    for (const n of npcs) if (!n.hidden && !n.riding && !n.carried) test(n.x, n.z, 1.6);
    if (RIDES.fare && RIDES.state === 'pickup') test(RIDES.fare.x, RIDES.fare.z, 1.4);
  }
  c.v += clamp(target - c.v, -14 * dt, 4 * dt); c.v = Math.max(0, c.v);
  if (c.v < 0.3 && target < 0.5) { c.wait += dt; if (c.wait > 7) { c.ghost = 2.5; c.wait = 0; } } else c.wait = 0;
  c.x += Math.cos(c.a) * c.v * dt; c.z += Math.sin(c.a) * c.v * dt;
  c.m.userData.tail.emissiveIntensity = target < c.v - 1 ? 2.6 : 0.3 + night * 1.2;
}
let recycleT = 0, recycleI = 0;
function updatePeds(dt) {
  const pc = P.car, psp = Math.abs(P.speed);
  for (const p of peds) {
    const far = Math.abs(p.x - P.x) > Q.view * 1.4 || Math.abs(p.z - P.z) > Q.view * 1.4;
    if (p.down > 0) { p.down -= dt; if (p.down <= 0) { p.down = 0; poseLying(p.model, false); } continue; }
    if (p.needy) { p.sp = 0; p.a += clamp(angDiff(Math.atan2(P.z - p.z, P.x - p.x), p.a), -2 * dt, 2 * dt); continue; }
    if (far) continue;
    const rainy = weather.rain > 0.3;
    if (p.umb) p.umb.visible = rainy && p.role !== 'sit';
    let spd = p.kind === 'ped' ? (p.role === 'jog' ? 3.3 : rainy ? 2.1 : 1.4) : 0.6; p.t -= dt;
    if (p.role === 'dog') { const o = p.owner, d = dist(p, o); p.sp = 0; if (d > 1.6) { p.a = Math.atan2(o.z - p.z, o.x - p.x); const s2 = Math.min(d * 2, (o.sp || 1.4) * 1.3 + 0.5), nx = p.x + Math.cos(p.a) * s2 * dt, nz = p.z + Math.sin(p.a) * s2 * dt; if (d > 8) { p.x = o.x; p.z = o.z; } else { p.x = nx; p.z = nz; p.sp = s2; } } continue; }
    if (p.role === 'sit' || p.role === 'wait' || p.role === 'browse' || p.role === 'chat') {
      p.sp = 0; if (p.role === 'chat') { if (p.t <= 0) { p.t = 1.5 + Math.random() * 3; p.model.userData.talk = Math.random() < 0.55; if (p.model.userData.talk && p.pal) p.pal.model.userData.talk = false; } if (p.pal) p.a = Math.atan2(p.pal.z - p.z, p.pal.x - p.x); }
      else if (p.role === 'browse' && p.t <= 0) { p.t = 4 + Math.random() * 6; const st = pick(SITES.market.stalls), a = Math.random() * 6.28, x = st.x + Math.cos(a) * 3.2, z = st.z + Math.sin(a) * 3.2; if (pedOK(x, z, 'ped')) { p.tx = x; p.tz = z; } }
      if (p.role === 'browse' && p.tx !== undefined) { const d = Math.hypot(p.tx - p.x, p.tz - p.z); if (d > 0.3) { p.a = Math.atan2(p.tz - p.z, p.tx - p.x); p.x += Math.cos(p.a) * 1.2 * dt; p.z += Math.sin(p.a) * 1.2 * dt; p.sp = 1.2; } }
      if (p.role === 'wait' && p.t <= 0) { p.t = 3 + Math.random() * 5; p.a += (Math.random() - 0.5) * 1.2; }
      if (pc && psp > 1.5 && dist(p, pc) < 3 && p.role !== 'sit') { const d = dist(p, pc), nx = p.x + (p.x - pc.x) / d * 1.5, nz = p.z + (p.z - pc.z) / d * 1.5; if (pedOK(nx, nz, 'ped')) { p.x = nx; p.z = nz; } }
      continue;
    }
    if (p.t <= 0) { const axis = Math.random() < 0.8; p.a = axis ? Math.round(p.a / (Math.PI / 2)) * Math.PI / 2 + (Math.random() < 0.7 ? 0 : (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2) : Math.random() * 6.283; p.t = (p.role === 'jog' ? 8 : 5) + Math.random() * 9; p.mv = p.role === 'jog' || Math.random() < 0.88; }
    if (pc && psp > 1.5) {
      const d = dist(p, pc);
      if (d < 9) { p.a = Math.atan2(p.z - pc.z, p.x - pc.x) + (Math.random() - 0.5) * 0.6; p.mv = true; p.t = 1; spd = p.kind === 'ped' ? 5.5 : 3.5; }
      if (d < 2.4 && p.kind === 'ped') {
        if (psp > 4.5) { p.down = 2.6; poseLying(p.model, true); if (crashCool <= 0) { crashCool = 2; toast(`They’re OK, but that was close!${penalty(3)} Stay off the sidewalk.`, 2600); audio.bump(); } }
        const nx = p.x + (p.x - pc.x) / d * 1.8, nz = p.z + (p.z - pc.z) / d * 1.8; if (pedOK(nx, nz, p.kind)) { p.x = nx; p.z = nz; }
      }
    }
    p.sp = 0;
    if (p.mv) {
      const nx = p.x + Math.cos(p.a) * spd * dt, nz = p.z + Math.sin(p.a) * spd * dt;
      if (pedOK(nx, nz, p.kind)) { p.x = nx; p.z = nz; p.sp = spd; } else { p.a += Math.PI * (0.5 + Math.random()); p.t = 1.5; }
    }
  }
  // keep the streets around the player busy: quietly move far-away walkers to just outside the view
  recycleT -= dt;
  if (recycleT <= 0) {
    recycleT = 0.25; const R0 = Q.view * 0.55, R1 = Q.view * 0.95;
    for (let k = 0; k < 3; k++) {
      const p = peds[(recycleI = (recycleI + 1) % peds.length)];
      if (p.kind !== 'ped' || p.role !== 'walk' || p.needy || p.down || Math.hypot(p.x - P.x, p.z - P.z) < Q.view * 1.3) continue;
      for (let tries = 0; tries < 20; tries++) { const a = Math.random() * 6.28, r = R0 + Math.random() * (R1 - R0), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (!pedOK(x, z, 'ped')) continue; _sph.center.set(x, 1, z); if (_frus.intersectsSphere(_sph) && r < Q.view * 0.8) continue; p.x = x; p.z = z; p.a = Math.floor(Math.random() * 4) * Math.PI / 2; for (const d of peds) if (d.owner === p) { d.x = x; d.z = z; } break; }
    }
  }
  needyT -= dt;
  if (needyT <= 0) {
    needyT = has('kindness') ? 2.5 : 4;
    if (peds.filter(p => p.needy).length < (has('kindness') ? 10 : 6)) {
      const c = peds.filter(p => p.kind === 'ped' && !p.needy && !p.down && dist(p, P) > 35 && dist(p, P) < 140);
      if (c.length) { const p = pick(c); p.needy = pick(NEEDS); if (!p.bubble) { p.bubble = makeBubble(p.needy.e); p.bubble.position.y = 2.9; p.model.add(p.bubble); } else setBubble(p.bubble, p.needy.e); p.bubble.visible = true; }
    }
  }
}
function updateNPCs(dt) {
  for (const n of npcs) {
    n.mv = 0; if (n.hidden) continue;
    if (n.follow) {
      if (n.carried) { n.x = P.x; n.z = P.z; n.riding = !!P.car; continue; }
      if (n.riding) { n.x = P.x; n.z = P.z; continue; }
      const tgt = P.car || P, d = dist(n, tgt);
      if (P.car && n.noCar) { n.mv = 0; continue; }
      if (P.car && d < (P.car.boat ? 8 : 5.5) && Math.abs(P.speed) < 2.5) { n.riding = true; toast(n.name + (P.car.boat ? ' climbed into the boat.' : ' got in the car.'), 1500); audio.pickup(); continue; }
      if (d > (P.car ? 2 : 2.2)) {
        n.a = Math.atan2(tgt.z - n.z, tgt.x - n.x);
        const sp = n.speed * (d > 6 && !P.car ? 1.3 : 1);
        const hit = moveEnt(n, Math.cos(n.a) * sp * dt, Math.sin(n.a) * sp * dt, 0.35); n.mv = sp;
        n.stuck = hit ? n.stuck + dt : 0;
        if ((n.stuck > 1.2 || d > 60) && !P.car) { const bx = P.x - Math.cos(P.a) * 1.6, bz = P.z - Math.sin(P.a) * 1.6; if (!blocked(bx, bz, 0.35)) { n.x = bx; n.z = bz; } else { n.x = P.x; n.z = P.z; } n.stuck = 0; }
      }
    }
  }
  const sh = NPC.sheep;
  if (M && M.def.id === 'sheep' && !sh.follow && !sh.hidden) {
    let spd = 0.8;
    if (P.car && dist(P.car, sh) < 16 && !has('peace')) { sh.a = Math.atan2(sh.z - P.car.z, sh.x - P.car.x); spd = 5; if (!sheepHint) { sheepHint = true; toast('She’s scared of the car! Get out and walk to her.'); } }
    else if (Math.random() < 0.01) sh.a = Math.random() * 6.28;
    if (moveEnt(sh, Math.cos(sh.a) * spd * dt, Math.sin(sh.a) * spd * dt, 0.5)) sh.a += 2.2; sh.mv = spd;
  }
  if (M && M.def.id === 'noah') for (const n of ANIMALS) {
    if (n.follow || n.hidden) continue; let spd = 0.7;
    if (P.car && dist(P.car, n) < 14 && !has('peace')) { n.a = Math.atan2(n.z - P.car.z, n.x - P.car.x); spd = 4.5; }
    else { if (Math.random() < 0.012) n.a = Math.random() * 6.28; if (Math.hypot(n.x - n.hx, n.z - n.hz) > 7) n.a = Math.atan2(n.hz - n.z, n.hx - n.x); }
    const nx = n.x + Math.cos(n.a) * spd * dt, nz = n.z + Math.sin(n.a) * spd * dt; if (pedOK(nx, nz, 'sheep')) { n.x = nx; n.z = nz; n.mv = spd; } else n.a += 2.2;
  }
  // Jonah runs away
  const J = NPC.jonah;
  if (M && M.def.id === 'jonah' && M.i === 0 && !J.hidden) {
    const d = dist(J, P), t = performance.now() / 1000;
    if (d < 30) {
      const spd = (P.car ? 7.8 : d < 7 ? 6.7 : 5.2) * (has('peace') ? 0.85 : 1); let a = Math.atan2(J.z - P.z, J.x - P.x) + Math.sin(t * 1.3) * 0.5, moved = false;
      for (const da of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) { const nx = J.x + Math.cos(a + da) * spd * dt, nz = J.z + Math.sin(a + da) * spd * dt; if (!blocked(nx, nz, 0.35)) { J.x = nx; J.z = nz; J.a = a + da; moved = true; break; } }
      J.mv = moved ? spd : 0; if (d < 12 && Math.random() < 0.004) say('Jonah', pick(['You’ll never catch me!', 'I’m not going to Nineveh!', 'Leave me alone!']), 1600);
    }
  }
  // the father runs to meet his son
  if (M && M.def.id === 'prodigal' && M.i === 1 && dist(P, DOORS.father) < 40) {
    const f = NPC.father, d = dist(f, P);
    if (d > 3) { f.a = Math.atan2(P.z - f.z, P.x - f.x); moveEnt(f, Math.cos(f.a) * 5 * dt, Math.sin(f.a) * 5 * dt, 0.35); f.mv = 5; }
  }
}
function updateMissions(dt) {
  const footR = 3.2, carR = 6.5;
  if (!M) {
    for (const m of MISSIONS) {
      if (done.has(m.id)) continue;
      const g = NPC[m.giver], d = dist(P, g);
      if (d < (P.car ? carR : footR)) { if (!m.cool) { m.cool = true; offer(m); return; } } else if (d > 14) m.cool = false;
    }
    return;
  }
  const s = curStep();
  M.el += dt; if (M.timer != null) { M.timer -= dt; if (M.timer <= 0) { failMission(); return; } }
  if (s.dest) { const dd = s.dest(); if (dist(P, dd) < (P.car ? (P.car.boat ? 13 : 8) : 4.5) && (s.need || []).every(id => withPlayer(NPC[id]))) { s.arrive(M.data); advance(); } }
  if (s.custom && s.check(M.data)) advance();
}
function offer(m) {
  if (P.car) { P.car.vx *= 0.2; P.car.vz *= 0.2; }
  cutscene(m.title, m.talk, NPC[m.giver], [{ label: 'Accept mission', fn: () => startMission(m) }, { label: 'Not now', ghost: true }]);
}
function updateScrolls(t) {
  for (const s of scrolls) {
    if (scrollsGot.has(s.i)) continue;
    const dd = dist(s, P); s.m.userData.glow.material.opacity = dd < 14 ? (0.35 + Math.sin(t * 3 + s.i) * 0.25) * (1 - dd / 14) : 0; s.sp -= 1 / 60; if (dd < 16 && s.sp <= 0) { s.sp = 2.2; vfx.sparkle(s.x, 0.6, s.z, '#fff1c4', 4); }
    if (dist(s, P) < (P.car ? 4 : 2.2)) {
      scrollsGot.add(s.i); s.m.visible = false; audio.chime(); dailyEvent('scroll');
      const [v, r] = SCROLL_VERSES[s.i];
      banner(`SCROLL ${scrollsGot.size}/12`, 'Hidden scroll found');
      verseCard(v, r);
      addGrace(scrollsGot.size === 12 ? 100 : 10);
      if (scrollsGot.size === 12) setTimeout(() => toast('All 12 scrolls found! +100 Grace 🎉', 5000), 2600);
    }
  }
}

function update(dt, t) {
  const iv = autoInput(input());
  if (P.car) updatePlayerCar(dt, iv); else { updatePlayerFoot(dt, iv); audio.engine(false, 0, 0); }
  crashCool -= dt;
  lightT += dt; const ph = lightPhase(lightT); if (ph !== phase) { phase = ph; setLights(Wd, phase); }
  for (const c of cars) if (c.ai) updateAI(c, dt);
  updatePeds(dt); updateNPCs(dt); updateMissions(dt); updateRides(dt); updateScrolls(t); updateEvents(dt); updateChurch(dt);
  cand = candidate();
  if (actionQ) { actionQ = false; if (cand) cand.fn(); }
  if (settings.time === 'cycle') hour = (hour + dt * (2 / 60)) % 24;
  saveT -= dt; if (saveT <= 0) { saveT = 10; saveGame(); }
  audio.radio(!!P.car, dt);
  audio.ambient(dt, night, !P.car);
  emoteT -= dt; { const u = P.model.userData; if (P.speed > 0.5 && emoteT > 0 && (myEmote === 'sit' || myEmote === 'dance')) emoteT = 0; u.wave = emoteT > 0 && myEmote === 'wave'; u.cheer = emoteT > 0 && myEmote === 'cheer'; u.pray = emoteT > 0 && myEmote === 'pray'; u.dance = emoteT > 0 && myEmote === 'dance'; u.clap = emoteT > 0 && myEmote === 'clap'; u.sit = emoteT > 0 && myEmote === 'sit'; }
  const siren = P.car === ambCar && M && M.def.id === 'ambulance'; audio.siren(siren); if (ambCar.m.userData.bar) ambCar.m.userData.bar.emissiveIntensity = siren ? (Math.sin(performance.now() / 90) > 0 ? 3 : 0.2) : 0.6;
  updateDistrict();
  if (S.wp && !M && dist(P, S.wp) < (P.car ? 12 : 6)) { S.wp = null; audio.chime(); toast('📍 You’ve arrived!', 2200); }
  updateTut(dt);
}
let curDistrict = null, areaTimer = 0;
function updateDistrict() { const d = districtAt(P.x, P.z); if (d !== curDistrict) { curDistrict = d; dailyEvent('district', 1, d); S.visited = S.visited || []; if (!S.visited.includes(d)) S.visited.push(d); const el = $('area'); el.innerHTML = `<b>${d}</b><span>${DISTRICT_SUB[d] || ''}</span>`; el.classList.add('on'); clearTimeout(areaTimer); areaTimer = setTimeout(() => el.classList.remove('on'), 3500); } }
let tutT = 0;
const TUT = [
  () => isTouch ? 'Drag your left thumb to walk. Your blue car ■ is parked just ahead.' : 'Use the ARROW KEYS to walk: ↑ forward, ← → turn. Your blue car ■ is parked just ahead.',
  () => isTouch ? 'Tap the big round button to get in.' : 'Press E to get in.',
  () => isTouch ? 'Left thumb drives. Find a gold ⭐ beam to start a mission. Tap the radar for the map.' : '↑ ↓ drive, ← → steer, Space brakes. Find a gold ⭐ beam. Press M for the map.',
];
function updateTut(dt) {
  if (S.tut >= 3) { hint(null); return; }
  if (S.tut === 0 && (dist(P, myCar) < 7 || P.car)) S.tut = P.car ? 2 : 1;
  if (S.tut === 1 && P.car) { S.tut = 2; tutT = 0; }
  if (S.tut === 2) { tutT += dt; if (tutT > 18 || M) { S.tut = 3; saveGame(); } }
  hint(S.tut < 3 ? TUT[S.tut]() : null);
}

/* ---------------- sync visuals ---------------- */
const _pm = new THREE.Matrix4(), _frus = new THREE.Frustum(), _sph = new THREE.Sphere(new THREE.Vector3(), 1.3); let frameN = 0;
function syncVisuals(dt, t) {
  const vd = Q.view, near = (o, r = vd) => Math.abs(o.x - P.x) < r && Math.abs(o.z - P.z) < r;
  // player
  if (!P.car) { const dip = P.onWater ? -Math.pow(1 - P.faith / 100, 2) * 1.3 - sinkT * 0.8 + 0.06 : 0; P.model.position.set(P.x, P.y + 0.18 + dip, P.z); P.model.rotation.y = -P.a; { const ud = P.model.userData; ud.inAir = P.y > 0.02; ud.vy = P.vy; ud.airSp = Math.abs(P.speed); } animatePlayer(P.model, P.y > 0 ? 0 : P.speed, dt); halo.position.set(P.x, 0.22, P.z); }
  // in a boat the player sits at the stern, holding the tiller
  if (P.car && P.car.boat) { const c = P.car, co = Math.cos(c.a), sn = Math.sin(c.a); P.model.visible = true; P.model.position.set(c.x - co * 2.05, c.m.position.y + 0.25, c.z - sn * 2.05); P.model.rotation.y = -c.a; P.model.userData.sit = true; animatePlayer(P.model, 0, dt); }
  // cars
  const hl = night * 3.2;
  for (const c of cars) {
    const vis = !c.hidden && near(c, vd + 40); c.m.visible = vis; if (!vis) continue;
    c.m.position.set(c.x, 0, c.z); c.m.rotation.y = -c.a;
    if (c.boat) {
      const st = weather.rain, wv = waveY(c.x, c.z, t, st);
      c.m.position.y = (c.flip ? -0.35 : -0.12) + wv; c.m.rotation.z = (c === P.car ? c.pitch : 0) + Math.sin(t * 1.3 + c.x) * (0.025 + st * 0.08);
      c.m.rotation.x = (c.flip ? Math.PI : 0) + (c === P.car ? c.roll : 0) + Math.cos(t * 1.1 + c.z) * (0.03 + st * 0.1);
      c.m.userData.head.emissiveIntensity = 0.2 + hl; continue;
    }
    const sp = c.ai ? c.v : (c === P.car ? P.speed : 0);
    c.spin += sp * dt / 0.37;
    for (const w of c.m.userData.wheels) { w.userData.wheel.rotation.y = -c.spin; if (w.userData.front) w.rotation.y = -(c === P.car ? c.steer * 0.5 : 0); }
    c.m.userData.head.emissiveIntensity = 0.2 + hl;
    c.m.rotation.z = c === P.car ? c.pitch : 0; c.m.rotation.x = c === P.car ? c.roll : 0;
  }
  headSpot.intensity = P.car ? night * 60 : 0;
  // peds
  _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _frus.setFromProjectionMatrix(_pm); frameN++;
  let animN = 0;
  for (let i = 0; i < peds.length; i++) {
    const p = peds[i];
    const vis = near(p); p.model.visible = vis; if (!vis) continue;
    p.model.position.set(p.x, 0.18, p.z); p.model.rotation.y = -p.a;
    _sph.center.set(p.x, 1, p.z); const inView = _frus.intersectsSphere(_sph), far = Math.abs(p.x - camera.position.x) + Math.abs(p.z - camera.position.z) > 70;
    p.adt = (p.adt || 0) + dt;
    if (!inView || (far && (frameN + i) % 3)) continue;
    const adt = p.adt; p.adt = 0; animN++;
    if (p.role === 'sit') p.model.position.y = p.beach ? 0.05 : 0.38;
    if (p.kind === 'dog') { const u = p.model.userData; u.phase += adt * (2 + p.sp * 8); u.body.position.y = 0.36 + Math.abs(Math.sin(u.phase)) * (p.sp ? 0.04 : 0); u.tail.rotation.x = Math.sin(u.phase * 2.5) * 0.6; u.legs.forEach((l, i) => l.rotation.z = p.sp ? Math.sin(u.phase + (i % 2 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0)) * 0.5 : 0); }
    else if (p.kind === 'ped') { if (p.model.userData.kit) animateKitPerson(p.model, p.sp, adt, (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2 > 2500); else animatePerson(p.model, p.sp, adt); } else { const u = p.model.userData; u.phase += adt * p.sp * 6; u.body.position.y = (p.kind === 'pig' ? 0.55 : 0.75) + Math.abs(Math.sin(u.phase)) * 0.06; }
  }
  // npcs
  const showGiver = !M && playing; const boatRiders = npcs.filter(n => n.riding && !n.hidden);
  for (const n of npcs) {
    if (n.riding && P.car && P.car.boat && !n.hidden) {
      const c = P.car, k = boatRiders.indexOf(n), seat = [[0.05, 0.5], [0.05, -0.5], [1.55, 0.35], [1.55, -0.35]][k % 4], co = Math.cos(c.a), sn = Math.sin(c.a);
      n.model.visible = true; n.model.position.set(c.x + co * seat[0] - sn * seat[1], c.m.position.y + 0.25, c.z + sn * seat[0] + co * seat[1]); n.model.rotation.y = -c.a; n.model.userData.sit = true; animatePerson(n.model, 0, dt); n.bubble.visible = false; continue;
    }
    if (n.swim && !n.hidden) { n.model.visible = near(n); n.model.position.set(n.x, -1.12 + waveY(n.x, n.z, t, weather.rain), n.z); n.model.rotation.y = -n.a + Math.sin(t * 2) * 0.3; n.model.userData.wave = true; animatePerson(n.model, 0, dt); if (Math.random() < dt * 3) SEAW.foam(n.x, n.z, 0.3, 1.2, 1); n.bubble.visible = true; if (n.bubble.userData.e !== '🛟') { setBubble(n.bubble, '🛟', '#bde0fe'); n.bubble.userData.e = '🛟'; } n.bubble.position.y = 3 + Math.sin(t * 3) * 0.12; continue; }
    const vis = !n.hidden && !n.riding && near(n); n.model.visible = vis;
    if (n.carried && !P.car && !n.hidden) { n.model.visible = true; n.model.position.set(P.x, P.y + 1.35, P.z); n.model.rotation.y = -P.a + Math.PI / 2; n.model.scale.copy(n.model.userData.baseV || n.model.scale).multiplyScalar(0.8); if (n.label) n.label.visible = false; continue; }
    n.model.scale.copy(n.model.userData.baseV || (n.model.userData.baseV = n.model.scale.clone())); // keep each person's own size (cartoon scale, Zacchaeus, children) if (n.label) n.label.visible = true;
    if (!vis) continue;
    n.model.position.set(n.x, 0.18 + (n.y || 0), n.z); n.model.rotation.y = -n.a; if (n.sit !== undefined && n.model.userData.sit === false && n.sit) n.sit = false;
    if (n.kind === 'person' && n.pose !== 'lying') animatePerson(n.model, n.mv, dt);
    let bub = null;
    if (n.evE) bub = [n.evE, '#ffc9bd']; else if (n.owed) bub = ['💰']; else if (n.vendE && M && M.def.id === 'feast' && !n.bought) bub = [n.vendE];
    if (bub) { } else if (n.hungry) bub = ['🍽️']; else if (n.sick) bub = ['🤒']; else if (n.happy) bub = ['😊'];
    else if (showGiver && MISSIONS.some(m => m.giver === n.id && !done.has(m.id))) bub = ['⭐', '#ffd46b'];
    n.bubble.visible = !!bub; if (bub && n.bubble.userData.e !== bub[0]) { setBubble(n.bubble, bub[0], bub[1]); n.bubble.userData.e = bub[0]; }
    if (bub) n.bubble.position.y = (n.animal ? 2.3 : 3.0) + Math.sin(t * 3) * 0.12;
    if (n.animal && n.model.userData.body) { const u = n.model.userData; u.phase += dt * n.mv * 6; u.body.position.y = (n.kind === 'pig' ? 0.55 : 0.75) + Math.abs(Math.sin(u.phase)) * (n.mv ? 0.07 : 0); }
  }
  // ride fare
  if (RIDES.fare && RIDES.state === 'pickup') { const f = RIDES.fare; f.model.position.set(f.x, 0.18, f.z); f.model.rotation.y = -f.a; f.model.userData.wave = true; animatePerson(f.model, 0, dt); }
  // markers
  for (const m of MISSIONS) { const b = giverBeams[m.id], g = NPC[m.giver]; b.visible = showGiver && !done.has(m.id); if (b.visible) { b.position.set(g.x, 0, g.z); b.userData.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08); b.userData.cyl.material.opacity = clamp((dist(g, P) - 5) / 25, 0.06, 1); } }
  const ob = playing ? objective() : null; lastObj = ob;
  objBeam.visible = !!(ob && ob.tgt && !ob.ride && !ob.tgt.zone); nextBeam.visible = !!(ob && ob.next);
  rideBeam.visible = !!(ob && ob.tgt && ob.ride);
  if (objBeam.visible) { objBeam.userData.cyl.material.opacity = clamp((dist(ob.tgt, P) - 5) / 25, 0.06, 1); objBeam.position.set(ob.tgt.x, 0, ob.tgt.z); objBeam.userData.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.1); }
  if (rideBeam.visible) { rideBeam.position.set(ob.tgt.x, 0, ob.tgt.z); rideBeam.userData.cyl.material.opacity = clamp((dist(ob.tgt, P) - 5) / 25, 0.06, 1); }
  if (nextBeam.visible) nextBeam.position.set(ob.next.x, 0, ob.next.z);
  arrow.visible = !!(ob && ob.tgt && dist(ob.tgt, P) > 14);
  if (arrow.visible) { const a = Math.atan2(ob.tgt.z - P.z, ob.tgt.x - P.x); arrow.position.set(P.x, (P.car ? 3.2 : 2.7) + P.y + Math.sin(t * 4) * 0.1, P.z); arrow.rotation.y = -a; }
  // floats
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t -= dt; f.s.position.y += dt * 1.2; f.s.material.opacity = Math.min(1, f.t / 0.6); if (f.t <= 0) { scene.remove(f.s); f.s.material.dispose(); floats.splice(i, 1); } }
  // clouds
  for (const c of Wd.clouds.children) { c.position.x += dt * 2.2; if (c.position.x > 700) c.position.x = -400; }
  return ob;
}

const camWant = new THREE.Vector3();
function updateCamera(dt) {
  const tnow = performance.now() / 1000;
  if (window.__camOverride) { const o = window.__camOverride(P); camera.position.set(o[0], o[1], o[2]); camera.lookAt(o[3], o[4], o[5]); return; }
  if (!playing) {
    const a = tnow * 0.045, cx = 140, cz = 128;
    camera.position.set(cx + Math.cos(a) * 165, 112 + Math.sin(tnow * 0.13) * 8, cz + Math.sin(a) * 165); camera.lookAt(cx, 0, cz);
    cam.introFrom = camera.position.clone(); cam.intro = 1.8; return;
  }
  if (garaging) {
    const narrow = innerWidth < 760, c = myCar; garageA += dt * 0.25;
    camWant.set(c.x + Math.cos(garageA) * (narrow ? 9 : 7.5), narrow ? 3.4 : 2.6, c.z + Math.sin(garageA) * (narrow ? 9 : 7.5));
    camera.position.lerp(camWant, Math.min(1, dt * 3)); camera.lookAt(c.x, narrow ? -0.6 : 0.6, c.z); return;
  }
  if (photo.on) {
    const t = P.car || P, cy = (P.car ? 1 : 1.2) + (P.y || 0), cp = Math.cos(cam.pitch);
    camWant.set(t.x - Math.cos(cam.yaw) * cp * photo.r, cy + Math.sin(cam.pitch) * photo.r, t.z - Math.sin(cam.yaw) * cp * photo.r);
    if (camWant.y < 0.3) camWant.y = 0.3;
    camera.position.lerp(camWant, Math.min(1, dt * 6)); camera.lookAt(t.x, cy, t.z); return;
  }
  if (creating) {
    const narrow = innerWidth < 760, r = narrow ? 5.4 : 3.4, side = narrow ? 0 : 0.9;
    const fx = Math.cos(creatorA), fz = Math.sin(creatorA);
    camWant.set(P.x + fx * r - fz * side, narrow ? 1.6 : 1.35, P.z + fz * r + fx * side);
    camera.position.lerp(camWant, Math.min(1, dt * 4)); camera.lookAt(P.x - fz * side * 0.9, narrow ? -0.35 : 1.0, P.z + fx * side * 0.9); return;
  }
  if (cine) {
    const n = cine.npc, t = P.car || P, mx = (n.x + t.x) / 2, mz = (n.z + t.z) / 2, d = Math.atan2(n.z - t.z, n.x - t.x), sep = Math.hypot(n.x - t.x, n.z - t.z);
    const ny = n.y || 0, r = Math.max(4.8, sep * 0.7 + 3.2) + ny * 1.2;
    const bad = a => { for (let k = 1; k <= 4; k++) { const x = mx + Math.cos(a) * r * k / 4, z = mz + Math.sin(a) * r * k / 4; if (heightAt(x, z) > 0 || blocked(x, z, 0.5)) return true; } return false; };
    let side = d - Math.PI / 2; if (bad(side)) side = d + Math.PI / 2; if (bad(side)) side = d + Math.PI; if (bad(side)) side = d - Math.PI / 2;
    camWant.set(mx + Math.cos(side) * r + Math.cos(d) * 0.8, 2.1 + ny * 0.5, mz + Math.sin(side) * r + Math.sin(d) * 0.8);
    camera.position.lerp(camWant, Math.min(1, dt * 3)); camera.lookAt(mx, 1.5 + ny * 0.6, mz);
    cam.lastDrag = -99; return;
  }
  const tgt = P.car ? { x: P.car.x, y: 1.6, z: P.car.z } : { x: P.x, y: 1.55 + P.y, z: P.z };
  cam.tx = lerp(cam.tx, tgt.x, Math.min(1, dt * 12)); cam.tz = lerp(cam.tz, tgt.z, Math.min(1, dt * 12)); cam.ty = lerp(cam.ty, tgt.y, Math.min(1, dt * 8));
  const now = performance.now() / 1000, sp = Math.abs(P.speed);
  if (now - cam.lastDrag > 1.6) {
    if (P.car && sp > 1.5) { const ha = P.car.a; cam.yaw += angDiff(ha, cam.yaw) * Math.min(1, dt * (P.car.boat ? 1.6 : 2.6)); cam.pitch = lerp(cam.pitch, P.car.boat ? 0.34 : 0.26, dt * 1.5); }
    else if (!P.car && kbMove && now - cam.lastDrag > 1.2) cam.yaw += angDiff(P.a, cam.yaw) * Math.min(1, dt * 4);
    else if (!P.car && sp > 0.5 && now - cam.lastDrag > 3) cam.yaw += angDiff(P.a, cam.yaw) * Math.min(1, dt * 0.8);
  }
  const want = (P.car ? (P.car.boat ? 11 : 9.5) + Math.min(5, sp * 0.15) : 5.6) * cam.zoom;
  cam.dist = lerp(cam.dist, want, Math.min(1, dt * 3));
  // keep camera out of buildings
  let d = cam.dist; const cp = Math.cos(cam.pitch), spch = Math.sin(cam.pitch);
  for (let s = 1; s <= d; s += 0.5) { const x = cam.tx - Math.cos(cam.yaw) * cp * s, z = cam.tz - Math.sin(cam.yaw) * cp * s, y = cam.ty + spch * s; if (heightAt(x, z) > y - 0.5) { d = Math.max(1.5, s - 0.8); break; } }
  const sh = settings.shake === false ? 0 : cam.shake; cam.shake = Math.max(0, cam.shake - dt * 2.5);
  camera.position.set(cam.tx - Math.cos(cam.yaw) * cp * d + (Math.random() - 0.5) * sh * 0.4, cam.ty + spch * d + (Math.random() - 0.5) * sh * 0.4, cam.tz - Math.sin(cam.yaw) * cp * d);
  if (cam.intro > 0) { cam.intro -= dt; const k = 1 - Math.max(0, cam.intro) / 1.8, e = k * k * (3 - 2 * k); camWant.copy(camera.position); camera.position.lerpVectors(cam.introFrom, camWant, e); }
  camera.lookAt(cam.tx, cam.ty + (P.car ? 0.4 : 0.1), cam.tz);
  const fov = (settings.fov || 62) + (P.car ? Math.min(P.car.boat ? 5 : 14, sp * 0.45) : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, dt * 3); camera.updateProjectionMatrix(); }
}

/* ---------------- radar ---------------- */
const radar = $('radar'), rctx = radar.getContext('2d');
const mapImg = document.createElement('canvas'); mapImg.width = MW * 3; mapImg.height = MH * 3;
{
  const g = mapImg.getContext('2d'), C = { [R]: '#4b4f55', [SW]: '#8d877c', [GR]: '#4e8a3c', [BL]: '#c9b28a', [TR]: '#2f6e2a', [PZ]: '#b5a27b', [FN]: '#6b4a2a', [MUD]: '#6a4a2a', [WA]: '#3d7fb0', [WH]: '#c9a84a' };
  g.fillStyle = '#2f5a28'; g.fillRect(0, 0, MW * 3, MH * 3);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { g.fillStyle = C[map[y * MW + x]]; g.fillRect(x * 3, y * 3, 3, 3); }
}
let routeCache = null, routeT = 0;
function routeFor(ob) {
  if (!ob || !ob.tgt || dist(ob.tgt, P) < 30) return null;
  const now = performance.now();
  if (!routeCache || now - routeT > 500 || routeCache.tgt !== ob.tgt) { routeCache = { tgt: ob.tgt, pts: route({ x: P.x, z: P.z }, { x: ob.tgt.x, z: ob.tgt.z }) }; routeT = now; }
  return routeCache.pts;
}
const big = $('bigmap'), bctx = big.querySelector('canvas').getContext('2d');
const MAPH = SEA.cz + SEA.rz - 16;
function paintSea(g, k) { g.fillStyle = '#d9c393'; g.beginPath(); g.ellipse(SEA.cx * k, SEA.cz * k, (SEA.rx + 20) * k, (SEA.rz + 20) * k, 0, 0, 7); g.fill(); g.fillStyle = '#2f7896'; g.beginPath(); g.ellipse(SEA.cx * k, SEA.cz * k, SEA.rx * k, SEA.rz * k, 0, 0, 7); g.fill(); g.fillStyle = '#8a6440'; g.fillRect(PIER.x0 * k, PIER.z0 * k, (PIER.x1 - PIER.x0) * k, (PIER.z1 - PIER.z0) * k); }
function drawBig(ob) {
  const cvs = big.querySelector('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
  const size = Math.min(innerWidth - 24, (innerHeight - (innerHeight < 700 ? 140 : 100)) * SIZE / MAPH);
  if (cvs.width !== Math.round(size * dpr)) { cvs.width = Math.round(size * dpr); cvs.height = Math.round(size * dpr * MAPH / SIZE); cvs.style.width = size + 'px'; cvs.style.height = size * MAPH / SIZE + 'px'; }
  const k = cvs.width / SIZE; bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.fillStyle = '#24401f'; bctx.fillRect(0, 0, cvs.width, cvs.height);
  paintSea(bctx, k); bctx.imageSmoothingEnabled = false; bctx.drawImage(mapImg, 0, 0, cvs.width, cvs.width);
  bctx.save(); bctx.fillStyle = 'rgba(255,255,255,.55)'; bctx.font = `400 ${20 * dpr}px Anton, Impact, sans-serif`; bctx.textAlign = 'center'; bctx.fillText('SEA OF GALILEE', SEA.cx * k, (SEA.cz + 10) * k); bctx.restore();
  const rp = ob && ob.tgt ? route({ x: P.x, z: P.z }, { x: ob.tgt.x, z: ob.tgt.z }) : null;
  if (rp) { bctx.strokeStyle = ob.ride ? '#5cff8f' : '#c77dff'; bctx.lineWidth = 5 * dpr; bctx.lineJoin = bctx.lineCap = 'round'; bctx.beginPath(); rp.forEach((p, i) => i ? bctx.lineTo(p.x * k, p.z * k) : bctx.moveTo(p.x * k, p.z * k)); bctx.stroke(); }
  bctx.font = `800 ${11 * dpr}px Nunito, sans-serif`; bctx.textAlign = 'center'; bctx.textBaseline = 'middle';
  const lab = (x, z, t) => { const w = bctx.measureText(t).width + 10 * dpr, X = Math.min(cvs.width - w / 2 - 2, Math.max(w / 2 + 2, x * k)); bctx.fillStyle = 'rgba(10,14,8,.75)'; bctx.fillRect(X - w / 2, z * k - 9 * dpr, w, 18 * dpr); bctx.fillStyle = '#fff'; bctx.fillText(t, X, z * k); };
  bctx.save(); bctx.globalAlpha = 0.5; bctx.fillStyle = '#ffffff'; bctx.font = `400 ${26 * dpr}px Anton, Impact, sans-serif`; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) bctx.fillText(DISTRICTS[r][c].toUpperCase(), (2 + 24 * c + 11) * T * k, (2 + 24 * r + 11) * T * k); bctx.restore(); bctx.font = `800 ${11 * dpr}px Nunito, sans-serif`;
  for (const [key, nm] of Object.entries(DOOR_NAMES)) lab(DOORS[key].x, DOORS[key].z - 22, nm.replace(/^the /, ''));
  for (const sg of MAP_SIGNS) lab(sg.x, sg.z + 6, sg.text);
  const dot = (p, col, r, txt) => { bctx.fillStyle = '#000'; bctx.beginPath(); bctx.arc(p.x * k, p.z * k, (r + 2) * dpr, 0, 7); bctx.fill(); bctx.fillStyle = col; bctx.beginPath(); bctx.arc(p.x * k, p.z * k, r * dpr, 0, 7); bctx.fill(); if (txt) { bctx.fillStyle = '#000'; bctx.font = `900 ${r * 1.3 * dpr}px Nunito`; bctx.fillText(txt, p.x * k, p.z * k + dpr); bctx.font = `800 ${11 * dpr}px Nunito, sans-serif`; } };
  if (!M) for (const m of MISSIONS) if (!done.has(m.id)) dot(NPC[m.giver], '#ffd46b', 9, '★');
  if (!P.car) dot(myCar, '#3a86ff', 6);
  for (const op of online.players.values()) dot(op, '#ff6ad5', 6);
  if (S.wp && !(ob && ob.wp)) dot(S.wp, '#c77dff', 8, '📍');
  if (ob && ob.tgt) dot(ob.tgt, ob.ride ? '#5cff8f' : ob.wp ? '#c77dff' : '#5ec8ff', ob.tgt.zone ? 14 : 9, ob.wp ? '📍' : ob.tgt.zone ? '?' : '!');
  bctx.save(); bctx.translate(P.x * k, P.z * k); bctx.rotate(P.a); bctx.fillStyle = '#fff'; bctx.strokeStyle = '#000'; bctx.lineWidth = 2.5 * dpr; bctx.beginPath(); bctx.moveTo(12 * dpr, 0); bctx.lineTo(-8 * dpr, -8 * dpr); bctx.lineTo(-4 * dpr, 0); bctx.lineTo(-8 * dpr, 8 * dpr); bctx.closePath(); bctx.stroke(); bctx.fill(); bctx.restore();
}
function drawRadar(ob) {
  const Wr = radar.width, Rr = Wr / 2;
  const range = P.car ? 150 : 95, pxm = (Rr - 6) / range;
  rctx.clearRect(0, 0, Wr, Wr);
  rctx.save(); rctx.beginPath(); rctx.arc(Rr, Rr, Rr - 2, 0, 7); rctx.clip();
  rctx.fillStyle = '#24401f'; rctx.fillRect(0, 0, Wr, Wr);
  const th = -Math.PI / 2 - cam.yaw;
  rctx.translate(Rr, Rr); rctx.rotate(th); rctx.scale(pxm * T / 3, pxm * T / 3); rctx.translate(-P.x / T * 3, -P.z / T * 3);
  rctx.save(); paintSea(rctx, 3 / T); rctx.restore(); rctx.drawImage(mapImg, 0, 0);
  const rp = routeFor(ob);
  if (rp) { rctx.strokeStyle = ob.ride ? '#5cff8f' : '#c77dff'; rctx.lineWidth = 5 / (pxm * T / 3); rctx.lineJoin = rctx.lineCap = 'round'; rctx.beginPath(); rp.forEach((p, i) => i ? rctx.lineTo(p.x / T * 3, p.z / T * 3) : rctx.moveTo(p.x / T * 3, p.z / T * 3)); rctx.stroke(); }
  rctx.restore();
  const toR = (p, clampEdge) => {
    const dx = (p.x - P.x) * pxm, dz = (p.z - P.z) * pxm, c = Math.cos(th), s = Math.sin(th);
    let x = dx * c - dz * s, y = dx * s + dz * c; const l = Math.hypot(x, y), mx = Rr - 9;
    if (l > mx) { if (!clampEdge) return null; x *= mx / l; y *= mx / l; }
    return [Rr + x, Rr + y];
  };
  const blip = (p, col, r, edge, shape) => { const q = toR(p, edge); if (!q) return; rctx.fillStyle = '#000'; rctx.beginPath(); rctx.arc(q[0], q[1], r + 1.6, 0, 7); rctx.fill(); rctx.fillStyle = col; rctx.beginPath(); if (shape === 'sq') rctx.rect(q[0] - r, q[1] - r, r * 2, r * 2); else rctx.arc(q[0], q[1], r, 0, 7); rctx.fill(); };
  for (const p of peds) if (p.needy) blip(p, '#ff9f43', 2.6, false);
  if (has('faith')) { const near = scrolls.find(sc => !scrollsGot.has(sc.i) && dist(sc, P) < 45); if (near) { const k = 0.5 + Math.sin(performance.now() / 250) * 0.5; rctx.strokeStyle = `rgba(255,241,196,${0.3 + k * 0.6})`; rctx.lineWidth = 6; rctx.beginPath(); rctx.arc(radar.width / 2, radar.height / 2, radar.width / 2 - 8, 0, 7); rctx.stroke(); } }
  if (XMAS && XM) blip(XM.stable, '#fff6d8', 3.5, true);
  if (!M) for (const m of MISSIONS) if (!done.has(m.id)) blip(NPC[m.giver], '#ffd46b', 5, true);
  if (!P.car) { blip(myCar, '#3a86ff', 3.6, true, 'sq'); }
  if (ob && ob.next) blip(ob.next, '#9fdcff', 3, true);
  for (const op of online.players.values()) blip(op, '#ff6ad5', 3.4, false);
  if (ob && ob.tgt) blip(ob.tgt, ob.ride ? '#5cff8f' : ob.wp ? '#c77dff' : '#5ec8ff', 5.5, true);
  const nq = toR({ x: P.x, z: P.z - 1e4 }, true); rctx.font = '800 15px Nunito, sans-serif'; rctx.textAlign = 'center'; rctx.textBaseline = 'middle'; rctx.fillStyle = '#000'; rctx.beginPath(); rctx.arc(nq[0], nq[1], 9, 0, 7); rctx.fill(); rctx.fillStyle = '#fff'; rctx.fillText('N', nq[0], nq[1] + 1);
  rctx.save(); rctx.translate(Rr, Rr); rctx.rotate(P.a - cam.yaw - Math.PI / 2);
  rctx.fillStyle = '#fff'; rctx.strokeStyle = '#000'; rctx.lineWidth = 2; rctx.beginPath(); rctx.moveTo(9, 0); rctx.lineTo(-6, -6); rctx.lineTo(-3, 0); rctx.lineTo(-6, 6); rctx.closePath(); rctx.rotate(0); rctx.stroke(); rctx.fill();
  rctx.restore();
  rctx.strokeStyle = 'rgba(255,212,107,.7)'; rctx.lineWidth = 4; rctx.beginPath(); rctx.arc(Rr, Rr, Rr - 2, 0, 7); rctx.stroke();
}

/* ---------------- HUD ---------------- */
const _t = {}; const setHTML = (id, h) => { if (_t[id] !== h) { _t[id] = h; $(id).innerHTML = h; } };
const show = (id, on) => $(id).classList.toggle('hide', !on);
function hud(ob) {
  setHTML('grace', S.grace); setHTML('mdone', `${done.size}/${MISSIONS.length}`); setHTML('scr', `${scrollsGot.size}/12`);
  if (S.daily) { setHTML('dcount', `${S.daily.list.filter(c => c.done).length}/3`); setHTML('dstreak', S.daily.streak || 0); }
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60);
  setHTML('clock', `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`);
  if (ob) setHTML('obj', `<span class="t">${ob.title}</span>${ob.text}${M && M.timer != null ? ` <span class="tm">⏱ ${Math.ceil(M.timer)}s</span>` : ''}`);
  show('obj', !!ob);
  show('speedo', !!P.car);
  if (P.car) setHTML('speedo', `<b>${Math.round(Math.abs(P.speed) * 3.6)}</b> km/h${audio.radioOn ? '<i>📻 ' + (STATIONS.find(x => x.id === audio.station) || STATIONS[0]).name + '</i>' : ''}`);
  const a = $('act');
  if (cand && !paused) { a.classList.remove('hide'); setHTML('act', cand.label + (isTouch ? '' : '<kbd>E</kbd>')); } else a.classList.add('hide');
  show('brake', !!P.car && isTouch); show('horn', !!P.car && isTouch); show('rides', !!P.car && P.car.own && !M); show('jump', !P.car && isTouch);
  $('rides').classList.toggle('active', RIDES.active);
}

/* ---------------- menus ---------------- */
// Put the player back where they were, and carry on with the mission they were doing
function resumeGame(curM) {
  if (S.pos && pedOK(S.pos.x, S.pos.z)) { P.x = S.pos.x; P.z = S.pos.z; }
  if (curM && !M) setTimeout(() => { if (!M && !done.has(curM.id)) { startMission(curM); toast(`▶ Picking up where you left off: ${curM.title}`, 3500); } }, 1600);
}
function title() {
  const prog = done.size || S.grace || S.cur;
  const curM = S.cur && !done.has(S.cur) ? MISSIONS.find(x => x.id === S.cur) : null;
  modal(`<div class="logo">KINGDOM<br>STREETZ</div><p class="sub">An open-world city where every mission is an act of kindness.</p>
  <ul class="how"><li>⭐ Walk or drive into a <b>gold beam</b> to start a story mission (${MISSIONS.length} to complete) across 9 Bible-city districts</li><li>🙏 Help people with a <b>bubble</b> over their head</li><li>📜 Find 12 <b>hidden scrolls</b> around the city</li>${prog ? `<li>💾 Saved: <b>${done.size}/${MISSIONS.length}</b> missions · <b>${S.grace}</b> Grace${curM ? ` · you were on <b>${curM.title}</b>` : ''}</li>` : ''}<li>🚗 Your <b>blue car</b> is parked outside Kingdom Church. Press 🚕 inside it for Good Neighbour Rides</li>
  ${isTouch ? '<li>👆 Left thumb: move/drive · Right thumb: look around · Big button: act</li>' : '<li>⌨️ <b>Arrow keys</b> move &amp; drive (WASD also works) · E act · Space jump/brake · Shift run · M map · T rides · R radio · H horn · Esc menu · drag the mouse to look around</li>'}</ul>`,
    [{ label: prog ? 'Continue' : 'Play', fn: () => { playing = true; audio.init(); document.body.classList.add('playing'); applySettings(); spawnPet(); if (S.look) dailyGift(); resumeGame(curM); try { cv.tabIndex = 0; cv.focus({ preventScroll: true }); } catch (e) { } if (!S.look) setTimeout(() => openCreator(true), 1900); } }, ...(prog ? [{ label: 'New game', ghost: true, keep: true, fn: confirmNew }] : [])], { cls: 'title' });
}
function confirmNew() { modal('<h2>Start a new game?</h2><p>Your Grace, missions and scrolls will be reset.</p>', [{ label: 'Yes, start over', fn: () => { store.set('ks-save', null); location.reload(); } }, { label: 'Cancel', ghost: true, keep: true, fn: () => playing ? pauseMenu() : title() }]); }
let installEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function pauseMenu() {
  const qb = ['low', 'medium', 'high'].map(q => `<button class="chip${settings.quality === q ? ' on' : ''}" data-q="${q}">${q}</button>`).join('');
  const tb = ['cycle', 'day', 'night'].map(q => `<button class="chip${settings.time === q ? ' on' : ''}" data-t="${q}">${q}</button>`).join('');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  modal(`<h2>Paused</h2>
    <div class="stats"><div><b>${S.grace}</b>Grace</div><div><b>${S.emergencies || 0}</b>Rescues</div><div><b>${done.size}/${MISSIONS.length}</b>Missions</div><div><b>${scrollsGot.size}/12</b>Scrolls</div><div><b>${S.deeds}</b>Deeds</div><div><b>${S.rides}</b>Rides</div></div>
    <div class="row"><span>Graphics</span><div>${qb}</div></div>
    <div class="row"><span>Time of day</span><div>${tb}</div></div>
    <div class="row"><span>Weather</span><div>${['auto', 'clear', 'rain'].map(q => `<button class="chip${(settings.weather || 'auto') === q ? ' on' : ''}" data-w="${q}">${q}</button>`).join('')}</div></div>
    <div class="row"><span>Christmas</span><div><button class="chip${XMAS ? ' on' : ''}" id="xmT">${XMAS ? 'on' : 'off'}</button>${XMAS ? `<button class="chip${settings.snow ? ' on' : ''}" id="snT">snow ${settings.snow ? 'on' : 'off'}</button>` : ''}</div></div>
    <div class="row"><span>Car radio</span><div>${STATIONS.map(st => `<button class="chip${audio.station === st.id ? ' on' : ''}" data-st="${st.id}">${st.id === 'off' ? 'Off' : st.name}</button>`).join('')}</div></div>
    <p class="small">${installEvt ? '<button class="chip on" id="inst">Install as app</button>' : ios ? 'To install: tap Share, then “Add to Home Screen”.' : 'Tip: use your browser’s “Install app” option to add Kingdom Streetz to your home screen.'}</p>`,
    [{ label: 'Resume' }, { label: '❓ How to play', ghost: true, keep: true, fn: helpMenu }, { label: '⚙️ Settings', ghost: true, keep: true, fn: settingsMenu }, { label: '⭐ Missions', ghost: true, keep: true, fn: missionsMenu }, { label: '📖 Bible Book', ghost: true, keep: true, fn: bibleBook }, { label: '🎣 Fish journal', ghost: true, keep: true, fn: fishMenu }, { label: '💾 Save & transfer', ghost: true, keep: true, fn: saveMenu }, { label: '🏠 Unstuck: go to church', ghost: true, fn: unstuck }, { label: '🏆 Achievements', ghost: true, keep: true, fn: achMenu }, { label: '📷 Photo mode', ghost: true, keep: true, fn: openPhoto }, { label: '🎨 Garage', ghost: true, keep: true, fn: openGarage }, { label: '🍇 Fruit of the Spirit', ghost: true, keep: true, fn: fruitMenu }, { label: '📅 Daily', ghost: true, keep: true, fn: dailyMenu }, { label: '📜 Scroll journal', ghost: true, keep: true, fn: journalMenu }, { label: '🌐 Play online', ghost: true, keep: true, fn: onlineMenu }, { label: '👤 Edit character', ghost: true, keep: true, fn: () => { closeModal(); openCreator(false); } }, { label: 'New game', ghost: true, keep: true, fn: confirmNew }], { cls: 'menu' });
  const card = $('card');
  card.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { if (settings.quality === b.dataset.q) return; settings.quality = b.dataset.q; store.set('ks-settings', settings); saveGame(); location.reload(); });
  card.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { settings.time = b.dataset.t; store.set('ks-settings', settings); if (settings.time === 'day') hour = 11; if (settings.time === 'night') hour = 22; pauseMenu(); });
  card.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { settings.weather = b.dataset.w; store.set('ks-settings', settings); weather.setMode(settings.weather); pauseMenu(); });
  card.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { audio.station = b.dataset.st; audio.radioOn = audio.station !== 'off'; settings.station = audio.station; store.set('ks-settings', settings); pauseMenu(); });
  $('xmT').onclick = () => { settings.xmas = !XMAS; store.set('ks-settings', settings); saveGame(); location.reload(); };
  const snT = $('snT'); if (snT) snT.onclick = () => { settings.snow = !settings.snow; store.set('ks-settings', settings); pauseMenu(); };
  const ib = $('inst'); if (ib) ib.onclick = async () => { installEvt.prompt(); installEvt = null; };
}
/* ---------------- garage ---------------- */
let garaging = false, garageA = 0;
const PAINTS = ['#1f6feb', '#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#6a994e', '#8338ec', '#ff70a6', '#e5e5e5', '#222831', '#7f5539', '#adb5bd', '#0b3d2e', '#c9a227'];
const CAR_TYPES = { sedan: 'Saloon', hatch: 'Hatchback', suv: 'SUV', sports: 'Sports', pickup: 'Pickup', van: 'Van', taxi: 'Taxi' };
function respawnMyCar(col, type) {
  const c = myCar, inIt = P.car === c; scene.remove(c.m);
  const m = makeCar(col, type); m.rotation.order = 'YXZ'; scene.add(m); c.m = m; c.len = m.userData.len; c.col = col; c.type = type;
  if (inIt) { c.m.add(headSpot); c.m.add(headSpot.target); }
  S.car = { col, type }; saveGame(); if (window.__online) window.__online.lookDirty = true;
}
function openGarage() {
  if (P.car && P.car !== myCar) { toast('Get in (or near) your own car first.'); return; }
  closeModal(); garaging = true; paused = true; document.body.classList.add('creating'); garageA = myCar.a + 2.4; renderGarage(); $('creator').classList.remove('hide');
}
function renderGarage() {
  const col = myCar.col || '#1f6feb', type = myCar.type || 'sedan';
  $('creator').innerHTML = `<h2>Kingdom Customs</h2><p class="small" style="margin:0 0 8px;opacity:.85">Free respray and a new body for your car. Drag to look around it.</p>
  <div class="grp"><span>Body style</span><div>${Object.entries(CAR_TYPES).map(([k, v]) => `<button class="chip${type === k ? ' on' : ''}" data-ct="${k}">${v}</button>`).join('')}</div></div>
  <div class="grp"><span>Paint</span><div class="sws">${PAINTS.map(c => `<button class="sw${col === c ? ' on' : ''}" data-pc="${c}" style="background:${c}" aria-label="paint ${c}"></button>`).join('')}</div></div>
  <div class="btns"><button class="btn" id="gDone">Done</button></div>`;
  const C = $('creator');
  C.querySelectorAll('[data-ct]').forEach(b => b.onclick = () => { respawnMyCar(myCar.col, b.dataset.ct); audio.door(); renderGarage(); });
  C.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => { respawnMyCar(b.dataset.pc, myCar.type || 'sedan'); audio.noise(0.4, 3000, 0.08, 'highpass'); renderGarage(); });
  $('gDone').onclick = closeGarage;
}
function closeGarage() { garaging = false; paused = false; document.body.classList.remove('creating'); $('creator').classList.add('hide'); cam.lastDrag = -99; toast('🚗 Looking sharp!', 1800); }
/* ---------------- photo mode ---------------- */
const photo = { on: false, r: 8, yaw: 0, pitch: 0.35, h: 1.2, filter: 0, shot: false };
const FILTERS = [['Natural', 'none'], ['Warm', 'sepia(.28) saturate(1.25) brightness(1.04)'], ['Vivid', 'saturate(1.6) contrast(1.08)'], ['Black & white', 'grayscale(1) contrast(1.15)'], ['Vintage', 'sepia(.55) contrast(.92) brightness(1.05) saturate(.8)'], ['Dreamy', 'brightness(1.08) saturate(1.2) blur(.4px)']];
function openPhoto() {
  closeModal(); photo.on = true; paused = true; document.body.classList.add('photo'); cam.pitch = 0.2; photo.r = 7; halo.visible = false;
  renderPhotoBar();
}
function renderPhotoBar() {
  let bar = $('photoBar'); if (!bar) { bar = document.createElement('div'); bar.id = 'photoBar'; document.body.appendChild(bar); }
  bar.innerHTML = `<button class="chip" id="phOut" aria-label="Zoom out">－</button><button class="chip" id="phIn" aria-label="Zoom in">＋</button><button class="chip" id="phF">🎨 ${FILTERS[photo.filter][0]}</button><button class="btn" id="phSnap">📸 Save photo</button><button class="chip" id="phX">✕ Exit</button>`;
  $('c').style.filter = FILTERS[photo.filter][1] === 'none' ? '' : FILTERS[photo.filter][1];
  $('phOut').onclick = () => photo.r = Math.min(40, photo.r * 1.25); $('phIn').onclick = () => photo.r = Math.max(2.2, photo.r / 1.25);
  $('phF').onclick = () => { photo.filter = (photo.filter + 1) % FILTERS.length; renderPhotoBar(); };
  $('phSnap').onclick = () => { photo.shot = true; }; $('phX').onclick = closePhoto;
}
function closePhoto() { halo.visible = !P.car; photo.on = false; paused = false; document.body.classList.remove('photo'); $('c').style.filter = ''; const b = $('photoBar'); if (b) b.remove(); cam.lastDrag = -99; }
function takePhoto() {
  photo.shot = false;
  try {
    const src = $('c'), w = src.width, h = src.height, out = document.createElement('canvas'); out.width = w; out.height = h; const g = out.getContext('2d');
    const f = FILTERS[photo.filter][1]; if (f !== 'none') g.filter = f; g.drawImage(src, 0, 0); g.filter = 'none';
    const fs = Math.round(h * 0.035); g.font = `400 ${fs}px Anton, Impact, sans-serif`; g.textAlign = 'right'; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText('KINGDOM STREETZ', w - fs * 0.6 + 2, h - fs * 0.6 + 2); g.fillStyle = '#ffd46b'; g.fillText('KINGDOM STREETZ', w - fs * 0.6, h - fs * 0.6);
    const flash = document.createElement('div'); flash.className = 'flash'; document.body.appendChild(flash); setTimeout(() => flash.remove(), 600); audio.noise(0.12, 4000, 0.15, 'highpass');
    out.toBlob(b => { if (!b) return; const url = URL.createObjectURL(b), a = document.createElement('a'); a.href = url; a.download = `kingdom-streets-${Date.now()}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); toast('📸 Photo saved', 1800); S.photos = (S.photos || 0) + 1; saveGame(); }, 'image/png');
  } catch (e) { toast('Sorry, this browser blocked saving the photo.'); }
}
/* ---------------- character creator ---------------- */
let creating = false, creatorFirst = false, creatorA = 0;
const SWX = (arr, key, look) => arr.map(c => `<button class="sw${look[key] === c ? ' on' : ''}" data-k="${key}" data-v="${c}" style="background:${c}" aria-label="${key} ${c}"></button>`).join('');
const CHX = (arr, key, look, labels = {}) => arr.map(v => `<button class="chip${look[key] === v ? ' on' : ''}" data-k="${key}" data-v="${v}">${labels[v] || v}</button>`).join('');
function openCreator(first) { if (P.car) exitCar(); creating = true; creatorFirst = first; paused = true; document.body.classList.add('creating'); P.a = Math.atan2(camera.position.z - P.z, camera.position.x - P.x); creatorA = P.a; renderCreator(); $('creator').classList.remove('hide'); }
function renderCreator() {
  const L = playerLook(), isKit = Number.isInteger(L.kit) && !!KIT.people;
  $('creator').innerHTML = `<h2>${creatorFirst ? 'Create your character' : 'Your character'}</h2>
  <label class="fld">Name<input id="pname" maxlength="14" placeholder="Your name" value="${(S.name || '').replace(/[<>"&]/g, '')}"></label>
  <div class="grp"><span>Style</span><div><button class="chip${isKit ? '' : ' on'}" data-style="own">🧑 Build my own</button>${KIT.people ? `<button class="chip${isKit ? ' on' : ''}" data-style="kit">😀 Cartoon character</button>` : ''}</div></div>
${isKit ? `  <div class="grp"><span>Character</span><div>${KIT_NAMES.slice(0, KIT.people.length).map((n, i) => `<button class="chip${L.kit === i ? ' on' : ''}" data-kit="${i}">${n}</button>`).join('')}</div></div>
` : `  <div class="grp"><span>Body</span><div>${CHX(['m', 'f'], 'body', L, { m: 'Male', f: 'Female' })}</div></div>
  <div class="grp"><span>Skin tone</span><div class="sws">${SWX(SKIN_TONES, 'skin', L)}</div></div>
  <div class="grp"><span>Hair</span><div>${CHX(HAIR_STYLES, 'hairStyle', L, { wrap: 'gele wrap' })}</div></div>
  <div class="grp"><span>Hair colour</span><div class="sws">${SWX(HAIR_COLS, 'hair', L)}</div></div>
  <div class="grp"><span>Outfit</span><div>${CHX(OUTFITS, 'outfit', L, { tshirt: 'T-shirt', longsleeve: 'Long sleeve', shirt: 'Shirt', hoodie: 'Hoodie', suit: 'Suit', jersey: 'Jersey', dress: 'Dress', robe: 'Robe' })}</div></div>
  <div class="grp"><span>Pattern</span><div>${CHX(PATTERNS, 'pattern', { pattern: L.pattern || 'plain' }, { ankara: 'Ankara', kente: 'Kente', floral: 'Floral', dots: 'Polka dots', plaid: 'Plaid', stripes: 'Stripes', plain: 'Plain' })}</div></div>
  <div class="grp"><span>Extras</span><div>${['glasses', 'watch', 'bag', 'cross', ...(L.body === 'f' ? ['earrings'] : [])].map(k => `<button class="chip${L[k] ? ' on' : ''}" data-tog="${k}">${{ glasses: '👓 Glasses', watch: '⌚ Watch', bag: '🎒 Backpack', cross: '✝️ Cross', earrings: '💫 Earrings' }[k]}</button>`).join('')}</div></div>
  <div class="grp"><span>${L.outfit === 'dress' ? 'Dress' : L.outfit === 'robe' ? 'Robe' : 'Top'} colour</span><div class="sws">${SWX(CLOTH_COLS, L.outfit === 'dress' ? 'dressCol' : L.outfit === 'robe' ? 'robeCol' : 'top', L)}</div></div>
  <div class="grp"><span>Trousers</span><div class="sws">${SWX(['#1d3557', '#2b2d42', '#111111', '#5c4b3a', '#6b705c', '#7f5539', '#adb5bd', '#f5f5f5', '#3a86ff'], 'bottom', L)}</div></div>
  <div class="grp"><span>Shoes</span><div class="sws">${SWX(['#1a1a1a', '#f2f2f2', '#6b3a1e', '#c1121f', '#3a86ff', '#ffd60a'], 'shoes', L)}</div></div>
  ${L.body === 'm' ? `<div class="grp"><span>Beard</span><div>${CHX([false, true].map(String), 'beard', { beard: String(!!L.beard) }, { false: 'No', true: 'Yes' })}</div></div>` : ''}
`}
  <div class="btns"><button class="btn ghost" id="crRand">🎲 Random</button><button class="btn" id="crDone">${creatorFirst ? 'Start playing' : 'Done'}</button></div>`;
  const C = $('creator');
  C.querySelectorAll('[data-tog]').forEach(b => b.onclick = () => { const L2 = playerLook(); L2[b.dataset.tog] = !L2[b.dataset.tog]; S.look = L2; rebuildPlayer(); renderCreator(); audio.tone(880, 0.05, 'sine', 0.05); });
  C.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const L2 = playerLook(); let v = b.dataset.v; if (b.dataset.k === 'beard') v = v === 'true'; L2[b.dataset.k] = v; if (b.dataset.k === 'top') { L2.dressCol = v; L2.robeCol = v; } S.look = L2; rebuildPlayer(); renderCreator(); audio.tone(880, 0.05, 'sine', 0.05); });
  C.querySelectorAll('[data-style]').forEach(b => b.onclick = () => { const L2 = playerLook(); if (b.dataset.style === 'kit') L2.kit = Number.isInteger(L2.kit) ? L2.kit : Math.floor(Math.random() * KIT.people.length); else delete L2.kit; S.look = L2; rebuildPlayer(); renderCreator(); audio.tone(880, 0.05, 'sine', 0.05); });
  C.querySelectorAll('[data-kit]').forEach(b => b.onclick = () => { const L2 = playerLook(); L2.kit = +b.dataset.kit; S.look = L2; rebuildPlayer(); renderCreator(); audio.tone(880, 0.05, 'sine', 0.05); });
  $('pname').oninput = e => { S.name = e.target.value.trim().slice(0, 14); };
  $('crRand').onclick = () => { const r = randomLook(); delete r.bag; if (Number.isInteger(playerLook().kit) && KIT.people) r.kit = Math.floor(Math.random() * KIT.people.length); S.look = r; rebuildPlayer(); renderCreator(); audio.tone(660, 0.06, 'sine', 0.05); };
  $('crDone').onclick = closeCreator;
}
function closeCreator() { creating = false; paused = false; document.body.classList.remove('creating'); $('creator').classList.add('hide'); if (!S.look) S.look = playerLook(); saveGame(); cam.lastDrag = -99; cam.yaw = P.a + Math.PI; if (creatorFirst) say('', `Welcome to Kingdom Streetz${S.name ? ', ' + S.name : ''}! Your blue car is parked just ahead.`, 4500); }
document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !paused) pauseMenu(); });

/* ---------------- online play: SafeChat + moderation ---------------- */
const online = new Online({ scene, store }); window.__online = online;
let emoteT = 0, myEmote = null, quickCat = 0;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
online.onStatus = (st, msg) => { renderOnlineHud(); if (msg) toast('🌐 ' + msg, 4000); if (!$('modal').classList.contains('hide') && $('card').classList.contains('online')) onlineMenu(); };
online.onPlayers = () => { renderOnlineHud(); if (!$('modal').classList.contains('hide') && $('card').classList.contains('online')) onlineMenu(); };
online.onLog = () => renderChatLog();
function renderOnlineHud() {
  const on = online.state === 'online';
  $('onlinePill').classList.toggle('hide', online.state === 'off');
  $('onlinePill').innerHTML = on ? `🌐 ${esc(online.roomLabel())} · <b>${online.players.size + 1}</b> here` : online.state === 'connecting' ? '🌐 Connecting…' : '🌐 Offline';
  $('chatBtn').classList.toggle('hide', !on); if (!on) $('quick').classList.add('hide');
}
function renderChatLog() {
  const now = performance.now(), el = $('chatlog');
  const rows = online.log.filter(m => now - m.t < 20000).slice(-5);
  el.innerHTML = rows.map(m => m.sys ? `<div class="sys">${esc(m.text)}</div>` : `<div><b class="${m.mine ? 'me' : ''}">${esc(m.who)}:</b> ${esc(m.text)}</div>`).join('');
  el.classList.toggle('hide', !rows.length);
}
setInterval(renderChatLog, 2000);
function toggleQuick(force) {
  const q = $('quick'), show = force !== undefined ? force : q.classList.contains('hide');
  q.classList.toggle('hide', !show); if (show) renderQuick();
}
function renderQuick() {
  const q = $('quick');
  q.innerHTML = `<div class="qtabs">${PHRASES.map((c, i) => `<button class="chip${i === quickCat ? ' on' : ''}" data-qc="${i}">${c.cat}</button>`).join('')}<button class="chip" data-qx="1" aria-label="Close">✕</button></div>
  <div class="qph">${PHRASES[quickCat].list.map(t => `<button class="qp" data-qp="${FLAT.indexOf(t)}">${esc(t)}</button>`).join('')}</div>
  <div class="qem">${EMOTES.map(e => `<button class="qp em" data-qe="${e.id}">${e.e} ${e.n}</button>`).join('')}</div>`;
  q.querySelectorAll('[data-qc]').forEach(b => b.onclick = () => { quickCat = +b.dataset.qc; renderQuick(); });
  q.querySelector('[data-qx]').onclick = () => toggleQuick(false);
  q.querySelectorAll('[data-qp]').forEach(b => b.onclick = () => { if (online.chat(+b.dataset.qp)) { sayMine(FLAT[+b.dataset.qp]); toggleQuick(false); } });
  q.querySelectorAll('[data-qe]').forEach(b => b.onclick = () => { doEmote(b.dataset.qe); toggleQuick(false); });
}
let myBubble = null, myBubbleT = 0;
function sayMine(text) { if (myBubble) P.model.remove(myBubble); myBubble = makeLabel(text, 0.5, { bg: 'rgba(255,255,255,.95)', fg: '#1b1b1b' }); myBubble.position.y = 2.9; P.model.add(myBubble); clearTimeout(myBubbleT); myBubbleT = setTimeout(() => { if (myBubble) { P.model.remove(myBubble); myBubble = null; } }, 5000); }
// Jumping: a quick crouch, take-off, and a front flip if you press jump again in the air
function doJump() {
  const u = P.model.userData;
  if (P.y <= 0.001 && !(P.jumpT > 0)) { P.jumpT = 0.085; u.crouch = true; return; }
  if (P.y > 0.25 && !P.dbl && P.vy < 3.5) { P.dbl = true; P.vy = 4.4; u.flipT = 0; audio.tone(660, 0.08, 'triangle', 0.05); audio.tone(990, 0.1, 'triangle', 0.04, 0.06); }
}
function doEmote(id) { myEmote = id; emoteT = id === 'dance' || id === 'sit' ? 30 : 3; if (id === 'jump' && !P.car) doJump(); online.emote(id); }
$('chatBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); toggleQuick(); });
$('onlinePill').addEventListener('click', () => onlineMenu());
function onlineMenu() {
  if (!playing) return;
  const st = online.state, on = st === 'online';
  const plist = [...online.players.values()].map(p => { const nm = esc(nameOf(p)), m = online.muted.has(p.id); return `<div class="pl"><b>🌐 ${nm}</b><span><button class="chip" data-mu="${p.id}">${m ? 'Unmute' : 'Mute'}</button><button class="chip" data-bl="${p.id}">Block</button><button class="chip" data-rp="${p.id}">Report</button></span></div>`; }).join('') || '<p class="small">No one else is here yet. Share your friends room code so friends can join you.</p>';
  modal(`<h2>Play Online</h2>
  <div class="safe"><b>🛡️ Safe for all ages</b><ul><li>Chat uses <b>preset friendly phrases only</b>. There is no typing, so nobody can share rude words or personal details.</li><li>Online names are made up for you, never your real name.</li><li>Other players are <b>ghosts</b>: they can’t crash into you or block you.</li><li>You can mute, block or report anyone. Spammers are muted automatically.</li></ul></div>
  <div class="row"><span>Your online name</span><div><b style="color:#ffd46b">${esc(online.displayName)}</b><button class="chip" id="reroll">🎲 New</button></div></div>
  <div class="row"><span>Status</span><div>${on ? `✅ ${esc(online.roomLabel())}` : st === 'connecting' ? '⏳ Connecting…' : st === 'error' ? '⚠️ Not connected' : 'Offline'}</div></div>
  ${on ? `<div class="row"><span>Chat bubbles</span><div><button class="chip${online.bubbles ? ' on' : ''}" id="bubT">${online.bubbles ? 'on' : 'off'}</button></div></div><div class="kicker" style="margin-top:10px">Players here</div>${plist}` : `
  <div class="kicker" style="margin-top:10px">Public cities</div><div class="btns" style="margin-bottom:8px">${[1, 2, 3].map(n => `<button class="chip" data-room="CITY${n}">City ${n}</button>`).join('')}</div>
  <div class="kicker">Friends room</div><div class="btns"><button class="chip" id="mkRoom">✨ Create room</button><input id="roomCode" maxlength="6" placeholder="CODE" aria-label="Friends room code" autocomplete="off"><button class="chip" id="joinRoom">Join</button></div>`}`,
    [on ? { label: 'Leave online', ghost: true, keep: true, fn: () => { online.disconnect(); onlineMenu(); } } : null, { label: 'Close' }].filter(Boolean), { cls: 'menu online' });
  const c = $('card');
  $('reroll').onclick = () => { online.reroll(); onlineMenu(); };
  c.querySelectorAll('[data-room]').forEach(b => b.onclick = () => online.connect(b.dataset.room, playerLook));
  const mk = $('mkRoom'); if (mk) mk.onclick = () => { const code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); online.connect(code, playerLook); toast(`Friends room ${code} created. Tell your friends the code!`, 6000); };
  const jr = $('joinRoom'); if (jr) jr.onclick = () => { const v = $('roomCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (v.length >= 4) online.connect(v, playerLook); else toast('Enter the 4–6 letter room code.'); };
  const bt = $('bubT'); if (bt) bt.onclick = () => { online.bubbles = !online.bubbles; online.save(); onlineMenu(); };
  c.querySelectorAll('[data-mu]').forEach(b => b.onclick = () => online.mute(b.dataset.mu, !online.muted.has(b.dataset.mu)));
  c.querySelectorAll('[data-bl]').forEach(b => b.onclick = () => { online.block(b.dataset.bl); toast('Player blocked. You won’t see them again.'); });
  c.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => reportMenu(b.dataset.rp));
}
const nameOf = p => { const ADJ_FALLBACK = ''; return p && p.name ? (window.__nameStr ? window.__nameStr(p.name) : '') : ADJ_FALLBACK; };
function reportMenu(pid) {
  modal(`<h2>Report player</h2><p>Why are you reporting this player? They will also be blocked for you.</p><div class="btns" style="flex-direction:column">${['Spamming', 'Being unkind', 'Griefing / following me', 'Something else'].map(r => `<button class="chip" data-why="${r}">${r}</button>`).join('')}</div>`, [{ label: 'Cancel', ghost: true, keep: true, fn: onlineMenu }], { cls: 'menu online' });
  $('card').querySelectorAll('[data-why]').forEach(b => b.onclick = () => { online.report(pid, b.dataset.why); onlineMenu(); });
}

/* ---------------- penalties & Fruit of the Spirit ---------------- */
function penalty(n) { if (has('gentleness')) return ''; S.grace = Math.max(0, S.grace - n); return ` −${n} Grace.`; }
const FRUITS = [
  { id: 'love', name: 'Love', e: '❤️', cost: 40, d: 'Helping people earns double Grace, including street emergencies.' },
  { id: 'joy', name: 'Joy', e: '😄', cost: 50, d: 'Walk and run 20% faster.' },
  { id: 'peace', name: 'Peace', e: '🕊️', cost: 60, d: 'Frightened animals stay calm and runaways slow down.' },
  { id: 'patience', name: 'Patience', e: '⏳', cost: 75, d: '30% more time on timed missions and emergencies.' },
  { id: 'kindness', name: 'Kindness', e: '🤝', cost: 90, d: 'More people around the city ask for your help.' },
  { id: 'goodness', name: 'Goodness', e: '🌟', cost: 110, d: 'Good Neighbour Rides earn double Grace.' },
  { id: 'faith', name: 'Faithfulness', e: '📜', cost: 130, d: 'Sense hidden scrolls: your radar glows when one is within 45 m.' },
  { id: 'gentleness', name: 'Gentleness', e: '🌿', cost: 150, d: 'Never lose Grace for bumps and near-misses.' },
  { id: 'self', name: 'Self-control', e: '🎯', cost: 175, d: 'Sharper steering, stronger brakes and a higher top speed.' },
];
let fruitHinted = false;
function fruitHint() { const c = FRUITS.find(f => !has(f.id) && S.grace >= f.cost); if (c && !fruitHinted) { fruitHinted = true; setTimeout(() => toast(`🍇 You can unlock the Fruit of ${c.name}! Open the ☰ menu.`, 4500), 3000); } }
function fruitMenu() {
  const cards = FRUITS.map(f => { const own = has(f.id), can = S.grace >= f.cost; return `<div class="fruit${own ? ' own' : ''}"><div class="fe">${f.e}</div><div class="ft"><b>${f.name}</b><span>${f.d}</span></div>${own ? '<em>Unlocked</em>' : `<button class="chip${can ? ' on' : ''}" data-f="${f.id}" ${can ? '' : 'disabled'}>✝ ${f.cost}</button>`}</div>`; }).join('');
  modal(`<h2>Fruit of the Spirit</h2><p class="small">Spend Grace to grow in character. Each fruit gives you a new ability. You have <b style="color:#ffd46b">✝ ${S.grace}</b>.</p><div class="fruits">${cards}</div><blockquote>“But the fruit of the Spirit is love, joy, peace, patience, kindness, goodness, faith, gentleness, and self-control.”<cite>Galatians 5:22-23 (WEB)</cite></blockquote>`, [{ label: 'Back', keep: true, fn: pauseMenu }], { cls: 'menu' });
  $('card').querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const f = FRUITS.find(x => x.id === b.dataset.f); if (S.grace < f.cost || has(f.id)) return; S.grace -= f.cost; S.fruits.push(f.id); saveGame(); audio.passed(); fruitMenu(); });
}

function journalMenu() {
  const rows = SCROLL_POS.map((p, i) => scrollsGot.has(i) ? `<div class="dch done"><div><b>✅ Scroll ${i + 1}</b><span>${SCROLL_VERSES[i][1]}</span></div><p class="jv">“${SCROLL_VERSES[i][0]}”</p></div>` : `<div class="dch"><div><b>📜 Scroll ${i + 1}</b><span>Not found</span></div><p class="jv">${p.clue}</p></div>`).join('');
  modal(`<h2>Scroll Journal</h2><p class="small">Twelve scrolls are hidden around the city. Each clue points to a hiding place. When you’re close, look for a faint sparkle. Found ${scrollsGot.size}/12.</p>${rows}`, [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, { label: 'Close' }], { cls: 'menu' });
}
/* ---------------- daily challenges ---------------- */
const DAILY_POOL = [
  { id: 'help', t: 'Help 4 people with a bubble', g: 4, ev: 'deed' }, { id: 'emerg', t: 'Respond to 2 street emergencies', g: 2, ev: 'emergency' },
  { id: 'rides', t: 'Give 2 Good Neighbour rides', g: 2, ev: 'ride' }, { id: 'drive', t: 'Drive 3 km', g: 3000, ev: 'drive', km: 1 },
  { id: 'walk', t: 'Walk 800 m', g: 800, ev: 'walk', km: 1 }, { id: 'districts', t: 'Visit 4 different districts', g: 4, ev: 'district' },
  { id: 'verse', t: 'Read the verse of the day', g: 1, ev: 'verse' }, { id: 'scroll', t: 'Find a hidden scroll', g: 1, ev: 'scroll' },
];
const EXTRA_VERSES = [['This is the day that Yahweh has made. We will rejoice and be glad in it!', 'Psalm 118:24'], ['Cast all your worries on him, because he cares for you.', '1 Peter 5:7'], ['The joy of Yahweh is your strength.', 'Nehemiah 8:10'], ['Love your neighbor as yourself.', 'Mark 12:31'], ['Whatever you do, work heartily, as for the Lord.', 'Colossians 3:23'], ['Be still, and know that I am God.', 'Psalm 46:10'], ['Each one should give as he has determined in his heart; not grudgingly, or under compulsion; for God loves a cheerful giver.', '2 Corinthians 9:7']];
const distAcc = { drive: 0, walk: 0 };
const dstr = d => d.toLocaleDateString('en-CA');
function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }
function ensureDaily() {
  const d = dstr(new Date()); if (S.daily && S.daily.date === d) return;
  const r = seeded(d), pool = DAILY_POOL.filter(x => x.id !== 'scroll' || scrollsGot.size < 12), picks = [];
  while (picks.length < 3) { const c = pool[Math.floor(r() * pool.length)]; if (!picks.includes(c)) picks.push(c); }
  const prev = S.daily || {}, y = dstr(new Date(Date.now() - 864e5));
  const allV = [...SCROLL_VERSES, ...EXTRA_VERSES];
  S.daily = { date: d, list: picks.map(p => ({ id: p.id, p: 0, done: false })), seen: [], streak: (prev.last === y || prev.last === d) ? (prev.streak || 0) : 0, last: prev.last || null, all: false, verse: allV[Math.floor(r() * allV.length)] };
  saveGame();
}
function dailyEvent(ev, amt = 1, key) {
  ensureDaily(); const D = S.daily;
  for (const c of D.list) {
    const def = DAILY_POOL.find(x => x.id === c.id); if (!def || def.ev !== ev || c.done) continue;
    if (ev === 'district') { if (D.seen.includes(key)) continue; D.seen.push(key); }
    c.p = Math.min(def.g, c.p + amt);
    if (c.p >= def.g) { c.done = true; addGrace(20); toast(`📅 Daily challenge complete: ${def.t}! +20 Grace`, 3500); audio.chime(); }
  }
  if (!D.all && D.list.every(c => c.done)) { D.all = true; const y = dstr(new Date(Date.now() - 864e5)); D.streak = D.last === y ? (D.streak || 0) + 1 : 1; D.last = D.date; addGrace(50); banner('DAILY COMPLETE', `🔥 ${D.streak}-day streak · +50 Grace`); audio.passed(); fruitHint(); }
}
function dailyMenu() {
  ensureDaily(); const D = S.daily;
  const rows = D.list.filter(c => DAILY_POOL.some(x => x.id === c.id)).map(c => { const def = DAILY_POOL.find(x => x.id === c.id), pc = Math.round(c.p / def.g * 100), val = def.km ? `${(c.p / 1000).toFixed(1)} / ${def.g / 1000} km` : `${c.p} / ${def.g}`; return `<div class="dch${c.done ? ' done' : ''}"><div><b>${c.done ? '✅ ' : ''}${def.t}</b><span>${val}</span></div><i><u style="width:${pc}%"></u></i></div>`; }).join('');
  modal(`<h2>Daily Challenges</h2><p class="small">Complete all three for a <b>+50 Grace</b> bonus and keep your streak alive. Each one gives +20. They reset at midnight.</p><div class="streak">🔥 <b>${D.streak || 0}</b>-day streak</div>${rows}<div class="kicker" style="margin-top:14px">Verse of the day</div><blockquote>“${D.verse[0]}”<cite>${D.verse[1]} (WEB)</cite></blockquote>`, [{ label: 'Back to menu', ghost: true, keep: true, fn: () => playing ? pauseMenu() : closeModal() }, { label: 'Close', fn: () => { } }], { cls: 'menu' });
  dailyEvent('verse');
}
$('dailyPill').addEventListener('click', () => { if (playing && !paused) dailyMenu(); });

/* ---------------- street emergencies ---------------- */
let EV = null, evCool = 25;
const EVN = [mkNPC('evA', '', 0, 0, { hidden: true, tag: false }), mkNPC('evB', '', 0, 0, { hidden: true, tag: false })];
function reskin(n, look, name) {
  scene.remove(n.model); disposeHuman(n.model); const m = makePerson(look); scene.add(m); n.model = m; n.name = name;
  n.label = makeLabel(name, 0.4); n.label.position.y = 2.3; m.add(n.label);
  n.bubble = makeBubble('⭐', '#ffd46b'); n.bubble.position.y = 3.0; n.bubble.visible = false; m.add(n.bubble);
  n.hidden = false; n.follow = n.riding = n.carried = false; n.pose = 'stand'; n.evE = null; n.speed = 3.2;
}
const FIRST = ['Grace', 'Daniel', 'Esther', 'Samuel', 'Priscilla', 'Tobi', 'Ngozi', 'Ahmed', 'Mei', 'Lucas', 'Amara', 'Joel', 'Hannah', 'Kofi'];
const evTypes = ['fallen', 'lost', 'breakdown', 'fire', 'spill'];
function evSpot(minD, maxD, from = P) { const giv = MISSIONS.filter(m => !done.has(m.id)).map(m => NPC[m.giver]); const c = CURBS.filter(p => { const d = dist(p, from); return d > minD && d < maxD && giv.every(g => dist(g, p) > 25); }); return c.length ? pick(c) : null; }
function spawnEmergency() {
  const type = pick(evTypes), A = evSpot(50, 130); if (!A) return;
  const [a, b] = EVN, nm = pick(FIRST), time = 80 * (has('patience') ? 1.3 : 1);
  EV = { type, t: time, stage: 0, items: [], extra: [], where: districtAt(A.x, A.z) };
  if (type === 'fallen') { reskin(a, { look: { body: Math.random() < 0.5 ? 'm' : 'f', hair: '#d9d9d9' } }, nm); a.x = A.x; a.z = A.z; a.pose = 'lying'; poseLying(a.model, true); a.evE = '🤕'; EV.desc = `An elderly person has fallen in ${EV.where}`; }
  if (type === 'lost') { reskin(a, { kid: true }, 'Lost child'); a.x = A.x; a.z = A.z; a.evE = '😢'; const B = evSpot(60, 120, A) || evSpot(30, 200, A); reskin(b, {}, nm + ' (parent)'); b.x = B.x; b.z = B.z; b.evE = '😟'; EV.desc = `A child is lost in ${EV.where}`; }
  if (type === 'breakdown') { reskin(a, {}, nm); const vert = Math.floor(A.x / T) % 12 === 2 || Math.floor(A.x / T) % 12 === 11; const c = addCar({ x: A.x, z: A.z, a: vert ? Math.PI / 2 : 0, col: pick(CARCOLS), type: pick(['sedan', 'hatch', 'van']), parked: true }); EV.car = c; a.x = A.x + (vert ? 1.8 : 0); a.z = A.z + (vert ? 0 : 1.8); a.evE = '🔧'; EV.desc = `A car has broken down in ${EV.where}`; }
  if (type === 'fire') { reskin(a, {}, nm); a.x = A.x + 2.5; a.z = A.z; a.evE = '🔥'; EV.fire = { x: A.x, z: A.z }; const g = new THREE.Group(); g.position.set(A.x, 0.18, A.z); const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 1, 12), new THREE.MeshStandardMaterial({ color: '#2f5d3a' })); bin.position.y = 0.5; g.add(bin); for (let i = 0; i < 4; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: i % 2 ? '#ff7b00' : '#ffcf3a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); f.position.set((Math.random() - 0.5) * 0.4, 1.2 + i * 0.25, (Math.random() - 0.5) * 0.4); f.scale.setScalar(1.2); g.add(f); } scene.add(g); EV.extra.push(g); EV.fireG = g; EV.desc = `A fire has started in ${EV.where}`; }
  if (type === 'spill') { reskin(a, { look: { body: 'f', basket: true } }, nm); a.x = A.x; a.z = A.z; a.evE = '🛍️'; for (let i = 0; i < 4; i++) { const ang = Math.random() * 6.28, r = 2.5 + Math.random() * 3; const x = A.x + Math.cos(ang) * r, z = A.z + Math.sin(ang) * r; if (blocked(x, z, 0.3)) { i--; continue; } const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: pick(['#e63946', '#f77f00', '#ffd60a', '#6a994e']), emissive: '#332200', emissiveIntensity: 0.4 })); m.position.set(x, 0.35, z); scene.add(m); EV.items.push({ x, z, m, got: false }); } EV.desc = `Someone dropped their shopping in ${EV.where}`; }
  audio.alert(); banner('STREET EMERGENCY', EV.desc, 'fail'); toast(`⚠️ ${EV.desc}. Follow the marker!`, 3500);
}
function endEmergency(ok) {
  const [a, b] = EVN;
  if (ok) { const amt = has('love') ? 40 : 20; S.emergencies = (S.emergencies || 0) + 1; S.deeds++; addGrace(amt, P); vfx.sparkle(P.x, 1.6, P.z); audio.passed(); banner('RESCUE COMPLETE', `+${amt} Grace`); dailyEvent('emergency'); }
  else toast('Someone else stepped in to help this time. Keep your eyes open!', 3500);
  setTimeout(() => { for (const n of EVN) { n.hidden = true; n.evE = null; n.follow = n.riding = false; } }, ok ? 4000 : 0);
  if (EV.car) { const c = EV.car; const drop = () => { if (P.car === c) { c.parked = false; return; } scene.remove(c.m); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); }; setTimeout(drop, ok ? 4000 : 0); }
  for (const g of EV.extra) scene.remove(g); for (const it of EV.items) scene.remove(it.m);
  EV = null; evCool = 45 + Math.random() * 35;
}
function updateEvents(dt) {
  if (!EV) { if (!M && !RIDES.active && S.tut >= 3 && !cine) { evCool -= dt; if (evCool <= 0) spawnEmergency(); } return; }
  if (M) { endEmergency(false); return; }
  EV.t -= dt; if (EV.t <= 0) { endEmergency(false); return; }
  const [a, b] = EVN;
  if (EV.type === 'fire' && EV.fireG) { EV.fireG.children.forEach((f, i) => { if (f.isSprite) { const s = 1 + Math.sin(performance.now() / 80 + i) * 0.3; f.scale.setScalar(s * 1.3); } }); if (Math.random() < 0.3) vfx.smoke(EV.fire.x, EV.fire.z, 1.4); }
  if (EV.type === 'breakdown' && EV.car && Math.random() < 0.25) { const c = EV.car; vfx.smoke(c.x + Math.cos(c.a) * 2, c.z + Math.sin(c.a) * 2, 1); }
  if (EV.type === 'lost' && EV.stage === 1 && dist(P, b) < 7 && withPlayer(a)) { a.follow = false; a.riding = false; a.x = b.x + 1; a.z = b.z; a.evE = '😊'; b.evE = '😊'; say(b.name, 'My child! Thank you, thank you so much!'); endEmergency(true); return; }
  if (EV.type === 'spill') for (const it of EV.items) if (!it.got && dist(P, it) < (P.car ? 0 : 1.7)) { it.got = true; it.m.visible = false; audio.pickup(); }
}
function evCandidate() {
  if (!EV || P.car) return null; const [a, b] = EVN;
  if (EV.type === 'fallen' && dist(P, a) < 2.8) return { label: 'Help up', fn: () => { poseLying(a.model, false); a.pose = 'stand'; a.evE = '😊'; say(a.name, 'Thank you! I tripped on the kerb. God bless you.'); endEmergency(true); } };
  if (EV.type === 'lost' && EV.stage === 0 && dist(P, a) < 2.8) return { label: 'Comfort', fn: () => { EV.stage = 1; a.follow = true; a.speed = 3.4; a.evE = '🙂'; say('Lost child', 'I can’t find my mum… will you help me?'); } };
  if (EV.type === 'breakdown' && (dist(P, a) < 2.8 || dist(P, EV.car) < 3.5)) return { label: 'Help fix', fn: () => { a.evE = '😊'; say(a.name, pick(['You changed the tyre in two minutes! Thank you!', 'It starts! You’re a lifesaver!'])); endEmergency(true); } };
  if (EV.type === 'fire' && dist(P, EV.fire) < 3.2) return { label: '🧯 Put out', fn: () => { for (let i = 0; i < 18; i++) vfx.smoke(EV.fire.x + (Math.random() - 0.5), EV.fire.z + (Math.random() - 0.5), 2); a.evE = '😊'; say(a.name, 'You put it out! Thank you!'); endEmergency(true); } };
  if (EV.type === 'spill' && EV.items.every(i => i.got) && dist(P, a) < 2.8) return { label: 'Hand back', fn: () => { a.evE = '😊'; say(a.name, 'Every last apple! You’re so kind.'); endEmergency(true); } };
  return null;
}
function evObjective() {
  const [a, b] = EVN, title = 'Street Emergency', tm = ` <span class="tm">⏱ ${Math.ceil(EV.t)}s</span>`;
  if (EV.type === 'lost') return EV.stage === 0 ? { text: 'Find and comfort the lost child' + tm, tgt: a, title } : (!withPlayer(a) ? { text: 'Go back for the child' + tm, tgt: a, title } : { text: 'Take the child to their parent' + tm, tgt: b, title });
  if (EV.type === 'spill') { const left = EV.items.filter(i => !i.got); return left.length ? { text: `Pick up the dropped shopping (${4 - left.length}/4, on foot)` + tm, tgt: left[0], title } : { text: 'Hand the shopping back' + tm, tgt: a, title }; }
  if (EV.type === 'fire') return { text: 'Put out the fire (on foot)' + tm, tgt: EV.fire, title };
  if (EV.type === 'breakdown') return { text: 'Help the stranded driver' + tm, tgt: a, title };
  return { text: 'Help the fallen person up' + tm, tgt: a, title };
}

/* ---------------- church hub ---------------- */
const SEAT_ORDER = ['widow', 'wounded', 'boy', 'son', 'father', 'zacchaeus', 'ruth', 'ap0', 'ap1', 'ap2'];
const SEATS = []; for (const z of [133.2, 136.8]) for (let i = 0; i < 6; i++) SEATS.push({ x: 109.5 + i * 2.2, z });
{ const wood = new THREE.MeshStandardMaterial({ color: '#7a4a24', roughness: 0.7 });
  for (const z of [133.2, 136.8]) { const seat = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.1, 0.55), wood); seat.position.set(115, 0.63, z); seat.castShadow = true; scene.add(seat); const back = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.6, 0.08), wood); back.position.set(115, 0.98, z + 0.3); back.castShadow = true; scene.add(back); for (const x of [108.6, 115, 121.4]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.5), wood); l.position.set(x, 0.4, z); scene.add(l); } } }
function seatNPC(id) { const n = NPC[id]; if (!n) return; const i = SEAT_ORDER.indexOf(id), s = SEATS[i % SEATS.length]; n.hidden = false; n.follow = n.riding = n.carried = false; n.pose = 'stand'; poseLying(n.model, false); n.x = s.x; n.z = s.z - 0.05; n.a = -Math.PI / 2; n.y = 0; n.model.userData.sit = true; n.evE = null; }
const CHURCH_IDS = { samaritan: ['wounded'], loaves: ['boy'], widow: ['widow'], prodigal: ['son', 'father'], zacchaeus: ['zacchaeus'], ruth: ['ruth'], ambulance: ['ap0', 'ap1', 'ap2'] };
for (const m of MISSIONS) { const orig = m.after; m.after = () => { orig && orig(); for (const id of CHURCH_IDS[m.id] || []) seatNPC(id); }; if (done.has(m.id)) m.after(); }
let atChurch = false;
function updateChurch() {
  const near = !P.car && dist(P, DOORS.church) < 24, count = Object.entries(CHURCH_IDS).filter(([k]) => done.has(k)).reduce((a, [, v]) => a + v.length, 0);
  audio.hymn = near && count > 0;
  if (near && !atChurch && count > 0) say('', `⛪ ${count} ${count === 1 ? 'person' : 'people'} you’ve helped now worship at Kingdom Church.`, 4500);
  if (near && count > 0) S.worship = true;
  atChurch = near;
}
/* ---------------- settings ---------------- */
function applySettings() {
  audio.setMaster(settings.master ?? 1); document.body.classList.toggle('lefty', !!settings.lefty);
  document.body.classList.toggle('bigtext', settings.text === 'large'); document.body.classList.toggle('hugetext', settings.text === 'xl');
  document.body.classList.toggle('bigbtn', !!settings.bigButtons); $('fps').classList.toggle('hide', !settings.fps);
}
function settingsMenu() {
  const chip = (id, on, label) => `<button class="chip${on ? ' on' : ''}" id="${id}">${label ?? (on ? 'on' : 'off')}</button>`;
  const sel = (key, opts, cur) => opts.map(([v, l]) => `<button class="chip${cur === v ? ' on' : ''}" data-set="${key}" data-v="${v}">${l}</button>`).join('');
  modal(`<h2>⚙️ Settings</h2>
    <h3 class="sub">Sound</h3>
    <div class="row"><span>Sound</span><div>${chip('sSnd', settings.sound)}</div></div>
    <div class="row"><span>Master volume</span><div><input type="range" id="sMas" min="0" max="1" step="0.05" value="${settings.master ?? 1}" aria-label="Master volume"></div></div>
    <div class="row"><span>Music volume</span><div><input type="range" id="sMus" min="0" max="1" step="0.05" value="${settings.music}" aria-label="Music volume"></div></div>
    <div class="row"><span>Music on foot</span><div>${chip('sFoot', settings.footMusic)}</div></div>
    <div class="row"><span>Character voices</span><div>${voice.available ? chip('sVoice', settings.voices !== false) : '<span class="small">not supported on this device</span>'}</div></div>
    <h3 class="sub">Camera &amp; controls</h3>
    <div class="row"><span>Look sensitivity</span><div><input type="range" id="sSens" min="0.4" max="2" step="0.1" value="${settings.sens || 1}" aria-label="Look sensitivity"></div></div>
    <div class="row"><span>Field of view</span><div><input type="range" id="sFov" min="50" max="80" step="1" value="${settings.fov || 62}" aria-label="Field of view"></div></div>
    <div class="row"><span>Invert up/down look</span><div>${chip('sInv', !!settings.invert)}</div></div>
    <div class="row"><span>Camera shake</span><div>${chip('sShk', settings.shake !== false)}</div></div>
    <div class="row"><span>Left-handed touch controls</span><div>${chip('sLefty', !!settings.lefty)}</div></div>
    <div class="row"><span>Bigger buttons</span><div>${chip('sBig', !!settings.bigButtons)}</div></div>
    <div class="row"><span>Auto-drive button 🧭</span><div>${chip('sAuto', settings.autoDrive !== false)}</div></div>
    <h3 class="sub">Display</h3>
    <div class="row"><span>Text size</span><div>${sel('text', [['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']], settings.text || 'normal')}</div></div>
    <div class="row"><span>Show FPS</span><div>${chip('sFps', !!settings.fps)}</div></div>
    <p class="small">Your progress saves automatically on this device.</p>`, [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, { label: 'Done' }], { cls: 'menu' });
  const save = () => { store.set('ks-settings', settings); applySettings(); };
  const tog = (id, fn) => $(id).onclick = () => { fn(); save(); settingsMenu(); };
  tog('sSnd', () => { settings.sound = !settings.sound; audio.setMuted(!settings.sound); });
  if (voice.available) tog('sVoice', () => { settings.voices = settings.voices === false; voice.setOn(settings.voices); });
  tog('sFoot', () => { settings.footMusic = !settings.footMusic; audio.footMusic = settings.footMusic; });
  tog('sInv', () => settings.invert = !settings.invert); tog('sShk', () => settings.shake = settings.shake === false);
  tog('sLefty', () => settings.lefty = !settings.lefty); tog('sBig', () => settings.bigButtons = !settings.bigButtons);
  tog('sAuto', () => settings.autoDrive = settings.autoDrive === false); tog('sFps', () => settings.fps = !settings.fps);
  $('sMas').oninput = e => { settings.master = +e.target.value; save(); };
  $('sMus').oninput = e => { settings.music = +e.target.value; audio.setMusicVol(settings.music); save(); };
  $('sSens').oninput = e => { settings.sens = +e.target.value; save(); };
  $('sFov').oninput = e => { settings.fov = +e.target.value; save(); };
  $('card').querySelectorAll('[data-set]').forEach(b => b.onclick = () => { settings[b.dataset.set] = b.dataset.v; save(); settingsMenu(); });
}
/* ---------------- auto-drive (follows the GPS route) ---------------- */
let autopilot = false;
function toggleAuto(force) {
  const ob = objective();
  autopilot = force !== undefined ? force : !autopilot;
  if (autopilot && (!P.car || P.car.boat || !ob || !ob.tgt)) { autopilot = false; toast(P.car ? 'Set a GPS target first (mission, waypoint or ride).' : 'Get in a car to use auto-drive.'); }
  else toast(autopilot ? '🧭 Auto-drive on. Steer or brake to take over.' : '🧭 Auto-drive off', 2200);
  $('autoBtn').classList.toggle('on', autopilot);
}
function autoInput(iv) {
  if (!autopilot) return iv;
  if (Math.abs(iv.x) > 0.2 || Math.abs(iv.y) > 0.2 || iv.brake) { toggleAuto(false); return iv; }
  const ob = objective(), rp = ob && ob.tgt ? routeFor(ob) : null, c = P.car;
  if (!rp || !c || c.boat) { toggleAuto(false); return iv; }
  if (dist(P, ob.tgt) < 9) { toggleAuto(false); return { x: 0, y: 0, brake: true }; }
  // aim at the route point ~10 m ahead of the nearest one
  let bi = 0, bd = 1e9; for (let i = 0; i < rp.length; i++) { const d = dist(rp[i], c); if (d < bd) { bd = d; bi = i; } }
  let aim = rp[Math.min(rp.length - 1, bi + 1)], acc = 0; for (let i = bi; i < rp.length - 1; i++) { acc += dist(rp[i], rp[i + 1]); aim = rp[i + 1]; if (acc > 10 && dist(aim, c) > 8) break; }
  const want = Math.atan2(aim.z - c.z, aim.x - c.x), da = angDiff(want, c.a), fwd = c.vx * Math.cos(c.a) + c.vz * Math.sin(c.a);
  const target = Math.abs(da) > 0.6 ? 5 : dist(P, ob.tgt) < 30 ? 7 : 13;
  return { x: clamp(da * 2.2, -1, 1), y: fwd < target ? -1 : fwd > target + 2 ? 0.7 : 0, brake: false, run: false };
}
/* ---------------- emote wheel ---------------- */
function toggleEmotes(force) { const el = $('emoWheel'), show = force !== undefined ? force : el.classList.contains('hide'); el.classList.toggle('hide', !show); if (show) el.innerHTML = EMOTES.map(e => `<button class="qp em" data-me="${e.id}">${e.e}<small>${e.n}</small></button>`).join(''); el.querySelectorAll('[data-me]').forEach(b => b.onclick = () => { doEmote(b.dataset.me); toggleEmotes(false); }); }
/* ---------------- pet companion ---------------- */
const PET_NAMES = ['Buddy', 'Shiloh', 'Joy', 'Barnabas', 'Grace', 'Pip', 'Hope', 'Toby'];
let pet = null;
function spawnPet() { if (pet) { scene.remove(pet.m); pet = null; } if (!S.pet) return; const m = makeDog(S.pet.col); const lab = makeLabel('🐶 ' + S.pet.name, 0.35); lab.position.y = 1.1; m.add(lab); scene.add(m); pet = { m, x: P.x + 1.5, z: P.z + 1, a: 0, sp: 0 }; }
function adoptMenu() {
  const cols = ['#8b5a2b', '#e8d4a8', '#2b2b2b', '#c68642', '#f4f1ea', '#7a7a7a'];
  let pc = S.pet ? S.pet.col : cols[0], pn = S.pet ? S.pet.name : pick(PET_NAMES);
  const render = () => { modal(`<h2>🐶 Adopt a puppy</h2><p>Noah has puppies who need a loving home. Your puppy will follow you everywhere, ride in your car and sail in your boat.</p>
    <div class="grp"><span>Colour</span><div class="sws">${cols.map(c => `<button class="sw${pc === c ? ' on' : ''}" data-pc="${c}" style="background:${c}" aria-label="puppy colour ${c}"></button>`).join('')}</div></div>
    <div class="grp"><span>Name</span><div>${PET_NAMES.map(n => `<button class="chip${pn === n ? ' on' : ''}" data-pn="${n}">${n}</button>`).join('')}</div></div>`,
    [{ label: S.pet ? 'Save' : 'Adopt!', fn: () => { const first = !S.pet; S.pet = { col: pc, name: pn }; saveGame(); spawnPet(); if (first) { verseCard('A righteous man regards the life of his animal.', 'Proverbs 12:10', 5000); vfx.confetti(P.x, P.z); } } }, ...(S.pet ? [{ label: 'Leave puppy with Noah', ghost: true, fn: () => { S.pet = null; saveGame(); spawnPet(); } }] : []), { label: 'Not now', ghost: true }]);
    $('card').querySelectorAll('[data-pc]').forEach(b => b.onclick = () => { pc = b.dataset.pc; render(); }); $('card').querySelectorAll('[data-pn]').forEach(b => b.onclick = () => { pn = b.dataset.pn; render(); }); };
  render();
}
function updatePet(dt, t) {
  if (!pet) return; const m = pet.m, u = m.userData;
  if (P.car && !P.car.boat) { m.visible = false; pet.x = P.x; pet.z = P.z; return; }
  if (P.car && P.car.boat) { const c = P.car, co = Math.cos(c.a), sn = Math.sin(c.a); m.visible = true; m.position.set(c.x + co * 2.6, c.m.position.y + 0.45, c.z + sn * 2.6); m.rotation.y = -c.a; pet.x = m.position.x; pet.z = m.position.z; u.tail.rotation.x = Math.sin(t * 12) * 0.6; return; }
  m.visible = true; const d = dist(pet, P); pet.sp = 0;
  if (d > 30) { pet.x = P.x - Math.cos(P.a) * 1.5; pet.z = P.z - Math.sin(P.a) * 1.5; }
  else if (d > 1.8) { pet.a = Math.atan2(P.z - pet.z, P.x - pet.x); const sp = Math.min(9, d * 2.2); const nx = pet.x + Math.cos(pet.a) * sp * dt, nz = pet.z + Math.sin(pet.a) * sp * dt; if (!blocked(nx, nz, 0.25) || P.onWater) { pet.x = nx; pet.z = nz; } else { pet.x += Math.cos(pet.a) * sp * dt * 0.5; pet.z += Math.sin(pet.a) * sp * dt * 0.5; } pet.sp = sp; }
  u.phase += dt * (2 + pet.sp * 6); m.position.set(pet.x, P.onWater && d < 4 ? 0.1 : 0.18, pet.z); m.rotation.y = -pet.a; u.body.position.y = 0.36 + Math.abs(Math.sin(u.phase)) * (pet.sp ? 0.05 : 0.01); u.tail.rotation.x = Math.sin(t * (pet.sp ? 8 : 14)) * 0.6;
  u.legs.forEach((l, i) => l.rotation.z = pet.sp ? Math.sin(u.phase + (i % 2 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0)) * 0.6 : 0);
}
/* ---------------- fishing (pier end or from your boat) ---------------- */
const FISH = [
  { id: 'tilapia', n: "St. Peter's fish (tilapia)", e: '🐟', w: [0.3, 1.2], r: 40 }, { id: 'sardine', n: 'Kinneret sardine', e: '🐟', w: [0.05, 0.15], r: 30 },
  { id: 'carp', n: 'Common carp', e: '🐠', w: [1, 6], r: 14 }, { id: 'catfish', n: 'Catfish', e: '🐡', w: [2, 9], r: 9 },
  { id: 'barbel', n: 'Galilee barbel', e: '🐠', w: [1, 4], r: 5 }, { id: 'golden', n: 'Golden musht ✨', e: '🌟', w: [1.5, 3], r: 1.5 },
  { id: 'boot', n: 'An old sandal', e: '🩴', w: [0.4, 0.4], r: 3 },
];
const fishing = { on: false, t: 0, bite: 0, bob: null, line: null };
{ const bob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.4 })); bob.visible = false; scene.add(bob); fishing.bob = bob;
  const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); fishing.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#f0f0f0', transparent: true, opacity: 0.7 })); fishing.line.visible = false; fishing.line.frustumCulled = false; scene.add(fishing.line); }
const canFishHere = () => !M || !['net', 'storm', 'water'].includes(M.def.id) ? ((P.car && P.car.boat && Math.abs(P.speed) < 1.5) || (!P.car && onPier(P.x, P.z) && P.z > PIER.z1 - 12)) : false;
function startFishing() {
  fishing.on = true; fishing.t = 2 + Math.random() * 5; fishing.bite = 0;
  const a = P.car ? P.car.a + Math.PI / 2 : P.a, r = P.car ? 4 : 6; fishing.bx = P.x + Math.cos(a) * r; fishing.bz = P.z + Math.sin(a) * r;
  if (!inSea(fishing.bx, fishing.bz)) { fishing.bx = P.x + Math.cos(P.a) * r; fishing.bz = P.z + Math.sin(P.a) * r; }
  fishing.bob.visible = fishing.line.visible = true; SEAW.foam(fishing.bx, fishing.bz, 0.2, 1.5, 1); audio.noise(0.25, 2000, 0.06, 'bandpass'); toast('🎣 Line cast… wait for a bite, then press quickly!', 2200);
}
function stopFishing() { fishing.on = false; fishing.bob.visible = fishing.line.visible = false; }
function reelIn() {
  if (fishing.bite <= 0) { toast('Too early! Wait for the float to dip. 🎣', 1500); stopFishing(); return; }
  const tot = FISH.reduce((a, f) => a + f.r, 0); let k = Math.random() * tot, f = FISH[0]; for (const x of FISH) { k -= x.r; if (k <= 0) { f = x; break; } }
  const w = +(f.w[0] + Math.random() * (f.w[1] - f.w[0])).toFixed(2); S.fish = S.fish || {}; const rec = S.fish[f.id] || { n: 0, best: 0 }; const pb = w > rec.best; rec.n++; rec.best = Math.max(rec.best, w); S.fish[f.id] = rec; S.fishTotal = (S.fishTotal || 0) + 1;
  stopFishing(); audio.pickup(); vfx.sparkle(fishing.bx, 0.6, fishing.bz, f.id === 'golden' ? '#ffd46b' : '#bfe9ff', f.id === 'golden' ? 40 : 14); SEAW.foam(fishing.bx, fishing.bz, 0.4, 2, 1.2);
  if (f.id !== 'boot') addGrace(f.id === 'golden' ? 25 : 2, P); dailyEvent('deed');
  toast(`${f.e} ${f.n}${f.id === 'boot' ? '' : ` · ${w} kg`}${pb && rec.n > 1 ? ' · new personal best!' : rec.n === 1 ? ' · new species!' : ''}`, 3500); saveGame();
}
function updateFishing(dt, t) {
  if (!fishing.on) return;
  if (!canFishHere()) { stopFishing(); return; }
  fishing.t -= dt; if (fishing.t <= 0 && fishing.bite <= 0) { fishing.bite = 0.9 + (has('patience') ? 0.6 : 0); audio.tone(980, 0.12, 'triangle', 0.08); floatAt(P, '❗ Bite!'); SEAW.foam(fishing.bx, fishing.bz, 0.2, 1.2, 0.6); }
  if (fishing.bite > 0) { fishing.bite -= dt; if (fishing.bite <= 0) { toast('It got away… 🐟 Try again!', 1600); stopFishing(); return; } }
  const dip = fishing.bite > 0 ? -0.12 + Math.sin(t * 30) * 0.05 : Math.sin(t * 2) * 0.03;
  fishing.bob.position.set(fishing.bx, 0.12 + dip + waveY(fishing.bx, fishing.bz, t, weather.rain), fishing.bz);
  const hx = P.car ? P.car.x : P.x + Math.cos(P.a) * 0.5, hz = P.car ? P.car.z : P.z + Math.sin(P.a) * 0.5, p = fishing.line.geometry.attributes.position;
  p.setXYZ(0, hx, P.car ? 2.4 : 2.2, hz); p.setXYZ(1, fishing.bob.position.x, fishing.bob.position.y, fishing.bob.position.z); p.needsUpdate = true;
}
function fishMenu() {
  S.fish = S.fish || {};
  const rows = FISH.map(f => { const r = S.fish[f.id]; return `<div class="ach${r ? ' got' : ''}"><i>${r ? f.e : '❔'}</i><div><b>${r ? f.n : '???'}</b><span>${r ? `Caught ${r.n} · best ${r.best} kg` : 'Not caught yet'}</span></div></div>`; }).join('');
  modal(`<h2>🎣 Fish journal</h2><p class="small">Fish from the end of the pier or from your boat (stopped). Wait for the float to dip, then press the action button fast. ${S.fishTotal || 0} caught so far.</p><div class="achs">${rows}</div>`, [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, { label: 'Close' }], { cls: 'menu' });
}
/* ---------------- community garden (Olive Grove Park) — plants keep growing while you're away ---------------- */
const CROPS = { tomato: { n: 'Tomatoes', e: '🍅', t: 120, col: '#e63946', g: 6 }, carrot: { n: 'Carrots', e: '🥕', t: 180, col: '#f77f00', g: 8 }, cabbage: { n: 'Cabbages', e: '🥬', t: 240, col: '#7cb518', g: 10 }, pumpkin: { n: 'Pumpkins', e: '🎃', t: 360, col: '#fb8500', g: 15 } };
const GARDEN = [];
{ const ox = (2 + 12 * 1) * T, oy = (2 + 12 * 3) * T, soilM = new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 1 }), woodM = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.9 });
  const sign = makeLabel('🌱 Community Garden', 0.5); sign.position.set(ox + 5 * T, 2.6, oy + 4.2 * T); scene.add(sign);
  const cand = []; for (let j = 1; j <= 8; j++) for (let i = 1; i <= 8; i++) cand.push([ox + (i + 0.5) * T, oy + (j + 0.5) * T]);
  for (const [x, z] of cand) { if (GARDEN.length >= 6) break; if (tileAt(x, z) !== GR || blocked(x, z, 1.4) || GARDEN.some(q => Math.hypot(q.x - x, q.z - z) < 3.5)) continue;
    const g = new THREE.Group(); g.position.set(x, 0.18, z); scene.add(g);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 1.3), soilM); bed.position.y = 0.12; bed.receiveShadow = true; g.add(bed);
    for (const [w, d, px, pz] of [[2.6, 0.12, 0, 0.7], [2.6, 0.12, 0, -0.7], [0.12, 1.4, 1.27, 0], [0.12, 1.4, -1.27, 0]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.32, d), woodM); e.position.set(px, 0.16, pz); g.add(e); }
    const plants = new THREE.Group(); plants.position.y = 0.25; g.add(plants);
    GARDEN.push({ x, z, g, plants, crop: null }); }
}
function buildPlants(p) {
  p.plants.clear(); const st = (S.garden || [])[GARDEN.indexOf(p)]; if (!st) return;
  const C = CROPS[st.crop], f = gardenGrowth(st), leaf = new THREE.MeshStandardMaterial({ color: '#4f772d', roughness: 0.8, flatShading: true }), fruit = new THREE.MeshStandardMaterial({ color: C.col, roughness: 0.5 });
  for (let i = 0; i < 6; i++) { const x = -0.8 + (i % 3) * 0.8, z = i < 3 ? -0.3 : 0.3, s = 0.15 + f * 0.85;
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 6), leaf); l.scale.setScalar(s); l.position.set(x, 0.3 * s, z); p.plants.add(l);
    if (f >= 1) { const r = st.crop === 'pumpkin' ? 0.24 : st.crop === 'cabbage' ? 0.2 : 0.09; const fr = new THREE.Mesh(st.crop === 'carrot' ? new THREE.ConeGeometry(0.07, 0.3, 6) : new THREE.SphereGeometry(r, 10, 8), st.crop === 'cabbage' ? leaf : fruit); fr.position.set(x + 0.12, st.crop === 'carrot' ? 0.05 : r, z + 0.1); if (st.crop === 'carrot') fr.rotation.z = Math.PI; p.plants.add(fr); } }
}
const gardenGrowth = st => Math.min(1, (Date.now() - st.planted) / 1000 / CROPS[st.crop].t * (st.watered ? 1.35 : 1));
let gardenT = 0;
function updateGarden(dt) {
  gardenT -= Math.max(0, dt); if (gardenT > 0) return; gardenT = 1;
  S.garden = S.garden || []; GARDEN.forEach((p, i) => { const st = S.garden[i], f = st ? gardenGrowth(st) : -1, key = st ? st.crop + Math.floor(f * 5) : ''; if (p.key !== key) { p.key = key; buildPlants(p); } });
}
function gardenCandidate() {
  if (P.car) return null; S.garden = S.garden || [];
  for (let i = 0; i < GARDEN.length; i++) { const p = GARDEN[i]; if (dist(P, p) > 2.4) continue; const st = S.garden[i];
    if (!st) return { label: 'Plant seeds 🌱', fn: () => plantMenu(i) };
    const f = gardenGrowth(st);
    if (f >= 1) return { label: `Harvest ${CROPS[st.crop].e}`, fn: () => { const C = CROPS[st.crop]; S.garden[i] = null; S.harvests = (S.harvests || 0) + 1; addGrace(C.g, P); S.deeds++; dailyEvent('deed'); vfx.sparkle(p.x, 1, p.z, C.col, 20); audio.pickup(); toast(`${C.e} ${C.n} harvested and sent to the food bank! Hungry families will eat well tonight.`, 3500); saveGame(); p.key = null; } };
    if (!st.watered) return { label: `Water 💧 (${Math.round(f * 100)}%)`, fn: () => { st.watered = true; st.planted -= 0; vfx.sparkle(p.x, 0.8, p.z, '#5ec8ff', 14); audio.noise(0.6, 3000, 0.06, 'highpass'); toast('💧 Watered! It will grow faster now.', 2000); saveGame(); } };
    return { label: `Growing… ${Math.round(f * 100)}%`, fn: () => toast(`${CROPS[st.crop].e} ${CROPS[st.crop].n} are growing. They keep growing even when you're away!`, 2500) }; }
  return null;
}
function plantMenu(i) {
  modal(`<h2>🌱 What will you plant?</h2><p>Grow food for the food bank. Plants keep growing even after you close the game. Water them to speed them up.</p>${Object.entries(CROPS).map(([k, c]) => `<button class="chip" data-crop="${k}" style="margin:4px">${c.e} ${c.n} · ${Math.round(c.t / 60)} min · +${c.g} Grace</button>`).join('')}<blockquote>“I planted. Apollos watered. But God gave the increase.”<cite>1 Corinthians 3:6 (WEB)</cite></blockquote>`, [{ label: 'Cancel', ghost: true }]);
  $('card').querySelectorAll('[data-crop]').forEach(b => b.onclick = () => { S.garden = S.garden || []; S.garden[i] = { crop: b.dataset.crop, planted: Date.now(), watered: false }; saveGame(); closeModal(); audio.pickup(); GARDEN[i].key = null; gardenT = 0; toast('🌱 Planted!', 1500); });
}
/* ---------------- save transfer & unstuck ---------------- */
function saveMenu() {
  saveGame(); const code = btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, s: S }))));
  modal(`<h2>💾 Save &amp; transfer</h2><p>Progress saves automatically on this device. To move it to another device, copy this code there and paste it into “Load a code”.</p>
    <textarea id="svCode" readonly rows="3" style="width:100%;font-size:11px;border-radius:10px;padding:8px">${code}</textarea>
    <div style="margin:8px 0"><button class="chip on" id="svCopy">Copy code</button></div>
    <p class="small">Load a code (this replaces the progress on this device):</p><textarea id="svIn" rows="3" style="width:100%;font-size:11px;border-radius:10px;padding:8px" placeholder="Paste a save code here"></textarea>
    <div style="margin:8px 0"><button class="chip" id="svLoad">Load code</button></div>`, [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, { label: 'Close' }], { cls: 'menu' });
  $('svCopy').onclick = async () => { try { await navigator.clipboard.writeText(code); toast('Copied! 📋'); } catch (e) { $('svCode').select(); toast('Select the code and copy it.'); } };
  $('svLoad').onclick = () => { try { const o = JSON.parse(decodeURIComponent(escape(atob($('svIn').value.trim())))); if (!o || o.v !== 1 || typeof o.s !== 'object' || typeof o.s.grace !== 'number') throw 0; store.set('ks-save', cleanSave(o.s)); toast('Loaded! Restarting…'); setTimeout(() => location.reload(), 900); } catch (e) { toast('That code doesn’t look right. Check you copied all of it.', 3000); } };
}
function unstuck() { if (P.car) exitCar(); P.x = 31.8 * T; P.z = 34.2 * T; P.y = 0; P.vy = 0; P.faith = 100; cam.lastDrag = -99; closeModal(); toast('🏠 Back at Kingdom Church.', 2000); }
/* ---------------- how to play + feature tips ---------------- */
function helpMenu(tab = 'controls') {
  const T2 = {
    controls: `<table class="keys"><tr><th></th><th>Keyboard</th><th>Touch</th></tr>
      <tr><td>Move / drive</td><td>Arrow keys or WASD</td><td>Left joystick</td></tr><tr><td>Look around</td><td>Drag the mouse</td><td>Drag the right side</td></tr>
      <tr><td>Run</td><td>Shift</td><td>Push the joystick fully</td></tr><tr><td>Action (talk, help, enter)</td><td>E / Enter</td><td>Big round button</td></tr>
      <tr><td>Jump (on foot) · Brake (car)</td><td>Space</td><td>Jump · Brake buttons</td></tr><tr><td>Horn · Radio station</td><td>H · R</td><td>📯 · radio button</td></tr><tr><td>Free rides on/off</td><td>T</td><td>🚕</td></tr><tr><td>Map</td><td>M</td><td>Tap the radar</td></tr>
      <tr><td>Emotes</td><td>X</td><td>😊</td></tr><tr><td>Auto-drive</td><td>G</td><td>🧭</td></tr><tr><td>Menu / pause</td><td>Esc or P</td><td>☰</td></tr></table>`,
    play: `<ul class="howto"><li>⭐ <b>Gold beams</b> mark people with a story mission. Walk into one to meet them.</li><li>💬 <b>Speech bubbles</b> above people mean they need a hand. Help them for Grace.</li>
      <li>🧭 Follow the <b>blue route</b> on the radar to your goal. Tap the big map to set your own 📍 waypoint.</li><li>✝️ <b>Grace</b> unlocks the Fruit of the Spirit: real upgrades like faster running and safer driving.</li>
      <li>🚨 <b>Street emergencies</b> pop up as you explore. 📅 <b>Daily challenges</b> reset every day.</li><li>🏠 Stuck? Use “Unstuck” in the menu.</li></ul>`,
    extras: `<ul class="howto"><li>🚕 <b>Good Neighbour Rides</b>: give free lifts in your car.</li><li>📜 <b>12 hidden scrolls</b>: read the clues in the journal.</li><li>⛵ <b>Your boat</b> is at the harbour pier. 🎣 Fish from the end of the pier or the boat.</li>
      <li>🌱 <b>Community garden</b> in Olive Grove Park: plant, water and harvest for the food bank.</li><li>🐶 <b>Adopt a puppy</b> from Noah at his boatyard.</li><li>⛪ The people you help come to <b>Kingdom Church</b>. Sit with them in the pews.</li>
      <li>🎨 <b>Garage</b> and 📷 <b>photo mode</b> are in the menu. 🌐 <b>Play online</b> with friends using safe chat.</li></ul>`,
  };
  const tabs = [['controls', 'Controls'], ['play', 'How to play'], ['extras', 'Things to do']].map(([k, l]) => `<button class="chip${tab === k ? ' on' : ''}" data-ht="${k}">${l}</button>`).join('');
  modal(`<h2>❓ How to play</h2><div style="margin-bottom:8px">${tabs}</div>${T2[tab]}`, [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, { label: 'Close' }], { cls: 'menu' });
  $('card').querySelectorAll('[data-ht]').forEach(b => b.onclick = () => helpMenu(b.dataset.ht));
}
const TIPS = [
  [() => !S.pet, '🐶 Tip: Noah (at his boatyard by the lake) has puppies looking for a home.'],
  [() => !(S.harvests || S.garden && S.garden.some(Boolean)), '🌱 Tip: You can plant food for the food bank in the Olive Grove Park garden.'],
  [() => !S.fishTotal, '🎣 Tip: Try fishing from the end of the harbour pier.'],
  [() => (S.rides || 0) === 0, '🚕 Tip: In your car, press the 🚕 button to give people free rides for Grace.'],
  [() => !S.photos, '📷 Tip: Photo mode in the menu lets you take pictures to share.'],
  [() => (S.fruits || []).length === 0 && S.grace >= 50, '🍇 Tip: You have enough Grace to unlock a Fruit of the Spirit. Open the menu!'],
  [() => scrollsGot.size === 0, '📜 Tip: 12 scrolls are hidden around the city. Check the journal for clues.'],
  [() => done.size === 0, '⭐ Tip: Walk into a gold beam to start a story mission.'],
];
let tipT = 150;
function updateTips(dt) { if (!playing || paused || M || cine || S.tut < 3) return; tipT -= dt; if (tipT > 0) return; tipT = 240; const c = TIPS.filter(([f]) => f()); if (c.length) toast(pick(c)[1], 6000); }
/* ---------------- daily gift (log-in streak) ---------------- */
function dailyGift() {
  const today = new Date().toISOString().slice(0, 10), y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  if (S.giftDay === today) return;
  S.giftStreak = S.giftDay === y ? (S.giftStreak || 0) + 1 : 1; S.giftDay = today; const g = 10 * Math.min(7, S.giftStreak); S.grace += g; saveGame();
  const days = [1, 2, 3, 4, 5, 6, 7].map(d => `<span class="gd${d <= Math.min(7, S.giftStreak) ? ' got' : ''}">Day ${d}<b>+${d * 10}</b></span>`).join('');
  setTimeout(() => modal(`<h2>🎁 Daily gift</h2><p>Welcome back! Day ${S.giftStreak} in a row: <b>+${g} Grace</b>.</p><div class="gifts">${days}</div><blockquote>“This is the day that the LORD has made. We will rejoice and be glad in it!”<cite>Psalm 118:24 (WEB)</cite></blockquote>`, [{ label: 'Thank you!' }]), 1200);
}
/* ---------------- missions menu ---------------- */
function missionsMenu() {
  const rows = MISSIONS.map(m => {
    const d = done.has(m.id), act = M && M.def === m, best = S.best && S.best[m.id];
    const btn = act ? '<em>In progress</em>' : !d ? `<button class="chip on" data-gps="${m.id}">📍 Set GPS</button>` : m.replay ? `<button class="chip" data-rp="${m.id}">↻ Replay</button>` : '<em>Done</em>';
    return `<div class="dch${d ? ' done' : ''}"><div><b>${d ? '✅' : '⭐'} ${m.title}</b><span>${btn}</span></div><p class="jv">${d ? `“${m.verse.length > 110 ? m.verse.slice(0, 107) + '…' : m.verse}” ${m.ref}` : `Find ${NPC[m.giver].name} in ${districtAt(NPC[m.giver].x, NPC[m.giver].z)}.`}${best ? ` · 🏁 Best ${fmtT(best)}` : ''}</p></div>`;
  }).join('');
  modal(`<h2>Missions</h2><p class="small">${done.size}/${MISSIONS.length} complete. Set GPS to get a route to anyone who needs help. Finished missions marked ↻ can be replayed for +20 Grace and a better time.</p>${rows}`,
    [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, ...(M ? [{ label: 'Abandon current mission', ghost: true, fn: () => { failMission(); toast('Mission abandoned. Walk into its gold beam to try again.', 3500); } }] : []), { label: 'Close' }], { cls: 'menu' });
  const card = $('card');
  card.querySelectorAll('[data-gps]').forEach(b => b.onclick = () => { const m = MISSIONS.find(x => x.id === b.dataset.gps), g = NPC[m.giver]; S.wp = { x: g.x, z: g.z, label: g.name }; routeCache = null; saveGame(); closeModal(); toast(`📍 GPS set: ${m.title}`, 2500); });
  card.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => { if (M) { toast('Finish or abandon your current mission first.'); return; } const m = MISSIONS.find(x => x.id === b.dataset.rp); closeModal(); startMission(m, true); });
}
/* ---------------- achievements ---------------- */
const ACH = [
  { id: 'quiz5', e: '🎓', n: 'Bible Scholar', d: 'Get a perfect score on 5 quizzes', c: () => Object.values(S.quiz || {}).filter(v => v >= 3).length >= 5 },
  { id: 'verse5', e: '📖', n: 'Hidden in My Heart', d: 'Learn 5 memory verses', c: () => Object.keys(S.learned || {}).length >= 5 },
  { id: 'deed1', e: '🌱', n: 'First Fruits', d: 'Help someone with a bubble', c: () => S.deeds >= 1 },
  { id: 'deed25', e: '🧂', n: 'Salt of the Earth', d: 'Do 25 good deeds', c: () => S.deeds >= 25 },
  { id: 'deed100', e: '🕯️', n: 'Light of the World', d: 'Do 100 good deeds', c: () => S.deeds >= 100 },
  { id: 'mis1', e: '⭐', n: 'Called', d: 'Complete your first story mission', c: () => done.size >= 1 },
  { id: 'mis6', e: '🌟', n: 'Faithful Servant', d: 'Complete 6 story missions', c: () => done.size >= 6 },
  { id: 'misall', e: '👑', n: 'Good and Faithful', d: 'Complete every story mission', c: () => MISSIONS.every(m => done.has(m.id)) },
  { id: 'scr1', e: '📜', n: 'Seek and Find', d: 'Find a hidden scroll', c: () => scrollsGot.size >= 1 },
  { id: 'scr12', e: '💎', n: 'Hidden Treasure', d: 'Find all 12 scrolls', c: () => scrollsGot.size >= 12 },
  { id: 'ride5', e: '🚕', n: 'Good Neighbour', d: 'Give 5 free rides', c: () => S.rides >= 5 },
  { id: 'ride25', e: '🛣️', n: 'Second Mile', d: 'Give 25 free rides', c: () => S.rides >= 25 },
  { id: 'em5', e: '🚑', n: 'First Responder', d: 'Respond to 5 street emergencies', c: () => (S.emergencies || 0) >= 5 },
  { id: 'fr1', e: '🍇', n: 'Fruitful', d: 'Unlock a Fruit of the Spirit', c: () => (S.fruits || []).length >= 1 },
  { id: 'fr9', e: '🧺', n: 'Full Harvest', d: 'Unlock all 9 fruits', c: () => (S.fruits || []).length >= 9 },
  { id: 'g1000', e: '✝️', n: 'Abounding Grace', d: 'Earn 1,000 Grace in total', c: () => (S.gTotal || 0) >= 1000 },
  { id: 'streak3', e: '📅', n: 'Faithful in Little', d: 'Reach a 3-day daily streak', c: () => S.daily && (S.daily.streak || 0) >= 3 },
  { id: 'pilgrim', e: '🗺️', n: 'Pilgrim', d: 'Visit all 9 districts', c: () => (S.visited || []).length >= 9 },
  { id: 'worship', e: '⛪', n: 'Gather Together', d: 'Visit church with people you’ve helped', c: () => !!S.worship },
  { id: 'sailor', e: '⛵', n: 'Fishers of Men', d: 'Finish all three Sea of Galilee missions', c: () => ['net', 'storm', 'water'].every(id => done.has(id)) },
  { id: 'faithwalk', e: '🌊', n: 'Walk by Faith', d: 'Unlock walking on water', c: () => !!S.waterWalk },
  { id: 'fish10', e: '🎣', n: 'Gone Fishing', d: 'Catch 10 fish', c: () => (S.fishTotal || 0) >= 10 },
  { id: 'golden', e: '🌟', n: 'Golden Catch', d: 'Catch the legendary golden musht', c: () => !!(S.fish && S.fish.golden) },
  { id: 'pet', e: '🐶', n: 'Best Friend', d: 'Adopt a puppy', c: () => !!S.pet },
  { id: 'garden', e: '🥕', n: 'Green Thumb', d: 'Harvest 5 crops for the food bank', c: () => (S.harvests || 0) >= 5 },
  { id: 'photo', e: '📸', n: 'Picture This', d: 'Save a photo in photo mode', c: () => (S.photos || 0) >= 1 },
  { id: 'friend', e: '🤝', n: 'Fellowship', d: 'Play online with someone else', c: () => online.state === 'online' && online.players.size > 0 },
];
let achT = 0, gLast = S.grace; const fpsMeter = { n: 0, t: 0 };
function checkAch(dt) {
  if (S.gTotal == null) S.gTotal = S.grace + FRUITS.filter(f => has(f.id)).reduce((a, f) => a + f.cost, 0);
  if (S.grace > gLast) S.gTotal += S.grace - gLast; gLast = S.grace;
  achT -= dt; if (achT > 0) return; achT = 1;
  S.ach = S.ach || [];
  for (const a of ACH) if (!S.ach.includes(a.id) && a.c()) {
    S.ach.push(a.id); saveGame();
    const el = $('achPop'); el.innerHTML = `<i>${a.e}</i><div><small>Achievement unlocked</small><b>${a.n}</b></div>`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    audio.tone(988, 0.12, 'triangle', 0.08); setTimeout(() => audio.tone(1319, 0.2, 'triangle', 0.08), 120);
    break;
  }
}
function achMenu() {
  S.ach = S.ach || [];
  const rows = ACH.map(a => { const g = S.ach.includes(a.id); return `<div class="ach${g ? ' got' : ''}"><i>${g ? a.e : '🔒'}</i><div><b>${a.n}</b><span>${a.d}</span></div></div>`; }).join('');
  modal(`<h2>Achievements</h2><p class="small">${S.ach.length}/${ACH.length} unlocked</p><div class="achs">${rows}</div>`, [{ label: 'Back to menu', ghost: true, keep: true, fn: pauseMenu }, { label: 'Close' }], { cls: 'menu' });
}
ensureDaily();

/* ---------------- main loop ---------------- */
const center = new THREE.Vector3();
let fpsAcc = 0, fpsN = 0, curPR = Q.pr;
function adapt(dt) {
  if (!playing || paused) return; fpsAcc += dt; fpsN++;
  if (fpsAcc < 2.5) return; const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
  let np = curPR; if (fps < 38 && curPR > 0.7) np = Math.max(0.7, curPR - 0.15); else if (fps > 57 && curPR < Q.pr) np = Math.min(Q.pr, curPR + 0.1);
  if (np !== curPR) { curPR = np; renderer.setPixelRatio(curPR); composer && composer.setPixelRatio(curPR); }
}
let last = performance.now(), fpsT = 0, frames = 0;
// Error reports go to Firebase (kingdom-streetz, collection "errors") so problems on real devices can be fixed.
let errSent = 0; const errSeen = new Set();
function reportError(e, where) {
  try {
    const msg = String(e && e.message || e).slice(0, 200), at = String(e && e.stack || '').split('\n').slice(1, 3).join(' | ').replace(/https?:\/\/[^/]+/g, '').slice(0, 300);
    console.error('[KS]', where, msg, at);
    if (errSeen.has(msg) || errSent >= 5 || location.hostname === 'localhost') return; errSeen.add(msg); errSent++;
    const str = v => ({ stringValue: String(v).slice(0, 300) });
    fetch('https://firestore.googleapis.com/v1/projects/kingdom-streetz/databases/(default)/documents/errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ fields: { msg: str(msg), at: str(at), where: str(where), mission: str(M ? M.def.id : ''), quality: str(settings.quality), device: str(navigator.userAgent), screen: str(innerWidth + 'x' + innerHeight), version: str('v22'), time: { timestampValue: new Date().toISOString() } } }) }).catch(() => { });
  } catch (x) { }
}
addEventListener('error', e => reportError(e.error || e.message, 'window'));
// save the moment the page is refreshed, closed or switched away from
addEventListener('pagehide', () => { if (playing) saveGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) saveGame(); });
addEventListener('unhandledrejection', e => reportError(e.reason, 'promise'));
let recovering = false;
function recover(why) {
  if (recovering) return; recovering = true;
  try { saveGame(); } catch (e) { }
  const d = document.createElement('div'); d.id = 'recover';
  d.innerHTML = `<div><b>${why}</b><br>Your progress is saved. Restarting…</div>`;
  document.body.appendChild(d); setTimeout(() => location.reload(), 1800);
}
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); reportError(new Error('WebGL context lost'), 'gpu'); if (settings.quality !== 'low') { settings.quality = settings.quality === 'high' ? 'medium' : 'low'; store.set('ks-settings', settings); } recover('The graphics ran out of memory.'); });
let frameErrs = 0;
function frame(now) {
  requestAnimationFrame(frame); // schedule first, so one bad frame can never freeze the game
  window.__frames = (window.__frames || 0) + 1;
  try { frameBody(now); frameErrs = Math.max(0, frameErrs - 0.02); }
  catch (e) { frameErrs++; reportError(e, 'frame'); if (frameErrs > 20) recover('The game hit a problem.'); }
}
function frameBody(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  if (playing && !paused) update(dt, t);
  if (cine) { cine.ch += dt * 50; renderCine(); }
  if (creating) { P.a += dt * 0.35; }
  const ob = syncVisuals(dt, t);
  updateCamera(dt);
  center.set(cam.tx, 0, cam.tz);
  night = updateSky(Wd, scene, hour, center);
  weather.update(playing && !paused ? dt : 0, camera.position, { snow: XMAS && settings.snow, inCar: !!P.car, audio: playing ? audio : null });
  weather.apply(scene, night, center, Wd.sun.position.clone().sub(Wd.sun.target.position).normalize());
  WALL.update(dt); updatePet(dt, t); updateGarden(dt); updateTips(dt); updateFishing(dt, t);
  if (settings.fps) { fpsMeter.n++; fpsMeter.t += dt; if (fpsMeter.t > 0.5) { $("fps").textContent = Math.round(fpsMeter.n / fpsMeter.t) + " FPS"; fpsMeter.n = 0; fpsMeter.t = 0; } }
  $('autoBtn').classList.toggle('hide', !(playing && P.car && !P.car.boat && settings.autoDrive !== false));
  $('emoBtn').classList.toggle('hide', !(playing && !P.car));
  SEAW.update(dt, t, night, weather.rain); for (const o of ORBS) if (o.s.visible) o.s.position.y = 1.2 + Math.sin(t * 3 + o.x) * 0.2;
  { const fe = $('faith'); const show = playing && !P.car && (P.onWater || P.faith < 99) && (S.waterWalk || waterMission); fe.classList.toggle('hide', !show); if (show) { fe.firstElementChild.style.width = P.faith + '%'; fe.classList.toggle('low', P.faith < 30); } }
  if (weather.justRainbow) { weather.justRainbow = false; if (playing && night < 0.3) setTimeout(() => verseCard('I set my rainbow in the cloud, and it will be a sign of a covenant between me and the earth.', 'Genesis 9:13', 7000), 1500); }
  if (COIN.m.visible || (M && M.def.id === 'coin' && !COIN.got)) { const d = dist(P, COIN); COIN.m.visible = !!(M && M.def.id === 'coin' && !COIN.got && d < 9); COIN.m.userData.coin.rotation.z = Math.sin(t * 2) * 0.3; if (COIN.m.visible && Math.random() < dt * 1.5) vfx.sparkle(COIN.x, 0.4, COIN.z, '#ffffff', 2); }
  if (Math.abs(hour - envHour) > 0.2 && Math.abs(hour - envHour) < 23.8 || envHour < 0) { envHour = hour; const rt = pmrem.fromScene(Wd.envScene, 0, 0.1, 2000); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; }
  if (Wd.water) Wd.water.material.color.setHSL(0.57, 0.5, 0.42 + Math.sin(t) * 0.02);
  vfx.update(dt);
  if (XM) XM.update(dt, t, camera.position, settings.snow && XMAS);
  online.update(dt, { x: P.x, z: P.z, y: P.y, a: P.a, sp: P.speed, car: P.car ? { t: P.car.type || 'sedan', c: P.car.col || '#1f6feb' } : 0 });
  if (composer) { bloom.strength = 0.22 + night * 0.6; composer.render(); } else renderer.render(scene, camera);
  if (photo.shot) takePhoto();
  drawRadar(ob); hud(ob); if (bigOpen) drawBig(ob);
  if (playing) checkAch(dt);
  adapt(dt);
}
cam.yaw = 0;
$('loading').remove();
title();
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai') && !location.hostname.includes('claudeusercontent')) navigator.serviceWorker.register('sw.js').catch(() => { });
window.__ks = { Wd, completeMission, runQuiz, verseGame, bibleBook,  P, cars, peds, NPC, MISSIONS, startMission, S, get M() { return M; }, keys, sim(sec) { for (let i = 0; i < sec * 60; i++) update(1 / 60, i / 60); syncVisuals(1 / 60, 0); updateCamera(1); }, act() { actionQ = true; update(1 / 60, 0); }, enterCar, exitCar, objective, missionsMenu, helpMenu, GARDEN, saveMenu, unstuck, updateGarden, get gardenT() { return gardenT; }, settingsMenu, toggleAuto, adoptMenu, startFishing, reelIn, fishing, get pet() { return pet; }, get autopilot() { return autopilot; }, DISC, harbourBoat, thomasBoat, SWIMMERS, SHOAL, PIER_END, SEAW, ORBS, get waterMission() { return waterMission; }, openGarage, openPhoto, closePhoto, myCar, renderer, get photo() { return photo; }, weather, COIN, WALL, ANIMALS, achMenu, ACH, candidate, endCine, get cine() { return cine; }, curStep, coachCar, ambCar, npcs, done, DOORS, get paused() { return paused; } };
