/* ZHILU service worker: сайт открывается без интернета (последняя сохранённая версия),
   картинки и скрипты берутся из кэша. Данные (Supabase, погода, карта) всегда идут из сети. */
const CACHE='zhilu-v1';
const CORE=['./','./index.html','./map.html','./report.html','./profile.html','./offline.html','./brand/logo-mark.svg','./brand/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;               // Supabase, погода, тайлы — мимо кэша
  if(r.mode==='navigate'||r.headers.get('accept')?.includes('text/html')){ // страницы: сначала сеть
    e.respondWith(fetch(r).then(res=>{const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));return res})
      .catch(()=>caches.match(r).then(m=>m||caches.match('./offline.html'))));return}
  if(u.pathname.endsWith('/data/live.json'))return;                     // живые данные — всегда свежие
  e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c))}return res})))});
