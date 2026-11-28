// Always retrieve the current listening interface from the original site URL.
const CACHE='intellinarrate-shell-14.0';
const ROOT=new URL('./',self.registration.scope).href;
const INDEX=new URL('index.html',ROOT).href;
const ASSETS=['intelligence.js?v=9','cloud-voice.js?v=12.3','ive-voice.js?v=1','browser-voice.js?v=1','browser-voice-worker.js?v=1','cloud-config.js','voice-worker.js?v=115','manifest.webmanifest','icon.svg'].map(p=>new URL(p,ROOT).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // Bypass HTTP caches for the interface and use the actual deployed release.
 const res=await fetch(INDEX,{cache:'no-store'});
 if(!res.ok)throw Error('Studio release unavailable: '+res.status);
 await cache.put(INDEX,res);
 await Promise.allSettled(ASSETS.map(async url=>{const asset=await fetch(url,{cache:'no-store'});if(asset.ok)await cache.put(url,asset)}));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('intellinarrate-shell-')&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL(ROOT).pathname))return;
 const home=url.pathname===new URL(ROOT).pathname||url.pathname===new URL(INDEX).pathname;
 if(req.mode==='navigate'&&home){
  event.respondWith((async()=>{
   try{
    const response=await fetch(req,{cache:'no-store'});
    if(response.ok){const cache=await caches.open(CACHE);await cache.put(INDEX,response.clone());}
    return response;
   }catch(e){
    const cache=await caches.open(CACHE);const saved=await cache.match(INDEX);
    return saved||new Response('IntelliNarrate is offline. Connect to the internet and reopen the original site.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
   }
  })());return;
 }
 if(ASSETS.includes(url.href))event.respondWith((async()=>{try{const res=await fetch(req,{cache:'no-store'});if(res.ok){const c=await caches.open(CACHE);await c.put(req,res.clone());}return res}catch(e){return (await (await caches.open(CACHE)).match(req))||Response.error()}})());
});
