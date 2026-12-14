import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const css=await readFile('staging/four-app-polish.css','utf8'),script=await readFile('staging/control-operations-ui.js','utf8');
const style=await readFile('src/style.css','utf8')+await readFile('src/live/live.css','utf8');
const server=createServer((q,r)=>{r.setHeader('Content-Type',q.url==='/ops.js'?'text/javascript; charset=utf-8':'text/html; charset=utf-8');r.end(q.url==='/ops.js'?script:`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/ops.js"></script><style>${style}\n${css}</style></head><body><div class="dvl-admin-shell"><header class="dvl-admin-header">Dvolada Control · Pruebas</header><main class="dvl-main"><h1>Inicio</h1></main></div><script>fetch('/api/v1/admin/overview',{headers:{'X-Dvolada-Admin':'1'}})</script></body></html>`)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'}),page=await ctx.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
const id='2754ab81-8654-44fd-802f-77768fd360ce';let courier='pending',spot='pending',approvals=0,publishes=0,failPublish=true;
await ctx.route('**/api/**',async r=>{const u=new URL(r.request().url()),p=u.pathname,m=r.request().method(),send=(json,status=200)=>r.fulfill({json,status});
 if(p.endsWith('/courier-email-applications'))return send({applications:u.searchParams.get('status')===courier?[{id,email:'ficticio@example.com',display_name:'Repartidor de prueba',phone_e164:'+50498765432',zone:'San Marcos',revision:1}]:[],next:null});
 if(p.endsWith('/courier-email-applications/'+id)&&m==='PATCH'){approvals++;assert.equal(r.request().postDataJSON().action,'approve');courier='approved';return send({email:'ficticio@example.com',phone_e164:'+50498765432',code:'codigo-ficticio-de-un-solo-uso'})}
 if(p.endsWith('/spots/requests'))return send({requests:u.searchParams.get('status')===spot?[{id,business:'Negocio de prueba con nombre bastante largo',requester:'Solicitante de prueba',phone:'+50498765432',city:'San Marcos',placement:'carousel',note:'Imagen publicitaria para la temporada'}]:[],next:null});
 if(p.endsWith('/spots/requests/'+id)){spot='accepted';return send({ok:true})}
 if(p.endsWith('/spot-requests/'+id+'/publish')){publishes++;const body=r.request().postDataJSON();assert.equal(body.placement,'carousel');assert.equal(body.paidMinor,0);assert.ok(body.endsAt>body.startsAt);assert.ok(body.imageBase64.length>30);if(failPublish){failPublish=false;return send({error:'TEMPORARY'},503)}return send({id,active:1})}
 return send({ok:true});
});
try{
 await page.goto(base);await page.locator('.dv-ops-access>summary').click();await page.getByRole('button',{name:'Aprobar y generar código',exact:true}).click();
 await page.getByRole('heading',{name:'Aprobado: enviá el código por WhatsApp'}).waitFor();assert.equal(approvals,1);
 const activation=await page.getByRole('link',{name:'Abrir mensaje en WhatsApp'}).getAttribute('href');assert.ok(activation.startsWith('https://wa.me/50498765432?'));assert.match(decodeURIComponent(activation),/codigo-ficticio-de-un-solo-uso/);assert.ok(!activation.includes('undefined'));
 await page.getByRole('button',{name:'Publicidad',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Aceptar solicitud',exact:true}).count(),0,'switching must preserve the visible code');
 await page.getByRole('button',{name:'Ya envié / cerrar código'}).click();await page.getByRole('button',{name:'Publicidad',exact:true}).click();await page.getByRole('button',{name:'Aceptar solicitud',exact:true}).click();
 await page.getByRole('button',{name:'Añadir imagen y publicar'}).waitFor();
 for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:844});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+width+' '+theme);
 }
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.theme='light');await page.getByRole('button',{name:'Añadir imagen y publicar'}).click();
 const dialog=page.getByRole('dialog');await dialog.waitFor();assert.ok(await dialog.evaluate(e=>e.getBoundingClientRect().width<=innerWidth-20));
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=320;const x=c.getContext('2d');x.fillStyle='#146044';x.fillRect(0,0,640,320);x.fillStyle='white';x.font='42px sans-serif';x.fillText('Dvolada · Publicidad',40,160);return c.toDataURL('image/png').split(',')[1]});
 await page.getByLabel('Imagen del anuncio').setInputFiles({name:'prueba.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.getByText('Imagen lista para publicar.').waitFor();
 await page.getByRole('button',{name:'Guardar y publicar anuncio'}).click();await dialog.getByRole('alert').waitFor();assert.equal(publishes,1);assert.equal(await dialog.locator('img').isVisible(),true,'retry must retain prepared image');
 await page.getByRole('button',{name:'Guardar y publicar anuncio'}).dblclick();await dialog.waitFor({state:'detached'});assert.equal(publishes,2,'double click must create one retry');await page.getByText('Anuncio guardado y activo.',{exact:false}).waitFor();
 await mkdir('/workspace/scratch/db940af148db/ux-evidence',{recursive:true});await page.screenshot({path:'/workspace/scratch/db940af148db/ux-evidence/control-publicidad.png',fullPage:true});
 await ctx.setOffline(true);await page.getByRole('button',{name:'Actualizar solicitudes'}).click();await page.getByRole('alert').filter({hasText:'Sin conexión'}).waitFor();await ctx.setOffline(false);
 await page.evaluate(()=>fetch('/api/v1/auth/logout',{method:'POST'}));await page.locator('.dv-ops-access').waitFor({state:'detached'});assert.deepEqual(errors,[]);console.log('PASS: activation, WhatsApp draft, accepted ads, image preparation, failed-save retry, duplicate prevention, offline, logout, 8 viewport/theme checks');
}catch(e){console.error('UI state:',await page.locator('body').innerText());console.error('Errors:',errors);throw e}finally{await browser.close();server.close()}
