// Kingdom Streetz — the Sea of Galilee: water, beach, harbour pier, lighthouse, sailing boats, foam
import * as THREE from 'three';
import { SEA, PIER, SIZE, SHORE_OBST, inSea } from './config.js';
import { makeBoat } from './models.js';
import { KIT, makeKitBoat } from './kit.js';

function waveNormals(n = 256) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n);
  const W = [[3, 1, 0.9], [-2, 4, 0.6], [5, -3, 0.4], [1, 7, 0.25], [-8, 2, 0.18], [11, 5, 0.1]].map(([a, b, amp]) => ({ a, b, amp, ph: Math.random() * 6.28 }));
  const h = (x, y) => W.reduce((s, w) => s + w.amp * Math.sin((w.a * x + w.b * y) * Math.PI * 2 / n + w.ph), 0);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1); let nx = -dx * 2.2, ny = -dy * 2.2, nz = 1; const l = Math.hypot(nx, ny, nz);
    const i = (y * n + x) * 4; img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function sandTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#d9c393'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const k = Math.random(); g.fillStyle = k < 0.5 ? `rgba(160,130,80,${Math.random() * 0.25})` : `rgba(255,245,215,${Math.random() * 0.3})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(150,120,70,.12)'; g.beginPath(); const y = Math.random() * 256; g.moveTo(0, y); g.bezierCurveTo(80, y + 6, 170, y - 6, 256, y + 3); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 30); return t;
}
function ellipseRing(rx, rz, rings = 10, seg = 128, colFn) {
  const pos = [], col = [], uv = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const f = r / rings;
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2; const x = Math.cos(a) * rx * f, z = Math.sin(a) * rz * f; pos.push(x, 0, z); uv.push(x / 26, z / 26); const c = colFn(f); col.push(c.r, c.g, c.b); }
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildSea(scene) {
  const grp = new THREE.Group(); scene.add(grp);
  // sand
  const sand = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: sandTex(), roughness: 1 }));
  sand.scale.set(SEA.rx + 22, 1, SEA.rz + 22); sand.position.set(SEA.cx, 0.006, SEA.cz); sand.receiveShadow = true; grp.add(sand);
  // wet sand band
  const wet = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a89064', roughness: 0.5 }));
  wet.scale.set(SEA.rx + 3, 1, SEA.rz + 3); wet.position.set(SEA.cx, 0.012, SEA.cz); grp.add(wet);
  // water with a deep-to-shallow gradient and moving ripples
  const deep = new THREE.Color('#0d3b52'), mid = new THREE.Color('#1c6680'), shallow = new THREE.Color('#3fa3a8');
  const geo = ellipseRing(SEA.rx, SEA.rz, 12, 160, f => f > 0.9 ? mid.clone().lerp(shallow, (f - 0.9) / 0.1) : deep.clone().lerp(mid, Math.pow(f / 0.9, 2)));
  const nrm = waveNormals(); nrm.repeat.set(1, 1);
  const wmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.15, normalMap: nrm, normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 1.4 });
  const water = new THREE.Mesh(geo, wmat); water.position.set(SEA.cx, 0.05, SEA.cz); water.receiveShadow = true; grp.add(water);
  const shore = new THREE.Mesh(new THREE.RingGeometry(0.992, 1.006, 160).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e9f6f4', transparent: true, opacity: 0.55, depthWrite: false }));
  shore.scale.set(SEA.rx, 1, SEA.rz); shore.position.set(SEA.cx, 0.07, SEA.cz); grp.add(shore);

  // harbour pier
  const plank = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.85 }), post = new THREE.MeshStandardMaterial({ color: '#4a3220', roughness: 0.9 });
  const pw = PIER.x1 - PIER.x0, pl = PIER.z1 - PIER.z0, px = (PIER.x0 + PIER.x1) / 2;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.22, pl), plank); deck.position.set(px, 0.22, (PIER.z0 + PIER.z1) / 2); deck.receiveShadow = deck.castShadow = true; grp.add(deck);
  for (let z = PIER.z0 + 3; z <= PIER.z1; z += 4) for (const x of [PIER.x0 + 0.2, PIER.x1 - 0.2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 8), post); p.position.set(x, -0.4, z); p.castShadow = true; grp.add(p); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 8), post); cap.position.set(x, 0.55, z); grp.add(cap); }
  for (let z = PIER.z0 + 1; z < PIER.z1; z += 0.6) { const line = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.012, 0.04), post); line.position.set(px, 0.336, z); grp.add(line); }
  // pier lamps
  const lampM = new THREE.MeshStandardMaterial({ color: '#fff4d0', emissive: '#ffd27a', emissiveIntensity: 0 });
  for (const z of [PIER.z0 + 10, PIER.z1 - 1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), post); pole.position.set(PIER.x0 + 0.25, 1.6, z); grp.add(pole); const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lampM); l.position.set(PIER.x0 + 0.25, 2.95, z); grp.add(l); }
  // lighthouse on the beach
  const lh = SHORE_OBST[0], lg = new THREE.Group(); lg.position.set(lh.x, 0, lh.z); grp.add(lg);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 15, 20, 6), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.6 }));
  tower.position.y = 7.5; tower.castShadow = true; lg.add(tower);
  for (const y of [3.5, 9.5]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(2.42 - y * 0.06, 2.5 - y * 0.06, 2.2, 20), new THREE.MeshStandardMaterial({ color: '#c1121f', roughness: 0.6 })); band.position.y = y; lg.add(band); }
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.3, 20), post); gal.position.y = 15.1; lg.add(gal);
  const beaconM = new THREE.MeshStandardMaterial({ color: '#fff8d8', emissive: '#ffe08a', emissiveIntensity: 1, transparent: true, opacity: 0.85 });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.8, 16), beaconM); lamp.position.y = 16.2; lg.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.4, 16), new THREE.MeshStandardMaterial({ color: '#1d3557', metalness: 0.4, roughness: 0.4 })); cap.position.y = 17.8; lg.add(cap);
  const beamGeo = new THREE.ConeGeometry(4, 60, 16, 1, true); beamGeo.translate(0, -30, 0); beamGeo.rotateZ(Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = 16.2; lg.add(beam);
  // decorative sailing boats far out on the lake
  const sailers = [];
  for (let i = 0; i < 4; i++) {
    let b;
    if (KIT.ok && KIT.boats.ship) b = makeKitBoat(i % 2 ? 'sail' : 'ship').g; // Kenney sailing ship and sailboat
    else { b = makeBoat(['#7f5539', '#2a9d8f', '#e9c46a', '#264653'][i]); b.userData.sail.scale.set(1.3, 1.3, 1); b.userData.sail.rotation.y = 0.5; }
    const s = { m: b, a: Math.random() * 6.28, r: 0.45 + i * 0.12, sp: 0.012 + Math.random() * 0.01 }; b.rotation.order = 'YXZ'; grp.add(b); sailers.push(s);
  }
  // fish shoal marker (gulls circling over shimmering water)
  const shoal = new THREE.Group(); shoal.visible = false; grp.add(shoal);
  const shim = new THREE.Mesh(new THREE.CircleGeometry(6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.25, depthWrite: false })); shim.position.y = 0.09; shoal.add(shim);
  const gulls = [];
  for (let i = 0; i < 5; i++) { const gm = new THREE.Group(); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.18), new THREE.MeshBasicMaterial({ color: '#f5f5f5', side: THREE.DoubleSide })); w.position.x = s * 0.35; gm.add(w); gm.userData[s < 0 ? 'l' : 'r'] = w; } shoal.add(gm); gulls.push(gm); }
  // fish pile (shown after a big catch)
  const fishGeo = new THREE.CapsuleGeometry(0.06, 0.26, 3, 6).rotateZ(Math.PI / 2);
  const fishM = new THREE.MeshStandardMaterial({ color: '#c9d3da', metalness: 0.7, roughness: 0.3 });
  const fish = new THREE.InstancedMesh(fishGeo, fishM, 153); fish.count = 0; fish.frustumCulled = false; grp.add(fish);
  // foam particles (wakes, splashes)
  const FN = 220, foam = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }), FN);
  foam.frustumCulled = false; foam.count = 0; grp.add(foam);
  const fp = []; for (let i = 0; i < FN; i++) fp.push({ t: 0, x: 0, z: 0, s: 0, g: 0 });
  let fi = 0; const o = new THREE.Object3D();
  const api = {
    water, beam, shoal, fish, lamps: lampM, beacon: beaconM,
    foam(x, z, size = 0.5, grow = 2.5, life = 1.6) { const p = fp[fi = (fi + 1) % FN]; p.t = life; p.l = life; p.x = x; p.z = z; p.s = size; p.g = grow; },
    showFish(n, at = { x: 0, z: 0 }) { fish.count = n; for (let i = 0; i < n; i++) { o.position.set(at.x + (Math.random() - 0.5) * 2.2, 0.62 + Math.random() * 0.3, at.z + (Math.random() - 0.5) * 1.1); o.rotation.set(Math.random(), Math.random() * 6, Math.random()); o.scale.setScalar(1); o.updateMatrix(); fish.setMatrixAt(i, o.matrix); } fish.instanceMatrix.needsUpdate = true; },
    update(dt, t, night, storm, carry) {
      nrm.offset.x = (t * 0.012) % 1; nrm.offset.y = (t * 0.007) % 1; wmat.normalScale.setScalar(0.38 + storm * 0.45);
      shore.material.opacity = 0.35 + Math.sin(t * 1.3) * 0.15 + storm * 0.3;
      lampM.emissiveIntensity = night * 2.5; beaconM.emissiveIntensity = 0.4 + night * 2.5;
      beam.rotation.y = t * 0.8; beam.material.opacity = night * 0.16;
      for (const s of sailers) { s.a += s.sp * dt * 10; const x = SEA.cx + Math.cos(s.a) * SEA.rx * s.r, z = SEA.cz + Math.sin(s.a) * SEA.rz * s.r * 0.9; s.m.position.set(x, 0.05 + Math.sin(t * 1.4 + s.r * 9) * (0.07 + storm * 0.25), z); s.m.rotation.y = -(s.a + Math.PI / 2); s.m.rotation.z = Math.sin(t * 1.1 + s.r * 5) * (0.03 + storm * 0.12); if (Math.random() < dt * 4) api.foam(x - Math.cos(s.a + Math.PI / 2) * 3.4, z - Math.sin(s.a + Math.PI / 2) * 3.4, 0.4, 2, 2); }
      if (shoal.visible) { shim.material.opacity = 0.18 + Math.sin(t * 6) * 0.08; gulls.forEach((gm, i) => { const a = t * 0.7 + i * 1.26; gm.position.set(Math.cos(a) * (5 + i), 7 + Math.sin(t + i) * 1.2, Math.sin(a) * (5 + i)); gm.rotation.y = -a; const f = Math.sin(t * 9 + i) * 0.5; gm.userData.l.rotation.z = f; gm.userData.r.rotation.z = -f; }); if (Math.random() < dt * 5) api.foam(shoal.position.x + (Math.random() - 0.5) * 9, shoal.position.z + (Math.random() - 0.5) * 9, 0.2, 1, 0.8); }
      let n = 0;
      for (const p of fp) { if (p.t <= 0) continue; p.t -= dt; if (p.t <= 0) continue; const k = 1 - p.t / p.l; o.position.set(p.x, 0.08, p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(p.s + k * p.g); o.updateMatrix(); foam.setMatrixAt(n++, o.matrix); }
      foam.count = n; foam.instanceMatrix.needsUpdate = true; foam.material.opacity = 0.45;
    },
  };
  return api;
}
export const waveY = (x, z, t, storm) => Math.sin(t * 1.6 + x * 0.21) * Math.cos(t * 1.2 + z * 0.17) * (0.06 + storm * 0.32);
export { inSea };
