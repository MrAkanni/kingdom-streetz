// Kingdom Streetz — builds the 3D city and drives the sky / day-night cycle
import * as THREE from 'three';
import { KIT, CITY_PREFABS } from './kit.js';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';
import { T, NB, MW, MH, SIZE, R, SW, GR, BL, TR, PZ, FN, MUD, WA, WH, ROADS, CENTERS, roadIdx, map, getT, buildings, landmarks, pens, ponds, signs, treeTiles } from './config.js';
import { mat, makeLabel, glowTexture } from './models.js';
import { Sky } from '../lib/jsm/objects/Sky.js';

function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const noise = (x, s, cols, n) => { for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 3, 2 + Math.random() * 3); } };

const TEX = {
  asphalt: canvasTex(256, (x, s) => { x.fillStyle = '#3a3d42'; x.fillRect(0, 0, s, s); noise(x, s, ['#33363b', '#43464c', '#2f3237', '#4a4d52'], 2600); }),
  paving: canvasTex(256, (x, s) => { x.fillStyle = '#b3aca0'; x.fillRect(0, 0, s, s); noise(x, s, ['#a8a195', '#bdb6aa'], 900); x.strokeStyle = 'rgba(60,50,40,.28)'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, s); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(s, i * 64); x.stroke(); } }),
  plaza: canvasTex(256, (x, s) => { x.fillStyle = '#d6c49c'; x.fillRect(0, 0, s, s); x.strokeStyle = 'rgba(120,90,50,.3)'; x.lineWidth = 2; for (let j = 0; j < 8; j++) { const o = j % 2 ? 32 : 0; x.beginPath(); x.moveTo(0, j * 32); x.lineTo(s, j * 32); x.stroke(); for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(i * 64 + o, j * 32); x.lineTo(i * 64 + o, j * 32 + 32); x.stroke(); } } noise(x, s, ['rgba(255,255,255,.12)', 'rgba(0,0,0,.06)'], 600); }),
  grass: canvasTex(256, (x, s) => { x.fillStyle = '#5c9a45'; x.fillRect(0, 0, s, s); noise(x, s, ['#4f8a3b', '#6aab50', '#57933f', '#78b85c'], 3500); }),
  mud: canvasTex(256, (x, s) => { x.fillStyle = '#7a5a3a'; x.fillRect(0, 0, s, s); noise(x, s, ['#6a4c30', '#8a6a46', '#5c4028'], 2500); }),
};

/* normal map from a height drawing (white = high) */
function normalTex(size, drawHeight, strength = 2, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); drawHeight(x, size);
  const src = x.getImageData(0, 0, size, size).data, out = x.createImageData(size, size), o = out.data;
  const h = (i, j) => src[(((j + size) % size) * size + ((i + size) % size)) * 4] / 255;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (h(i - 1, j) - h(i + 1, j)) * strength, dy = (h(i, j - 1) - h(i, j + 1)) * strength, l = Math.hypot(dx, dy, 1), k = (j * size + i) * 4;
    o[k] = (dx / l * 0.5 + 0.5) * 255; o[k + 1] = (dy / l * 0.5 + 0.5) * 255; o[k + 2] = (1 / l * 0.5 + 0.5) * 255; o[k + 3] = 255;
  }
  x.putImageData(out, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const NRM = {
  asphalt: normalTex(256, (x, s) => { x.fillStyle = '#808080'; x.fillRect(0, 0, s, s); for (let i = 0; i < 5000; i++) { const v = 100 + Math.random() * 80; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * s, Math.random() * s, 2, 2); } x.strokeStyle = '#555'; x.lineWidth = 1.5; for (let k = 0; k < 3; k++) { x.beginPath(); let px = Math.random() * s, py = Math.random() * s; x.moveTo(px, py); for (let n = 0; n < 8; n++) { px += (Math.random() - 0.5) * 40; py += (Math.random() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); } }, 1.6),
  paving: normalTex(256, (x, s) => { x.fillStyle = '#c0c0c0'; x.fillRect(0, 0, s, s); x.strokeStyle = '#404040'; x.lineWidth = 4; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, s); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(s, i * 64); x.stroke(); } for (let i = 0; i < 1500; i++) { const v = 150 + Math.random() * 60; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * s, Math.random() * s, 2, 2); } }, 3),
  plaza: normalTex(256, (x, s) => { x.fillStyle = '#c0c0c0'; x.fillRect(0, 0, s, s); x.strokeStyle = '#404040'; x.lineWidth = 3; for (let j = 0; j < 8; j++) { const o = j % 2 ? 32 : 0; x.beginPath(); x.moveTo(0, j * 32); x.lineTo(s, j * 32); x.stroke(); for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(i * 64 + o, j * 32); x.lineTo(i * 64 + o, j * 32 + 32); x.stroke(); } } }, 3),
  grass: normalTex(128, (x, s) => { for (let i = 0; i < 3000; i++) { const v = Math.random() * 255; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * s, Math.random() * s, 1, 3); } }, 1.2),
};
TEX.asphalt = canvasTex(512, (x, s) => { x.fillStyle = '#3a3d42'; x.fillRect(0, 0, s, s); noise(x, s, ['#34373c', '#43464c', '#2f3237', '#4a4d52', '#3d4045'], 9000);
  for (let i = 0; i < 5; i++) { const g = x.createRadialGradient(Math.random() * s, Math.random() * s, 0, Math.random() * s, Math.random() * s, 40 + Math.random() * 40); g.addColorStop(0, 'rgba(15,15,18,.35)'); g.addColorStop(1, 'rgba(15,15,18,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }
  x.strokeStyle = 'rgba(20,20,22,.6)'; x.lineWidth = 1.2; for (let k = 0; k < 4; k++) { x.beginPath(); let px = Math.random() * s, py = Math.random() * s; x.moveTo(px, py); for (let n = 0; n < 9; n++) { px += (Math.random() - 0.5) * 50; py += (Math.random() - 0.5) * 50; x.lineTo(px, py); } x.stroke(); }
  x.fillStyle = '#2b2c2e'; x.beginPath(); x.arc(s * 0.7, s * 0.3, 18, 0, 7); x.fill(); x.strokeStyle = '#4b4c4e'; x.lineWidth = 2; for (let r = 6; r < 18; r += 4) { x.beginPath(); x.arc(s * 0.7, s * 0.3, r, 0, 7); x.stroke(); } });

/* facade atlas: 4×4 window bays, each bay = 4 m × 3.5 m */
function brickFacade(lit) {
  return canvasTex(512, (x, s) => {
    const c = s / 4;
    if (lit) { x.fillStyle = '#000'; x.fillRect(0, 0, s, s); }
    else { x.fillStyle = '#e6ddd5'; x.fillRect(0, 0, s, s); for (let j = 0; j < s / 8; j++) for (let i = 0; i < s / 16 + 1; i++) { const o = j % 2 ? 8 : 0, v = 0.85 + Math.random() * 0.15; x.fillStyle = `rgb(${190 * v},${178 * v},${168 * v})`; x.fillRect(i * 16 - o + 1, j * 8 + 1, 14, 6); } }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const X = i * c + 30, Y = j * c + 22, w = c - 60, h = c - 44;
      if (!lit) { x.fillStyle = '#f2efe9'; x.fillRect(X - 5, Y - 5, w + 10, h + 12); const g = x.createLinearGradient(X, Y, X + w, Y + h); g.addColorStop(0, '#6f8ba6'); g.addColorStop(0.5, '#273848'); g.addColorStop(1, '#55708a'); x.fillStyle = g; x.fillRect(X, Y, w, h); x.fillStyle = '#f2efe9'; x.fillRect(X + w / 2 - 2, Y, 4, h); x.fillRect(X, Y + h / 2 - 2, w, 4); x.fillStyle = '#cfc6bb'; x.fillRect(X - 8, Y + h + 4, w + 16, 6); }
      else if (Math.random() < 0.45) { x.fillStyle = Math.random() < 0.6 ? '#ffd38a' : '#fff1cf'; x.fillRect(X, Y, w, h); }
    }
  });
}
function glassFacade(lit) {
  return canvasTex(512, (x, s) => {
    const c = s / 4;
    if (lit) { x.fillStyle = '#000'; x.fillRect(0, 0, s, s); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (Math.random() < 0.5) { x.fillStyle = Math.random() < 0.5 ? '#cfe6ff' : '#ffe2a8'; x.fillRect(i * c + 4, j * c + 4, c - 8, c - 16); } return; }
    const g = x.createLinearGradient(0, 0, s, s); g.addColorStop(0, '#8fb3cc'); g.addColorStop(0.5, '#4f6f8a'); g.addColorStop(1, '#7ea2bd'); x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.fillStyle = '#c9d2d9'; for (let i = 0; i <= 8; i++) x.fillRect(i * c / 2 - 2, 0, 4, s); for (let j = 0; j <= 4; j++) x.fillRect(0, j * c - 6, s, 12);
  });
}
const facadeNormal = (style) => normalTex(256, (x, s) => {
  const c = s / 4; x.fillStyle = style === 'glass' ? '#808080' : '#bfbfbf'; x.fillRect(0, 0, s, s);
  if (style === 'brick') { x.fillStyle = '#8a8a8a'; for (let j = 0; j < s / 4; j++) x.fillRect(0, j * 4, s, 1); }
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { if (style === 'glass') { x.fillStyle = '#d0d0d0'; x.fillRect(i * c, j * c - 3, c, 6); continue; } x.fillStyle = '#404040'; x.fillRect(i * c + (style === 'brick' ? 15 : 11), j * c + 10, c - (style === 'brick' ? 30 : 22), c - 22); }
}, 3);
function facade(lit) {
  return canvasTex(512, (x, s) => {
    const c = s / 4;
    x.fillStyle = lit ? '#000' : '#e8e4dc'; x.fillRect(0, 0, s, s);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const X = i * c, Y = j * c;
      if (!lit) {
        x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(X, Y + c - 6, c, 6);
        const g = x.createLinearGradient(X, Y, X + c, Y + c); g.addColorStop(0, '#5d7a96'); g.addColorStop(0.5, '#2e4157'); g.addColorStop(1, '#4a6680');
        x.fillStyle = '#cfc9bd'; x.fillRect(X + 18, Y + 16, c - 36, c - 38);
        x.fillStyle = g; x.fillRect(X + 22, Y + 20, c - 44, c - 46);
        x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(X + 22, Y + 20, 10, c - 46);
        x.fillStyle = '#cfc9bd'; x.fillRect(X + c / 2 - 2, Y + 20, 4, c - 46);
      } else if (Math.random() < 0.45) {
        x.fillStyle = Math.random() < 0.5 ? '#ffd88a' : '#ffe9bf'; x.fillRect(X + 22, Y + 20, c - 44, c - 46);
      }
    }
  });
}

export function buildWorld(scene, quality) {
  const W = {};
  const S = new THREE.Group(); scene.add(S);

  /* ---------- ground & roads ---------- */
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: TEX.grass, roughness: 1 }));
  far.material.map = TEX.grass.clone(); far.material.map.repeat.set(300, 300); far.material.map.needsUpdate = true;
  far.rotation.x = -Math.PI / 2; far.position.set(SIZE / 2, -0.03, SIZE / 2); far.receiveShadow = true; S.add(far);

  const worldUV = (geo, scale) => {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / scale, p.getZ(i) / scale);
    return geo;
  };
  const roadGeos = [];
  for (const r of ROADS) {
    const c = (r + 1) * T;
    roadGeos.push(new THREE.PlaneGeometry(SIZE, 2 * T).rotateX(-Math.PI / 2).translate(SIZE / 2, 0.01, c));
    roadGeos.push(new THREE.PlaneGeometry(2 * T, SIZE).rotateX(-Math.PI / 2).translate(c, 0.012, SIZE / 2));
  }
  const roads = new THREE.Mesh(worldUV(mergeGeometries(roadGeos), 10), new THREE.MeshStandardMaterial({ map: TEX.asphalt, normalMap: NRM.asphalt, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.88 }));
  roads.receiveShadow = true; S.add(roads); W.roadMat = roads.material;

  const slabGeos = [];
  for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) {
    const ox = (2 + 12 * bx) * T, oy = (2 + 12 * by) * T;
    slabGeos.push(new THREE.BoxGeometry(10 * T, 0.18, 10 * T).translate(ox + 5 * T, 0.09, oy + 5 * T));
  }
  const slabs = new THREE.Mesh(worldUV(mergeGeometries(slabGeos), 4), new THREE.MeshStandardMaterial({ map: TEX.paving, normalMap: NRM.paving, roughness: 0.9 }));
  /* curbs */
  const curbGeos = []; for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) { const ox = (2 + 12 * bx) * T, oy = (2 + 12 * by) * T, e = 10 * T; curbGeos.push(new THREE.BoxGeometry(e, 0.22, 0.3).translate(ox + e / 2, 0.11, oy + 0.15), new THREE.BoxGeometry(e, 0.22, 0.3).translate(ox + e / 2, 0.11, oy + e - 0.15), new THREE.BoxGeometry(0.3, 0.22, e).translate(ox + 0.15, 0.11, oy + e / 2), new THREE.BoxGeometry(0.3, 0.22, e).translate(ox + e - 0.15, 0.11, oy + e / 2)); }
  const curbs = new THREE.Mesh(mergeGeometries(curbGeos), mat('#cfcac0', { roughness: 0.8 })); curbs.receiveShadow = true; S.add(curbs);
  slabs.receiveShadow = true; S.add(slabs); W.slabMat = slabs.material;

  const tileGeos = { grass: [], plaza: [], mud: [] };
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const t = map[y * MW + x], lx = x % 12, ly = y % 12;
    if (roadIdx(x) || roadIdx(y) || lx === 2 || lx === 11 || ly === 2 || ly === 11) continue;
    const kind = (t === GR || t === TR || t === FN) ? 'grass' : t === PZ ? 'plaza' : t === MUD ? 'mud' : t === WH ? 'mud' : null;
    if (!kind) continue;
    tileGeos[kind].push(new THREE.PlaneGeometry(T, T).rotateX(-Math.PI / 2).translate((x + 0.5) * T, 0.185, (y + 0.5) * T));
  }
  for (const k of ['grass', 'plaza', 'mud']) {
    if (!tileGeos[k].length) continue;
    const m = new THREE.Mesh(worldUV(mergeGeometries(tileGeos[k]), 4), new THREE.MeshStandardMaterial({ map: TEX[k], normalMap: NRM[k] || null, roughness: k === 'plaza' ? 0.85 : 1 }));
    m.receiveShadow = true; S.add(m);
  }
  for (const p of ponds) {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), new THREE.MeshStandardMaterial({ color: '#2c5d7c', roughness: 0.04, metalness: 0.85, envMapIntensity: 1.4 }));
    water.rotation.x = -Math.PI / 2; water.position.set(p.x + p.w / 2, 0.24, p.z + p.d / 2); S.add(water);
    W.water = water;
    const rimM = mat('#9c8f78'), cx = p.x + p.w / 2, cz = p.z + p.d / 2;
    for (const [w, d, x, z] of [[p.w + 0.8, 0.4, cx, p.z - 0.2], [p.w + 0.8, 0.4, cx, p.z + p.d + 0.2], [0.4, p.d, p.x - 0.2, cz], [0.4, p.d, p.x + p.w + 0.2, cz]]) { const rim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), rimM); rim.position.set(x, 0.21, z); rim.castShadow = rim.receiveShadow = true; S.add(rim); }
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d).rotateX(-Math.PI / 2), mat('#1d3b4a')); bed.position.set(cx, 0.02, cz); S.add(bed);
    // fountain
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 1.4, 12), mat('#d8d0c0')); f.position.set(p.x + p.w / 2, 0.7, p.z + p.d / 2); S.add(f);
  }

  /* ---------- markings ---------- */
  const dash = [], zebra = [];
  for (const r of ROADS) {
    const c = (r + 1) * T;
    for (let i = 0; i < MW; i++) {
      if (roadIdx(i)) continue;
      const li = i % 12;
      if (li === 2 || li === 11) {
        for (let k = 0; k < 6; k++) { zebra.push([(i + 0.5) * T, c - 3.1 + k * 1.24, 0]); zebra.push([c - 3.1 + k * 1.24, (i + 0.5) * T, 1]); }
        continue;
      }
      dash.push([(i + 0.5) * T, c, 0]); dash.push([c, (i + 0.5) * T, 1]);
    }
  }
  const inst = (geo, material, list, fn) => { const m = new THREE.InstancedMesh(geo, material, list.length); const o = new THREE.Object3D(); list.forEach((d, i) => { fn(o, d); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.receiveShadow = true; S.add(m); return m; };
  inst(new THREE.BoxGeometry(2, 0.02, 0.22), mat('#e8cf5a'), dash, (o, [x, z, v]) => { o.position.set(x, 0.03, z); o.rotation.set(0, v ? Math.PI / 2 : 0, 0); });
  inst(new THREE.BoxGeometry(3, 0.02, 0.6), mat('#f2f2f2'), zebra, (o, [x, z, v]) => { o.position.set(x, 0.03, z); o.rotation.set(0, v ? Math.PI / 2 : 0, 0); });

  /* ---------- buildings (merged) ---------- */
  const facadeTex = facade(false), litTex = facade(true); W.facadeTex = facadeTex; W.litTex = litTex;
  const STY = {
    concrete: new THREE.MeshStandardMaterial({ map: facadeTex, emissiveMap: litTex, normalMap: facadeNormal('concrete'), emissive: '#ffcf7a', emissiveIntensity: 0, vertexColors: true, roughness: 0.78 }),
    brick: new THREE.MeshStandardMaterial({ map: brickFacade(false), emissiveMap: brickFacade(true), normalMap: facadeNormal('brick'), emissive: '#ffcf7a', emissiveIntensity: 0, vertexColors: true, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ map: glassFacade(false), emissiveMap: glassFacade(true), normalMap: facadeNormal('glass'), emissive: '#ffe6b8', emissiveIntensity: 0, vertexColors: true, roughness: 0.12, metalness: 0.55, envMapIntensity: 1.5 }),
  };
  W.bMats = Object.values(STY); W.bMat = STY.concrete;
  const bGeosBy = { concrete: [], brick: [], glass: [] }, roofGeos = [];
  const BRICKS = ['#b5654a', '#a0523d', '#c27a5a', '#8e4a38', '#b86b4b'], GLASS = ['#cfe3f2', '#bcd6d0', '#d9cdb8', '#c5cde0', '#e0e6ec'];
  const col = new THREE.Color();
  const trimGeos = [], finGeos = [], balcGeos = [], railGeos = [], tankGeos = [];
  /* ---- shaped buildings: outlines with rounded / chamfered corners, round towers, crowns and pitched roofs ---- */
  const outline = (w, d, r, seg = 5, kind = 'rect') => {
    const pts = [];
    if (kind === 'ellipse') { const n = 40; for (let i = 0; i < n; i++) { const a = -i / n * Math.PI * 2; pts.push([Math.cos(a) * w / 2, Math.sin(a) * d / 2]); } return pts; }
    r = Math.min(r, w / 2 - 0.01, d / 2 - 0.01);
    if (r <= 0.01) return [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]];
    for (const [cx0, cz0, a0] of [[w / 2 - r, d / 2 - r, Math.PI / 2], [w / 2 - r, -d / 2 + r, 0], [-w / 2 + r, -d / 2 + r, -Math.PI / 2], [-w / 2 + r, d / 2 - r, -Math.PI]])
      for (let k = 0; k <= seg; k++) { const a = a0 - k / seg * Math.PI / 2; pts.push([cx0 + Math.cos(a) * r, cz0 + Math.sin(a) * r]); }
    return pts;
  };
  // walls (+ optional flat roof cap) around an outline; facade UVs keep 4 m window bays and 3.5 m floors
  const shapePrism = (pts, cx, y0, h, cz, c, off, list, cap = true, shadeK = 1) => {
    const pos = [], nor = [], uv = [], colr = [], n = pts.length;
    let cxm = 0, czm = 0; for (const p of pts) { cxm += p[0]; czm += p[1]; } cxm /= n; czm /= n;
    const en = []; for (let i = 0; i < n; i++) { const A = pts[i], B = pts[(i + 1) % n]; let nx = -(B[1] - A[1]), nz = B[0] - A[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const mx = (A[0] + B[0]) / 2 - cxm, mz = (A[1] + B[1]) / 2 - czm; if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; } en.push([nx, nz]); }
    const vn = i => { const a = en[(i - 1 + n) % n], b = en[i]; return a[0] * b[0] + a[1] * b[1] > 0.75 ? (() => { const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); return [x / l, z / l]; })() : null; };
    let s0 = 0;
    for (let i = 0; i < n; i++) {
      const A = pts[i], B = pts[(i + 1) % n], len = Math.hypot(B[0] - A[0], B[1] - A[1]), e = en[i];
      const nA = vn(i) || e, nB = vn((i + 1) % n) || e;
      const u0 = s0 / 16 + off, u1 = (s0 + len) / 16 + off, v1 = h / 14; s0 += len;
      const sh = (0.9 + 0.1 * Math.abs(e[0])) * shadeK;
      const V = [[A, 0, nA, u0, 0], [B, 0, nB, u1, 0], [B, h, nB, u1, v1], [A, 0, nA, u0, 0], [B, h, nB, u1, v1], [A, h, nA, u0, v1]];
      // check winding against the outward normal
      const ex = B[0] - A[0], ez = B[1] - A[1], flip = (-ez * e[0] + ex * e[1]) < 0;
      const order = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
      for (const k of order) { const [P, y, N, u, v] = V[k]; pos.push(cx + P[0], y0 + y, cz + P[1]); nor.push(N[0], 0, N[1]); uv.push(u, v); colr.push(c.r * sh, c.g * sh, c.b * sh); }
    }
    if (cap) { // flat roof cap (fan, works for convex outlines)
      const A0 = pts[0], B0 = pts[1 % n], upw = ((B0[0] - cxm) * (A0[1] - czm) - (B0[1] - czm) * (A0[0] - cxm)) < 0;
      for (let i = 0; i < n; i++) { const A = pts[i], B = pts[(i + 1) % n]; for (const P of upw ? [[cxm, czm], B, A] : [[cxm, czm], A, B]) { pos.push(cx + P[0], y0 + h, cz + P[1]); nor.push(0, 1, 0); uv.push(0.004, 0.996); colr.push(c.r * 0.5, c.g * 0.5, c.b * 0.5); } }
      // make sure the fan faces up
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    list.push(g); return g;
  };
  const band = (arr, pts, grow, cx, y, cz, th) => { const big = pts.map(([x, z]) => { const l = Math.hypot(x, z) || 1; return [x + x / l * grow, z + z / l * grow]; }); const c2 = new THREE.Color('#ffffff'); arr.push(shapePrism(big, cx, y, th, cz, c2, 0, [], true)); };
  const roofTileGeos = [], gableGeos = [], spireGeos = [];
  const pitched = (w, d, cx, y, cz, c) => { // gable roof along the longer side with overhang
    const along = w >= d, L = (along ? w : d) + 0.8, Wd2 = (along ? d : w) / 2 + 0.5, rh = Math.min(5, (along ? d : w) * 0.38);
    const P = (a, b, h) => along ? [cx + a, y + h, cz + b] : [cx + b, y + h, cz + a];
    const tri = (A, B, C, list, uvs) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...C], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs || [0, 0, 1, 0, 0.5, 1], 2)); g.computeVertexNormals(); list.push(g); };
    for (const sd of [-1, 1]) { const a0 = P(-L / 2, sd * Wd2, -0.15), a1 = P(L / 2, sd * Wd2, -0.15), r0 = P(-L / 2, 0, rh), r1 = P(L / 2, 0, rh); const su = L / 3, sv = Math.hypot(Wd2, rh) / 3;
      if (sd > 0 === along) { tri(a0, r1, a1, roofTileGeos, [0, 0, su, sv, su, 0]); tri(a0, r0, r1, roofTileGeos, [0, 0, 0, sv, su, sv]); } else { tri(a0, a1, r1, roofTileGeos, [0, 0, su, 0, su, sv]); tri(a0, r1, r0, roofTileGeos, [0, 0, su, sv, 0, sv]); } }
    for (const e of [-1, 1]) { const g0 = P(e * (L / 2 - 0.4), -Wd2 + 0.5, 0), g1 = P(e * (L / 2 - 0.4), Wd2 - 0.5, 0), gt = P(e * (L / 2 - 0.4), 0, rh - 0.2); const gg = new THREE.BufferGeometry(); const arr = (e > 0) === along ? [...g0, ...gt, ...g1] : [...g0, ...g1, ...gt]; gg.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); gg.setAttribute('color', new THREE.Float32BufferAttribute([c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b], 3)); gg.computeVertexNormals(); gableGeos.push(gg); }
    // chimney
    const chx = cx + (along ? L * 0.25 : Wd2 * 0.3), chz = cz + (along ? Wd2 * 0.3 : L * 0.25); spireGeos.push(new THREE.BoxGeometry(0.8, rh + 1.2, 0.8).translate(chx, y + (rh + 1.2) / 2, chz));
    return rh;
  };
  // realistic buildings from the downtown pack, fitted to lots that face a street
  const kitInst = {}; let kitLeft = KIT.city ? (quality.city || 0) : 0;
  const placeKit = b => {
    const bx = Math.floor((b.x - 2) / 12), by = Math.floor((b.y - 2) / 12), ox = 2 + 12 * bx, oy = 2 + 12 * by;
    const sides = [];
    if (b.y + b.h === oy + 9) sides.push(0); if (b.y === oy + 1) sides.push(Math.PI); if (b.x + b.w === ox + 9) sides.push(Math.PI / 2); if (b.x === ox + 1) sides.push(-Math.PI / 2);
    if (!sides.length || b.floors < 4) return false;
    const rot = sides[Math.floor(Math.random() * sides.length)], across = Math.abs(Math.sin(rot)) > 0.5;
    const FW = (across ? b.h : b.w) * T - 1.2, D = (across ? b.w : b.h) * T - 1.2; // frontage and depth in metres
    let best = null, bs = 1e9;
    for (const name of Object.keys(KIT.city).filter(n => n.startsWith('Building'))) {
      const pf = KIT.city[name]; if (!pf) continue;
      const sx = FW / pf.size.x, sz = D / pf.size.z, r = sx / sz; if (r < 0.62 || r > 1.6 || sx < 0.5 || sx > 1.7) continue;
      const sy = (sx + sz) / 2, score = Math.abs(Math.log(r)) * 0.6 + Math.abs(Math.log(sy)) * 1.4 + Math.abs(pf.size.y * sy - b.floors * 3.5) / 45 + Math.random() * 0.5;
      if (score < bs) { bs = score; best = { name, sx, sy, sz, pf }; }
    }
    if (!best) return false;
    const { pf, sx, sy, sz } = best, ctr = pf.box.getCenter(new THREE.Vector3());
    const m = new THREE.Matrix4().makeTranslation(b.x * T + b.w * T / 2, 0.18, b.y * T + b.h * T / 2)
      .multiply(new THREE.Matrix4().makeRotationY(rot)).multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
      .multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -pf.box.min.y, -ctr.z));
    (kitInst[best.name] = kitInst[best.name] || { pf, list: [] }).list.push(m);
    (W.kitSpots = W.kitSpots || []).push({ x: b.x * T + b.w * T / 2, z: b.y * T + b.h * T / 2, rot, name: best.name });
    b.kit = true; b.style = 'kit'; return true;
  };
  // smaller cartoon apartment blocks (KayKit) on 2–5 storey street-facing lots, at a normal storey height
  let toyLeft = KIT.toy ? (quality.toy || 0) : 0;
  const placeToy = b => {
    const bx = Math.floor((b.x - 2) / 12), by = Math.floor((b.y - 2) / 12), ox = 2 + 12 * bx, oy = 2 + 12 * by;
    const sides = [];
    if (b.y + b.h === oy + 9) sides.push(0); if (b.y === oy + 1) sides.push(Math.PI); if (b.x + b.w === ox + 9) sides.push(Math.PI / 2); if (b.x === ox + 1) sides.push(-Math.PI / 2);
    if (!sides.length) return false;
    const rot = sides[Math.floor(Math.random() * sides.length)], across = Math.abs(Math.sin(rot)) > 0.5;
    const FW = (across ? b.h : b.w) * T - 0.8, D = (across ? b.w : b.h) * T - 0.8;
    const opts = Object.keys(KIT.toy).filter(n => n.startsWith('building')).map(n => ({ n, pf: KIT.toy[n], s: FW / KIT.toy[n].size.x })).filter(o => o.s > 4.2 && o.s < 7);
    if (!opts.length) return false;
    const o = opts[Math.floor(Math.random() * opts.length)], pf = o.pf, sx = o.s, sz = Math.min(D / pf.size.z, sx * 1.9), sy = sx * 0.95;
    const ctr = pf.box.getCenter(new THREE.Vector3());
    const m = new THREE.Matrix4().makeTranslation(b.x * T + b.w * T / 2, 0.15, b.y * T + b.h * T / 2)
      .multiply(new THREE.Matrix4().makeRotationY(rot)).multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
      .multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -pf.box.min.y, -ctr.z));
    (kitInst['toy_' + o.n] = kitInst['toy_' + o.n] || { pf, list: [] }).list.push(m);
    (W.kitSpots = W.kitSpots || []).push({ x: b.x * T + b.w * T / 2, z: b.y * T + b.h * T / 2, rot, name: 'toy_' + o.n });
    b.kit = true; b.style = 'kit'; return true;
  };
  for (const b of buildings) {
    if (kitLeft > 0 && b.floors >= 5 && Math.random() < 0.6 && placeKit(b)) { kitLeft--; continue; }
    if (toyLeft > 0 && b.floors >= 2 && b.floors <= 8 && Math.random() < 0.6 && placeToy(b)) { toyLeft--; continue; }
    const w = b.w * T - 0.6, d = b.h * T - 0.6;
    b.style = b.floors >= 10 ? (Math.random() < 0.65 ? 'glass' : 'concrete') : (Math.random() < 0.5 ? 'brick' : 'concrete');
    col.set(b.style === 'brick' ? BRICKS[Math.floor(Math.random() * BRICKS.length)] : b.style === 'glass' ? GLASS[Math.floor(Math.random() * GLASS.length)] : b.col);
    const off = Math.floor(Math.random() * 4) / 4, list = bGeosBy[b.style];
    const cx = b.x * T + b.w * T / 2, cz = b.y * T + b.h * T / 2, F = b.floors;
    let top, tw, td, topPts, crown = false;
    if (b.style === 'glass') {
      // towers: podium + shaped shaft (rounded, chamfered or elliptical) + tapering crown
      const design = Math.random(), podF = 2 + Math.floor(Math.random() * 2);
      const baseR = 1.5, base = outline(w, d, baseR, 3);
      shapePrism(base, cx, 0.18, podF * 3.5, cz, col, off, list); band(trimGeos, base, 0.35, cx, 0.18 + podF * 3.5 - 0.2, cz, 0.45);
      tw = w - 3; td = d - 3;
      const shaft = design < 0.35 ? outline(tw, td, 0, 0, 'ellipse') : design < 0.7 ? outline(tw, td, Math.min(tw, td) * 0.3, 6) : outline(tw, td, Math.min(tw, td) * 0.22, 1);
      const shF = F - podF - (F >= 14 ? 3 : 0);
      shapePrism(shaft, cx, 0.18 + podF * 3.5, shF * 3.5, cz, col, off, list); top = 0.18 + (podF + shF) * 3.5; topPts = shaft;
      // mullion fins around the shaft outline
      let acc = 0; for (let i = 0; i < shaft.length; i++) { const A = shaft[i], B = shaft[(i + 1) % shaft.length], len = Math.hypot(B[0] - A[0], B[1] - A[1]); acc += len; if (acc < 4 && shaft.length > 8) continue; acc = 0; const ang = Math.atan2(B[1] - A[1], B[0] - A[0]); finGeos.push(new THREE.BoxGeometry(0.16, shF * 3.5, 0.4).rotateY(-ang).translate(cx + A[0] * 1.01, 0.18 + podF * 3.5 + shF * 1.75, cz + A[1] * 1.01)); }
      if (F >= 14) { // crown: two shrinking tiers and a spire
        let k = 0.82; for (let t = 0; t < 2; t++) { const cp = shaft.map(([x, z]) => [x * k, z * k]); shapePrism(cp, cx, top, 1.5 * 3.5, cz, col, off, list); band(trimGeos, cp, 0.3, cx, top - 0.1, cz, 0.3); top += 1.5 * 3.5; k -= 0.18; topPts = cp; }
        spireGeos.push(new THREE.ConeGeometry(0.5, 9 + Math.random() * 8, 8).translate(cx, top + 6, cz)); crown = true;
      }
      tw *= crown ? 0.5 : 1; td *= crown ? 0.5 : 1;
    } else {
      const r = b.style === 'brick' ? 0.5 + Math.random() * 0.8 : 1 + Math.random() * 2.5, seg = Math.random() < 0.35 ? 1 : 4;
      const base = outline(w, d, r, seg);
      const setback = F >= 8 && w > 12 && d > 12 && Math.random() < 0.5;
      const lowF = setback ? Math.round(F * 0.65) : F;
      shapePrism(base, cx, 0.18, lowF * 3.5, cz, col, off, list); top = 0.18 + lowF * 3.5; tw = w; td = d; topPts = base;
      band(trimGeos, base, 0.25, cx, 3.75, cz, 0.35);
      for (let f = 4; f < lowF; f += 4) band(trimGeos, base, 0.12, cx, 0.18 + f * 3.5 - 0.09, cz, 0.18);
      if (setback) { band(trimGeos, base, 0.3, cx, top - 0.2, cz, 0.45); tw = w - 4; td = d - 4; const up = outline(tw, td, r + 1, seg); shapePrism(up, cx, top, (F - lowF) * 3.5, cz, col, off, list); top += (F - lowF) * 3.5; topPts = up; }
      band(trimGeos, topPts, 0.35, cx, top - 0.3, cz, 0.55);
      // low brick houses get a proper pitched roof
      if (b.style === 'brick' && F <= 6 && Math.random() < 0.75) { const rh = pitched(tw, td, cx, top, cz, col); b.pitched = true; top += 0.1; }
      // balconies along the longer face
      if (F >= 4 && F <= 10 && Math.random() < 0.6) {
        const face = Math.random() < 0.5 ? -1 : 1, nb = Math.max(1, Math.floor((w - 2 * r) / 8));
        for (let f = 2; f < lowF; f++) for (let k = 0; k < nb; k++) {
          const bx = cx - (w - 2 * r) / 2 + (k + 0.5) * (w - 2 * r) / nb, by = 0.18 + f * 3.5, bz = cz + face * (d / 2 + 0.6);
          balcGeos.push(new THREE.BoxGeometry(2.6, 0.15, 1.2).translate(bx, by, bz));
          railGeos.push(new THREE.BoxGeometry(2.6, 0.06, 0.06).translate(bx, by + 1, bz + face * 0.57), new THREE.BoxGeometry(0.06, 1, 0.06).translate(bx - 1.27, by + 0.5, bz + face * 0.57), new THREE.BoxGeometry(0.06, 1, 0.06).translate(bx + 1.27, by + 0.5, bz + face * 0.57), new THREE.BoxGeometry(2.6, 0.5, 0.03).translate(bx, by + 0.45, bz + face * 0.58));
        }
      }
    }
    if (b.pitched) continue;
    // roof clutter (parapet follows the outline)
    band(roofGeos, topPts.map(([x, z]) => [x * 0.985, z * 0.985]), 0, cx, top, cz, 0.6);
    if (crown) continue;
    const nAC = 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < nAC; k++) { const ax = cx + (Math.random() - 0.5) * (tw * 0.6 - 3), az = cz + (Math.random() - 0.5) * (td * 0.6 - 3); roofGeos.push(new THREE.BoxGeometry(1.6, 1, 1.2).translate(ax, top + 0.5, az)); finGeos.push(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12).translate(ax, top + 1.03, az)); }
    if (b.style === 'brick' && Math.random() < 0.7) { const tx = cx + (Math.random() - 0.5) * (tw * 0.5 - 3), tz = cz + (Math.random() - 0.5) * (td * 0.5 - 3); tankGeos.push(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 14).translate(tx, top + 3.2, tz), new THREE.ConeGeometry(1.45, 0.9, 14).translate(tx, top + 4.85, tz)); for (const [lx, lz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) railGeos.push(new THREE.BoxGeometry(0.12, 2, 0.12).translate(tx + lx, top + 1, tz + lz)); }
    if (F > 12) { roofGeos.push(new THREE.CylinderGeometry(1.2, 1.2, 2.4, 10).translate(cx + tw / 5, top + 1.2, cz - td / 5)); railGeos.push(new THREE.CylinderGeometry(0.08, 0.12, 7, 5).translate(cx - tw / 5, top + 3.5, cz + td / 5)); }
  }
  // roof tiles texture
  const roofTex = canvasTex(256, (x, s) => { x.fillStyle = '#9a4a32'; x.fillRect(0, 0, s, s); for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) { const o = j % 2 ? 16 : 0, k = 0.8 + Math.random() * 0.3; x.fillStyle = `rgb(${170 * k | 0},${82 * k | 0},${56 * k | 0})`; x.beginPath(); x.ellipse(i * 32 - o + 16, j * 32 + 22, 15, 14, 0, 0, Math.PI); x.fill(); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(i * 32 - o, j * 32 + 20, 32, 2); } });
  roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
  if (roofTileGeos.length) { const rm = new THREE.Mesh(mergeGeometries(roofTileGeos), new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85, side: THREE.DoubleSide })); rm.castShadow = rm.receiveShadow = true; S.add(rm); }
  if (gableGeos.length) { const gm = new THREE.Mesh(mergeGeometries(gableGeos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); gm.castShadow = true; S.add(gm); }
  if (spireGeos.length) { const sm = new THREE.Mesh(mergeGeometries(spireGeos.map(g => g.index ? g.toNonIndexed() : g)), mat('#8d8478', { roughness: 0.7, metalness: 0.3 })); sm.castShadow = true; S.add(sm); }
  for (const k in bGeosBy) if (bGeosBy[k].length) { const bm = new THREE.Mesh(mergeGeometries(bGeosBy[k]), STY[k]); bm.castShadow = bm.receiveShadow = true; S.add(bm); }
  const strip = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const addMerged = (geos, m) => { if (!geos.length) return; const me = new THREE.Mesh(mergeGeometries(geos.map(strip)), m); me.castShadow = me.receiveShadow = true; S.add(me); };
  addMerged(trimGeos, mat('#d8d0c2', { roughness: 0.8 })); addMerged(finGeos, mat('#39424e', { metalness: 0.6, roughness: 0.35 }));
  addMerged(balcGeos, mat('#cfc8bb', { roughness: 0.85 })); addMerged(railGeos, mat('#2d2f33', { metalness: 0.5, roughness: 0.5 })); addMerged(tankGeos, mat('#6b4a2f', { roughness: 0.9 }));
  const roofMesh = new THREE.Mesh(mergeGeometries(roofGeos.map(strip)), mat('#8f8a84')); roofMesh.castShadow = true; roofMesh.receiveShadow = true; S.add(roofMesh);

  for (const name in kitInst) {
    const { list, pf } = kitInst[name], tmp = new THREE.Matrix4();
    for (const part of pf.parts) {
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, tmp.multiplyMatrices(m, part.local)));
      im.castShadow = !!quality.shadows; im.receiveShadow = true; im.computeBoundingSphere(); S.add(im);
    }
  }
  W.kitBuildings = Object.values(kitInst).reduce((a, l) => a + l.list.length, 0);
  /* ---------- landmarks ---------- */
  W.stained = []; W.lmFacades = [];
  for (const L of landmarks) buildLandmark(S, L, W);

  /* ---------- pens ---------- */
  const posts = [], railsX = [], railsZ = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (map[y * MW + x] === FN) {
    const cx = (x + 0.5) * T, cz = (y + 0.5) * T; posts.push([cx, cz]);
    if (getT(x + 1, y) === FN) railsX.push([cx + T / 2, cz]);
    if (getT(x, y + 1) === FN) railsZ.push([cx, cz + T / 2]);
  }
  const wood = mat('#7b5530');
  inst(new THREE.BoxGeometry(0.25, 1.4, 0.25), wood, posts, (o, [x, z]) => { o.position.set(x, 0.85, z); o.rotation.set(0, 0, 0); });
  for (const yy of [0.75, 1.25]) {
    inst(new THREE.BoxGeometry(T, 0.12, 0.1), wood, railsX, (o, [x, z]) => { o.position.set(x, yy, z); o.rotation.set(0, 0, 0); });
    inst(new THREE.BoxGeometry(0.1, 0.12, T), wood, railsZ, (o, [x, z]) => { o.position.set(x, yy, z); o.rotation.set(0, 0, 0); });
  }
  for (const p of pens) {
    const hx = (p.ox + 2.6) * T, hz = (p.oy + 2.6) * T;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), mat(p.animal === 'pig' ? '#8a5a3a' : '#a0784a')); hut.position.set(hx, 1.7, hz); hut.castShadow = true; S.add(hut);
    const roof = prism(5.6, 1.6, 4.8, mat('#6b3b22')); roof.position.set(hx, 3.2, hz); roof.castShadow = true; S.add(roof);
    if (p.animal === 'sheep') { for (let i = 0; i < 6; i++) { const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1, 10), mat('#d8b85a')); hay.rotation.z = Math.PI / 2; hay.position.set((p.ox + 6.5) * T + (i % 3) * 1.3, 0.7, (p.oy + 2.5) * T + Math.floor(i / 3) * 1.3); S.add(hay); } }
  }

  /* ---------- trees ---------- */
  const border = [];
  for (let i = -3; i < MW + 3; i += 1.5) for (const o of [-6, MW * T + 6, -12, MW * T + 12]) { border.push({ x: i * T, z: o }); border.push({ x: o, z: i * T }); }
  const allTrees = treeTiles.map(t => ({ ...t, s: 0.85 + Math.random() * 0.4 })).concat(border.map(t => ({ x: t.x + (Math.random() - 0.5) * 3, z: t.z + (Math.random() - 0.5) * 3, s: 1 + Math.random() * 0.6 })));
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6), mat('#6b4a2b'), allTrees.length);
  const leafGeo = new THREE.IcosahedronGeometry(1.9, 2);
  { const p = leafGeo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + (Math.sin(v.x * 3.1) * Math.cos(v.y * 2.7) * Math.sin(v.z * 3.3)) * 0.16; v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); } leafGeo.computeVertexNormals(); }
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.85 }), allTrees.length * 3);
  const o = new THREE.Object3D(), c2 = new THREE.Color();
  allTrees.forEach((t, i) => {
    o.position.set(t.x, 1.2 * t.s, t.z); o.scale.setScalar(t.s); o.rotation.set(0, 0, 0); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
    const hue = 0.24 + Math.random() * 0.08;
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + Math.random(), rr = k ? 0.75 : 0;
      o.position.set(t.x + Math.cos(a) * rr * t.s, (3.0 + (k ? 0.5 : 1.1)) * t.s, t.z + Math.sin(a) * rr * t.s); o.scale.setScalar(t.s * (k ? 0.72 : 0.95)); o.rotation.set(Math.random(), Math.random(), 0); o.updateMatrix();
      leaves.setMatrixAt(i * 3 + k, o.matrix); c2.setHSL(hue + (Math.random() - 0.5) * 0.02, 0.42 + Math.random() * 0.12, 0.24 + Math.random() * 0.1); leaves.setColorAt(i * 3 + k, c2);
    }
  });
  trunk.castShadow = leaves.castShadow = true; leaves.receiveShadow = true; S.add(trunk, leaves);
  { // barley field
    const wt = canvasTex(64, (x, s) => { x.clearRect(0, 0, s, s); for (let i = 0; i < 16; i++) { const bx = 3 + Math.random() * (s - 6), h = s * (0.7 + Math.random() * 0.3); x.strokeStyle = `hsl(${42 + Math.random() * 8},${60 + Math.random() * 15}%,${50 + Math.random() * 15}%)`; x.lineWidth = 2; x.beginPath(); x.moveTo(bx, s); x.lineTo(bx + (Math.random() - 0.5) * 6, s - h); x.stroke(); x.fillStyle = x.strokeStyle; x.beginPath(); x.ellipse(bx + (Math.random() - 0.5) * 6, s - h + 4, 2.2, 6, 0, 0, 7); x.fill(); } }, false);
    const w1 = new THREE.PlaneGeometry(1.3, 1.1).translate(0, 0.55, 0), wg = mergeGeometries([w1, w1.clone().rotateY(Math.PI / 2)]);
    const spots = []; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (map[y * MW + x] === WH) for (let k = 0; k < 9; k++) spots.push([(x + Math.random()) * T, (y + Math.random()) * T]);
    if (spots.length) { const wm = new THREE.InstancedMesh(wg, new THREE.MeshStandardMaterial({ map: wt, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), spots.length); spots.forEach(([x, z], i) => { o.position.set(x, 0.19, z); o.rotation.set(0, Math.random() * 3, 0); o.scale.setScalar(0.85 + Math.random() * 0.35); o.updateMatrix(); wm.setMatrixAt(i, o.matrix); }); S.add(wm); }
  }
  if (quality.grass) {
    const gt = canvasTex(64, (x, s) => { x.clearRect(0, 0, s, s); for (let i = 0; i < 14; i++) { const bx = 4 + Math.random() * (s - 8), h = s * (0.5 + Math.random() * 0.5); x.strokeStyle = `hsl(${95 + Math.random() * 25},${45 + Math.random() * 20}%,${28 + Math.random() * 18}%)`; x.lineWidth = 2.5; x.beginPath(); x.moveTo(bx, s); x.quadraticCurveTo(bx + (Math.random() - 0.5) * 10, s - h * 0.6, bx + (Math.random() - 0.5) * 16, s - h); x.stroke(); } }, false);
    const g1 = new THREE.PlaneGeometry(0.9, 0.55).translate(0, 0.275, 0), g2 = g1.clone().rotateY(Math.PI / 2), gg = mergeGeometries([g1, g2]);
    const spots = []; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const t = map[y * MW + x]; if (t === GR || t === FN) for (let k = 0; k < 3; k++) spots.push([(x + Math.random()) * T, (y + Math.random()) * T]); }
    spots.sort(() => Math.random() - 0.5); const n = Math.min(quality.grass, spots.length);
    const grass = new THREE.InstancedMesh(gg, new THREE.MeshStandardMaterial({ map: gt, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), n);
    for (let i = 0; i < n; i++) { const [x, z] = spots[i]; o.position.set(x, 0.19, z); o.rotation.set(0, Math.random() * 3, 0); o.scale.setScalar(0.8 + Math.random() * 0.7); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); }
    S.add(grass);
  }

  /* ---------- street lamps & light pools ---------- */
  const lamps = [];
  for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) {
    const ox = (2 + 12 * bx) * T, oy = (2 + 12 * by) * T, e = 10 * T;
    for (const [x, z, a] of [[ox + 0.6, oy + 0.6, 0], [ox + e - 0.6, oy + 0.6, 0], [ox + 0.6, oy + e - 0.6, 0], [ox + e - 0.6, oy + e - 0.6, 0], [ox + e / 2, oy + 0.6, 1], [ox + e / 2, oy + e - 0.6, 1], [ox + 0.6, oy + e / 2, 1], [ox + e - 0.6, oy + e / 2, 1]]) lamps.push([x, z]);
  }
  inst(new THREE.CylinderGeometry(0.09, 0.13, 6, 6), mat('#3b3f44', { metalness: 0.6 }), lamps, (o, [x, z]) => { o.position.set(x, 3.1, z); o.rotation.set(0, 0, 0); });
  W.lampHead = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffd68a', emissiveIntensity: 0 });
  inst(new THREE.SphereGeometry(0.32, 10, 8), W.lampHead, lamps, (o, [x, z]) => { o.position.set(x, 6.2, z); o.rotation.set(0, 0, 0); });
  W.poolMat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#ffcc77', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = inst(new THREE.PlaneGeometry(9, 9), W.poolMat, lamps, (o, [x, z]) => { o.position.set(x, 0.2, z); o.rotation.set(-Math.PI / 2, 0, 0); });
  pools.receiveShadow = false; pools.renderOrder = 2;

  /* ---------- traffic lights ---------- */
  const tl = [];
  for (const cx of CENTERS) for (const cz of CENTERS) tl.push([cx + 4.6, cz + 4.6]);
  inst(new THREE.CylinderGeometry(0.1, 0.12, 4.2, 6), mat('#2b2e33', { metalness: 0.5 }), tl, (o, [x, z]) => { o.position.set(x, 2.1, z); o.rotation.set(0, 0, 0); });
  inst(new THREE.BoxGeometry(0.55, 1.5, 0.55), mat('#1c1e21'), tl, (o, [x, z]) => { o.position.set(x, 4.6, z); o.rotation.set(0, 0, 0); });
  W.tlMats = {};
  const bulb = new THREE.SphereGeometry(0.15, 8, 6);
  const cols = { r: '#ff2a2a', y: '#ffb21f', g: '#2aff6a' };
  for (const axis of ['ew', 'ns']) for (const [k, dy] of [['r', 0.45], ['y', 0], ['g', -0.45]]) {
    const m = new THREE.MeshStandardMaterial({ color: '#222', emissive: cols[k], emissiveIntensity: 0.05 });
    W.tlMats[axis + k] = m;
    const list = []; for (const [x, z] of tl) { if (axis === 'ew') { list.push([x - 0.29, z, 1]); list.push([x + 0.29, z, 1]); } else { list.push([x, z - 0.29, 0]); list.push([x, z + 0.29, 0]); } }
    inst(bulb, m, list, (o, [x, z]) => { o.position.set(x, 4.6 + dy, z); o.rotation.set(0, 0, 0); });
  }

  /* ---------- benches ---------- */
  const benches = [];
  for (const p of [[3, 2], [1, 3], [4, 4]]) { const ox = (2 + 12 * p[0]) * T, oy = (2 + 12 * p[1]) * T; for (const [lx, lz, r] of [[3.4, 2, 0], [6.6, 7.6, 0], [2.2, 6.6, 1], [7.6, 3.2, 1]]) benches.push([ox + lx * T, oy + lz * T, r]); }
  W.benches = benches;
  inst(new THREE.BoxGeometry(2, 0.5, 0.6), mat('#8b5a2b'), benches, (o, [x, z, r]) => { o.position.set(x, 0.45, z); o.rotation.set(0, r ? Math.PI / 2 : 0, 0); });

  buildDetails(S, W, inst);

  /* ---------- signs ---------- */
  for (const s of signs) { const l = makeLabel(s.text, 0.9); l.position.set(s.x, 3.2, s.z); S.add(l); }

  /* ---------- mountains & clouds ---------- */
  const mGeo = new THREE.ConeGeometry(1, 1, 28, 8); { const p = mGeo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y < 0.49) { const k = 1 + Math.sin(Math.atan2(v.z, v.x) * 5 + v.y * 9) * 0.12 * (0.5 - v.y); p.setXYZ(i, v.x * k, v.y + Math.sin(v.x * 13) * 0.03, v.z * k); } } mGeo.computeVertexNormals(); }
  const a0 = i => (i / 40) * Math.PI * 2;
  const mountains = new THREE.InstancedMesh(mGeo, new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1 }), 40);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + Math.random() * 0.1, d = 360 + Math.random() * 120 + Math.max(0, Math.sin(a0(i))) * 260, h = 50 + Math.random() * 90, r = 60 + Math.random() * 70;
    o.position.set(SIZE / 2 + Math.cos(a) * d, h / 2 - 2, SIZE / 2 + Math.sin(a) * d); o.scale.set(r, h, r); o.rotation.set(0, Math.random() * 6, 0); o.updateMatrix(); mountains.setMatrixAt(i, o.matrix);
    c2.setHSL(0.27 + Math.random() * 0.06, 0.28, 0.2 + Math.random() * 0.06); mountains.setColorAt(i, c2);
  }
  S.add(mountains);
  W.clouds = new THREE.Group();
  const cMat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, transparent: true, opacity: 0.92, flatShading: true }); W.cloudMat = cMat;
  for (let i = 0; i < 26; i++) {
    const cl = new THREE.Group();
    for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(8 + Math.random() * 8, 1), cMat); p.position.set(k * 10 - 15, Math.random() * 4, (Math.random() - 0.5) * 10); p.scale.y = 0.45; cl.add(p); }
    { const geos = []; for (const m of cl.children) { m.updateMatrix(); const gg = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); gg.applyMatrix4(m.matrix); geos.push(gg); } const one = new THREE.Mesh(mergeGeometries(geos, false), cMat); cl.clear(); cl.add(one); }
    cl.position.set(Math.random() * 1000 - 350, 110 + Math.random() * 40, Math.random() * 1000 - 350); W.clouds.add(cl);
  }
  scene.add(W.clouds);

  /* ---------- sky ---------- */

  const sky = new Sky(); sky.scale.setScalar(2800); const su = sky.material.uniforms;
  su.turbidity.value = 4.5; su.rayleigh.value = 1.3; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.8;
  W.sky = sky; scene.add(sky);
  W.envScene = new THREE.Scene(); const sky2 = new THREE.Mesh(sky.geometry, sky.material); sky2.scale.setScalar(900); W.envScene.add(sky2);
  const starGeo = new THREE.BufferGeometry(); const sp = [];
  for (let i = 0; i < 900; i++) { const a = Math.random() * 6.28, e = Math.random() * 1.3 + 0.1, r = 1400; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  W.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#fff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(W.stars);

  /* ---------- lights ---------- */
  W.hemi = new THREE.HemisphereLight('#cfe6ff', '#4b5e3a', 1.1); scene.add(W.hemi);
  W.sun = new THREE.DirectionalLight('#fff1d6', 2.6);
  W.sun.castShadow = quality.shadows;
  W.sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  const sc = W.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
  W.sun.shadow.bias = -0.0004; W.sun.shadow.normalBias = 0.6;
  scene.add(W.sun, W.sun.target);
  scene.fog = new THREE.Fog('#cfe8ff', 230, 1150);
  return W;
}

function prism(w, h, d, m) {
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
  return new THREE.Mesh(g, m);
}

function buildLandmark(S, L, W) {
  const cx = L.x + L.w / 2, cz = L.z + L.d / 2, front = L.z + L.d;   // door faces +z
  const g = new THREE.Group(); S.add(g);
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const B = (w, h, d, c, opts) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, opts));
  const FB = (w, h, d, c) => { const m = new THREE.MeshStandardMaterial({ color: c, map: W.facadeTex.clone(), emissiveMap: W.litTex.clone(), emissive: '#ffcf7a', emissiveIntensity: 0, roughness: 0.75 }); for (const t of [m.map, m.emissiveMap]) { t.repeat.set(Math.max(1, Math.round(w / 4)) / 4, Math.round(h / 3.5) / 4); t.needsUpdate = true; } W.lmFacades.push(m); return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); };
  const sign = (text, y, w) => { const l = makeLabel(text, 1.1, { font: '900 46px Cinzel, Georgia, serif', bg: 'rgba(30,22,12,.85)', fg: '#ffd46b' }); l.position.set(cx, y, front + 0.8); g.add(l); };
  const door = (h = 3.2, w = 2.4) => add(B(w, h, 0.2, '#4a2c17'), cx, h / 2 + 0.18, front - 1.2);
  const windows = (y, n, w, c = '#8fb3cf') => { for (let i = 0; i < n; i++) { const x = cx - w / 2 + (i + 0.5) * (w / n); if (Math.abs(x - cx) < 1.8) continue; add(B(1.4, 1.6, 0.15, c, { roughness: 0.2, metalness: 0.4 }), x, y, front - 1.15); } };
  const inset = 1.2, bw = L.w - 2 * inset, bd = L.d - 2 * inset;
  switch (L.style) {
    case 'church': {
      add(B(bw - 4, 9, bd, L.col), cx, 4.68, cz);
      add(prism(bw - 2.6, 5, bd + 1, mat('#7a3b2a')), cx, 9.18, cz);
      const tw = 5; add(B(tw, 16, tw, L.col), cx, 8.18, front - inset - tw / 2 + 0.2);
      add(new THREE.Mesh(new THREE.ConeGeometry(3.6, 8, 4), mat('#6b3324')), cx, 20.2, front - inset - tw / 2 + 0.2).rotation.y = Math.PI / 4;
      const gold = mat('#e8c25a', { metalness: 0.8, roughness: 0.3, emissive: '#7a5a10', emissiveIntensity: 0.4 });
      add(new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 0.35), gold), cx, 25.6, front - inset - tw / 2 + 0.2);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 1.9), gold), cx, 26.2, front - inset - tw / 2 + 0.2).rotation.y = Math.PI / 2;
      const bell = add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 1.1, 10), gold), cx, 13.5, front - inset - tw / 2 + 0.2);
      bell.castShadow = false;
      add(B(2.6, 4, 0.3, '#4a2c17'), cx, 2.18, front - inset + 0.15);
      const sgCols = ['#c0392b', '#2e86de', '#f1c40f', '#27ae60', '#8e44ad'];
      for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
        const m = new THREE.MeshStandardMaterial({ color: sgCols[i], emissive: sgCols[i], emissiveIntensity: 0.15, roughness: 0.2 });
        W.stained.push(m);
        add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.4, 0.15), m), cx + side * ((bw - 4) / 2 + 0.05), 5, L.z + inset + 3 + i * 3.2).rotation.y = Math.PI / 2;
      }
      const rose = new THREE.MeshStandardMaterial({ color: '#d35400', emissive: '#ff8c3a', emissiveIntensity: 0.2 }); W.stained.push(rose);
      add(new THREE.Mesh(new THREE.CircleGeometry(1.1, 16), rose), cx, 11.5, front - inset + 0.36);
      sign('KINGDOM CHURCH', 6.6);
      break;
    }
    case 'house': {
      add(B(bw - 6, 5, bd - 4, L.col), cx, 2.68, cz + 1);
      const r = prism(bw - 4.4, 3.6, bd - 2.6, mat('#9c3d2a')); add(r, cx, 5.18, cz + 1);
      add(B(1.2, 3, 1.2, '#8a6a5a'), cx + 4, 6.5, cz - 1);
      add(B(bw - 8, 0.3, 3, '#7a5a3a'), cx, 3.4, front - 1.8);
      for (const x of [-1, 1]) add(B(0.3, 3.2, 0.3, '#f5f0e6'), cx + x * ((bw - 8) / 2 - 0.3), 1.78, front - 0.6);
      door(2.6, 1.5); windows(2.8, 4, bw - 8, '#a9cde8');
      sign(L.name, 4.6);
      break;
    }
    case 'shop': {
      add(B(bw - 2, 6, bd - 1, L.col), cx, 3.18, cz);
      add(B(bw - 1, 0.5, bd, '#6e4b2a'), cx, 6.4, cz);
      for (let i = 0; i < 8; i++) add(B((bw - 2) / 8, 0.18, 2.2, i % 2 ? '#c0392b' : '#fff'), cx - (bw - 2) / 2 + (i + 0.5) * (bw - 2) / 8, 3.9, front - 0.3).rotation.x = 0.35;
      add(B(bw - 6, 2.2, 0.15, '#8fb3cf', { roughness: 0.2, metalness: 0.4 }), cx, 1.8, front - 1.25);
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.8, 2.2, 6, 12), mat('#d49a4a')), cx, 7.6, cz).rotation.z = Math.PI / 2;
      sign('BAKERY', 5.2);
      break;
    }
    case 'school': {
      add(FB(bw, 7, bd, L.col), cx, 3.68, cz);
      add(B(bw + 0.4, 0.5, bd + 0.4, '#e8e0d0'), cx, 8.4, cz);
      door();
      const clock = add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 20), mat('#fff')), cx, 7.1, front - 1.1); clock.rotation.x = Math.PI / 2;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 12, 6), mat('#ddd', { metalness: 0.7 })), cx + bw / 2 + 0.6, 6.2, front + 1.5);
      add(B(0.05, 1.4, 2.2, '#2e86de'), cx + bw / 2 + 0.6, 11.4, front + 2.6);
      sign('KINGDOM ACADEMY', 9.4);
      break;
    }
    case 'hospital': {
      add(FB(bw, 14, bd, L.col), cx, 7.18, cz);
      door(3.2, 3.2);
      add(B(0.9, 3.2, 0.2, '#e74c3c', { emissive: '#e74c3c', emissiveIntensity: 0.4 }), cx, 12, front - 1.1);
      add(B(3.2, 0.9, 0.2, '#e74c3c', { emissive: '#e74c3c', emissiveIntensity: 0.4 }), cx, 12, front - 1.1);
      const pad = add(new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 0.2, 24), mat('#4a4f55')), cx, 14.3, cz);
      pad.castShadow = false;
      const H = makeLabel('H', 3, { font: '900 60px Nunito', bg: 'rgba(0,0,0,0)', fg: '#ffffff', pad: 6 }); H.position.set(cx, 14.6, cz); g.add(H);
      add(B(bw - 6, 0.4, 3, '#dfe6e9'), cx, 4, front - 0.4);
      sign('MERCY HOSPITAL', 5.2);
      break;
    }
    case 'inn': {
      add(B(bw - 2, 7, bd - 2, L.col), cx, 3.68, cz);
      add(prism(bw - 0.8, 3.5, bd - 0.8, mat('#4a2a18')), cx, 7.18, cz);
      for (let i = -3; i <= 3; i++) add(B(0.25, 7, 0.25, '#3a2010'), cx + i * 3, 3.68, front - 1.9);
      add(B(bw - 2, 0.25, 0.25, '#3a2010'), cx, 4, front - 1.9);
      windows(2.2, 6, bw - 2, '#ffd88a'); windows(5.4, 6, bw - 2, '#ffd88a'); door();
      for (let i = -2; i <= 2; i++) { const lan = add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshStandardMaterial({ color: '#ffcc66', emissive: '#ffb347', emissiveIntensity: 0.6 })), cx + i * 4, 3.4, front - 0.9); lan.castShadow = false; W.stained.push(lan.material); }
      sign('GOOD REST INN', 8.6);
      break;
    }
  }
}

/* ---------- day / night ---------- */
const C = {
  dayTop: new THREE.Color('#3f86d8'), dayBot: new THREE.Color('#cfe8ff'),
  setTop: new THREE.Color('#4a5a9a'), setBot: new THREE.Color('#ffae6b'),
  nightTop: new THREE.Color('#050a1c'), nightBot: new THREE.Color('#1b2546'),
};
const tmpA = new THREE.Color(), tmpB = new THREE.Color();
const FOG = { day: new THREE.Color('#b4c9de'), set: new THREE.Color('#e3b08e'), night: new THREE.Color('#0b1222') };
export function updateSky(W, scene, hour, center) {
  const ang = ((hour - 6) / 12) * Math.PI;            // 0 at 6:00, PI at 18:00
  const elev = Math.sin(ang);
  const night = THREE.MathUtils.clamp((0.1 - elev) / 0.28, 0, 1);
  const sunset = THREE.MathUtils.clamp(1 - Math.abs(elev) / 0.35, 0, 1) * (1 - night * 0.6);
  const dir = new THREE.Vector3(Math.cos(ang) * 0.8, elev, 0.45).normalize();
  const lightDir = elev > 0.05 ? dir : new THREE.Vector3(-Math.cos(ang) * 0.6, 0.8, 0.3).normalize(); // moonlight at night
  const su = W.sky.material.uniforms;
  su.sunPosition.value.copy(dir); su.nightMix.value = night; su.brightness.value = 0.5;
  su.turbidity.value = 4.5 + sunset * 4;
  W.sky.position.copy(center); W.stars.position.copy(center);
  W.sun.position.set(center.x + lightDir.x * 160, lightDir.y * 160, center.z + lightDir.z * 160);
  W.sun.target.position.set(center.x, 0, center.z);
  W.sun.intensity = THREE.MathUtils.lerp(2.7, 0.3, night) * (1 - sunset * 0.35);
  W.sun.color.set(night > 0.5 ? '#9fb4ff' : sunset > 0.4 ? '#ffb877' : '#fff1d6');
  W.hemi.intensity = THREE.MathUtils.lerp(0.25, 0.25, night);
  W.hemi.color.set(night > 0.5 ? '#6b7fb8' : '#cfe6ff');
  scene.fog.color.copy(FOG.day).lerp(FOG.set, sunset).lerp(FOG.night, night);
  W.stars.material.opacity = night;
  for (const m of W.bMats) m.emissiveIntensity = night * 1.1; for (const m of W.lmFacades) m.emissiveIntensity = night * 1.1;
  W.lampHead.emissiveIntensity = night * 2.5;
  W.poolMat.opacity = night * 0.55;
  for (const m of W.stained) m.emissiveIntensity = 0.15 + night * 1.2;
  if (W.signMat) { W.signMat.emissiveIntensity = night * 0.75; W.shopMat.emissiveIntensity = 0.12 + night * 0.9; }
  scene.environmentIntensity = THREE.MathUtils.lerp(0.55, 0.6, night);
  return night;
}
export function setLights(W, phase) {
  // phase: 'ewG','ewY','nsG','nsY','allR'
  const on = { ewr: !phase.startsWith('ew'), ewy: phase === 'ewY', ewg: phase === 'ewG', nsr: !phase.startsWith('ns'), nsy: phase === 'nsY', nsg: phase === 'nsG' };
  for (const k in on) W.tlMats[k].emissiveIntensity = on[k] ? 2.2 : 0.04;
}

/* ---------- street detail: shopfronts, awnings, props, road edges ---------- */
const SHOPS = ['Manna Café', 'Fishers Market', 'Jordan Books', 'Shalom Pharmacy', 'Cana Wedding Hall', 'Bethany Florist', 'Galilee Grill', 'Ark Pet Shop',
  'Psalms Music', "Joseph's Coats", "Daniel's Den Gym", 'Good Shepherd Vets', 'Eden Garden Centre', 'Zion Electronics', 'Mustard Seed Grocer', 'Living Water',
  'Bread of Life Deli', 'Nazareth Carpentry', 'Rock Solid Hardware', 'Lamp & Oil Lights', 'Gideon Barbers', "Ruth's Kitchen", "Esther's Beauty", 'Samson Fitness',
  "Noah's Umbrellas", 'Goliath Burgers', 'Little David Toys', 'Hope Laundry', 'Faith Phones', 'Talents Savings', 'Olive Tree Pizza', 'Jubilee Ice Cream',
  'Mercy Opticians', 'Tabernacle Tents', 'Seven Loaves Bakery', 'Harvest Juice Bar', 'Shepherd Shoes', 'Canaan Travel', 'Pearl Gate Jewels', 'Psalm 23 Spa'];
const SIGN_STYLES = [['#1f3b2c', '#ffd46b'], ['#7a1f1f', '#fff3d6'], ['#1d3557', '#ffffff'], ['#f4efe4', '#2b2b2b'], ['#2b2b2b', '#7fe3ff'], ['#5e3a8c', '#ffe6f5'], ['#e9c46a', '#3a2a00'], ['#2a9d8f', '#ffffff']];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d');
  const cw = 512, ch = 102.4;
  SHOPS.forEach((n, i) => {
    const col = i % 4, row = Math.floor(i / 4), X = col * cw, Y = row * ch;
    const [bg, fg] = SIGN_STYLES[i % SIGN_STYLES.length];
    x.fillStyle = bg; x.fillRect(X + 2, Y + 2, cw - 4, ch - 4);
    x.strokeStyle = fg; x.globalAlpha = 0.5; x.lineWidth = 3; x.strokeRect(X + 9, Y + 9, cw - 18, ch - 18); x.globalAlpha = 1;
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    let size = 54; x.font = `900 ${size}px Nunito, Arial, sans-serif`; while (x.measureText(n).width > cw - 50 && size > 20) { size -= 2; x.font = `900 ${size}px Nunito, Arial, sans-serif`; }
    x.fillText(n, X + cw / 2, Y + ch / 2 + 3);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function shopInterior() {
  return canvasTex(256, (x, s) => {
    const g = x.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#ffe3a8'); g.addColorStop(1, '#c98f4a'); x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.fillStyle = 'rgba(80,45,20,.55)'; for (let i = 0; i < 4; i++) x.fillRect(0, 40 + i * 52, s, 8);
    for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${Math.random() * 360},55%,${45 + Math.random() * 20}%)`; x.fillRect(Math.random() * s, 10 + Math.floor(Math.random() * 4) * 52 + 8, 8 + Math.random() * 14, 22); }
    x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(90, 0); x.lineTo(0, 140); x.fill();
    x.strokeStyle = '#2b2b2b'; x.lineWidth = 10; x.strokeRect(0, 0, s, s); x.beginPath(); x.moveTo(s * 0.62, 0); x.lineTo(s * 0.62, s); x.stroke();
  }, false);
}
function awningTex() { return canvasTex(64, (x, s) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#b8b8b8'; x.fillRect(i * 8, 0, 8, s); } }); }

function buildDetails(S, W, inst) {
  const signGeos = [], glassGeos = [], awnGeos = [];
  let shopI = 0;
  const AWN = ['#c0392b', '#1e6f5c', '#2e86de', '#e67e22', '#8e44ad', '#16a085', '#d35400', '#2c3e50'];
  const face = (cx, cz, rot, len, b) => {
    const sw = Math.min(len - 1.4, 9); if (sw < 3) return;
    const idx = shopI++ % SHOPS.length, col = idx % 4, row = Math.floor(idx / 4);
    const out = (geo, offs, y) => { geo.rotateY(rot); const nx = Math.sin(rot), nz = Math.cos(rot); geo.translate(cx + nx * offs, y, cz + nz * offs); return geo; };
    const glass = new THREE.PlaneGeometry(sw, 2.5); glassGeos.push(out(glass, 0.04, 1.45));
    const sg = new THREE.PlaneGeometry(sw * 0.86, sw * 0.86 / 5);
    const uv = sg.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, (col + u) / 4, 1 - (row + 1 - v) / 10); }
    signGeos.push(out(sg, 0.08, 4.25));
    const aw = new THREE.BoxGeometry(sw + 0.5, 0.08, 1.5); aw.rotateX(0.32);
    const c = new THREE.Color(AWN[(idx * 3) % AWN.length]); const n = aw.attributes.position.count, ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; } aw.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    awnGeos.push(out(aw, 0.72, 3.15));
  };
  for (const b of buildings) {
    if (b.kit) continue;
    const bx = Math.floor((b.x - 2) / 12), by = Math.floor((b.y - 2) / 12), ox = 2 + 12 * bx, oy = 2 + 12 * by;
    const x0 = b.x * T + 0.3, x1 = (b.x + b.w) * T - 0.3, z0 = b.y * T + 0.3, z1 = (b.y + b.h) * T - 0.3, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (b.y === oy + 1 && Math.random() < 0.75) face(cx, z0, Math.PI, x1 - x0, b);
    if (b.y + b.h === oy + 9 && Math.random() < 0.75) face(cx, z1, 0, x1 - x0, b);
    if (b.x === ox + 1 && Math.random() < 0.75) face(x0, cz, -Math.PI / 2, z1 - z0, b);
    if (b.x + b.w === ox + 9 && Math.random() < 0.75) face(x1, cz, Math.PI / 2, z1 - z0, b);
  }
  if (signGeos.length) {
    const atlas = signAtlas(); const signs = new THREE.Mesh(mergeGeometries(signGeos), new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0 }));
    W.signMat = signs.material; S.add(signs);
    const inT = shopInterior(); const glass = new THREE.Mesh(mergeGeometries(glassGeos), new THREE.MeshStandardMaterial({ map: inT, roughness: 0.12, metalness: 0.25, emissive: '#ffffff', emissiveMap: inT, emissiveIntensity: 0.12 }));
    W.shopMat = glass.material; S.add(glass);
    const aw = new THREE.Mesh(mergeGeometries(awnGeos), new THREE.MeshStandardMaterial({ map: awningTex(), vertexColors: true, roughness: 0.8 }));
    aw.castShadow = true; aw.receiveShadow = true; S.add(aw);
  }
  /* road edge lines */
  const edges = [];
  for (const C of CENTERS) for (let i = 0; i < CENTERS.length - 1; i++) {
    const a = CENTERS[i] + 4, b = CENTERS[i + 1] - 4, mid = (a + b) / 2, len = b - a;
    for (const o of [-3.7, 3.7]) { edges.push([mid, C + o, len, 0]); edges.push([C + o, mid, len, 1]); }
  }
  inst(new THREE.BoxGeometry(1, 0.02, 0.14), mat('#e9e9e9'), edges, (o, [x, z, len, v]) => { o.position.set(x, 0.028, z); o.rotation.set(0, v ? Math.PI / 2 : 0, 0); o.scale.set(len, 1, 1); });
  /* props */
  const hyd = [], bins = [], planters = [], stops = [];
  for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) {
    const ox = (2 + 12 * bx) * T, oy = (2 + 12 * by) * T, e = 10 * T;
    hyd.push([ox + 0.7, oy + 3.2], [ox + e - 0.7, oy + e - 3.2]);
    bins.push([ox + e / 2 + 1.4, oy + 0.7], [ox + e / 2 - 1.4, oy + e - 0.7], [ox + 0.7, oy + e / 2 + 1.4]);
    const lx = 2 + 12 * bx, ly = 2 + 12 * by;
    if (getT(lx + 4, ly + 4) === PZ && getT(lx + 2, ly + 2) === BL) planters.push([ox + 5 * T, oy + 5 * T]);
    if ((bx + by) % 3 === 0) stops.push([ox + e / 2 - 6, oy + e - 0.9]);
  }
  inst(new THREE.CylinderGeometry(0.17, 0.2, 0.7, 10), mat('#c0392b', { roughness: 0.5 }), hyd, (o, [x, z]) => { o.position.set(x, 0.53, z); o.rotation.set(0, 0, 0); }).castShadow = true;
  inst(new THREE.SphereGeometry(0.17, 10, 6), mat('#c0392b', { roughness: 0.5 }), hyd, (o, [x, z]) => { o.position.set(x, 0.9, z); o.rotation.set(0, 0, 0); });
  inst(new THREE.CylinderGeometry(0.3, 0.26, 0.95, 12), mat('#2f5d3a', { roughness: 0.6 }), bins, (o, [x, z]) => { o.position.set(x, 0.66, z); o.rotation.set(0, 0, 0); }).castShadow = true;
  W.planters = planters;
  inst(new THREE.CylinderGeometry(2.6, 2.8, 0.7, 16), mat('#b9ac95'), planters, (o, [x, z]) => { o.position.set(x, 0.53, z); o.rotation.set(0, 0, 0); });
  inst(new THREE.CylinderGeometry(2.4, 2.4, 0.1, 16), mat('#4f7a32'), planters, (o, [x, z]) => { o.position.set(x, 0.9, z); o.rotation.set(0, 0, 0); });
  const fl = []; for (const [x, z] of planters) for (let k = 0; k < 14; k++) { const a = Math.random() * 6.28, r = Math.random() * 2.1; fl.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
  const flowers = inst(new THREE.IcosahedronGeometry(0.28, 0), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.8, flatShading: true }), fl, (o, [x, z]) => { o.position.set(x, 1.12, z); o.rotation.set(Math.random(), Math.random(), 0); });
  const fc = new THREE.Color(); fl.forEach((_, i) => { fc.set(['#ff5d8f', '#ffd166', '#ffffff', '#c77dff', '#ff7b00'][i % 5]); flowers.setColorAt(i, fc); });
  W.busStops = stops.map(([x, z]) => ({ x, z: z + 1.5 }));
  for (const [x, z] of stops) {
    const g = new THREE.Group(); g.position.set(x, 0.18, z); S.add(g);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.4), mat('#2c3e50', { metalness: 0.5 })); roof.position.set(0, 2.5, 0); roof.castShadow = true; g.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 0.06), new THREE.MeshStandardMaterial({ color: '#9fd3ff', transparent: true, opacity: 0.35, roughness: 0.1 })); back.position.set(0, 1.3, -0.62); g.add(back);
    for (const px of [-1.7, 1.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.08), mat('#2c3e50')); p.position.set(px, 1.25, -0.6); g.add(p); }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.45), mat('#8b5a2b')); bench.position.set(0, 0.5, -0.35); g.add(bench);
    const sign = makeLabel('🚌 Bus stop', 0.5, { bg: '#1d6fb8', fg: '#fff' }); sign.position.set(2.2, 2.6, 0.3); g.add(sign);
  }
  // spots for parked cars in plazas
  W.parkSpots = [];
  for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) {
    const lx = 2 + 12 * bx, ly = 2 + 12 * by;
    if (getT(lx + 4, ly + 2) === PZ && getT(lx + 2, ly + 2) === BL && getT(lx + 7, ly + 2) === BL) W.parkSpots.push({ x: (lx + 5) * T, z: (ly + 2.6) * T, a: Math.PI / 2 });
  }
}
