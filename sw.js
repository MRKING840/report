const CACHE='karghah-mobile-016d6ff080fc';
const pages=new Set(["sample-site.html","koloni.html","hezaroyekshahr-divar.html"].map(p=>new URL(p,self.registration.scope).href));
const appAssets=new Set([
  'app-icon-192.png','app-icon-512.png','app-maskable-512.png','apple-touch-icon.png',
  ...[...pages].map(page=>new URL(page).pathname.split('/').pop().replace(/\.html$/,'.webmanifest'))
].map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
function allowed(url){
  return url.origin===self.location.origin &&
    pages.has(new URL(url.pathname,self.location.origin).href);
}
self.addEventListener('message',event=>{
  const port=event.ports[0];
  event.waitUntil((async()=>{
    try{
      const url=new URL(event.data.page);
      if(!allowed(url))throw Error();
      const cache=await caches.open(CACHE);
      await cache.add(new Request(url.href,{cache:'reload'}));
      await cache.addAll([...appAssets].map(asset=>new Request(asset,{cache:'reload'})));
      port.postMessage(true);
    }catch{port.postMessage(false);}
  })());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method==='GET'&&appAssets.has(url.href)){
    event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(event.request))||fetch(event.request);})());
    return;
  }
  if(event.request.method!=='GET'||event.request.mode!=='navigate'||!allowed(url))return;
  event.respondWith((async()=>{
    try{return await fetch(event.request);}
    catch{
      return (await (await caches.open(CACHE)).match(event.request)) ||
        (await caches.match(event.request)) ||
        new Response('فرم هنوز برای استفادهٔ آفلاین ذخیره نشده است.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
    }
  })());
});
