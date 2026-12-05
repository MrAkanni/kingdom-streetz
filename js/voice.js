// Characters read their lines aloud with the device's built-in speech voices (free, no downloads).
// Each speaker gets a steady voice: a male or female voice, with their own pitch and speed.
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [], on = true, vol = 1;
function load() { if (!synth) return; voices = synth.getVoices().filter(v => /^en/i.test(v.lang)); }
if (synth) { load(); synth.onvoiceschanged = load; }

const FEMALE = /female|woman|samantha|victoria|karen|moira|tessa|fiona|serena|zira|susan|hazel|libby|sonia|aria|jenny|emma|amy|allison|ava|kate|google uk english female/i;
const MALE = /male|daniel|alex|fred|oliver|george|ryan|guy|david|mark|james|arthur|aaron|thomas|google uk english male/i;
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

export const voice = {
  get available() { return !!synth; },
  setOn(v) { on = v; if (!v) this.stop(); },
  setVolume(v) { vol = v; },
  stop() { try { synth && synth.cancel(); } catch (e) { } },
  // who: speaker name; body: 'm' / 'f'; kid: true for children
  say(text, who = '', body = 'm', kid = false) {
    if (!synth || !on || !text) return;
    try {
      synth.cancel();
      const clean = String(text).replace(/<[^>]+>/g, '').replace(/[“”]/g, '"').replace(/[*_#]/g, '').replace(/\p{Extended_Pictographic}/gu, '');
      if (!clean.trim()) return;
      const u = new SpeechSynthesisUtterance(clean), h = hash(who || 'narrator');
      const pool = voices.filter(v => (body === 'f' ? FEMALE : MALE).test(v.name));
      const list = pool.length ? pool : voices;
      if (list.length) u.voice = list[h % list.length];
      u.pitch = Math.min(2, (body === 'f' ? 1.1 : 0.9) + ((h >> 3) % 5) * 0.06 + (kid ? 0.45 : 0));
      u.rate = 0.92 + ((h >> 6) % 4) * 0.04;
      u.volume = vol;
      synth.speak(u);
    } catch (e) { }
  },
};
