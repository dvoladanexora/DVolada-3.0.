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
const calls=[],errors=[];
let actor=null,decision='none';
const identity=(role,restaurants=[])=>({user:{id:'same',displayName:'Cuenta de prueba',role},restaurants});
const applicant=identity('customer'),approved=identity('courier'),admin=identity('platform_admin');
const mockStaff=identity('customer',[{restaurant_id:'r',staff_role:'owner',name:'No debe mostrarse'}]);
const password='PruebaFicticia123';
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==base)return route.abort();
  const path=url.pathname,method=route.request().method();
  if(!path.startsWith('/api/')&&path!=='/push-config')return route.continue();
  const body=route.request().postDataJSON();calls.push({path,method,body,staff:route.request().headers()['x-dvolada-restaurant']});
  const send=(json,status=200)=>route.fulfill({status,json});
  if(path==='/api/v1/auth/client/config')return send({enabled:true,commercial:true,publicAuth:true});
  if(path==='/api/v1/auth/me')return actor?send(actor):send({error:'SESSION_REQUIRED'},401);
  if(path==='/api/v1/auth/client/password/login'){if(body.password!==password)return send({error:'AUTH_INVALID'},401);actor=approved;return send({ok:true})}
  if(path==='/api/v1/auth/client/password/register'){actor=applicant;return send({recovery:'1'.repeat(43)})}
  if(path==='/api/v1/auth/logout'){actor=null;return route.fulfill({status:204})}
  if(path==='/api/v1/customer/courier-application'){
   if(actor===approved)return send({error:'ROLE_FORBIDDEN'},403);
   if(method==='POST')decision='pending';
   return send({requested:decision==='pending',status:decision});
  }
  if(path==='/api/v1/courier/orders')return send({profile:{available:false,capacity:3},orders:[],available:[]});
  return send({orders:[],history:[],rows:[]});
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const go=(query='')=>page.goto(base+'/repartidores/'+query);
 const main=page.locator('.dv-courier-welcome');
 const actions=main.locator('.welcome-actions').getByRole('button');
 const noHorizontal=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 await go('?intent=restaurant');
 await main.getByRole('heading',{name:'Dvolada Repartidores'}).waitFor();
 assert.deepEqual(await actions.allTextContents(),['Iniciar sesión','Quiero ser repartidor','Recuperar acceso']);
 assert.equal(await main.getByRole('link').count(),0);
 assert.equal(await noHorizontal(),true);
 await main.getByRole('img',{name:'Powered by Nexora Systems'}).waitFor();
 assert.ok(await main.getByRole('img',{name:'Dvolada',exact:true}).evaluate(img=>img.complete&&img.naturalWidth>0));
 await actions.filter({hasText:'Recuperar acceso'}).click();
 await main.getByRole('heading',{name:'Recuperar acceso',exact:true}).waitFor();
 assert.equal(await page.getByLabel('Código de recuperación o invitación').isVisible(),false);
 await page.getByText('Tengo un código de invitación o uso llave de acceso').click();
 await page.getByLabel('Código de recuperación o invitación').waitFor();
 await go('?mode=login');
 await page.locator('input[name=login]').fill('reparto');
 await page.locator('input[name=password]').fill(password);
 await page.getByRole('button',{name:'Ingresar',exact:true}).click();
 await page.getByRole('heading',{name:'Mis pedidos',exact:true}).waitFor();
 assert.equal(await page.getByRole('navigation',{name:'Paneles autorizados'}).count(),0);
 await page.getByRole('button',{name:'Salir',exact:true}).click();
 await main.getByRole('heading',{name:'Dvolada Repartidores'}).waitFor();
 assert.equal(new URL(page.url()).pathname,'/repartidores/');
 await go('?mode=register');
 for(const [name,value] of Object.entries({name:'Persona ficticia',phone:'99999999',login:'aspirante',password,confirm:password}))await page.locator('input[name='+name+']').fill(value);
 await page.getByRole('button',{name:'Crear mi cuenta'}).click();
 await page.getByRole('button',{name:'Solicitar acceso de repartidor'}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'Mis pedidos',exact:true}).count(),0);
 await page.getByLabel('Teléfono o WhatsApp (+504)').fill('99999999');
 await page.getByLabel('Zona de cobertura').fill('Centro ficticio');
 await page.getByRole('button',{name:'Solicitar acceso de repartidor'}).click();
 await page.getByText('Solicitud recibida.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'Mis pedidos',exact:true}).count(),0);
 assert.equal(calls.filter(c=>c.path==='/api/v1/courier/orders').every(c=>c.method==='GET'),true);
 decision='rejected';await go();await page.getByText('Tu solicitud anterior fue rechazada.',{exact:false}).waitFor();
 actor=mockStaff;await go();await page.getByRole('heading',{name:'Esta cuenta no tiene acceso a esta aplicación'}).waitFor();
 actor=admin;await go();await page.getByRole('heading',{name:'Esta cuenta no tiene acceso a esta aplicación'}).waitFor();
 actor=null;await page.setViewportSize({width:1366,height:768});await go();
 await main.getByRole('heading',{name:'Dvolada Repartidores'}).waitFor();assert.equal(await actions.count(),3);assert.equal(await noHorizontal(),true);
 assert.equal(calls.some(x=>x.staff||x.path.startsWith('/api/v1/restaurant/')||x.path.startsWith('/api/v1/admin/')||x.path.startsWith('/api/v1/catalog/')||x.path==='/api/v1/customer/orders'),false);
 assert.deepEqual(errors,[]);
 console.log('PASS: built Repartidores 390×844 / 1366×768, two major actions with tucked recovery, approved login, recovery controls, applicant submit/pending/reapply, role separation and scoped sign-out.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
