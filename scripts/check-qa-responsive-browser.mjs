import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {chromium} from 'playwright';
import worker from '../dist/qa-worker.mjs';

const host='dvolada-qa.dvoladanexora.workers.dev';
const server=createServer(async(req,res)=>{
  try {
    if(req.url.startsWith('/api/')||req.url==='/push-config') {res.writeHead(500).end('Unexpected unmocked API request');return;}
    const response=await worker.fetch(new Request('https://'+host+req.url,{method:req.method,headers:req.headers}),{DVOLADA_QA_HOST:host},{});
    const headers=Object.fromEntries(response.headers);
    if(headers.location)headers.location=new URL(headers.location).pathname+new URL(headers.location).search;
    res.writeHead(response.status,headers);
    if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
  }catch{res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const id='11111111-1111-4111-8111-111111111111';
const actor=role=>({user:{id,displayName:'Usuario de pruebas con nombre largo',role:role==='restaurant'?'customer':role==='control'?'platform_admin':role,sessionAudience:role,googleAdmin:role==='control',privilegedPasskey:role==='control'},restaurants:role==='restaurant'?[{restaurant_id:id,name:'Restaurante de pruebas con nombre suficientemente largo',staff_role:'owner'}]:[]});
const routes={customer:'/cliente/',restaurant:'/restaurantes/',courier:'/repartidores/',control:'/cuenta?panel=control'};
const fixture={
 restaurants:[],orders:[],products:[],couriers:[],ids:[],campaigns:[],spots:[],accounts:[],staff:[],history:[],applications:[],settlements:[],transfers:[],enabled:false,onlineState:'open',
 profile:{available:0,active:1,capacity:2},today:{orders:2,delivered:1},alerts:{claims:0},next:null
};
let browser;
try{
 await mkdir('visual-checks',{recursive:true});
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const [role,path] of Object.entries(routes)){
  for(const scheme of ['light','dark']){
   const ctx=await browser.newContext({viewport:{width:390,height:844},colorScheme:scheme,serviceWorkers:'block'});
   await ctx.addInitScript(s=>{localStorage.setItem('dv_theme',JSON.stringify(s));localStorage.setItem('dv_sound_onboard_seen','1');},scheme);
   await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==base)return r.abort();
    const p=u.pathname;
    if(p==='/push-config')return r.fulfill({json:{enabled:false}});
    if(p==='/api/v1/auth/me')return r.fulfill({json:actor(role)});
    if(p==='/api/v1/auth/client/config')return r.fulfill({json:{enabled:true,commercial:true,publicAuth:true}});
    if(p.startsWith('/api/'))return r.fulfill({json:fixture});
    return r.continue();
   });
   const page=await ctx.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+path);
   if(role==='restaurant')await page.getByRole('navigation',{name:'Secciones de Restaurante Cloud'}).waitFor();
   else await page.waitForFunction(()=>document.querySelector('main')?.innerText?.trim()||document.querySelector('h1')?.innerText?.trim());
   for(const width of [320,390,768,1280,1440]){
    await page.setViewportSize({width,height:width<768?844:960});
    await page.waitForTimeout(150);
    const result=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-window.innerWidth,body:document.body.innerText.trim().length}));
    assert.ok(result.body>10,role+' blank screen');
    assert.ok(result.overflow<=1,role+' '+scheme+' '+width+' horizontal overflow '+result.overflow);
    await page.screenshot({path:'visual-checks/'+role+'-'+scheme+'-'+width+'.png'});
   }
   assert.deepEqual(errors,[],role+' runtime errors');
   await ctx.close();
  }
 }
 console.log('Responsive QA: four entry points, both themes, five widths; no live requests.');
}finally{if(browser)await browser.close();server.close();}
