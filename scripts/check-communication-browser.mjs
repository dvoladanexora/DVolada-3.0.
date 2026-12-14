import assert from 'node:assert/strict';
import {chromium,_electron} from 'playwright';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
const {default:worker}=await import(process.env.DVOLADA_TEST_WORKER_MODULE?pathToFileURL(process.env.DVOLADA_TEST_WORKER_MODULE).href:new URL('../dist/qa-worker.mjs',import.meta.url).href);
const nativeUi=process.env.DVOLADA_TEST_NATIVE_PUSH_UI?(await import(pathToFileURL(process.env.DVOLADA_TEST_NATIVE_PUSH_UI).href)).default:null;
const execFileAsync=promisify(execFile),assetCache=new Map();
// Read public deployed assets through the host's configured network transport.
// All API requests below stay mocked; never submit test data to the live server.
async function publicAsset(route,url){
 if(route.request().method()!=='GET')return route.abort();
 if(!assetCache.has(url.href))assetCache.set(url.href,execFileAsync('curl',['--compressed','--silent','--show-error','--max-time','30','--write-out','\n%{http_code}',url.href],{encoding:'buffer',maxBuffer:12*1024*1024}));
 const {stdout}=await assetCache.get(url.href),status=Number(stdout.subarray(-3).toString()),body=stdout.subarray(0,-4);
 const extension=url.pathname.split('.').at(-1),type={js:'application/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webp:'image/webp',json:'application/json',webmanifest:'application/manifest+json',woff2:'font/woff2'}[extension]||'text/html';
 return route.fulfill({status,body,contentType:type});
}
const host='dvolada-qa.dvoladanexora.workers.dev';
const server=createServer(async(req,res)=>{try{
 const response=await worker.fetch(new Request('https://'+host+req.url,{method:req.method,headers:nativeUi?{...req.headers,'user-agent':'DvoladaAndroid/1.0.5 QA browser fixture'}:req.headers}),{DVOLADA_QA_HOST:host,...(nativeUi?{DVOLADA_QA_NATIVE_UI:nativeUi}:{})},{});
 const headers=Object.fromEntries(response.headers);if(headers.location)headers.location=new URL(headers.location).pathname+new URL(headers.location).search;
 res.writeHead(response.status,headers);if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
}catch{res.writeHead(500).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=process.env.DVOLADA_BROWSER_BASE_URL||'http://127.0.0.1:'+server.address().port;
let browser,app,ctx,temp;
try{
 if(process.env.DVOLADA_TEST_ELECTRON){
  temp=await mkdtemp(join(tmpdir(),'dvolada-browser-'));const entry=join(temp,'main.cjs');
  await writeFile(entry,"const {app,BrowserWindow}=require('electron');app.setPath('userData',"+JSON.stringify(join(temp,'profile'))+");app.whenReady().then(()=>{let w=new BrowserWindow({width:390,height:844,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});w.loadURL('about:blank')});app.on('window-all-closed',()=>app.quit());");
  app=await _electron.launch({executablePath:process.env.DVOLADA_TEST_ELECTRON,args:['--headless','--ozone-platform=headless','--disable-gpu','--no-sandbox',entry]});
  ctx=(await app.firstWindow()).context();
 }else{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});}
 const roleNames={customer:'customer',restaurant:'customer',courier:'courier',admin:'platform_admin'};
 let role='customer',failed=false,chatCount=0,nativeSignedIn=false;const pairingCode='0011-2233-4455-6677-8899-AABB-CCDD-EEFF';
 const reports=[],messages=[],keys=[],errors=[];
 const order={id:'2754ab81-8654-44fd-802f-77768fd360ce',orderNumber:'DV-CHAT',restaurantName:'Restaurante ficticio',status:'En camino',courierResponse:'accepted',version:3,totalMinor:10000,deliveryMethod:'delivery'};
 const identity=()=>({user:{id:'subject-'+role,displayName:'Cuenta ficticia',role:roleNames[role],...(role==='restaurant'?{sessionAudience:'restaurant'}:{}),...(role==='admin'?{googleAdmin:true}:{})},restaurants:role==='restaurant'?[{restaurant_id:'sample-restaurant',name:'Restaurante ficticio',staff_role:'manager'}]:[]});
 await ctx.addInitScript(()=>{navigator.serviceWorker.register=()=>Promise.reject(Error('Disabled in test'));});
 if(nativeUi){
  await ctx.setExtraHTTPHeaders({'User-Agent':'DvoladaAndroid/1.0.5 QA UI test'});
  await ctx.addInitScript(()=>{window.DvoladaPush={postMessage(raw){const value=JSON.parse(raw);queueMicrotask(()=>this.onmessage({data:JSON.stringify({id:value.id,permission:true,optedIn:value.action!=='disable',registered:true})}));}};});
 }
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname,m=r.request().method();if(u.origin!==base)return r.abort();
  if(!p.startsWith('/api/')&&p!=='/push-config')return process.env.DVOLADA_BROWSER_BASE_URL?publicAsset(r,u):r.continue();const send=(json,status=200)=>r.fulfill({json,status});
  if(p==='/push-config')return send({enabled:false});
  if(nativeUi&&p==='/api/v1/push/identity'){assert.equal(r.request().postDataJSON().nativeRole,role);return send({externalId:'test:'+role,jwt:'temporary.test.jwt'});}
  if(p.endsWith('/auth/client/config'))return send({enabled:true,commercial:true,publicAuth:false});
  if(p.endsWith('/auth/me'))return process.env.DVOLADA_TEST_CONTROL_NATIVE&&role==='admin'&&!nativeSignedIn?send({error:'SESSION_REQUIRED'},401):send(identity());
  if(p==='/api/v1/auth/control/native-login'){const code=r.request().postDataJSON().code;if(code!==pairingCode)return send({error:'NATIVE_TICKET_INVALID'},401);nativeSignedIn=true;return r.fulfill({status:204});}
  if(p==='/api/v1/auth/control/native-ticket'){assert.equal(r.request().headers()['x-dvolada-admin'],'1');return send({code:pairingCode,expiresAt:Math.floor(Date.now()/1000)+300,sessionHours:8},201);}
  if(p==='/api/v1/admin/control/app-reports')return send({reports:reports.map((b,i)=>({id:'report-'+i,app_role:b.role,category:b.category,detail:b.detail,status:'open',version:1,reporter_name:'Cuenta ficticia',opened_at:Math.floor(Date.now()/1000)})),next:null});
  if(p.endsWith('/app-reports')&&m==='POST'){
   const b=r.request().postDataJSON(),key=r.request().headers()['idempotency-key'];keys.push(key);assert.match(key,/^[a-f0-9-]{36}$/);
   if(role==='restaurant')assert.equal(r.request().headers()['x-restaurant-id'],'sample-restaurant');
   if(!failed&&role==='customer'){failed=true;return send({error:'TEMPORARY'},503);}
   reports.push({...b,role});return send({report:{id:'2754ab81-8654-44fd-802f-77768fd360ce',status:'open'}},201);
  }
  if(p.includes('/chat/')){chatCount++;if(m==='POST')messages.push({id:messages.length+1,body:r.request().postDataJSON().message,mine:true});return send({messages,writable:true});}
  if(p==='/api/v1/customer/orders')return send({orders:[order]});
  if(p==='/api/v1/courier/orders')return send({orders:[order],profile:{available:false,capacity:2},available:[]});
  if(p==='/api/v1/restaurant/orders')return send({orders:[order],onlineState:'open'});
  return send({restaurants:[],orders:[],couriers:[],products:[],ids:[],campaigns:[],alerts:{},counts:{restaurants:0,couriers:0}});
 });
 if(process.env.DVOLADA_TEST_CONTROL_NATIVE)await ctx.addInitScript(()=>{const original=navigator.userAgent;Object.defineProperty(navigator,'userAgent',{get:()=>original+(new URL(location.href).searchParams.has('native')?' DvoladaAndroid/1.0.3 control':'')})});
 const page=app?await app.firstWindow():await ctx.newPage();await page.setViewportSize({width:390,height:844});page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 for(const [current,path] of [['customer','/cliente/cuenta/'],['restaurant','/restaurantes/'],['courier','/repartidores/']]){
  role=current;console.log('Checking',role);await page.goto(base+path+(nativeUi&&role==='customer'?'#account':''));const fab=page.getByRole('button',{name:'Chat y ayuda; arrastrar para mover'});await fab.waitFor();
  if(nativeUi){if(role==='customer')await page.getByText('Preferencias de notificaciones',{exact:true}).click();await page.getByRole('button',{name:'Activar notificaciones de Android',exact:true}).click();await page.getByRole('button',{name:'Desactivar notificaciones',exact:true}).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await page.getByRole('button',{name:'Desactivar notificaciones',exact:true}).click();await page.getByRole('button',{name:'Activar notificaciones de Android',exact:true}).waitFor();console.log('Native consent UI verified:',role);}
  if(process.env.DVOLADA_TEST_BRANDING){await page.waitForFunction(role=>[...document.querySelectorAll('img[data-dvolada-brand]')].some(img=>img.dataset.dvoladaBrand===role&&img.complete&&img.naturalWidth>0&&img.getBoundingClientRect().width>0&&img.getBoundingClientRect().height>0),role);const logo=page.locator('img[data-dvolada-brand="'+role+'"]').first();assert.match(await logo.getAttribute('src'),new RegExp('/branding/v1.0.2/'+role+'-logo\\.webp$'));assert.equal(await logo.evaluate(img=>getComputedStyle(img).objectFit),'contain');}
  if(process.env.DVOLADA_TEST_BRANDING)assert.equal(await page.getByRole('button',{name:'Actualizar más tarde',exact:true}).count(),0,'Branding must not cause a permanent stale-build banner');
  const initial=await fab.boundingBox();await page.mouse.move(initial.x+28,initial.y+28);await page.mouse.down();await page.mouse.move(65,160,{steps:12});await page.mouse.up();
  assert.equal(await page.getByRole('dialog',{name:'Chat y ayuda',exact:true}).count(),0,'A drag must not open the panel');
  const moved=await fab.boundingBox();assert.equal(Math.round(moved.width),56);assert.equal(Math.round(moved.height),56);assert.ok(moved.y<initial.y-30);
  await fab.click();const panel=page.getByRole('dialog',{name:'Chat y ayuda',exact:true});await panel.waitFor();
  const choices=panel.locator('.dv-comms-list>button');assert.equal(await choices.count(),2);
  await choices.first().click();await page.getByRole('button',{name:'Enviar mensaje',exact:true}).waitFor();await page.getByLabel('Mensaje',{exact:true}).fill('Mensaje de prueba '+role);await page.getByRole('button',{name:'Enviar mensaje',exact:true}).click();await page.getByText('Mensaje de prueba '+role,{exact:true}).waitFor();
  await page.getByRole('button',{name:'Cerrar conversación',exact:true}).click();await fab.click();await panel.getByRole('button',{name:'Reportar fallo',exact:true}).click();
  await panel.getByLabel('¿Qué problema tenés?').selectOption('other');const submit=panel.getByRole('button',{name:'Enviar reporte',exact:true});assert.equal(await submit.isDisabled(),true);
  await panel.getByLabel('Describí el problema').fill('La ventana no abre correctamente en '+role+'.');await submit.click();
  if(role==='customer'){await panel.getByRole('alert').waitFor();await submit.click();assert.equal(keys[0],keys[1],'Retry must keep its idempotency key');}
  await panel.getByText('Reporte recibido',{exact:false}).waitFor();
  await panel.getByRole('button',{name:'Cerrar chat y ayuda'}).click();
 }
 console.log('Reports and chats verified for three apps');role='admin';await page.goto(base+'/cuenta?panel=control'+(process.env.DVOLADA_TEST_CONTROL_NATIVE?'&native=1.0.3':''));if(process.env.DVOLADA_TEST_CONTROL_NATIVE){const link=page.getByRole('region',{name:'Vincular Dvolada Control'});await link.waitFor();await link.getByLabel('Código de vinculación').fill('INVALIDO');await link.getByRole('button',{name:'Entrar a Control',exact:true}).click();await link.getByRole('alert').getByText('El código venció',{exact:false}).waitFor();await link.getByLabel('Código de vinculación').fill(pairingCode);await link.getByRole('button',{name:'Entrar a Control',exact:true}).click();}
 await page.getByRole('button',{name:'Fallos de apps',exact:true}).click();await page.getByRole('region',{name:'Fallos de las aplicaciones'}).waitFor();if(process.env.DVOLADA_TEST_BRANDING)await page.waitForFunction(()=>[...document.querySelectorAll('img[data-dvolada-brand="control"]')].some(img=>img.complete&&img.naturalWidth>0));await page.locator('.dv-app-report').first().waitFor();assert.equal(await page.locator('.dv-app-report').count(),3);
 if(process.env.DVOLADA_TEST_CONTROL_NATIVE){await page.goto(base+'/cuenta?panel=control');await page.getByRole('button',{name:'Mi acceso',exact:true}).click();await page.getByRole('button',{name:'Generar código para Android',exact:true}).click();await page.getByText(pairingCode,{exact:false}).waitFor();assert.equal(await page.getByRole('region',{name:'Vincular Dvolada Control'}).count(),0);console.log('PASS: native Control pairing rejects an invalid code, opens the authorized panel and issues a ticket from browser security settings.');}
 assert.equal(reports.length,3);assert.equal(messages.length,3);assert.ok(chatCount>=6);assert.deepEqual(errors,[]);
 console.log('PASS: three role apps, six chat choices, movable fixed-size button, reports, same-key retry and Control queue. Browser runtime:',app?'Electron':'Chromium');
}finally{if(app){const process=app.process(),closed=app.close();await Promise.race([closed,new Promise(r=>setTimeout(r,5000))]);if(process.exitCode===null)process.kill();}await browser?.close();await new Promise(r=>server.close(r));if(temp)await rm(temp,{recursive:true,force:true});}
