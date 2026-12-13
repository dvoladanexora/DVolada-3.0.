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
const id='delivery-test', order={id,orderNumber:'17',status:'En camino',version:4,courierResponse:'accepted',
 restaurantName:'Café de prueba',pickupAddress:'Parque de prueba',deliveryAddress:'Barrio de prueba',deliveryMethod:'delivery',totalMinor:15000};
const writes=[],reads=[],tileRequests=[];
let point=null,actor='courier';
const ctx=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'});
try{
 await ctx.addInitScript(()=>{
  let listener;
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
   watchPosition(fn){listener=fn;return 1},clearWatch(){listener=null}
  }});
  window.testGps=()=>{listener?.({coords:{latitude:14.07,longitude:-87.19,accuracy:16},timestamp:Date.now()})};
 });
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url()),path=url.pathname;
  if(url.hostname==='tile.openstreetmap.org'){
   tileRequests.push(path);return r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2X8AAAAASUVORK5CYII=','base64')});
  }
  if(url.origin!==base)return r.abort();
  if(!path.startsWith('/api/')&&path!=='/push-config')return r.continue();
  const send=(json,status=200)=>r.fulfill({status,json});
  if(path.endsWith('/auth/client/config'))return send({enabled:true,commercial:true,publicAuth:true,orderTracking:true});
  if(path.endsWith('/auth/me'))return send({user:{id:actor,displayName:'Cuenta de prueba',role:actor},restaurants:[]});
  if(path==='/api/v1/courier/orders')return send({orders:[order],profile:{available:true,capacity:2},available:[]});
  if(path==='/api/v1/customer/orders')return send({orders:[order]});
  if(path==='/api/v1/courier/orders/'+id+'/location'){
   if(r.request().method()==='DELETE'){writes.push('stop');point=null;return send({location:null})}
   assert.equal(r.request().method(),'POST');const body=r.request().postDataJSON();
   assert.ok(Number.isInteger(body.capturedAt));
   writes.push('point');point={...body,updatedAt:body.capturedAt};return send({ok:true});
  }
  if(path==='/api/v1/customer/orders/'+id+'/location'){reads.push('read');return send({location:point})}
  return send({products:[],restaurants:[],campaigns:[],orders:[],favorites:[],enabled:false});
 });
 const page=await ctx.newPage();
 await page.goto(base+'/repartidores/');
 const start=page.getByRole('button',{name:'Compartir ubicación con el cliente'});
 await start.waitFor();
 await page.evaluate(()=>window.testGps());assert.deepEqual(writes,[]);
 await start.click();await page.evaluate(()=>window.testGps());
 await page.getByText('Ubicación compartida.',{exact:false}).waitFor();
 await page.evaluate(()=>window.testGps());assert.deepEqual(writes,['point']);
 await page.getByRole('button',{name:'Dejar de compartir'}).click();
 await page.getByText('Dejaste de compartir tu ubicación.').waitFor();
 assert.deepEqual(writes,['point','stop']);assert.equal(point,null);
 actor='customer';await page.goto(base+'/cliente/cuenta/');
 await page.locator('.dv-sidebar').waitFor({state:'attached'});
 await page.getByRole('navigation',{name:'Navegación principal móvil'}).getByRole('button',{name:'Pedidos',exact:true}).click();
 const summary=page.getByText('Seguir mi pedido',{exact:true});
 await summary.waitFor();assert.deepEqual(reads,[]);
 await summary.click();
 await page.getByText('Aún no hay una ubicación reciente del repartidor.').waitFor();
 assert.equal(tileRequests.length,0);
 await summary.click();
 point={latitude:14.07,longitude:-87.19,accuracy:16,updatedAt:Math.floor(Date.now()/1000)-54};
 await summary.click();
 await page.getByRole('region',{name:'Mapa de la última ubicación del repartidor'}).waitFor();
 assert.match(await page.locator('.dv-track-box [role=status]').innerText(),/Última ubicación hace/);
 await page.locator('.dv-track-map img').first().waitFor();
 assert.ok(tileRequests.length>0);
 assert.ok(tileRequests.every(p=>/^\/\d+\/\d+\/\d+\.png$/.test(p)));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await summary.click();
 await page.locator('.dv-track-map').waitFor({state:'detached'});
 console.log('PASS: consentimiento y parada GPS, límites, mapa sin coordenadas exactas al proveedor, última ubicación y no consulta antes de abrir.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
