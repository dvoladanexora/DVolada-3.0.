// NODE_PATH pointing to jsdom 26.1.0. No network or Android device required.
const {JSDOM}=require('jsdom'), assert=require('node:assert/strict');
const js=require('fs').readFileSync('mobile-push-android/app/src/main/assets/qa-ui.js','utf8');
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const html='<html data-theme="dark"><input type=password><button>Entrar con huella o Face ID</button><details><summary>Seguridad · Huella o Face ID</summary></details><div><small></small></div><button class=dv-sound-request disabled>No disponible</button><div class=dv-sound-disclaimer><span></span></div></html>';
(async()=>{
 for(const path of ['/cliente/cuenta/?native=1.0.6','/cuenta','/cliente/','https://example.org/']){
  const {window:w}=new JSDOM(html,{url:new URL(path,origin).href,runScripts:'outside-only'});
  const d=w.document, calls=[];
  w.DvoladaChrome={postMessage:x=>calls.push(x)};
  w.eval(js);
  if(path.startsWith('https')){assert.deepEqual(calls,[]);assert(!d.querySelector('button').hidden);w.close();continue;}
  assert(d.querySelector('button').hidden && d.querySelector('details').hidden);
  assert(!d.querySelector('input').hidden);
  assert.match(d.querySelector('small').textContent,/no disponible/);
  w.DvoladaPush={postMessage:()=>assert.fail('Unexpected identity or permission action')};
  w.eval(js);
  assert.deepEqual(calls,['dark','dark','status']);
  for(const [s,re] of [[{allowed:false},/desactivado/],[{allowed:true,sdk:false},/SDK no/],[{allowed:true,sdk:true},/pendiente/],[{allowed:true,sdk:true,registered:true},/inactiva/],[{allowed:true,sdk:true,registered:true,opted:true},/sin verificar/]]){
   w.DvoladaChrome.onmessage({data:JSON.stringify(s)});
   assert.match(d.querySelector('small').textContent,re);
  }
  d.documentElement.dataset.theme='#fff';
  await Promise.resolve();
  assert(!calls.includes('#fff'));
  d.documentElement.dataset.theme='light';
  await Promise.resolve();
  assert.equal(calls.at(-1),'light');
  w.close();
 }
 console.log('PASS QA UI simulated');
})();
