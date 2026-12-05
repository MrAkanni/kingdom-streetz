// Kingdom Streetz — online play with SafeChat (preset phrases only) and moderation tools.
// Transport: MQTT over secure WebSockets (lazy-loaded). Players are "ghosts": no collisions, so nobody can grief.
import * as THREE from 'three';
import { makePerson, animatePerson, makeCar, makeLabel } from './models.js';
import { KIT, makeKitPerson, animateKitPerson } from './kit.js';
import { lieDown } from './human.js';

// Player reports are stored in Firebase (project kingdom-streetz) for review in the Firestore console.
const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/kingdom-streetz/databases/(default)/documents/reports';
function sendReport(r) {
  const str = v => ({ stringValue: String(v).slice(0, 40) });
  const body = { fields: { room: str(r.room), from: str(r.from), target: str(r.target), name: str(r.name), reason: str(r.reason), at: { timestampValue: new Date().toISOString() } } };
  try { fetch(FIRESTORE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {}); } catch (e) {}
}

export const PHRASES = [
  { cat: 'Hello', list: ['Hi! 👋', 'Hello, friend!', 'Good morning! ☀️', 'Good evening! 🌙', 'Welcome to Kingdom Streetz!', 'How are you?', 'I’m good, thanks!', 'Goodbye! 👋'] },
  { cat: 'Play', list: ['Follow me!', 'Let’s do a mission together!', 'Race you! 🏁', 'Wait for me!', 'Nice car! 🚗', 'Where are you?', 'Meet me at the church ⛪', 'Let’s find scrolls! 📜', 'Need a ride? 🚕', 'Look over here! 👀'] },
  { cat: 'Kind', list: ['Thank you! 🙏', 'Great job! 🌟', 'You’re awesome!', 'Sorry! 😅', 'No problem!', 'Can I help?', 'Well done! 👏', 'Be right back', 'That was fun! 😄'] },
  { cat: 'Faith', list: ['Amen! 🙏', 'Praise God! 🙌', 'God bless you!', 'Peace be with you 🕊️', 'I’ll pray for you', 'Jesus loves you ❤️', 'Hallelujah! 🎉', 'Merry Christmas! 🎄'] },
];
export const FLAT = PHRASES.flatMap(c => c.list);
export const EMOTES = [{ id: 'wave', e: '👋', n: 'Wave' }, { id: 'cheer', e: '🙌', n: 'Cheer' }, { id: 'pray', e: '🙏', n: 'Pray' }, { id: 'dance', e: '💃', n: 'Dance' }, { id: 'clap', e: '👏', n: 'Clap' }, { id: 'sit', e: '🪑', n: 'Sit' }, { id: 'jump', e: '🦘', n: 'Jump' }];
const ADJ = ['Joyful', 'Kind', 'Brave', 'Gentle', 'Faithful', 'Happy', 'Bright', 'Humble', 'Cheerful', 'Peaceful', 'Mighty', 'Swift', 'Hopeful', 'Loyal'];
const NAMES = ['Ruth', 'David', 'Esther', 'Daniel', 'Miriam', 'Joshua', 'Deborah', 'Samuel', 'Lydia', 'Peter', 'Hannah', 'Gideon', 'Naomi', 'Caleb', 'Priscilla', 'Timothy', 'Rebekah', 'Elijah', 'Martha', 'Barnabas'];
const ri = n => Math.floor(Math.random() * n);
export const randomName = () => [ri(ADJ.length), ri(NAMES.length), ri(100)];
export const nameStr = n => `${ADJ[n[0]] || 'Kind'} ${NAMES[n[1]] || 'Friend'} ${n[2] | 0}`;
if (typeof window !== 'undefined') window.__nameStr = nameStr;
const HEX = /^#[0-9a-fA-F]{6}$/;
const STYLES = ['short', 'fade', 'afro', 'curly', 'long', 'ponytail', 'bun', 'braids', 'locs', 'cornrows', 'wrap', 'cap', 'bald'], OUTF = ['tshirt', 'longsleeve', 'shirt', 'hoodie', 'suit', 'jersey', 'dress', 'robe'], PATS = ['plain', 'stripes', 'plaid', 'ankara', 'kente', 'floral', 'dots'];
const CAR_TYPES = ['sedan', 'hatch', 'van', 'pickup', 'taxi', 'ambulance', 'boat', 'suv', 'sports'];
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v)) ? Math.max(lo, Math.min(hi, v)) : null;

/** Only colours, a few known words and booleans survive; anything else is dropped. */
export function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const o = { body: l.body === 'f' ? 'f' : 'm' };
  for (const k of ['skin', 'hair', 'top', 'bottom', 'shoes', 'dressCol', 'robeCol']) if (HEX.test(l[k])) o[k] = l[k];
  if (STYLES.includes(l.hairStyle)) o.hairStyle = l.hairStyle;
  if (OUTF.includes(l.outfit)) o.outfit = l.outfit;
  if (PATS.includes(l.pattern)) o.pattern = l.pattern;
  for (const k of ['beard', 'glasses', 'earrings', 'bag', 'watch', 'cross']) o[k] = l[k] === true;
  if (Number.isInteger(l.kit) && l.kit >= 0 && l.kit < 40) o.kit = l.kit; // cartoon character
  return o;
}
const cleanName = n => Array.isArray(n) && n.length === 3 && n.every(v => Number.isInteger(v) && v >= 0 && v < 100) ? n : null;
const cleanRoom = r => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'CITY1';

export class Online {
  constructor({ scene, store }) {
    this.scene = scene; this.store = store;
    this.id = Math.random().toString(36).slice(2, 10);
    const saved = store.get('ks-online', {});
    this.name = cleanName(saved.name) || randomName();
    this.muted = new Set(saved.muted || []); this.blocked = new Set(saved.blocked || []);
    this.bubbles = saved.bubbles !== false;
    this.players = new Map(); this.client = null; this.room = null; this.state = 'off';
    this.log = []; this.sendT = 0; this.lookT = 0; this.myRate = [];
    this.onLog = () => { }; this.onStatus = () => { }; this.onPlayers = () => { };
    this.lastSent = 0;
    // heartbeat keeps you visible even when the tab is in the background (rAF pauses there)
    setInterval(() => { if (this.state === 'online' && performance.now() - this.lastSent > 1500) this.sendState(false); }, 1000);
  }
  save() { this.store.set('ks-online', { name: this.name, muted: [...this.muted].slice(-200), blocked: [...this.blocked].slice(-200), bubbles: this.bubbles }); }
  get displayName() { return nameStr(this.name); }
  reroll() { this.name = randomName(); this.save(); this.lookDirty = true; }
  async connect(room, look) {
    this.disconnect(true);
    this.room = cleanRoom(room); this.look = look; this.setState('connecting');
    let mqtt;
    try { mqtt = await import('../lib/mqtt.esm.js'); } catch (e) { this.setState('error', 'Could not load the online module.'); return; }
    const q = new URLSearchParams(location.search).get('broker');
    const urls = q ? [q] : BROKERS;
    this.base = `kingdomstreets/v1/${this.room}`;
    const tryUrl = i => {
      if (i >= urls.length) { this.setState('error', 'Could not reach the game server. Check your internet connection and try again.'); return; }
      const c = mqtt.connect(urls[i], { clientId: 'ks_' + this.id + '_' + i, clean: true, connectTimeout: 7000, reconnectPeriod: 0, keepalive: 30, will: { topic: `${this.base}/bye/${this.id}`, payload: '1', qos: 0, retain: false } });
      let ok = false;
      c.on('connect', () => { ok = true; this.client = c; c.subscribe(`${this.base}/#`); this.setState('online'); this.lookDirty = true; this.sendState(true); this.sys(`You joined ${this.roomLabel()}. Chat uses safe preset phrases only.`); });
      c.on('message', (t, b) => this.onMsg(t, b));
      c.on('close', () => { if (!ok) { c.end(true); tryUrl(i + 1); } else if (this.state === 'online') { this.setState('error', 'Connection lost. Tap Online to reconnect.'); this.clearPlayers(); } });
      c.on('error', () => { });
    };
    tryUrl(0);
  }
  roomLabel() { return /^CITY\d$/.test(this.room) ? `Public City ${this.room.slice(4)}` : `Friends room ${this.room}`; }
  disconnect(silent) {
    if (this.client) { try { this.client.publish(`${this.base}/bye/${this.id}`, '1'); this.client.end(true); } catch (e) { } }
    this.client = null; this.clearPlayers(); if (!silent) this.setState('off');
  }
  setState(s, msg) { this.state = s; this.onStatus(s, msg); }
  clearPlayers() { for (const p of this.players.values()) this.removeModel(p); this.players.clear(); this.onPlayers(); }
  pub(kind, obj) { if (this.client && this.state === 'online') this.client.publish(`${this.base}/${kind}/${this.id}`, JSON.stringify(obj), { qos: 0 }); }
  sendState(force, st) {
    if (!this.client || this.state !== 'online') return;
    const s = st || this.lastSt; if (!s) return;
    const msg = { n: this.name, x: +s.x.toFixed(2), z: +s.z.toFixed(2), y: +s.y.toFixed(2), a: +s.a.toFixed(3), sp: +s.sp.toFixed(2), car: s.car || 0 };
    if (this.lookDirty || force || this.lookT <= 0) { msg.l = cleanLook(this.look()); this.lookDirty = false; this.lookT = 4; }
    this.pub('s', msg); this.lastSent = performance.now();
  }
  canSend() { const now = performance.now(); this.myRate = this.myRate.filter(t => now - t < 10000); if (this.myRate.length >= 5) return false; this.myRate.push(now); return true; }
  chat(pid) { if (!(pid >= 0 && pid < FLAT.length)) return false; if (!this.canSend()) { this.sys('Slow down a little! You can send 5 messages every 10 seconds.'); return false; } this.pub('c', { p: pid }); this.addLog(this.displayName + ' (you)', FLAT[pid], true); return true; }
  emote(id) { if (EMOTES.some(e => e.id === id)) this.pub('e', { e: id }); }
  report(pid, reason) { const p = this.players.get(pid); if (!p) return; if (this.client) this.client.publish('kingdomstreets/v1/reports', JSON.stringify({ room: this.room, from: this.id, target: pid, name: nameStr(p.name), reason: String(reason).slice(0, 20), t: Date.now() })); sendReport({ room: this.room, from: this.id, target: pid, name: nameStr(p.name), reason: String(reason).slice(0, 20) }); this.block(pid); this.sys(`Thanks. ${nameStr(p.name)} was reported and blocked.`); }
  mute(pid, on = true) { on ? this.muted.add(pid) : this.muted.delete(pid); this.save(); this.onPlayers(); }
  block(pid) { this.blocked.add(pid); const p = this.players.get(pid); if (p) { this.removeModel(p); this.players.delete(pid); } this.save(); this.onPlayers(); }
  sys(text) { this.addLog('', text, false, true); }
  addLog(who, text, mine, sys) { this.log.push({ who, text, mine, sys, t: performance.now() }); if (this.log.length > 30) this.log.shift(); this.onLog(); }
  onMsg(topic, buf) {
    if (!buf || buf.length > 1500) return;
    const parts = topic.split('/'), kind = parts[3], pid = parts[4];
    if (!pid || pid === this.id || !/^[a-z0-9]{4,12}$/.test(pid) || this.blocked.has(pid)) return;
    if (kind === 'bye') { const p = this.players.get(pid); if (p) { this.removeModel(p); this.players.delete(pid); this.onPlayers(); } return; }
    let m; try { m = JSON.parse(buf.toString()); } catch (e) { return; }
    let p = this.players.get(pid);
    if (kind === 's') {
      const x = num(m.x, -160, 560), z = num(m.z, -160, 560), a = num(m.a, -100, 100); if (x === null || z === null || a === null) return;
      if (!p) { if (this.players.size >= 24) return; p = { id: pid, name: cleanName(m.n) || [0, 0, 0], tx: x, tz: z, x, z, a, ta: a, y: 0, sp: 0, last: 0, rate: [] }; this.players.set(pid, p); this.sys(`${nameStr(p.name)} joined.`); this.onPlayers(); this.lookDirty = true; }
      p.tx = x; p.tz = z; p.ta = a; p.y = num(m.y, 0, 5) || 0; p.sp = num(m.sp, -40, 40) || 0; p.last = performance.now();
      const nm = cleanName(m.n); if (nm && nm.join() !== p.name.join()) { p.name = nm; p.dirtyLabel = true; }
      const car = m.car && typeof m.car === 'object' && CAR_TYPES.includes(m.car.t) && HEX.test(m.car.c) ? m.car : null;
      if ((car && (!p.car || p.car.t !== car.t || p.car.c !== car.c)) || (!car && p.car)) { p.car = car; p.dirtyModel = true; }
      if (m.l) { const L = cleanLook(m.l); if (L && JSON.stringify(L) !== JSON.stringify(p.look)) { p.look = L; p.dirtyModel = true; } }
      return;
    }
    if (!p) return;
    if (kind === 'c') {
      const pid2 = m.p; if (!(Number.isInteger(pid2) && pid2 >= 0 && pid2 < FLAT.length)) return;
      const now = performance.now(); p.rate = p.rate.filter(t => now - t < 10000); p.rate.push(now);
      if (p.rate.length > 6) { if (!this.muted.has(pid)) { this.muted.add(pid); this.sys(`${nameStr(p.name)} was muted automatically for spamming.`); this.onPlayers(); } return; }
      if (this.muted.has(pid)) return;
      if (p.lastP === pid2 && now - (p.lastPT || 0) < 4000) return; p.lastP = pid2; p.lastPT = now;
      this.addLog(nameStr(p.name), FLAT[pid2]); if (this.bubbles) this.say(p, FLAT[pid2]);
    }
    if (kind === 'e') { const e = EMOTES.find(x => x.id === m.e); if (e) { p.emote = e.id; p.emoteT = e.id === 'dance' || e.id === 'sit' ? 8 : 3; if (e.id === 'jump') p.vy = 5; } }
  }
  say(p, text) { if (!p.model) return; if (p.bubble) p.model.remove(p.bubble); p.bubble = makeLabel(text, 0.5, { bg: 'rgba(255,255,255,.95)', fg: '#1b1b1b' }); p.bubble.position.y = p.car ? 3.4 : 2.9; p.model.add(p.bubble); p.bubbleT = 5; }
  removeModel(p) { if (p.model) { this.scene.remove(p.model); p.model = null; } }
  buildModel(p) {
    this.removeModel(p);
    const g = new THREE.Group();
    if (p.car) { p.carM = makeCar(p.car.c, p.car.t); p.carM.rotation.order = 'YXZ'; g.add(p.carM); p.person = null; }
    else { const lk = p.look || {}; p.person = Number.isInteger(lk.kit) && KIT.people ? makeKitPerson(lk.kit) : makePerson({ look: lk }); g.add(p.person); p.carM = null; }
    const lab = makeLabel('🌐 ' + nameStr(p.name), 0.42, { bg: 'rgba(29,111,184,.9)', fg: '#fff' }); lab.position.y = p.car ? 2.9 : 2.35; g.add(lab); p.label = lab;
    this.scene.add(g); p.model = g; p.dirtyModel = false; p.dirtyLabel = false; p.spin = 0;
  }
  update(dt, st) {
    if (st) this.lastSt = st;
    if (this.state === 'online') { this.sendT -= dt; this.lookT -= dt; if (this.sendT <= 0) { this.sendT = 1 / 6; this.sendState(false); } }
    const now = performance.now();
    for (const [pid, p] of this.players) {
      if (now - p.last > 9000) { this.removeModel(p); this.players.delete(pid); this.sys(`${nameStr(p.name)} left.`); this.onPlayers(); continue; }
      if (!p.model || p.dirtyModel) { if (!p.look && !p.car) continue; this.buildModel(p); }
      if (p.dirtyLabel) { p.model.remove(p.label); p.label = makeLabel('🌐 ' + nameStr(p.name), 0.42, { bg: 'rgba(29,111,184,.9)', fg: '#fff' }); p.label.position.y = p.car ? 2.9 : 2.35; p.model.add(p.label); p.dirtyLabel = false; }
      const k = Math.min(1, dt * 8);
      if (Math.hypot(p.tx - p.x, p.tz - p.z) > 25) { p.x = p.tx; p.z = p.tz; }
      p.x += (p.tx - p.x) * k; p.z += (p.tz - p.z) * k;
      let da = p.ta - p.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; p.a += da * k;
      p.vy = (p.vy || 0) - 15 * dt; p.jy = Math.max(0, (p.jy || 0) + p.vy * dt); if (p.jy === 0) p.vy = 0;
      p.model.position.set(p.x, 0.18 * (p.car ? 0 : 1) + Math.max(p.y, p.jy), p.z); p.model.rotation.y = -p.a;
      if (p.person) {
        const u = p.person.userData; p.emoteT = (p.emoteT || 0) - dt; u.inAir = !p.car && Math.max(p.y, p.jy) > 0.02; u.vy = p.jy > 0 ? p.vy : (p.y > 0 ? 0 : -4);
        u.wave = p.emoteT > 0 && p.emote === 'wave'; u.cheer = p.emoteT > 0 && p.emote === 'cheer'; u.pray = p.emoteT > 0 && p.emote === 'pray'; u.dance = p.emoteT > 0 && p.emote === 'dance'; u.clap = p.emoteT > 0 && p.emote === 'clap'; u.sit = p.emoteT > 0 && p.emote === 'sit';
        if (u.kit) animateKitPerson(p.person, Math.abs(p.sp), dt, false); else animatePerson(p.person, Math.abs(p.sp), dt);
      } else if (p.carM) { p.spin += p.sp * dt / 0.38; for (const w of p.carM.userData.wheels) w.userData.wheel.rotation.y = -p.spin; }
      if (p.bubble) { p.bubbleT -= dt; if (p.bubbleT <= 0) { p.model.remove(p.bubble); p.bubble = null; } }
    }
  }
}
