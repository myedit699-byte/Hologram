const C='jx-v2',SHELL=['./','index.html','style.css','robot.js','vision.js','app.js','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('jx-')&&n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  const lib=u.hostname==='cdn.jsdelivr.net'||u.hostname==='storage.googleapis.com';
  if(!lib&&u.origin!==location.origin)return;
  const net=()=>fetch(e.request).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(e.request,x));}return r;});
  e.respondWith(lib?caches.match(e.request).then(h=>h||net()):net().catch(()=>caches.match(e.request)));
});
