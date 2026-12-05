// Kingdom Streetz — rigged, animated humans
// Skinned mesh on an 18-bone skeleton, smooth-weighted joints, painted faces that blink, layered hair and clothing details.
import * as THREE from 'three';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';
import { roundedBox } from './models.js';

export const SKIN_TONES = ['#ffe0c7', '#f6cfa6', '#eab68a', '#d9a066', '#c68642', '#a86b3c', '#8d5524', '#6f4320', '#5a3518', '#3e2410'];
export const HAIR_COLS = ['#141010', '#2b1a10', '#4a2c18', '#7a4a24', '#b08850', '#e2c48a', '#9a9a9a', '#e8e8e8', '#8a1f1f'];
export const CLOTH_COLS = ['#f5f5f5', '#1d1d1f', '#c1121f', '#e4572e', '#f3a712', '#ffd60a', '#2a9d8f', '#3a86ff', '#1d3557', '#6a4c93', '#ff8fab', '#7f5539', '#606c38', '#adb5bd'];
export const HAIR_STYLES = ['short', 'fade', 'afro', 'curly', 'long', 'ponytail', 'bun', 'braids', 'locs', 'cornrows', 'wrap', 'cap', 'bald'];
export const OUTFITS = ['tshirt', 'longsleeve', 'shirt', 'hoodie', 'suit', 'jersey', 'dress', 'robe'];
export const PATTERNS = ['plain', 'stripes', 'plaid', 'ankara', 'kente', 'floral', 'dots'];

const BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
const rp = a => a[Math.floor(Math.random() * a.length)];
const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
const WHITE_UV = [0.012, 0.985];

/* ---------- shared fabric atlas: 4x4 tiles of cloth patterns, tinted per person by vertex colour ---------- */
const TILE = { plain: 0, denim: 1, stripes: 2, plaid: 3, ankara: 4, kente: 5, floral: 6, dots: 7, knit: 8, mesh: 9, leather: 10, suit: 11 };
const COLORED = new Set([4, 5, 6]);
let CLOTH_MAT = null;
function clothAtlas() {
  const N = 1024, TS = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const R = Math.random;
  const tile = (i, fn) => { const x0 = (i % 4) * TS, y0 = Math.floor(i / 4) * TS; g.save(); g.beginPath(); g.rect(x0, y0, TS, TS); g.clip(); g.translate(x0, y0); fn(g, TS); g.restore(); };
  const weave = (g, S, a = 0.07) => { for (let y = 0; y < S; y += 2) { g.fillStyle = `rgba(0,0,0,${a * (0.5 + R() * 0.6)})`; g.fillRect(0, y, S, 1); } for (let x = 0; x < S; x += 2) { g.fillStyle = `rgba(255,255,255,${a * 0.6 * R()})`; g.fillRect(x, 0, 1, S); } for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${R() * 0.05})`; g.fillRect(R() * S, R() * S, 2, 1); } };
  tile(0, (g, S) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S); weave(g, S); });
  tile(1, (g, S) => { g.fillStyle = '#e8eef5'; g.fillRect(0, 0, S, S); for (let k = -S; k < S * 2; k += 3) { g.strokeStyle = `rgba(20,30,60,${0.12 + R() * 0.1})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(k, 0); g.lineTo(k - S, S); g.stroke(); } for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(255,255,255,${R() * 0.25})`; g.fillRect(R() * S, R() * S, 3, 1); } g.strokeStyle = 'rgba(190,140,60,.6)'; g.setLineDash([4, 3]); g.lineWidth = 1.5; for (const x of [S * 0.25, S * 0.75]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); } g.setLineDash([]); });
  tile(2, (g, S) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(0,0,0,.42)'; for (let y = 0; y < S; y += 32) g.fillRect(0, y, S, 12); weave(g, S); });
  tile(3, (g, S) => { g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, S, S); for (let k = 0; k < S; k += 64) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(k, 0, 22, S); g.fillRect(0, k, S, 22); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(k + 40, 0, 5, S); g.fillRect(0, k + 40, S, 5); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(k + 30, 0, 2, S); g.fillRect(0, k + 30, S, 2); } weave(g, S, 0.05); });
  tile(4, (g, S) => { g.fillStyle = '#e76f51'; g.fillRect(0, 0, S, S); for (let y = 0; y < S + 20; y += 32) for (let x = 0; x < S + 20; x += 32) { const ox = (y / 32) % 2 ? 16 : 0; g.fillStyle = '#264653'; g.beginPath(); g.arc(x + ox, y, 12, 0, 7); g.fill(); g.fillStyle = '#e9c46a'; g.beginPath(); g.arc(x + ox, y, 8, 0, 7); g.fill(); g.fillStyle = '#2a9d8f'; g.beginPath(); g.arc(x + ox, y, 3.5, 0, 7); g.fill(); g.strokeStyle = '#f4f1de'; g.lineWidth = 2; g.beginPath(); g.arc(x + ox + 16, y + 16, 4.5, 0, 7); g.stroke(); } weave(g, S, 0.04); });
  tile(5, (g, S) => { const cols = ['#f2b705', '#1b5e20', '#b71c1c', '#111', '#f2b705', '#0d47a1']; for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) { const k = ((x + y) / 32) % cols.length; g.fillStyle = cols[k]; g.fillRect(x, y, 32, 32); g.fillStyle = cols[(k + 2) % cols.length]; if ((x / 32 + y / 32) % 2) for (let i = 0; i < 32; i += 8) g.fillRect(x, y + i, 32, 3); else for (let i = 0; i < 32; i += 8) g.fillRect(x + i, y, 3, 32); } weave(g, S, 0.06); });
  tile(6, (g, S) => { g.fillStyle = '#fdf0d5'; g.fillRect(0, 0, S, S); for (let k = 0; k < 60; k++) { const x = R() * S, y = R() * S, col = rp(['#c1121f', '#ff8fab', '#f3a712', '#6a4c93']); g.fillStyle = '#4f772d'; g.beginPath(); g.ellipse(x + 7, y + 4, 5, 2, 0.6, 0, 7); g.fill(); for (let p = 0; p < 5; p++) { const a = p / 5 * 6.28; g.fillStyle = col; g.beginPath(); g.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3.6, 0, 7); g.fill(); } g.fillStyle = '#ffd60a'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); } weave(g, S, 0.04); });
  tile(7, (g, S) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(0,0,0,.45)'; for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) { g.beginPath(); g.arc(x + ((y / 32) % 2 ? 16 : 0) + 8, y + 8, 6, 0, 7); g.fill(); } weave(g, S, 0.05); });
  tile(8, (g, S) => { g.fillStyle = '#efefef'; g.fillRect(0, 0, S, S); for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 8) { g.fillStyle = `rgba(0,0,0,${0.08 + R() * 0.06})`; g.beginPath(); g.ellipse(x + 2, y + 4, 2, 3.6, 0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + 6, y + 4, 2, 3.6, -0.5, 0, 7); g.fill(); } });
  tile(9, (g, S) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < S; y += 6) for (let x = 0; x < S; x += 6) { g.beginPath(); g.arc(x + (y % 12 ? 3 : 0), y, 1.4, 0, 7); g.fill(); } g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(S * 0.46, 0, S * 0.08, S); });
  tile(10, (g, S) => { g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, S, S); for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(0,0,0,${R() * 0.12})`; g.fillRect(R() * S, R() * S, 2, 2); } });
  tile(11, (g, S) => { g.fillStyle = '#eeeeee'; g.fillRect(0, 0, S, S); for (let x = 0; x < S; x += 12) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, 0, 1, S); } weave(g, S, 0.05); });
  for (let i = 12; i < 16; i++) tile(i, (g, S) => { g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function clothMat() { if (!CLOTH_MAT) CLOTH_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, map: clothAtlas(), roughness: 0.86, metalness: 0 }); return CLOTH_MAT; }

/* ---------- painted face texture, with a blink variant ---------- */
function faceCanvas(L, blink, k = 1) {
  const W = 256 * k, H = 128 * k, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.scale(k, k);
  const sk = new THREE.Color(L.skin), lum = 0.2126 * sk.r + 0.7152 * sk.g + 0.0722 * sk.b, f = L.body === 'f';
  x.fillStyle = L.skin; x.fillRect(0, 0, 256, 128);
  const cx = 128, ey = 55;
  // soft shading: darker sides and under the jaw, warm cheeks
  let gr = x.createRadialGradient(cx, 64, 10, cx, 64, 70); gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.13)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
  gr = x.createLinearGradient(0, 88, 0, 112); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)'); x.fillStyle = gr; x.fillRect(0, 88, 256, 40);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 6, 6);
  x.translate(0, 5);
  x.fillStyle = f ? 'rgba(255,100,110,0.09)' : 'rgba(255,120,100,0.05)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 21, 70, 7, 4.5, 0, 0, 7); x.fill(); }
  // eye sockets
  x.fillStyle = `rgba(40,20,10,${0.08 + (1 - lum) * 0.04})`; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 15.5, ey - 1, 10.5, 6.5, 0, 0, 7); x.fill(); }
  for (const s of [-1, 1]) {
    const ex = cx + s * 15.5;
    x.save(); x.translate(ex, ey); x.scale(EYE, EYE); x.translate(-ex, -ey); // cartoon-sized eyes
    if (blink) { x.strokeStyle = '#2a1a12'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(ex - 7, ey + 0.5); x.quadraticCurveTo(ex, ey + 3.2, ex + 7, ey + 0.5); x.stroke(); if (f) { x.lineWidth = 1; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(ex + i * 2.6, ey + 2.2); x.lineTo(ex + i * 2.9, ey + 4.2); x.stroke(); } } x.restore(); continue; }
    x.save(); x.beginPath(); x.ellipse(ex, ey, 7, 4.3, 0, 0, 7); x.clip();
    x.fillStyle = '#f7f4ee'; x.fillRect(ex - 8, ey - 5, 16, 10);
    const ir = x.createRadialGradient(ex + s * 0.3, ey + 0.2, 0.4, ex + s * 0.3, ey + 0.2, 3.9); const ic = new THREE.Color(L.eyes || '#4a2e1a');
    ir.addColorStop(0, '#' + ic.clone().multiplyScalar(0.6).getHexString()); ir.addColorStop(0.55, '#' + ic.getHexString()); ir.addColorStop(1, '#' + ic.clone().multiplyScalar(0.45).getHexString());
    x.fillStyle = ir; x.beginPath(); x.arc(ex + s * 0.3, ey + 0.2, 3.9, 0, 7); x.fill();
    x.fillStyle = '#080808'; x.beginPath(); x.arc(ex + s * 0.3, ey + 0.2, 1.7, 0, 7); x.fill();
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(ex - 8, ey - 5, 16, 2.2);
    x.restore();
    x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(ex + 1.4, ey - 1.1, 1.05, 0, 7); x.fill();
    x.strokeStyle = '#1a100a'; x.lineWidth = f ? 2.2 : 1.5; x.beginPath(); x.ellipse(ex, ey, 7.3, 4.6, 0, Math.PI * 1.04, Math.PI * 1.96); x.stroke();
    x.strokeStyle = 'rgba(60,30,20,.35)'; x.lineWidth = 0.8; x.beginPath(); x.ellipse(ex, ey + 0.4, 6.8, 4.3, 0, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
    x.strokeStyle = 'rgba(60,30,20,.3)'; x.beginPath(); x.ellipse(ex, ey - 1.6, 7.6, 5, 0, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    if (f) { x.strokeStyle = '#120a06'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(ex + s * 7, ey - 1.5); x.lineTo(ex + s * 10, ey - 3.8); x.stroke(); for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(ex + i * 2.6, ey - 4.2); x.lineTo(ex + i * 3.1, ey - 6.4); x.stroke(); } }
  x.restore();
  }
  // brows
  x.fillStyle = shade(L.hair === '#e8e8e8' ? '#9a9a9a' : L.hair, 0.8);
  for (const s of [-1, 1]) { x.beginPath(); const bx = cx + s * 8.5; x.moveTo(bx, ey - 8.5); x.quadraticCurveTo(cx + s * 16, ey - (f ? 13.5 : 12.5), cx + s * 24, ey - 9); x.quadraticCurveTo(cx + s * 16, ey - (f ? 11.6 : 10), bx, ey - (f ? 7.4 : 6.2)); x.fill(); }
  // nose shading
  x.fillStyle = 'rgba(40,15,5,0.16)'; x.beginPath(); x.ellipse(cx, 71, 7, 2.6, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(30,10,5,0.35)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 3, 71.5, 1.5, 1, 0, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(40,15,5,0.12)'; x.lineWidth = 1.2; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx + s * 3, ey + 2); x.quadraticCurveTo(cx + s * 4.5, 63, cx + s * 6, 69); x.stroke(); }
  // lips
  const lipC = new THREE.Color(L.skin).lerp(new THREE.Color('#a8323e'), f ? 0.55 : 0.3).multiplyScalar(f ? 0.9 : 0.82);
  x.fillStyle = '#' + lipC.clone().multiplyScalar(0.85).getHexString(); x.beginPath(); x.moveTo(cx - 9.5, 82); x.quadraticCurveTo(cx - 4, 77.8, cx, 79.6); x.quadraticCurveTo(cx + 4, 77.8, cx + 9.5, 82); x.quadraticCurveTo(cx, 83.4, cx - 9.5, 82); x.fill();
  x.fillStyle = '#' + lipC.getHexString(); x.beginPath(); x.moveTo(cx - 9, 82); x.quadraticCurveTo(cx, 89, cx + 9, 82); x.quadraticCurveTo(cx, 83.4, cx - 9, 82); x.fill();
  x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.ellipse(cx, 85, 3.5, 1, 0, 0, 7); x.fill();
  x.strokeStyle = 'rgba(30,5,5,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx - 9.5, 82); x.quadraticCurveTo(cx, 83.6, cx + 9.5, 82); x.stroke();
  x.fillStyle = 'rgba(40,15,5,0.12)'; x.beginPath(); x.ellipse(cx, 93, 6, 2, 0, 0, 7); x.fill();
  if (L.beard) { const bc = new THREE.Color(L.beardCol || L.hair); for (let i = 0; i < 1400; i++) { const a = Math.random() * Math.PI, r = Math.random(); const px = cx + Math.cos(a) * 27 * r * (Math.random() < 0.5 ? 1 : -1), py = 86 + Math.sin(a) * 18 * r - 4; if (Math.abs(px - cx) < 10 && py < 88 && py > 76) continue; x.fillStyle = `rgba(${bc.r * 255 | 0},${bc.g * 255 | 0},${bc.b * 255 | 0},${0.35 + Math.random() * 0.4})`; x.fillRect(px, py, 1, 1.5); } x.fillStyle = '#' + bc.getHexString(); x.globalAlpha = 0.55; x.beginPath(); x.moveTo(cx - 11, 77.5); x.quadraticCurveTo(cx, 73.5, cx + 11, 77.5); x.quadraticCurveTo(cx, 76.8, cx - 11, 77.5); x.fill(); x.globalAlpha = 1; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ---------- geometry pieces with smooth joint weights ---------- */
// joints: [otherBone, jointY, range, dir]  dir=+1: joint above this piece; dir=-1: joint below
// tile: undefined → plain vertex colour (main material); 'face' → keep UVs on the face texture; number → cloth atlas tile
function piece(list, geo, color, bone, x, y, z, sx = 1, sy = 1, sz = 1, joints = [], tile) {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count, cloth = typeof tile === 'number';
  const col = new THREE.Color(tile === 'face' ? '#ffffff' : color); if (cloth && COLORED.has(tile)) col.lerp(new THREE.Color('#ffffff'), 0.65);
  const pos = g.attributes.position;
  const ca = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b;
    let w2 = 0, b2 = 0; const vy = pos.getY(i);
    for (const [ob, jy, range, dir] of joints) {
      const s = dir > 0 ? (vy - (jy - range)) / range : ((jy + range) - vy) / range;
      const w = Math.max(0, Math.min(1, s)) * 0.5; if (w > w2) { w2 = w; b2 = BI[ob]; }
    }
    si[i * 4] = BI[bone]; si[i * 4 + 1] = b2; sw[i * 4] = 1 - w2; sw[i * 4 + 1] = w2;
  }
  g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  if (cloth) {
    const uv = g.attributes.uv, tx = tile % 4, ty = Math.floor(tile / 4), pad = 12 / 1024, sz2 = 0.25 - pad * 2;
    const out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const u = uv ? uv.getX(i) : 0.5, v = uv ? uv.getY(i) : 0.5; out[i * 2] = tx * 0.25 + pad + Math.min(1, Math.max(0, u)) * sz2; out[i * 2 + 1] = 1 - (ty + 1) * 0.25 + pad + Math.min(1, Math.max(0, v)) * sz2; }
    g.setAttribute('uv', new THREE.BufferAttribute(out, 2)); list.cloth.push(g); return;
  }
  if (tile !== 'face' || !g.attributes.uv) { const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = WHITE_UV[0]; uv[i * 2 + 1] = WHITE_UV[1]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  list.push(g);
}
const S = (r, ws = 14, hs = 10, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, ts, tl);
const C = (r, l, cs = 4, rs = 10) => new THREE.CapsuleGeometry(r, l, cs, rs);
const Cy = (rt, rb, h, rs = 12) => new THREE.CylinderGeometry(rt, rb, h, rs);
function lumpy(r, detail, amt, seed) { const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + Math.sin(v.x * 40 + seed) * Math.sin(v.y * 37) * Math.sin(v.z * 43 + seed) * amt; v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }
// a lathe (body of revolution) for part of a profile, squashed front-to-back
function latheRange(prof, y0, y1, depth, seg = 20) {
  const pts = []; const at = y => { for (let i = 1; i < prof.length; i++) if (prof[i][1] >= y) { const [r0, a] = prof[i - 1], [r1, b] = prof[i]; return r0 + (r1 - r0) * (y - a) / (b - a || 1); } return prof[prof.length - 1][0]; };
  pts.push(new THREE.Vector2(at(y0), y0)); for (const [r, y] of prof) if (y > y0 && y < y1) pts.push(new THREE.Vector2(r, y)); pts.push(new THREE.Vector2(at(y1), y1));
  const g = new THREE.LatheGeometry(pts, seg); g.scale(depth, 1, 1); return g;
}
// head: sphere with a narrower jaw and a fuller back
function headGeo(r) {
  const g = S(r, 30, 22), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const t = Math.max(0, -v.y / r); v.z *= 1 - 0.2 * t * t; if (v.x > 0) v.x *= 1 - 0.1 * t; else v.x *= 1.04; if (v.y < 0 && v.x > 0) v.x += 0.012 * t * Math.max(0, 1 - Math.abs(v.z) / r * 2); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}

/** Random look for a pedestrian */
export function randomLook(o = {}) {
  const body = o.body || (Math.random() < 0.5 ? 'f' : 'm');
  const skin = rp(SKIN_TONES), light = SKIN_TONES.indexOf(skin) < 3;
  const outfit = body === 'f' ? rp(['tshirt', 'longsleeve', 'dress', 'dress', 'shirt', 'hoodie', 'suit']) : rp(['tshirt', 'longsleeve', 'tshirt', 'shirt', 'hoodie', 'suit', 'jersey']);
  return Object.assign({
    body, skin, hair: rp(HAIR_COLS.slice(0, light ? 7 : 3)), eyes: light && Math.random() < 0.4 ? rp(['#3e6c8f', '#4f7a3a', '#7a5a2a']) : '#3b2416',
    hairStyle: body === 'f' ? rp(['long', 'bun', 'braids', 'wrap', 'afro', 'ponytail', 'locs', 'curly', 'long']) : rp(['short', 'fade', 'afro', 'bald', 'cap', 'short', 'cornrows', 'locs', 'curly']),
    outfit, pattern: outfit === 'dress' ? rp(['ankara', 'floral', 'plain', 'kente', 'dots']) : outfit === 'shirt' ? rp(['plaid', 'stripes', 'plain', 'ankara']) : Math.random() < 0.2 ? rp(['stripes', 'ankara', 'dots']) : 'plain',
    top: rp(CLOTH_COLS), bottom: rp(['#1d3557', '#2b2d42', '#3d405b', '#5c4b3a', '#6b705c', '#222', '#7f5539', '#adb5bd', '#3a5a8c', '#3a5a8c']),
    shoes: rp(['#1a1a1a', '#f2f2f2', '#6b3a1e', '#2b2d42', '#c1121f']), beard: body === 'm' && Math.random() < 0.3,
    glasses: Math.random() < 0.15, earrings: body === 'f' && Math.random() < 0.5, bag: Math.random() < 0.15, watch: Math.random() < 0.3,
  }, o);
}

/** Build a skinned, rigged human facing +x. */
export const TOON_HEAD = 1.75, TOON_BODY = 0.8, TOON_WIDE = 1.25, TOON_ARM = 1.45, TOON_LEG = 1.35; const EYE = 1.4;
export function makeHuman(look = {}) {
  const L = Object.assign(randomLook(look.body ? { body: look.body } : {}), look);
  if (look.outfit) for (const [k, v] of [['pattern', 'plain'], ['glasses', false], ['earrings', false], ['bag', false], ['watch', false]]) if (look[k] === undefined) L[k] = v;
  if (!look.eyes) L.eyes = SKIN_TONES.indexOf(L.skin) >= 0 && SKIN_TONES.indexOf(L.skin) < 3 && L.eyes ? L.eyes : '#3b2416';
  const f = L.body === 'f', sh = f ? 0.178 : 0.205, hipW = f ? 0.098 : 0.092;
  const skin = L.skin, top = L.top, bot = L.bottom, hair = L.hair, of = L.outfit;
  const long = ['longsleeve', 'robe', 'hoodie', 'suit', 'shirt'].includes(of);
  const dress = of === 'dress', robe = of === 'robe', suit = of === 'suit', hoodie = of === 'hoodie', shirt = of === 'shirt', jersey = of === 'jersey';
  const topC = robe ? L.robeCol || top : dress ? L.dressCol || top : top;
  const pat = TILE[L.pattern] !== undefined && L.pattern !== 'plain' ? TILE[L.pattern] : suit ? TILE.suit : hoodie ? TILE.knit : jersey ? TILE.mesh : TILE.plain;
  const denim = !dress && !robe && !suit && new THREE.Color(bot).b > new THREE.Color(bot).r * 1.2;
  const botT = suit ? TILE.suit : denim ? TILE.denim : TILE.plain, botC = suit && !L.bottomSet ? shade(topC, 0.9) : bot;
  const P = []; P.cloth = [];
  // ---- torso: one smooth body of revolution split over hips / spine / chest bones
  const prof = f
    ? [[0.03, 0.86], [0.16, 0.9], [0.182, 0.96], [0.172, 1.03], [0.142, 1.11], [0.136, 1.17], [0.152, 1.26], [0.16, 1.34], [0.168, 1.41], [0.152, 1.455], [0.1, 1.485], [0.05, 1.5]]
    : [[0.03, 0.86], [0.152, 0.9], [0.168, 0.96], [0.163, 1.03], [0.153, 1.11], [0.16, 1.19], [0.18, 1.28], [0.192, 1.36], [0.196, 1.42], [0.172, 1.462], [0.11, 1.49], [0.05, 1.505]];
  const dz = f ? 0.66 : 0.64;
  const lowC = dress || robe ? topC : botC, lowT = dress || robe ? pat : botT;
  piece(P, latheRange(prof, 0.86, 1.02, dz), lowC, 'hips', 0, 0, 0, 1, 1, 1, [['spine', 1.02, 0.04, 1]], lowT);
  piece(P, latheRange(prof, 1.02, 1.2, dz), topC, 'spine', 0, 0, 0, 1, 1, 1, [['hips', 1.02, 0.05, -1], ['chest', 1.2, 0.05, 1]], pat);
  const chestG = latheRange(prof, 1.2, 1.505, dz, 28);
  if (f && !robe) { const p = chestG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x <= 0) continue; const b = Math.exp(-Math.pow((y - 1.315) / 0.055, 2)) * Math.exp(-Math.pow((Math.abs(z) - 0.062) / 0.045, 2)); p.setX(i, x + 0.04 * b); } chestG.computeVertexNormals(); }
  piece(P, chestG, topC, 'chest', 0, 0, 0, 1, 1, 1, [['spine', 1.2, 0.05, -1]], pat);
    for (const [z, b] of [[-1, 'upperArmL'], [1, 'upperArmR']]) piece(P, S(0.064, 12, 10), topC, 'chest', 0, 1.415, z * (sh - 0.006), 1, 0.95, 1, [[b, 1.42, 0.05, -1]], pat);
  // collars and outfit details
  if (shirt || suit) { for (const z of [-1, 1]) piece(P, roundedBox(0.012, 0.05, 0.07, 0.004, 1), suit ? '#f5f5f5' : shade(topC, 0.95), 'chest', 0.065, 1.47, z * 0.04, 1, 1, 1, [], undefined); }
  else if (!robe && !hoodie) piece(P, new THREE.TorusGeometry(0.066, 0.016, 6, 18).rotateX(Math.PI / 2), shade(topC, 0.82), 'chest', 0.006, 1.48, 0);
  if (shirt) for (let i = 0; i < 4; i++) piece(P, S(0.008, 6, 4), '#f0f0f0', 'chest', 0.128 - i * 0.004, 1.42 - i * 0.075, 0);
  if (L.outfit === 'longsleeve') for (let i = 0; i < 3; i++) piece(P, S(0.011, 6, 4), '#e8e8e8', 'chest', 0.125, 1.4 - i * 0.07, 0);
  if (suit) {
    piece(P, roundedBox(0.01, 0.2, 0.07, 0.004, 1), '#f5f5f5', 'chest', 0.122, 1.38, 0, 1, 1, 1);
    piece(P, roundedBox(0.012, 0.18, 0.024, 0.006, 1), L.tie || rp(['#c1121f', '#1d3557', '#6a4c93', '#2a9d8f']), 'chest', 0.13, 1.36, 0);
    for (const z of [-1, 1]) { const lp = roundedBox(0.012, 0.2, 0.04, 0.005, 1); lp.rotateX(z * 0.32); piece(P, lp, shade(topC, 0.8), 'chest', 0.126, 1.37, z * 0.045); }
    for (let i = 0; i < 2; i++) piece(P, S(0.009, 6, 4), '#222', 'spine', 0.13, 1.16 - i * 0.06, 0.012);
  }
  if (hoodie) {
    piece(P, S(0.12, 16, 10, 0, Math.PI * 0.6), shade(topC, 0.92), 'chest', -0.07, 1.47, 0, 0.8, 0.75, 1.15, [], TILE.knit);
    piece(P, roundedBox(0.014, 0.08, 0.17, 0.006, 1), shade(topC, 0.88), 'spine', 0.104, 1.09, 0, 1, 1, 1, [], TILE.knit);
    for (const z of [-1, 1]) piece(P, Cy(0.004, 0.004, 0.12, 4), '#f0f0f0', 'chest', 0.12, 1.4, z * 0.03);
  }
  if (jersey) for (const z of [-1, 1]) piece(P, roundedBox(0.2, 0.02, 0.008, 0.004, 1), '#ffffff', 'chest', 0, 1.42, z * (sh - 0.03));
  if (!dress && !robe && !suit && !hoodie) { piece(P, Cy(0.158, 0.165, 0.04, 20), '#3a2616', 'hips', 0, 1.02, 0, dz * 1.02, 1, 1.0); piece(P, roundedBox(0.02, 0.036, 0.05, 0.008, 1), '#d4af37', 'hips', 0.108, 1.02, 0); }
  if (robe) { piece(P, Cy(0.2, 0.37, 1.0, 20), topC, 'hips', 0, 0.5, 0, 1, 1, 1, [], pat); piece(P, Cy(0.165, 0.168, 0.06, 18), '#c9a227', 'spine', 0, 1.06, 0, 0.72, 1, 1.0); piece(P, Cy(0.37, 0.375, 0.05, 20), shade(topC, 0.75), 'hips', 0, 0.02, 0); }
  if (dress) { piece(P, Cy(0.168, 0.36, 0.56, 24, 1), topC, 'hips', 0, 0.68, 0, 1, 1, 1, [], pat); piece(P, Cy(0.15, 0.155, 0.04, 18), shade(topC, 0.75), 'spine', 0, 1.06, 0, 0.72, 1, 1.0); }
  if (L.cross) piece(P, roundedBox(0.008, 0.04, 0.026, 0.003, 1), '#d4af37', 'chest', 0.135, 1.37, 0);
  // ---- neck & head (head carries the painted face texture)
  piece(P, Cy(0.05, 0.058, 0.13, 12), skin, 'neck', 0, 1.52, 0, 1, 1, 1, [['chest', 1.47, 0.04, -1], ['head', 1.58, 0.04, 1]]);
  piece(P, headGeo(0.116), skin, 'head', 0, 1.67, 0, 1.0, 1.12, 0.92, [], 'face');
  for (const z of [-1, 1]) { piece(P, S(0.028, 10, 8), shade(skin, 0.92), 'head', -0.006, 1.66, z * 0.106, 0.55, 1, 0.55); if (L.earrings) piece(P, new THREE.TorusGeometry(0.012, 0.003, 4, 10), '#d4af37', 'head', -0.002, 1.625, z * 0.11); }
  piece(P, S(0.017, 10, 8), shade(skin, 0.97), 'head', 0.104, 1.652, 0, 0.9, 1.35, 0.85);
  if (L.glasses) { for (const z of [-1, 1]) piece(P, new THREE.TorusGeometry(0.024, 0.0045, 5, 14).rotateY(Math.PI / 2), '#1a1a1a', 'head', 0.112, 1.685, z * 0.036); piece(P, Cy(0.003, 0.003, 0.024, 4).rotateX(Math.PI / 2), '#1a1a1a', 'head', 0.118, 1.688, 0); for (const z of [-1, 1]) piece(P, Cy(0.003, 0.003, 0.1, 4).rotateZ(Math.PI / 2), '#1a1a1a', 'head', 0.06, 1.69, z * 0.062); }
  // ---- hair
  const capG = (k = 0.56) => S(0.123, 24, 16, 0, Math.PI * k);
  const backG = k => new THREE.SphereGeometry(0.124, 24, 16, -Math.PI / 2, Math.PI, 0, Math.PI * k);
  const cap = (front = 0.38, back = 0.62, col = hair) => { front += 0.04; { piece(P, capG(front), col, 'head', -0.008, 1.676, 0, 1.04, 1.14, 0.98); piece(P, backG(back), col, 'head', -0.012, 1.676, 0, 1.05, 1.14, 0.99); } };
  switch (L.hairStyle) {
    case 'short': cap(0.3, 0.6); piece(P, S(0.055, 12, 8), hair, 'head', 0.05, 1.77, 0.02, 1, 0.55, 1.6); break;
    case 'fade': cap(0.29, 0.52); piece(P, capG(0.2), hair, 'head', -0.005, 1.69, 0, 1.06, 1.18, 1.0); break;
    case 'afro': piece(P, lumpy(0.168, 2, 0.07, 1), hair, 'head', -0.025, 1.735, 0, 1, 0.92, 1.05); break;
    case 'curly': cap(0.32, 0.62); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; piece(P, lumpy(0.045, 1, 0.15, i), hair, 'head', -0.02 + Math.cos(a) * 0.08, 1.77 + Math.sin(i * 1.7) * 0.02, Math.sin(a) * 0.09); } break;
    case 'long': cap(); piece(P, new THREE.SphereGeometry(0.128, 20, 12, -Math.PI / 2, Math.PI, Math.PI * 0.35, Math.PI * 0.55), hair, 'head', -0.02, 1.52, 0, 0.9, 2.1, 1.05); for (const z of [-1, 1]) piece(P, C(0.038, 0.24, 3, 8), hair, 'head', 0.0, 1.55, z * 0.108, 0.9, 1, 0.8); break;
    case 'ponytail': cap(0.34, 0.66); piece(P, S(0.026, 8, 6), shade(hair, 0.7), 'head', -0.12, 1.72, 0); piece(P, C(0.045, 0.22, 4, 10), hair, 'head', -0.15, 1.58, 0, 1, 1, 0.9); break;
    case 'bun': cap(); piece(P, lumpy(0.065, 1, 0.1, 2), hair, 'head', -0.09, 1.79, 0); break;
    case 'braids': cap(0.34, 0.66); for (const z of [-1, 1]) for (let k = 0; k < 8; k++) piece(P, S(0.027, 8, 6), hair, 'head', -0.06 - k * 0.006, 1.6 - k * 0.048, z * 0.085); break;
    case 'locs': cap(0.33, 0.64); for (let i = 0; i < 14; i++) { const a = -Math.PI * 0.85 + i / 13 * Math.PI * 1.7; piece(P, C(0.016, 0.22, 3, 6), shade(hair, 0.9 + (i % 3) * 0.05), 'head', -0.02 + Math.cos(a + Math.PI) * 0.1, 1.56, Math.sin(a + Math.PI) * 0.11); } break;
    case 'cornrows': cap(0.33, 0.6); for (let i = -3; i <= 3; i++) piece(P, new THREE.TorusGeometry(0.122, 0.009, 4, 24, Math.PI * 0.9).rotateY(Math.PI / 2).rotateX(Math.PI / 2 - 0.0), hair, 'head', -0.01, 1.676, i * 0.026, 1, 1.1, 1); break;
    case 'wrap': { const w = L.wrapCol || top; piece(P, lumpy(0.145, 2, 0.05, 3), w, 'head', -0.015, 1.765, 0, 1.08, 0.82, 1.18, [], TILE.ankara); piece(P, S(0.08, 12, 8), w, 'head', -0.06, 1.88, 0, 1.3, 0.7, 1.8, [], TILE.ankara); piece(P, new THREE.ConeGeometry(0.11, 0.16, 12), shade(w, 0.85), 'head', -0.09, 1.91, 0, 1, 1, 1, [], TILE.ankara); break; }
    case 'cap': { const c = L.capCol || top; piece(P, capG(0.36), c, 'head', -0.01, 1.69, 0, 1.08, 1.12, 1.03); piece(P, backG(0.55), hair, 'head', -0.012, 1.676, 0, 1.06, 1.15, 1.0); piece(P, roundedBox(0.12, 0.015, 0.17, 0.006, 1), c, 'head', 0.1, 1.72, 0); piece(P, S(0.012, 6, 4), shade(c, 0.7), 'head', -0.01, 1.83, 0); break; }
    case 'headcloth': { const c = L.clothCol || '#e9e1cf'; piece(P, S(0.134, 16, 12, 0, Math.PI * 0.6), c, 'head', -0.01, 1.685, 0, 1.05, 1.15, 1.05, [], TILE.plain); piece(P, C(0.11, 0.18, 4, 12), c, 'head', -0.06, 1.52, 0, 0.5, 1, 1.25, [], TILE.plain); piece(P, Cy(0.13, 0.13, 0.025, 16), '#6b4a2a', 'head', -0.01, 1.75, 0, 1.05, 1, 1.0); break; }
  }
  if (L.beard) { piece(P, lumpy(0.07, 1, 0.05, 4), L.beardCol || hair, 'head', 0.068, 1.565, 0, 0.5, 0.5, 1.02); }
  // ---- arms (smooth shoulder / elbow / wrist)
  const armT = long ? pat : undefined, slv = long ? topC : skin;
  for (const [s, z] of [['L', -1], ['R', 1]]) {
    const ua = 'upperArm' + s, fa = 'foreArm' + s, hd = 'hand' + s, ax = z * (sh + 0.012);
    piece(P, Cy(0.058, 0.05, long ? 0.26 : 0.19, 12), topC, ua, 0, long ? 1.29 : 1.325, ax, 1, 1, 1, long ? [['chest', 1.43, 0.06, 1], [fa, 1.15, 0.05, -1]] : [['chest', 1.43, 0.06, 1]], pat);
    if (!long) { piece(P, Cy(0.057, 0.059, 0.04, 12), shade(topC, 0.9), ua, 0, 1.235, ax, 1, 1, 1, [], pat); piece(P, Cy(0.047, 0.043, 0.1, 10), skin, ua, 0, 1.19, ax); }
    piece(P, S(0.0455, 10, 8), slv, fa, 0, 1.15, ax, 1, 1, 1, [[ua, 1.15, 0.05, 1]], armT);
    piece(P, Cy(0.043, 0.036, 0.24, 10), slv, fa, 0, 1.03, ax + z * 0.004, 1, 1, 1, [[ua, 1.15, 0.05, 1], [hd, 0.9, 0.04, -1]], armT);
    if (long) piece(P, Cy(0.042, 0.042, 0.03, 10), shade(topC, 0.82), fa, 0, 0.92, ax + z * 0.006, 1, 1, 1, [], armT);
    if (L.watch && z < 0) piece(P, Cy(0.04, 0.04, 0.022, 10), '#222', fa, 0, 0.935, ax + z * 0.004);
    // hand: palm, fingers block and thumb
    piece(P, roundedBox(0.05, 0.075, 0.03, 0.013, 2), skin, hd, 0.006, 0.875, ax + z * 0.006);
    piece(P, roundedBox(0.044, 0.05, 0.026, 0.012, 2), shade(skin, 0.97), hd, 0.012, 0.815, ax + z * 0.006, 1, 1, 1);
    piece(P, C(0.011, 0.03, 2, 6), skin, hd, 0.04, 0.87, ax - z * 0.01);
  }
  // ---- legs (smooth hip / knee / ankle)
  for (const [s, z] of [['L', -1], ['R', 1]]) {
    const th = 'thigh' + s, sn = 'shin' + s, ft = 'foot' + s, lz = z * hipW, legC = dress ? skin : botC, legT = dress ? undefined : botT;
    piece(P, Cy(0.088, 0.066, 0.44, 14), legC, th, 0, 0.72, lz, 1, 1, 1, [['hips', 0.93, 0.06, 1], [sn, 0.5, 0.06, -1]], legT);
    piece(P, S(0.066, 12, 8), legC, sn, 0, 0.5, lz, 1, 1, 1, [[th, 0.5, 0.06, 1]], legT);
    piece(P, Cy(0.064, 0.048, 0.4, 12), legC, sn, 0, 0.3, lz, 1, 1, 1, [[th, 0.5, 0.06, 1], [ft, 0.1, 0.05, -1]], legT);
    if (!dress && !robe) piece(P, Cy(0.058, 0.064, 0.04, 12), shade(botC, 0.8), sn, 0, 0.13, lz, 1, 1, 1, [], legT);
    const sneaker = L.shoes === '#f2f2f2' || L.shoes === '#c1121f';
    piece(P, roundedBox(0.255, 0.078, 0.108, 0.034, 2), L.shoes, ft, 0.05, 0.068, lz, 1, 1, 1, [], TILE.leather);
    piece(P, roundedBox(0.27, 0.03, 0.114, 0.012, 1), sneaker ? '#f4f4f4' : shade(L.shoes, 0.6), ft, 0.05, 0.018, lz);
    if (sneaker) piece(P, roundedBox(0.1, 0.012, 0.11, 0.004, 1), '#e0e0e0', ft, 0.1, 0.11, lz);
  }
  if (L.bag) { piece(P, roundedBox(0.12, 0.26, 0.24, 0.035, 2), L.bagCol || rp(['#264653', '#e76f51', '#222', '#6a4c93']), 'chest', -0.19, 1.25, 0, 1, 1, 1, [], TILE.plain); for (const z of [-1, 1]) piece(P, roundedBox(0.03, 0.3, 0.02, 0.008, 1), '#222', 'chest', 0.0, 1.32, z * 0.1, 1, 1, 1); }
  if (L.staff) piece(P, Cy(0.03, 0.03, 2.0, 6), '#7a5230', 'handR', 0.02, 1.2, sh + 0.07);
  if (L.basket) piece(P, Cy(0.16, 0.12, 0.16, 12), '#b5823c', 'handL', 0.12, 0.8, -(sh + 0.12));
  const main = mergeGeometries(P, false), cl = P.cloth.length ? mergeGeometries(P.cloth, false) : null;
  const geo = cl ? mergeGeometries([main, cl], true) : main;
  geo.computeBoundingSphere(); geo.boundingSphere.radius = 1.4;
  // ---- skeleton
  const W = {
    root: [0, 0, 0], hips: [0, 0.95, 0], spine: [0, 1.07, 0], chest: [0, 1.3, 0], neck: [0, 1.5, 0], head: [0, 1.58, 0],
    upperArmL: [0, 1.43, -sh], foreArmL: [0, 1.15, -sh], handL: [0, 0.9, -sh], upperArmR: [0, 1.43, sh], foreArmR: [0, 1.15, sh], handR: [0, 0.9, sh],
    thighL: [0, 0.93, -hipW], shinL: [0, 0.5, -hipW], footL: [0, 0.08, -hipW], thighR: [0, 0.93, hipW], shinR: [0, 0.5, hipW], footR: [0, 0.08, hipW],
  };
  const PARENT = { hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', upperArmL: 'chest', foreArmL: 'upperArmL', handL: 'foreArmL', upperArmR: 'chest', foreArmR: 'upperArmR', handR: 'foreArmR', thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR' };
  const bones = {}, list = [];
  for (const n of BONES) { const b = new THREE.Bone(); b.name = n; bones[n] = b; list.push(b); }
  for (const n of BONES) { const p = PARENT[n], w = W[n]; if (p) { const pw = W[p]; bones[n].position.set(w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]); bones[p].add(bones[n]); } }
  // cartoon proportions: thicker arms and legs (each limb vertex pushed out from its bone's centre line)
  { const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    for (let i = 0; i < pos.count; i++) {
      let b = si.getX(i), best = sw.getX(i); for (let j = 1; j < 4; j++) { const w = sw.getComponent(i, j); if (w > best) { best = w; b = si.getComponent(i, j); } }
      const n = BONES[b]; if (!/arm|Arm|hand|thigh|shin/.test(n)) continue;
      const c = W[n], f = /thigh|shin/.test(n) ? TOON_LEG : TOON_ARM;
      pos.setX(i, c[0] + (pos.getX(i) - c[0]) * f); pos.setZ(i, c[2] + (pos.getZ(i) - c[2]) * f);
    }
    pos.needsUpdate = true; }
  const k = L.hd ? 2 : 1;
  const faceOpen = faceCanvas(L, false, k), faceShut = faceCanvas(L, true, k);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: faceOpen, roughness: 0.62, metalness: 0 });
  const mesh = new THREE.SkinnedMesh(geo, cl ? [material, clothMat()] : material);
  mesh.add(bones.root); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list));
  mesh.castShadow = true; mesh.receiveShadow = false;
  const g = new THREE.Group(), body = new THREE.Group(); body.add(mesh); g.add(body);
  bones.head.scale.setScalar(TOON_HEAD); // cartoon proportions to match the townspeople
  { const k = (L.kid ? 0.66 : 1) * TOON_BODY; g.scale.set(k * TOON_WIDE, k, k * TOON_WIDE); }
  g.userData = { mesh, bones, body, look: L, ph: Math.random() * 6, t: Math.random() * 10, w: 0, hipY: 0.95, seed: Math.random() * 6, wave: false, talk: false, sit: false, faceOpen, faceShut, faceMat: material, blinkT: 1 + Math.random() * 4 };
  return g;
}

/** Procedural animation: idle / walk / run, plus wave, talk, cheer, pray, sit and blinking. */
export function animateHuman(g, speed, dt) {
  const u = g.userData, B = u.bones; if (!B) return;
  u.t += dt;
  u.blinkT -= dt;
  if (u.blinkT <= 0) { const m = u.faceMat; if (m.map === u.faceOpen) { m.map = u.faceShut; u.blinkT = 0.12; } else { m.map = u.faceOpen; u.blinkT = 2 + Math.random() * 4; } }
  const moving = speed > 0.25, run = speed > 5.6;
  u.w += ((moving ? 1 : 0) - u.w) * Math.min(1, dt * 8);
  u.r = (u.r || 0) + ((run ? 1 : 0) - (u.r || 0)) * Math.min(1, dt * 6);
  if (moving) u.ph += dt * (3.6 + speed * 1.15);
  const w = u.w, r = u.r, s = Math.sin(u.ph), c = Math.cos(u.ph), t = u.t;
  const A = w * (0.55 + r * 0.4);
  const knee = ph => -Math.max(0, Math.sin(ph + 1.35)) * (0.75 + r * 0.7) * w;
  if (u.sit) {
    B.hips.position.y = u.hipY - 0.44; B.thighL.rotation.set(0, 0, 1.5); B.thighR.rotation.set(0, 0, 1.5); B.shinL.rotation.set(0, 0, -1.5); B.shinR.rotation.set(0, 0, -1.5);
    B.footL.rotation.z = 0; B.footR.rotation.z = 0;
  } else {
    B.thighL.rotation.set(0, 0, s * A); B.thighR.rotation.set(0, 0, -s * A);
    B.shinL.rotation.set(0, 0, knee(u.ph) - (1 - w) * 0.02); B.shinR.rotation.set(0, 0, knee(u.ph + Math.PI) - (1 - w) * 0.02);
    B.footL.rotation.z = (Math.max(0, -s) * 0.35 - Math.max(0, s) * 0.15) * w; B.footR.rotation.z = (Math.max(0, s) * 0.35 - Math.max(0, -s) * 0.15) * w;
    B.hips.position.y = u.hipY - r * 0.05 + Math.abs(c) * (0.03 + r * 0.03) * w + (1 - w) * Math.sin(t * 1.7 + u.seed) * 0.004;
  }
  B.hips.rotation.y = s * 0.1 * w;
  B.spine.rotation.set(0, -s * 0.12 * w, -0.04 * w - r * 0.16);
  B.chest.rotation.set(0, -s * 0.12 * w, (1 - w) * Math.sin(t * 1.6 + u.seed) * 0.015);
  B.neck.rotation.set(0, 0, 0.04 * w + r * 0.1);
  B.head.rotation.set(0, (1 - w) * Math.sin(t * 0.37 + u.seed) * 0.4, u.talk ? Math.sin(t * 6) * 0.06 : 0);
  const armA = w * (0.5 + r * 0.45), idleSway = (1 - w) * Math.sin(t * 1.2 + u.seed) * 0.03;
  B.upperArmL.rotation.set(0.09 + r * 0.05, 0, -s * armA + idleSway);
  B.upperArmR.rotation.set(-0.09 - r * 0.05, 0, s * armA - idleSway);
  B.foreArmL.rotation.set(0, 0, 0.18 + w * 0.25 + r * 1.05 + Math.max(0, -s) * 0.25 * w);
  B.foreArmR.rotation.set(0, 0, 0.18 + w * 0.25 + r * 1.05 + Math.max(0, s) * 0.25 * w);
  B.handL.rotation.set(0, 0, 0); B.handR.rotation.set(0, 0, 0);
  // ---- jumping: tuck on the way up, legs reach for the ground on the way down, squash on landing
  u.airW = (u.airW || 0) + ((u.inAir ? 1 : 0) - (u.airW || 0)) * Math.min(1, dt * (u.inAir ? 16 : 10));
  if (u.wasAir && !u.inAir) u.landT = Math.min(0.26, 0.14 + Math.max(0, -(u.vy || 0)) * 0.025);
  u.wasAir = u.inAir;
  const aw = u.airW;
  if (aw > 0.01 && !u.sit) {
    const rise = Math.max(-1, Math.min(1, (u.vy || 0) / 5)), up = Math.max(0, rise), dn = Math.max(0, -rise);
    const mix = (b, ax, v) => { b.rotation[ax] += (v - b.rotation[ax]) * aw; };
    mix(B.thighL, 'z', 0.95 * up + 0.4 * dn + 0.25); mix(B.shinL, 'z', -1.35 * up - 0.35 * dn - 0.3);
    mix(B.thighR, 'z', -0.3 * up + 0.15 * dn - 0.05); mix(B.shinR, 'z', -0.95 * up - 0.25 * dn - 0.2);
    mix(B.footL, 'z', 0.25 * up - 0.15 * dn); mix(B.footR, 'z', 0.4 * up - 0.1 * dn);
    mix(B.spine, 'z', -0.12 * up + 0.04 * dn); mix(B.neck, 'z', 0.08 * up - 0.04);
    B.upperArmL.rotation.x += (0.45 + 0.4 * dn - B.upperArmL.rotation.x) * aw; B.upperArmR.rotation.x += (-0.45 - 0.4 * dn - B.upperArmR.rotation.x) * aw;
    mix(B.upperArmL, 'z', 1.5 * up + 0.4 * dn); mix(B.upperArmR, 'z', 1.1 * up + 0.2 * dn);
    mix(B.foreArmL, 'z', 0.7 * up + 0.3); mix(B.foreArmR, 'z', 0.9 * up + 0.3);
    // running jump: a long stride in the air, leaning into it, arms swinging opposite
    const k = Math.min(1, (u.airSp || 0) / 7) * aw;
    if (k > 0.01) {
      B.thighL.rotation.z += 0.55 * k; B.shinL.rotation.z -= 0.25 * k; B.thighR.rotation.z -= 0.55 * k; B.shinR.rotation.z -= 0.75 * k;
      B.spine.rotation.z -= 0.2 * k; B.upperArmL.rotation.z -= 0.9 * k; B.upperArmR.rotation.z += 0.9 * k; B.foreArmR.rotation.z += 0.4 * k;
    }
    // gentle sway so the pose is never frozen
    B.chest.rotation.y += Math.sin(t * 5) * 0.05 * aw; B.head.rotation.z += (up * 0.12 - dn * 0.15) * aw;
  }
  // crouch just before take-off
  if (u.crouch && !u.sit) {
    B.hips.position.y -= 0.14; B.thighL.rotation.z += 0.8; B.thighR.rotation.z += 0.8; B.shinL.rotation.z -= 1.35; B.shinR.rotation.z -= 1.35;
    B.footL.rotation.z += 0.55; B.footR.rotation.z += 0.55; B.spine.rotation.z -= 0.3; B.neck.rotation.z += 0.15;
    B.upperArmL.rotation.z = -0.7; B.upperArmR.rotation.z = -0.7; B.foreArmL.rotation.z = 0.4; B.foreArmR.rotation.z = 0.4;
  }
  // front flip on a double jump: tuck tight and roll forward around the hips
  if (u.flipT !== undefined && u.flipT !== null) {
    u.flipT += dt; const d = 0.6, p = Math.min(1, u.flipT / d), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, th = -Math.PI * 2 * e, tuck = Math.sin(p * Math.PI);
    B.thighL.rotation.z += 1.4 * tuck; B.thighR.rotation.z += 1.4 * tuck; B.shinL.rotation.z -= 2.0 * tuck; B.shinR.rotation.z -= 2.0 * tuck;
    B.spine.rotation.z -= 0.45 * tuck; B.neck.rotation.z -= 0.3 * tuck;
    B.upperArmL.rotation.z = 0.9 * tuck; B.upperArmR.rotation.z = 0.9 * tuck; B.foreArmL.rotation.z = 1.4 * tuck; B.foreArmR.rotation.z = 1.4 * tuck;
    const h = 0.95, b = u.body; b.rotation.z = th; b.position.x = h * Math.sin(th); b.position.y = h * (1 - Math.cos(th));
    if (p >= 1 || !u.inAir) { u.flipT = null; b.rotation.z = 0; b.position.x = 0; b.position.y = 0; }
  }
  if (u.landT > 0 && !u.sit) {
    u.landT -= dt; const k = Math.sin(Math.max(0, u.landT) / 0.26 * Math.PI) * 1;
    B.hips.position.y -= 0.13 * k; B.thighL.rotation.z += 0.75 * k; B.thighR.rotation.z += 0.75 * k; B.shinL.rotation.z -= 1.3 * k; B.shinR.rotation.z -= 1.3 * k;
    B.footL.rotation.z += 0.5 * k; B.footR.rotation.z += 0.5 * k; B.spine.rotation.z -= 0.22 * k;
    B.upperArmL.rotation.x += 0.35 * k; B.upperArmR.rotation.x -= 0.35 * k; B.upperArmL.rotation.z += 0.4 * k; B.upperArmR.rotation.z += 0.4 * k;
  }
  if (u.talk) {
    B.foreArmL.rotation.z = 0.9 + Math.sin(t * 4.2) * 0.35; B.upperArmL.rotation.z = 0.25 + Math.sin(t * 2.1) * 0.12;
    B.foreArmR.rotation.z = 0.8 + Math.sin(t * 3.7 + 1) * 0.3; B.upperArmR.rotation.z = 0.2 + Math.sin(t * 2.6 + 2) * 0.1;
  }
  if (u.wave) { B.upperArmR.rotation.set(-2.6, 0, 0.15); B.foreArmR.rotation.set(Math.sin(t * 9) * 0.45, 0, 0.25); }
  if (u.cheer) { B.upperArmL.rotation.set(2.5, 0, 0.2); B.upperArmR.rotation.set(-2.5, 0, 0.2); B.foreArmL.rotation.z = 0.3 + Math.sin(t * 10) * 0.2; B.foreArmR.rotation.z = 0.3 + Math.cos(t * 10) * 0.2; }
  if (u.pray) { B.upperArmL.rotation.set(-0.35, 0, 0.55); B.upperArmR.rotation.set(0.35, 0, 0.55); B.foreArmL.rotation.set(-0.6, 0, 1.6); B.foreArmR.rotation.set(0.6, 0, 1.6); B.neck.rotation.z = -0.35; }
  if (u.dance) { const k = Math.sin(t * 7); B.hips.position.y = u.hipY + Math.abs(k) * 0.05; B.hips.rotation.y = k * 0.3; B.spine.rotation.z = k * 0.1; B.upperArmL.rotation.set(1.3 + k * 1.0, 0, 0.5); B.upperArmR.rotation.set(-1.3 + k * 1.0, 0, 0.5); B.foreArmL.rotation.z = 1.2 + k * 0.4; B.foreArmR.rotation.z = 1.2 - k * 0.4; B.thighL.rotation.z = Math.max(0, k) * 0.4; B.shinL.rotation.z = -Math.max(0, k) * 0.7; B.thighR.rotation.z = Math.max(0, -k) * 0.4; B.shinR.rotation.z = -Math.max(0, -k) * 0.7; B.head.rotation.z = k * 0.1; }
  if (u.clap) { const k = Math.abs(Math.sin(t * 9)); B.upperArmL.rotation.set(0.3 + k * 0.2, 0, 0.9); B.upperArmR.rotation.set(-0.3 - k * 0.2, 0, 0.9); B.foreArmL.rotation.set(-0.5, 0, 1.1); B.foreArmR.rotation.set(0.5, 0, 1.1); }
  if (u.carry) { B.upperArmL.rotation.set(0.9, 0, -0.35); B.upperArmR.rotation.set(-0.9, 0, -0.35); B.foreArmL.rotation.z = 1.9; B.foreArmR.rotation.z = 1.9; }
}
export function lieDown(g, on) {
  const b = g.userData.body; b.rotation.z = on ? -Math.PI / 2 : 0; b.position.x = on ? -0.95 : 0; b.position.y = on ? 0.18 : 0;
}
export function disposeHuman(g) { const u = g.userData; if (u.kit) return; u.mesh.geometry.dispose(); u.faceOpen.dispose(); u.faceShut.dispose(); u.faceMat.dispose(); }
