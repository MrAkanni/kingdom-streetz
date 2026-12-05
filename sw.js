// Kingdom Streetz service worker: makes the game installable and playable offline
const CACHE = 'kingdom-streets-v22';
const FILES = ['./', './index.html', './manifest.webmanifest', './lib/three.module.js', './lib/BufferGeometryUtils.js',
  './js/game.js', './js/kit.js', './js/bible.js', './js/voice.js', './lib/jsm/loaders/GLTFLoader.js', './lib/jsm/utils/SkeletonUtils.js', './js/world.js', './js/models.js', './js/config.js', './js/audio.js', './js/fx.js', './js/route.js', './js/human.js', './js/music.js', './js/season.js', './js/online.js', './js/weather.js', './js/sites.js', './js/sea.js', './lib/mqtt.esm.js', './lib/jsm/objects/Sky.js', './lib/jsm/postprocessing/GTAOPass.js', './lib/jsm/shaders/GTAOShader.js', './lib/jsm/shaders/PoissonDenoiseShader.js', './lib/jsm/math/SimplexNoise.js', './lib/jsm/postprocessing/EffectComposer.js', './lib/jsm/postprocessing/RenderPass.js', './lib/jsm/postprocessing/UnrealBloomPass.js', './lib/jsm/postprocessing/OutputPass.js', './lib/jsm/postprocessing/Pass.js', './lib/jsm/postprocessing/ShaderPass.js', './lib/jsm/postprocessing/MaskPass.js', './lib/jsm/shaders/CopyShader.js', './lib/jsm/shaders/LuminosityHighPassShader.js', './lib/jsm/shaders/OutputShader.js', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); if (r.ok && new URL(e.request.url).origin === location.origin) caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
