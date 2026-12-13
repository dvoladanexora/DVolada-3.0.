import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const types={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json',json:'application/json'};
const root=new URL('../dist/',import.meta.url);
const server=createServer(async(req,res)=>{
 try{
  let name=new URL(req.url,'http://localhost').pathname.slice(1);if(name.endsWith('/')||!name)name+='index.html';
  const body=await readFile(new URL(name,root));res.writeHead(200,{'content-type':types[name.split('.').at(-1)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=disabled','--no-zygote','--single-process']});
const keys=[],pinCalls=[],errors=[];
let role='customer',offered=false,closed=false;
const id='3350c5ab-f52c-468e-8cca-602068da6441',resId='e15caffb-65b4-4acc-ab91-121221c19780';
const order={id,orderNumber:'DV-QA',restaurantId:resId,restaurantName:'Negocio ficticio',deliveryMethod:'delivery',totalMinor:12000,status:'En ubicación',version:3,courierResponse:'accepted'};
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url()),path=url.pathname;
  if(url.origin!==base)return r.abort();
  if(!path.startsWith('/api/')&&path!=='/push-config')return r.continue();
  const send=(json,status=200)=>r.fulfill({status,json});
  if(path.endsWith('/auth/client/config'))return send({enabled:true,commercial:true,publicAuth:true});
  if(path.endsWith('/auth/me'))return send(role==='customer'?{user:{id:'a',role:'customer',displayName:'Cliente ficticio'},restaurants:[]}:
   {user:{id:'b',role:'customer',sessionAudience:'restaurant',displayName:'Administrador ficticio'},restaurants:[{restaurant_id:resId,name:'Negocio ficticio',staff_role:'owner'}]});
  if(path==='/api/v1/customer/orders')return send({orders:[{...order,status:closed?'Entregado':'En ubicación'}]});
  if(path==='/api/v1/customer/orders/'+id+'/pin'){
   pinCalls.push(path);return send({deliveryPin:closed?null:'123456'});
  }
  if(path==='/api/v1/restaurant/orders/'+id+'/assign-available'){
   assert.equal(r.request().method(),'PATCH');
   assert.equal(r.request().headers()['x-restaurant-id'],resId);
   assert.deepEqual(r.request().postDataJSON(),{expectedVersion:3});
   keys.push(r.request().headers()['idempotency-key']);
   if(keys.length===1)return send({error:'NO_COURIER_AVAILABLE'},409);
   offered=true;return send({order:{...order,version:4,courierResponse:'offered',courierId:'courier-test'}});
  }
  if(path==='/api/v1/restaurant/orders')return send({orders:[{...order,status:'Listo',courierResponse:offered?'offered':'unassigned',courierId:offered?'courier-test':null}]});
  if(path==='/api/v1/restaurant/couriers')return send({couriers:[{id:'courier-test',name:'Repartidor ficticio',active_orders:0,max_orders:2}]});
  return send({restaurants:[],campaigns:[],products:[],favorites:[],enabled:false});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 const enterCustomer=async()=>{
  await page.goto(base+'/cliente/cuenta/');
  await page.getByRole('navigation',{name:'Navegación principal móvil'}).getByRole('button',{name:'Pedidos',exact:true}).click();
 };
 await enterCustomer();
 const show=page.getByRole('button',{name:'Ver PIN',exact:true});
 await show.waitFor();assert.equal(pinCalls.length,0);
 await show.click();
 const dialog=page.getByRole('dialog',{name:'PIN de entrega'});
 await dialog.getByText('123456',{exact:true}).waitFor();
 assert.equal(pinCalls.length,1);
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 await page.getByText('123456',{exact:true}).waitFor({state:'detached'});
 await show.click();
 await dialog.getByText('123456',{exact:true}).waitFor();
 await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
 closed=true;await enterCustomer();
 await page.getByRole('tab',{name:'Historial de pedidos'}).click();
 await page.getByText('Orden DV-QA',{exact:true}).waitFor();
 assert.equal(await show.count(),0);
 role='restaurant';
 await page.goto(base+'/restaurantes/');
 const offer=page.getByRole('button',{name:'Ofrecer a disponibles'});
 await offer.waitFor();
 await page.getByLabel('Elegir repartidor').selectOption('courier-test');
 assert.equal(await page.getByRole('button',{name:'Asignar manualmente'}).isEnabled(),true);
 await offer.click();
 await page.getByText('No hay repartidores disponibles con espacio.',{exact:false}).waitFor();
 await offer.click();
 await page.getByText('Oferta enviada. Esperá a que el repartidor la acepte.').waitFor();
 assert.equal(keys.length,2);
 assert.equal(keys[0],keys[1]);
 assert.match(keys[0],/^[a-f0-9-]{36}$/);
 assert.deepEqual(errors,[]);
 console.log('PASS: ventana PIN privada cliente, sin lectura hasta abrir ni PIN de pedidos entregados; oferta a disponibles con reintento, y asignación manual en paralelo.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
