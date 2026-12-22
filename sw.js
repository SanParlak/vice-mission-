/* VICE MISSION offline cache. The app page and data are fetched fresh when online (network first); map tiles are cached once (cache first). */
const V='vm-20261222165736',SHELL=['./','index.html','director.js','rank.js','config.js','ar-core.js','ar-sim.js','ar-adapters.js','maplibre-gl.js','maplibre-gl.css','font.css','manifest.json','events.json','opps.json','places.json','world.json','labels.json','walk.json','fl.json','inbox.json','icon-180.png','icon-192.png','icon-512.png','logo-64.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x!=='vm-tiles').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(u.pathname.includes('/tiles/')){e.respondWith(caches.open('vm-tiles').then(c=>c.match(e.request).then(r=>r||fetch(e.request).then(n=>{if(n.ok)c.put(e.request,n.clone());return n}))));return}
 e.respondWith(fetch(e.request).then(n=>{if(n.ok){const cl=n.clone();caches.open(V).then(c=>c.put(e.request,cl))}return n}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))))});
