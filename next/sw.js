// Network first for the app, so updates land on the next open; cached copy if you're offline.
const V='vm2-'+'20261224v';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
 const tiles=u.hostname==='tiles.openfreemap.org';
 if(u.origin!==location.origin&&!tiles)return;
 e.respondWith(fetch(e.request,tiles?{}:{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request)))});
