// Ready-made 3D models (CC0 packs by Kenney, www.kenney.nl), loaded once at start-up.
// Cars can be repainted: the main paint colour of each model is found in its colour map and swapped.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from '../lib/jsm/utils/SkeletonUtils.js';

// game car type -> [model file, length in metres, can repaint]
export const KIT_CARS = {
  sedan: ['sedan', 4.5, true], hatch: ['hatchback-sports', 4.1, true], sports: ['sedan-sports', 4.4, true],
  suv: ['suv', 4.8, true], luxury: ['suv-luxury', 4.9, true], pickup: ['truck', 5.0, true], van: ['van', 4.9, true],
  taxi: ['taxi', 4.5, false], ambulance: ['ambulance', 5.3, false], police: ['police', 4.6, false],
  delivery: ['delivery', 5.6, true], garbage: ['garbage-truck', 6.6, false], fire: ['firetruck', 7.0, false],
};
export const KIT_BOATS = { row: ['boat-row-large', 7.0], rowSmall: ['boat-row-small', 6.0], ship: ['ship-small', 16], sail: ['boat-sail-b', 7.5] };
export const KIT = { cars: {}, boats: {}, city: null, toy: null, people: null, clips: null, ok: false };

const loader = new GLTFLoader();
const load = (dir, f) => loader.loadAsync(`assets/${dir}/${f}.glb`).then(g => g.scene);

export async function loadKit() {
  try {
    const jobs = [];
    for (const [k, [f]] of Object.entries(KIT_CARS)) jobs.push(load('cars', f).then(s => { KIT.cars[k] = prepare(s); }));
    for (const [k, [f]] of Object.entries(KIT_BOATS)) jobs.push(load('boats', f).then(s => { KIT.boats[k] = prepare(s); }));
    // realistic downtown buildings (Quaternius, CC0) are skipped on the low graphics setting
    let q = 'medium'; try { q = JSON.parse(localStorage.getItem('ks-settings') || '{}').quality || 'medium'; } catch (e) { }
    // colourful cartoon apartment blocks (KayKit City Builder Bits, CC0): small, so loaded on every setting
    jobs.push(loader.loadAsync('assets/city/kaykit.glb').then(g => { KIT.toy = {}; for (const sc of g.scenes) Object.assign(KIT.toy, prepareCity(sc)); }).catch(e => console.warn('kaykit', e)));
    if (q !== 'low') jobs.push(loader.loadAsync('assets/city/downtown.glb').then(g => { KIT.city = {}; for (const sc of g.scenes) Object.assign(KIT.city, prepareCity(sc)); }).catch(e => console.warn('city models', e)));
    // cartoon townspeople (RG Poly Cartoon City Characters, CC0) with shared animations
    jobs.push(Promise.all([loader.loadAsync('assets/people/people.glb'), loader.loadAsync('assets/people/anims.glb')]).then(([pg, ag]) => {
      const list = [];
      for (const sc of pg.scenes) { sc.traverse(o => { if (o.isBone) o.name = o.name.replace(/_\d+$/, ''); if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material) { o.material.roughness = 0.75; o.material.metalness = 0; } } }); list.push(sc); } // each scene = body mesh + its skeleton
      const bones = new Set(); if (list[0]) list[0].traverse(o => { if (o.isBone) bones.add(o.name); });
      const clips = {}; for (const a of ag.animations) { a.tracks = a.tracks.filter(t => bones.has(t.name.split('.')[0])); clips[a.name] = a; } // drop tracks for helper bones the characters don't have
      if (list.length && clips.Walk_A && clips.Idle_A) { KIT.people = list; KIT.clips = clips; }
    }).catch(e => console.warn('people models', e)));
    await Promise.all(jobs);
    KIT.ok = true;
  } catch (e) { console.warn('Model packs could not load, using built-in models', e); KIT.ok = false; }
}

function prepare(scene) {
  scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; const m = o.material; if (m) { m.metalness = 0; m.roughness = 0.55; } } });
  const box = new THREE.Box3().setFromObject(scene);
  return { scene, box, size: box.getSize(new THREE.Vector3()), paint: null };
}

// --- repainting ---------------------------------------------------------------
const texCache = new Map();
function imgData(tex) {
  if (tex.userData.px) return tex.userData.px;
  const im = tex.image, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  tex.userData.px = x.getImageData(0, 0, cv.width, cv.height); return tex.userData.px;
}
const rgb2hsl = (r, g, b) => { const c = new THREE.Color(r / 255, g / 255, b / 255), o = {}; c.getHSL(o); return o; };
// the paint colour is the most-used strongly coloured part of the body
function findPaint(entry) {
  if (entry.paint !== null) return entry.paint;
  let tex = null; const area = new Map();
  entry.scene.traverse(o => {
    if (!o.isMesh || /wheel/.test(o.name) || !o.material.map) return;
    tex = o.material.map; const px = imgData(tex), g = o.geometry, uv = g.attributes.uv, pos = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : pos.count, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      A.fromBufferAttribute(pos, a); B.fromBufferAttribute(pos, b); C.fromBufferAttribute(pos, c);
      const ar = B.clone().sub(A).cross(C.clone().sub(A)).length();
      const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
      const X = Math.min(px.width - 1, Math.max(0, Math.floor(u * px.width))), Y = Math.min(px.height - 1, Math.max(0, Math.floor((tex.flipY ? 1 - v : v) * px.height)));
      const k = (Y * px.width + X) * 4, key = (px.data[k] << 16) | (px.data[k + 1] << 8) | px.data[k + 2];
      area.set(key, (area.get(key) || 0) + ar);
    }
  });
  let best = null, ba = 0;
  for (const [key, ar] of area) { const h = rgb2hsl(key >> 16, (key >> 8) & 255, key & 255); if (h.s > 0.3 && h.l > 0.15 && h.l < 0.85 && ar > ba) { ba = ar; best = key; } }
  entry.paint = best; entry.tex = tex; return best;
}
function paintedTexture(entry, file, color) {
  const key = file + color;
  if (texCache.has(key)) return texCache.get(key);
  const src = entry.tex, px = imgData(src), p = entry.paint;
  const ph = rgb2hsl(p >> 16, (p >> 8) & 255, p & 255), want = new THREE.Color(color), wh = {}; want.getHSL(wh);
  const cv = document.createElement('canvas'); cv.width = px.width; cv.height = px.height;
  const x = cv.getContext('2d'), out = x.createImageData(px.width, px.height), d = out.data, s = px.data, tmp = new THREE.Color();
  for (let i = 0; i < s.length; i += 4) {
    d[i] = s[i]; d[i + 1] = s[i + 1]; d[i + 2] = s[i + 2]; d[i + 3] = s[i + 3];
    const h = rgb2hsl(s[i], s[i + 1], s[i + 2]); const dh = Math.min(Math.abs(h.h - ph.h), 1 - Math.abs(h.h - ph.h));
    if (dh < 0.04 && Math.abs(h.s - ph.s) < 0.3 && h.s > 0.2) {
      tmp.setHSL(wh.h, wh.s, Math.min(0.95, Math.max(0.03, wh.l * (h.l / ph.l))));
      d[i] = tmp.r * 255; d[i + 1] = tmp.g * 255; d[i + 2] = tmp.b * 255;
    }
  }
  x.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.flipY = src.flipY; t.colorSpace = src.colorSpace; t.magFilter = src.magFilter; t.minFilter = src.minFilter; t.generateMipmaps = src.generateMipmaps;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.38, metalness: 0.15 });
  texCache.set(key, mat); return mat;
}

// --- cars -------------------------------------------------------------------------
// Returns a group in the game's car layout: forward is +x, ground at y = 0, with spinning/steering wheels.
export function makeKitCar(type, color, mats) {
  const spec = KIT_CARS[type], entry = KIT.cars[type];
  const [file, L, repaint] = spec, s = L / entry.size.z, sy = s * 0.84;
  const g = new THREE.Group(), body = new THREE.Group(); body.rotation.y = Math.PI / 2; g.add(body);
  const mat = repaint && findPaint(entry) !== null ? paintedTexture(entry, file, color) : null;
  const wheels = [];
  for (const o of entry.scene.children) {
    const isWheel = /wheel/.test(o.name);
    const c = o.clone(true);
    if (mat) c.traverse(m => { if (m.isMesh) m.material = mat; });
    if (!isWheel) { c.position.set(o.position.x * s, o.position.y * sy, o.position.z * s); c.scale.set(s * o.scale.x, sy * o.scale.y, s * o.scale.z); body.add(c); continue; }
    // wheel: pivot (steers) > spinner (rolls) > model
    const front = /front/.test(o.name) ? 1 : 0;
    const piv = new THREE.Group(); piv.position.set(o.position.z * s, o.position.y * sy, -o.position.x * s);
    const w = new THREE.Group(); w.rotation.x = Math.PI / 2; piv.add(w);
    c.position.set(0, 0, 0); c.scale.setScalar(sy);
    c.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0))).multiply(o.quaternion);
    w.add(c); piv.userData = { front, wheel: w }; wheels.push(piv); g.add(piv);
  }
  const H = entry.size.y * sy, W = entry.size.x * s;
  // light covers so lights can glow at night and when braking
  const lamp = (m, x, z, h) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.3), m); b.position.set(x, h, z); g.add(b); };
  for (const zz of [-1, 1]) { lamp(mats.head, L / 2 + 0.01, zz * (W / 2 - 0.35), H * 0.36); lamp(mats.tail, -L / 2 - 0.01, zz * (W / 2 - 0.35), H * 0.4); }
  if (mats.bar) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 1.1), mats.bar); b.position.set(L * 0.12, H + 0.06, 0); g.add(b); }
  g.userData = { wheels, head: mats.head, tail: mats.tail, len: L, paint: mat || mats.paint, bar: mats.bar, kit: true, H, W };
  return g;
}

// --- boats ------------------------------------------------------------------------
export function makeKitBoat(kind = 'row') {
  const entry = KIT.boats[kind], L = KIT_BOATS[kind][1], s = L / entry.size.z;
  const g = new THREE.Group(), body = entry.scene.clone(true); body.rotation.y = Math.PI / 2; body.scale.setScalar(s);
  body.position.y = -entry.box.min.y * s - (kind === 'ship' ? 1.4 : 0.55); // sit low in the water
  g.add(body);
  return { g, L, s, H: entry.size.y * s };
}

// --- realistic downtown buildings -------------------------------------------------------
// Each prefab becomes a list of {geometry, material, matrix}; the world draws them as instanced meshes.
function prepareCity(root) {
  root.updateMatrixWorld(true);
  const out = {};
  for (const node of root.children) {
    const parts = [], box = new THREE.Box3().setFromObject(node);
    node.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry; for (const a of ['color', 'color_1', '_color_1']) if (g.attributes[a]) g.deleteAttribute(a);
      const m = o.material; m.vertexColors = false; if (m.transparent && m.opacity > 0.9) m.transparent = false;
      parts.push({ geo: g, mat: m, local: o.matrixWorld.clone() }); // relative to the pack's scene, same frame as the box
    });
    out[node.name] = { parts, box, size: box.getSize(new THREE.Vector3()) };
  }
  return out;
}
export const CITY_PREFABS = ['Building_Large_2', 'Building_Medium_2.001', 'Building_Small_1'];

// --- cartoon townspeople ---------------------------------------------------------------
// Same layout as the game's own people: forward is +x, feet at y = 0, userData.body can be laid down.
let personN = 0;
export function makeKitPerson(i) {
  const src = KIT.people[(i ?? personN++) % KIT.people.length];
  const g = new THREE.Group(), body = new THREE.Group(), ch = cloneSkinned(src);
  ch.position.set(0, 0, 0); ch.rotation.set(0, -Math.PI / 2, 0); body.add(ch); g.add(body); // the pack faces -z; the game faces +x
  const mixer = new THREE.AnimationMixer(ch), C = KIT.clips, act = n => { const a = mixer.clipAction(C[n]); a.enabled = true; return a; };
  const walk = act(['Walk_A', 'Walk_B', 'Walk_C'][Math.floor(Math.random() * 3)] in C ? ['Walk_A', 'Walk_B', 'Walk_C'][Math.floor(Math.random() * 3)] : 'Walk_A');
  const A = { idle: act(Math.random() < 0.5 && C.Idle_B ? 'Idle_B' : 'Idle_A'), walk, run: act(C.Runing_A ? 'Runing_A' : 'Walk_A'), look: act(C.LookingAround ? 'LookingAround' : 'Idle_A') };
  if (C.Jump_A_InAir) { A.air = act('Jump_A_InAir'); A.land = act('Jump_A_Landing'); A.land.setLoop(THREE.LoopOnce); A.land.clampWhenFinished = true; A.start = act('Jump_A_Start'); A.start.setLoop(THREE.LoopOnce); A.start.clampWhenFinished = true; }
  A.idle.play(); A.idle.time = Math.random() * A.idle.getClip().duration;
  g.userData = { kit: true, body, mixer, A, cur: A.idle, acc: Math.random() * 0.1, lookT: 3 + Math.random() * 6 };
  return g;
}
// Pick idle / walk / run from the walking speed and blend between them; far-away people animate less often.
export function animateKitPerson(g, speed, dt, far) {
  const u = g.userData; u.acc += dt;
  // jumping (player): crouch, in the air, land; a double jump rolls into a front flip
  if (u.A.air && (u.inAir || u.crouch || u.landT > 0)) {
    if (u.wasAir && !u.inAir) u.landT = 0.25; u.wasAir = u.inAir;
    const want = u.crouch ? u.A.start : u.inAir ? u.A.air : u.A.land;
    if (want !== u.cur) { want.reset().play(); want.crossFadeFrom(u.cur, 0.12, false); u.cur = want; }
    want.timeScale = 1; if (!u.inAir) u.landT -= dt;
    flipKit(u, dt); u.mixer.update(Math.min(dt, 0.1)); u.acc = 0; return;
  }
  u.wasAir = false; flipKit(u, dt);
  if (far && u.acc < 0.12) return;
  const step = u.acc; u.acc = 0;
  let want = speed < 0.15 ? u.A.idle : speed > 2.6 ? u.A.run : u.A.walk;
  if (want === u.A.idle) { u.lookT -= step; if (u.lookT < 0) { want = u.A.look; if (u.lookT < -u.A.look.getClip().duration) u.lookT = 4 + Math.random() * 8; } }
  if (want !== u.cur) { want.reset().play(); want.crossFadeFrom(u.cur, 0.25, false); u.cur = want; }
  if (want === u.A.walk) want.timeScale = Math.max(0.6, speed / 1.4); else if (want === u.A.run) want.timeScale = Math.max(0.7, speed / 3.6); else want.timeScale = 1;
  u.mixer.update(Math.min(step, 0.25));
}
function flipKit(u, dt) {
  if (u.flipT === undefined || u.flipT === null) return;
  u.flipT += dt; const p = Math.min(1, u.flipT / 0.6), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, th = -Math.PI * 2 * e, h = 0.7, b = u.body;
  b.rotation.z = th; b.position.x = h * Math.sin(th); b.position.y = h * (1 - Math.cos(th));
  if (p >= 1 || !u.inAir) { u.flipT = null; b.rotation.z = 0; b.position.set(0, 0, 0); }
}
export const KIT_NAMES = ['Jack', 'Kate', 'Uncle Bob', 'Dave', 'Lily', 'Grandma Rose', 'Grandpa Joe', 'Marcus', 'Cool Kev', 'Tom', 'Mr Stone', 'Erik', 'Builder Ben', 'Officer Ray']; // in the order of the pack file
