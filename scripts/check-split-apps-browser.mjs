import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import worker from '../dist/qa-worker.mjs';
const host='dvolada-qa.dvoladanexora.workers.dev';
const server=createServer(async(req,res)=>{
 try{
  if(req.url.startsWith('/api/')){res.writeHead(401,{'content-type':'application/json'}).end(JSON.stringify({error:'SESSION_REQUIRED'}));return;}
  const request=new Request('https://'+host+req.url,{method:req.method,headers:req.headers});
  const response=await worker.fetch(request,{DVOLADA_QA_HOST:host},{});
  const headers=Object.fromEntries(response.headers);
  if(headers.location)headers.location=new URL(headers.location).pathname+new URL(headers.location).search;
  res.writeHead(response.status,headers);
  if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
 }catch{res.writeHead(500).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const launch=()=>chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=disabled','--no-zygote','--single-process']});
const browser=await launch();
let offlineBrowser=null;
const identity=(role,staffRole,extras={})=>({user:{id:'subject',displayName:'Cuenta ficticia',role,...extras},restaurants:staffRole?[{restaurant_id:'sample-restaurant',name:'Restaurante ficticio',staff_role:staffRole}]:[]});
try{
const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
let actor=null;
const hits=[];
let pending=false,reported=false;
const pinAttempts=[];
const delivery={id:'2754ab81-8654-44fd-802f-77768fd360ce',orderNumber:'DV-SYNTHETIC',restaurantName:'Restaurante ficticio',status:'En camino',courierResponse:'accepted',version:3};
await ctx.route('**/*',route=>{
 const url=new URL(route.request().url());
 if(url.origin!==base)return route.abort();
 const path=url.pathname;
 if(!path.startsWith('/api/')&&path!=='/push-config')return route.continue();
 const method=route.request().method();
 hits.push([path,method]);
 const send=(json,status=200)=>route.fulfill({status,json});
 if(path==='/api/v1/auth/client/config')return send({enabled:true,commercial:true,publicAuth:false});
 if(path==='/api/v1/auth/me')return actor?send(actor):send({error:'SESSION_REQUIRED'},401);
 if(path==='/api/v1/customer/courier-application'){
   if(method==='POST')pending=true;
   return send({requested:pending,status:pending?'pending':'none'});
 }
 if(path==='/api/v1/auth/logout')return route.fulfill({status:204});
 if(path==='/api/v1/courier/orders')return send({profile:{available:false,capacity:3},orders:delivery.status==='Entregado'?[]:[delivery],available:[]});
 if(path==='/api/v1/courier/orders/'+delivery.id+'/deliver'){
  assert.equal(method,'POST');
  const {pin,expectedVersion}=route.request().postDataJSON();
  assert.equal(expectedVersion,delivery.version);
  assert.match(route.request().headers()['idempotency-key'],/^[0-9a-f-]{36}$/);
  pinAttempts.push(route.request().headers()['idempotency-key']);
  if(pin==='000001')return send({error:'PIN_INVALID'},403);
  assert.equal(pin,'000002');
  if(pinAttempts.length===2)return send({error:'TEMPORARY_ERROR'},503);
  delivery.status='Entregado';
  return send({order:{status:'Entregado'}});
 }
 if(path==='/api/v1/courier/orders/'+delivery.id+'/incident'){
  assert.equal(method,'POST');
  assert.deepEqual(route.request().postDataJSON(),{reason:'address_not_found'});
  reported=true;
  return send({received:true},201);
 }
 if(path.includes('/restaurant/'))return send({orders:[],couriers:[],products:[],onlineState:'open'});
 return send({restaurants:[],orders:[],ids:[],campaigns:[],products:[]});
});
const page=await ctx.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.stack));
const go=async(path,id)=>{actor=id;hits.length=0;await page.goto(base+path);};
const roleMenu=()=>page.getByRole('navigation',{name:'Paneles autorizados'});
const forbidden=()=>page.getByRole('heading',{name:'Esta cuenta no tiene acceso a esta aplicación'});
await go('/cliente/',null);
await page.getByRole('button',{name:'Crear cuenta',exact:true}).waitFor();
assert.equal(await page.title(),'Dvolada Cliente');
assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/cliente/manifest.webmanifest');
await page.getByRole('button',{name:'Crear cuenta',exact:true}).click();
await page.waitForURL(u=>u.pathname==='/cliente/cuenta/'&&u.searchParams.get('mode')==='register');
await go('/restaurantes/?intent=courier&mode=recover',null);
await page.getByRole('heading',{name:'Activar mi cuenta'}).waitFor();
await page.getByLabel('Código de activación').waitFor();
assert.equal(await page.getByRole('button',{name:'Crear cuenta',exact:true}).count(),0);
await go('/restaurantes/',identity('customer'));
await page.getByRole('button',{name:'Iniciar sesión',exact:true}).waitFor();
assert.equal(await roleMenu().count(),0);
assert.equal(hits.some(([p])=>p.includes('/customer/')||p.includes('/restaurant/')||p.includes('/courier/')),false);
await go('/restaurantes/',identity('customer','owner',{privilegedPasskey:true,sessionAudience:'restaurant'}));
await page.getByRole('heading',{name:'Centro de pedidos'}).waitFor();
await page.getByRole('button',{name:'Perfil y personal'}).waitFor();
assert.equal(await roleMenu().count(),0);
assert.equal(hits.some(([p])=>p.includes('/catalog/')||p.includes('/customer/')||p.includes('/admin/')),false);
await go('/restaurantes/',identity('customer','kitchen',{sessionAudience:'restaurant'}));
await page.getByRole('heading',{name:'Pantalla de cocina'}).waitFor();
assert.equal(await page.getByRole('button',{name:'Perfil y personal'}).count(),0);
await go('/repartidores/?mode=login',identity('customer'));
await page.getByRole('region',{name:'Afiliación de repartidores'}).waitFor();
await page.getByRole('button',{name:'Solicitar acceso de repartidor'}).waitFor();
await page.getByLabel('Teléfono o WhatsApp (+504)').fill('99999999');
await page.getByLabel('Zona de cobertura').fill('Centro ficticio');
await page.getByRole('button',{name:'Solicitar acceso de repartidor'}).click();
await page.getByText('Solicitud recibida.',{exact:false}).waitFor();
assert.equal(hits.some(([p])=>p.startsWith('/api/v1/courier/')||p.startsWith('/api/v1/catalog/')||p==='/api/v1/customer/orders'),false);
await page.getByRole('button',{name:'Salir',exact:true}).click();
await page.getByRole('heading',{name:'Dvolada Repartidores'}).waitFor();
assert.equal(new URL(page.url()).pathname,'/repartidores/');
await go('/repartidores/?intent=restaurant',identity('courier'));
await page.getByRole('heading',{name:'Mis pedidos',exact:true}).waitFor();
assert.equal(await roleMenu().count(),0);
assert.equal(await page.getByRole('region',{name:'Afiliación de repartidores'}).count(),0);
await page.getByRole('button',{name:'Reportar un problema'}).click();
assert.deepEqual(await page.getByRole('radio').evaluateAll(nodes=>nodes.map(n=>n.labels[0].textContent.trim())),
 ['No encuentro la dirección','El cliente no responde','Problema con el pedido']);
await page.getByRole('radio',{name:'No encuentro la dirección'}).check();
await page.getByRole('button',{name:'Enviar reporte'}).click();
await page.getByText('Reporte recibido por Dvolada Control. El pedido sigue activo.').waitFor();
assert.equal(reported,true);
assert.equal(await page.getByText('En camino',{exact:true}).count(),1);
assert.equal(await page.getByRole('button',{name:'Pedir PIN',exact:true}).count(),0);
delivery.status='En ubicación';
await page.reload();
const askPin=page.getByRole('button',{name:'Pedir PIN',exact:true});
const pinDialog=page.getByRole('dialog',{name:'Confirmar entrega'});
const pinField=pinDialog.getByLabel('PIN del cliente');
await askPin.click();
await pinDialog.waitFor();
assert.equal(await pinField.getAttribute('type'),'password');
assert.equal(await pinField.inputValue(),'');
await pinField.fill('123');
assert.equal(await pinDialog.getByRole('button',{name:'Confirmar entrega',exact:true}).isEnabled(),false);
await page.keyboard.press('Escape');
assert.equal(pinAttempts.length,0);
assert.equal(await pinDialog.count(),0);
assert.equal(await askPin.evaluate(node=>document.activeElement===node),true);
await askPin.click();
await pinField.fill('000001');
await pinDialog.getByRole('button',{name:'Confirmar entrega',exact:true}).click();
await pinDialog.getByRole('alert').filter({hasText:'El PIN no coincide'}).waitFor();
assert.equal(await pinField.inputValue(),'');
await pinField.fill('000002');
await pinDialog.getByRole('button',{name:'Confirmar entrega',exact:true}).click();
await pinDialog.getByRole('alert').filter({hasText:'No se confirmó la entrega'}).waitFor();
await pinDialog.getByRole('button',{name:'Confirmar entrega',exact:true}).click();
await pinDialog.waitFor({state:'hidden'});
assert.equal(await askPin.count(),0);
assert.equal(pinAttempts.length,3);
assert.notEqual(pinAttempts[0],pinAttempts[1]);
assert.equal(pinAttempts[1],pinAttempts[2]);


await go('/cliente/cuenta/?intent=courier',identity('courier'));
await forbidden().waitFor();
assert.equal(hits.some(([p])=>p.startsWith('/api/v1/courier/')||p.startsWith('/api/v1/restaurant/')),false);
await go('/cliente/cuenta/',identity('customer'));
await page.locator('.dv-sidebar').waitFor({state:'attached'});
assert.equal(await page.title(),'Dvolada Cliente');
assert.equal(await page.getByText('Trabajá como repartidor',{exact:true}).count(),0);
assert.equal(await roleMenu().count(),0);
await go('/restaurantes/',identity('platform_admin','owner',{googleAdmin:true}));
await page.getByRole('button',{name:'Iniciar sesión',exact:true}).waitFor();
assert.equal(await page.getByRole('heading',{name:'Centro de pedidos'}).count(),0);
await go('/cuenta/',identity('customer','owner'));
await roleMenu().waitFor();
assert.deepEqual(errors,[]);
console.log("Roles and entrypoints verified.");
offlineBrowser=await launch();
const offline=await offlineBrowser.newContext({viewport:{width:390,height:844}});
for(const [path,title] of [['/cliente/','Dvolada Cliente'],['/restaurantes/','Dvolada Restaurantes'],['/repartidores/','Dvolada Repartidores']]){
 const p=await offline.newPage();
 await p.goto(base+path);
 await p.waitForFunction(async scope=>{const reg=await navigator.serviceWorker.ready;return new URL(reg.scope).pathname===scope&&Boolean(navigator.serviceWorker.controller);},path);
 console.log("App worker active: "+path);await offline.setOffline(true);
 const pageReload=await p.reload();
 assert.equal(pageReload.status(),200);
 assert.equal(await p.title(),title);
 await offline.setOffline(false);
 await p.close();
}
console.log('PASS: 11 packaged-worker synthetic route/persona scenarios including invitation, blocked roles, owner/kitchen, courier application/sign-out/approved, customer, admin denial and legacy multi-role compatibility.');
}finally{await offlineBrowser?.close();await browser.close();await new Promise(resolve=>server.close(resolve));}
