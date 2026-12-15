import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const curl=promisify(execFile),base='https://dvolada-qa.dvoladanexora.workers.dev',cache='/workspace/scratch/db940af148db/ux-public-assets';await mkdir(cache,{recursive:true});
const css=await readFile('staging/four-app-polish.css','utf8')+await readFile('staging/reinforce.css','utf8'),script=await readFile('staging/control-operations-ui.js','utf8')+(await build({entryPoints:['staging/reinforce-runtime.mjs'],format:'iife',bundle:true,write:false})).outputFiles[0].text;
const assetCache=new Map();async function asset(url){
 if(!assetCache.has(url))assetCache.set(url,(async()=>{const file=cache+'/'+createHash('sha256').update(url).digest('hex');try{return await readFile(file)}catch{}
 const {stdout}=await curl('curl',['--compressed','--fail','--silent','--show-error','--max-time','45',url],{encoding:'buffer',maxBuffer:12*1024*1024});await writeFile(file,stdout);return stdout})());return assetCache.get(url);
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']}),ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
let role='customer',advertisingRequests=0;const errors=[],id='2754ab81-8654-44fd-802f-77768fd360ce',order={id,orderNumber:'DV-PRUEBA',restaurantName:'Restaurante de prueba',status:'En camino',courierResponse:'accepted',version:3,totalMinor:10000,deliveryMethod:'delivery'};
await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==base)return route.abort();const send=(json,status=200)=>route.fulfill({json,status});
 if(p==='/qa/four-app-operations/v1/polish.css')return route.fulfill({body:css,contentType:'text/css'});
 if(p==='/qa/four-app-operations/v1/control.js')return route.fulfill({body:script,contentType:'application/javascript'});
 if(p.startsWith('/api/')||p==='/push-config'){
  if(p==='/api/v1/spot-requests'&&req.method()==='POST'){advertisingRequests++;const body=req.postDataJSON();assert.equal(body.business,'Negocio ficticio');assert.equal(body.consent,true);assert.match(body.requestId,/^[a-f0-9-]{36}$/);return send({received:true},202)}
  if(p.endsWith('/auth/client/config'))return send({enabled:true,commercial:true,publicAuth:true,courierEmailOnboarding:true});
  if(p.endsWith('/auth/me'))return send({user:{id,displayName:'Cuenta de prueba',role:role==='admin'?'platform_admin':role==='courier'?'courier':'customer',...(role==='restaurant'?{sessionAudience:'restaurant'}:{}),...(role==='admin'?{googleAdmin:true}:{})},restaurants:role==='restaurant'?[{restaurant_id:id,name:'Restaurante de prueba',staff_role:'manager'}]:[]});
  if(p==='/push-config')return send({enabled:false});
  if(p.endsWith('/courier-email-applications'))return send({applications:[],next:null});
  if(p.endsWith('/spots/requests'))return send({requests:[],next:null});
  if(p==='/api/v1/customer/orders')return send({orders:[order]});
  if(p==='/api/v1/courier/orders')return send({orders:[order],profile:{available:false,capacity:2},available:[]});
  if(p==='/api/v1/restaurant/orders')return send({orders:[order],onlineState:'open'});
  if(p.endsWith('/profile'))return send({profile:{displayName:'Cuenta de prueba',phoneE164:'+50498765432'},addresses:[]});
  return send({restaurants:[],orders:[],couriers:[],products:[],ids:[],campaigns:[],spots:[],reports:[],applications:[],alerts:{},counts:{restaurants:0,couriers:0}});
 }
 if(req.method()!=='GET')return route.abort();
 try{let body=await asset(u.href);const ext=p.split('.').at(-1),type={js:'application/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webp:'image/webp',json:'application/json',webmanifest:'application/manifest+json',woff2:'font/woff2',wav:'audio/wav'}[ext]||'text/html';
 if(type==='text/html'){let html=body.toString();if(!html.includes('/qa/four-app-operations/v1/control.js'))html=html.replace('<head>','<head><script src="/qa/four-app-operations/v1/control.js"></script>').replace('</head>','<link rel="stylesheet" href="/qa/four-app-operations/v1/polish.css"></head>');body=Buffer.from(html)}
 return route.fulfill({body,contentType:type});}catch(e){errors.push('Asset: '+p+' '+e.message);return route.abort()}
});
const page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(role+': '+e.message));let checks=0;await mkdir('/workspace/scratch/db940af148db/ux-evidence',{recursive:true});
try{
 for(const [r,path]of [['customer','/cliente/cuenta/'],['restaurant','/restaurantes/'],['courier','/repartidores/'],['admin','/cuenta?panel=control']]){
  role=r;console.log('Checking layout',r);await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:60000});await page.waitForFunction(()=>document.querySelector('#root')?.textContent.length>80);await page.waitForTimeout(700);
  if(r==='admin')await page.locator('.dv-ops-access>summary').waitFor();
  for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:844});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   const metrics=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return b.width>0&&b.right>innerWidth+2&&s.position!=='fixed'}).slice(0,8).map(e=>e.className)}));
   assert.ok(metrics.scroll<=metrics.width+2,JSON.stringify({role,width,theme,...metrics}));checks++;
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.theme='light');await page.screenshot({path:'/workspace/scratch/db940af148db/ux-evidence/'+r+'-390.png',fullPage:true});
  if(r==='customer'){
   await page.getByRole('button',{name:/Quiero anunciarme/}).first().click();const modal=page.getByRole('dialog',{name:'Tu marca puede estar aquí.'});await modal.waitFor();
   await modal.getByPlaceholder('Nombre y apellido').fill('Solicitante ficticio');await modal.getByPlaceholder('Tu negocio o marca').fill('Negocio ficticio');await modal.getByPlaceholder('Ej. 9999-9999').fill('9876-5432');await modal.getByRole('checkbox').check();await modal.getByRole('button',{name:'Enviar solicitud',exact:true}).click();await modal.getByText('Solicitud recibida.',{exact:false}).waitFor();assert.equal(advertisingRequests,1);await modal.getByRole('button',{name:'Cerrar formulario'}).click();
  }
 }
 assert.deepEqual(errors,[]);console.log('PASS:',checks,'real UI viewport/theme checks across four apps; all APIs mocked, no live writes');
}catch(e){console.error('State:',(await page.locator('body').innerText()).slice(0,2500));console.error(errors);await page.screenshot({path:'/workspace/scratch/db940af148db/ux-evidence/layout-failure.png',fullPage:true});throw e}finally{await browser.close()}
