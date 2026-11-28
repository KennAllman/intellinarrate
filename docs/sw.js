const CACHE='intellinarrate-shell-102';
const SHELL=['./','./index.html','./intelligence.js?v=9','./voice-worker.js?v=101','./manifest.webmanifest','./icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('intellinarrate-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;
 if(req.mode==='navigate'){event.respondWith(fetch(req).then(response=>{if(response.ok){let copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put('./index.html',copy)))}return response}).catch(()=>caches.match('./index.html')));return;}
 const eligible=['/index.html','/intelligence.js','/voice-worker.js','/manifest.webmanifest','/icon.svg'].some(path=>url.pathname.endsWith(path));
 if(eligible)event.respondWith(fetch(req).then(response=>{if(response.ok){let copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(req,copy)))}return response}).catch(()=>caches.match(req)));
});
