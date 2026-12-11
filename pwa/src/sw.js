'use strict';
const CACHE='pulpe-go-qa-static-__CACHE__';
const STATIC=__STATIC__;
const URLs=new Set(STATIC.map(p=>new URL(p,self.registration.scope).href));
const SHELL=new URL('./',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(STATIC.map(p=>new Request(p,{cache:'reload',credentials:'omit'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('pulpe-go-qa-static-')&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!URLs.has(req.url)||req.headers.has('authorization'))return;
 if(req.mode==='navigate'){
   event.respondWith(fetch(req).catch(async()=> (await caches.match(SHELL,{cacheName:CACHE}))||Response.error()));
   return;
 }
 event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   return (await cache.match(req.url))||fetch(req);
 })());
});
