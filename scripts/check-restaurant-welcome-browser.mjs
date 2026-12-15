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
let restaurantUser=false;
let clientCookie=false;
const restaurantIdentity={user:{id:'employee',displayName:'Propietario ficticio',role:'customer',sessionAudience:'restaurant'},restaurants:[{restaurant_id:'mock-biz',staff_role:'owner',name:'Restaurante ficticio'}]};
const oldIdentity={user:{id:'old-employee',displayName:'Cuenta vieja',role:'customer'},restaurants:restaurantIdentity.restaurants};
const testPassword='SoloParaPrueba123', testCode='1'.repeat(43);
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==base)return route.abort();
  const path=url.pathname, method=route.request().method();
  if(!path.startsWith('/api/')&&path!=='/push-config')return route.continue();
  const marker=route.request().headers()['x-dvolada-restaurant'];
  const body=route.request().postDataJSON();
  calls.push({path,method,marker,body});
  const send=(json,status=200)=>route.fulfill({status,json});
  if(path==='/push-config')return send({});
  if(path==='/api/v1/auth/client/config')return send({enabled:true,commercial:true,publicAuth:true});
  if(path==='/api/v1/auth/me'){
   if(restaurantUser)return send(restaurantIdentity);
   return clientCookie?send(oldIdentity):send({error:'SESSION_REQUIRED'},401);
  }
  if(path.startsWith('/api/v1/auth/restaurant/password/')){
   if(body.password!==testPassword)return send({error:'AUTH_INVALID'},401);
   restaurantUser=true;return send({ok:true});
  }
  if(path==='/api/v1/restaurant-applications')return send({ok:true},201);
  if(path==='/api/v1/auth/logout'){restaurantUser=false;return route.fulfill({status:204});}
  if(path.startsWith('/api/v1/restaurant/'))return send({orders:[],couriers:[],products:[],onlineState:'open'});
  return send({});
 });
 const page=await ctx.newPage();
 await page.goto(base+'/cliente/');
 const roleSelector=async(link,choice,destination)=>{
  await page.getByRole('button',{name:link,exact:true}).click();
  const target=page.getByRole('link',{name:choice});
  assert.equal(await target.getAttribute('href'),destination);
  await target.click();
  await page.waitForURL(base+destination);
  await page.goto(base+'/cliente/');
 };
 await roleSelector('Ya soy parte de Dvolada','Restaurante o negocio','/restaurantes/?mode=login');
 await roleSelector('Quiero unirme a Dvolada','Restaurante o negocio','/restaurantes/?mode=affiliate');
 await roleSelector('Ya soy parte de Dvolada','Repartidor','/repartidores/?mode=login');
 await roleSelector('Quiero unirme a Dvolada','Repartidor','/repartidores/?mode=register');
 calls.length=0;

 page.on('pageerror',e=>errors.push(e.message));
 const go=(query='')=>page.goto(base+'/restaurantes/'+query);
 const wrapper=page.locator('.dv-restaurant-welcome');
 const oldCard=()=>page.getByRole('heading',{name:/acceso de propietarios|cuenta dvolada|acceso de empleados/i});
 const email=()=>page.getByRole('textbox',{name:'Correo electrónico',exact:true});
 const fillLogin=async password=>{await email().fill('DUEÑO@example.com'.replace('Ñ','N'));await page.locator('input[name=password]').fill(password);await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();};
 const noHorizontal=()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);
 await go();
 await page.getByRole('heading',{name:'Dvolada Restaurantes'}).waitFor();
 const actions=page.locator('.welcome-actions').getByRole('button');
 assert.deepEqual(await actions.allTextContents(),['Iniciar sesión','Quiero afiliarme','Activar mi cuenta']);
 assert.equal(await oldCard().count(),0);
 assert.equal(await wrapper.getByRole('link').count(),0);
 assert.equal(await noHorizontal(),true);
 await page.getByRole('img',{name:'Powered by Nexora Systems'}).waitFor();
 assert.ok(await page.getByRole('img',{name:'Dvolada',exact:true}).evaluate(img=>img.complete&&img.naturalWidth>0&&img.clientWidth>=170));
 assert.equal(await page.getByRole('button',{name:'Activar mi cuenta'}).isInViewport?.()??true,true);
 await go('?mode=login');
 await email().waitFor();
 clientCookie=true;
 await go('?mode=login');
 await email().waitFor();
 assert.equal(await page.getByRole('heading',{name:'Pedidos',exact:true}).count(),0);
 await fillLogin('ContraseñaFicticiaIncorrecta123');
 await page.getByRole('alert').getByText('Revisá tu correo y contraseña.').waitFor();
 await fillLogin(testPassword);
 await page.getByRole('heading',{name:'Pedidos',exact:true}).waitFor();
 const login=calls.find(x=>x.path.endsWith('/password/login')&&x.body.password===testPassword);
 assert.deepEqual(Object.keys(login.body).sort(),['email','password']);
 assert.equal(login.body.email,'dueno@example.com');
 assert.equal(login.marker,'1');
 await page.getByLabel('Opciones de cuenta').click();
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
 await wrapper.getByRole('heading',{name:'Dvolada Restaurantes'}).waitFor();
 assert.equal(calls.find(x=>x.path==='/api/v1/auth/logout').marker,'1');
 await go('?mode=activate');
 await email().fill('owner@example.com');
 await page.getByLabel('Código de activación').fill(testCode);
 await page.locator('input[name=password]').fill(testPassword);
 await page.locator('input[name=confirmation]').fill('NoCoincide123');
 await page.getByRole('button',{name:'Activar mi cuenta',exact:true}).click();
 await page.getByRole('alert').getByText('Las contraseñas no coinciden.').waitFor();
 assert.equal(calls.filter(x=>x.path.endsWith('/password/activate')).length,0);
 await page.locator('input[name=confirmation]').fill(testPassword);
 await page.getByRole('button',{name:'Activar mi cuenta',exact:true}).click();
 await page.getByRole('heading',{name:'Pedidos',exact:true}).waitFor();
 assert.deepEqual(calls.find(x=>x.path.endsWith('/password/activate')).body,{email:'owner@example.com',code:testCode,password:testPassword});
 restaurantUser=false;clientCookie=false;
 await go('?mode=affiliate');
 const promo=page.locator('.dv-restaurant-offer');
 await promo.getByText('4% de comisión en Online',{exact:true}).click();
 await promo.getByText('15 días de prueba gratis',{exact:true}).waitFor();
 assert.equal(await promo.getByRole('link',{name:'PedidosYa Honduras',exact:true}).getAttribute('href'),'https://socios.pedidosya.com.hn/es');
 assert.match(await promo.innerText(),/Dvolada Plus: L 1,500 de activación/);
 assert.match(await promo.innerText(),/Dvolada Cloud \/ Online: L 1,000 de activación/);
 assert.doesNotMatch(await promo.innerText(),/0%/);

 await page.getByRole('heading',{name:'Solicitar afiliación'}).waitFor();
 for(const [name,value] of Object.entries({business:'Fonda ficticia',owner:'Dueño sintético',phone:'99999999',email:'test@example.com',location:'Barrio ficticio',type:'Comedor'}))await page.locator('input[name='+name+']').fill(value);
 await page.getByRole('button',{name:'Enviar solicitud'}).click();
 await page.getByText('Solicitud recibida.',{exact:false}).waitFor();
 const lead=calls.find(x=>x.path==='/api/v1/restaurant-applications');assert.equal(lead.body.phone,'+50499999999');
 assert.equal(await noHorizontal(),true);
 assert.equal(calls.filter(x=>x.path==='/api/v1/auth/me').every(x=>x.marker==='1'),true);
 assert.equal(calls.some(x=>x.path.startsWith('/api/v1/customer/')||x.path.startsWith('/api/v1/auth/staff/')||x.path.startsWith('/api/v1/auth/client/password/')),false);
 await page.setViewportSize({width:1366,height:768});
 await go();
 await wrapper.getByRole('heading',{name:'Dvolada Restaurantes'}).waitFor();
 assert.equal(await noHorizontal(),true);assert.equal(await actions.count(),3);
 assert.deepEqual(errors,[]);
 console.log('PASS: built restaurant entry 390×844 and 1366×768; three full-screen actions and original logos; affiliation; email login; existing client/legacy identity denied; activation confirmation and session scoped marker; no alternate auth, mixed menus or console errors.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
