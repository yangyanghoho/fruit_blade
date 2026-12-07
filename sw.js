/* ============================================================
   果刃 Fruitblade · Service Worker
   - 导航请求：网络优先，3 秒超时回落到缓存（离线打开）
   - 静态资源：stale-while-revalidate
   - 版本升级：skipWaiting + 客户端接管提示
   ============================================================ */

const VERSION = 'fruitblade-v1.1.0';
const SHELL = VERSION + '-shell';
const RUNTIME = VERSION + '-runtime';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './src/styles.css',
  './src/data.js',
  './src/store.js',
  './src/audio.js',
  './src/game.js',
  './src/main.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/maskable-512.png',
  './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await Promise.all(PRECACHE.map(async url => {
      try {
        await cache.add(new Request(url, { cache: 'reload' }));
      } catch (e) {
        // 单个资源失败不阻塞整体安装
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k !== SHELL && k !== RUNTIME)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req));
    return;
  }

  if (/\.(?:png|svg|webp|css|js|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/')) {
    event.respondWith(staleWhileRevalidate(req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const fresh = await Promise.race([
      fetch(req, { cache: 'no-store' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3200)),
    ]);
    if (fresh && fresh.ok) {
      cache.put('./index.html', fresh.clone()).catch(() => {});
      return fresh;
    }
    throw new Error('bad response');
  } catch (e) {
    const cached = (await cache.match(req)) || (await cache.match('./index.html')) || (await cache.match('./'));
    if (cached) return cached;
    return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>果刃 · 离线</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(160deg,#0c0a14,#2a1030);color:#fbf4ea;font:600 16px system-ui;text-align:center"><div><p style="font-size:46px;font-weight:900;background:linear-gradient(120deg,#ffdc5e,#ff4f86,#a56bff);-webkit-background-clip:text;background-clip:text;color:transparent">果刃</p><p style="opacity:.6;font-size:13px;margin-top:8px">离线缓存尚未完成，请联网后再打开一次。</p></div></body>',
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(req);
  const network = fetch(req).then(res => {
    if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  }).catch(() => null);
  if (cached) {
    network.catch(() => {});
    return cached;
  }
  const fresh = await network;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'Offline' });
}
