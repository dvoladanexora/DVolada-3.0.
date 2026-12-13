import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const origin='http://127.0.0.1:4196';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4196','--strictPort'],
 {env:{...process.env,VITE_DVOLADA_LIVE_MODE:'true'},stdio:'ignore'});
let browser;
try{
 for(let i=0;i<60;i++){
  try{if((await fetch(origin)).ok)break}catch{}
  await new Promise(resolve=>setTimeout(resolve,150));
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=disabled','--no-zygote','--single-process']});
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 const applicationId='11111111-1111-4111-8111-111111111111',restaurantId='22222222-2222-4222-8222-222222222222';
 const submitted=[],errors=[];
 let application=true,createCount=0,failFirst=true,admin=true;
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin)return route.abort();
  const p=url.pathname;
  if(!p.startsWith('/api/')&&!['/push-config','/health'].includes(p))return route.continue();
  const method=route.request().method(),send=(json,status=200)=>route.fulfill({status,json});
  if(p.endsWith('/auth/me'))return send({user:{id:'test',displayName:'Prueba de Control',role:admin?'platform_admin':'customer',googleAdmin:admin},restaurants:[]});
  if(p.endsWith('/auth/client/config'))return send({enabled:true,commercial:true});
  if(p.endsWith('/restaurant-applications'))return send({applications:application?[{id:applicationId,plan:'PLUS',business_name:'Café ficticio',owner_name:'Prueba de cafetería',email:'cafe@example.test',phone:'+50400000000',business_type:'Café',location:'Pruebas'}]:[],next:null});
  if(p.endsWith('/admin/restaurants')){
   if(method==='POST'){
    createCount++;
    assert.deepEqual(route.request().postDataJSON(),{name:'Negocio nuevo',plan:'ONLINE'});
    return send({restaurant:{id:restaurantId,name:'Negocio nuevo',plan:'ONLINE',subscriptionStatus:'inactive',onlineState:'closed'}},201);
   }
   return send({restaurants:[]}); // Simula lista paginada o todavía no refrescada.
  }
  if(p.endsWith('/admin/restaurant-activation')){
   assert.equal(method,'POST');
   assert.equal(route.request().headers()['x-dvolada-admin'],'1');
   const key=route.request().headers()['idempotency-key'];
   assert.match(key,/^[0-9a-f-]{36}$/);
   const body=route.request().postDataJSON();
   submitted.push({body,key});
   if(body.applicationId){
    assert.deepEqual(body,{applicationId});application=false;
    return send({restaurantId:'33333333-3333-4333-8333-333333333333',email:'cafe@example.test',code:'SYNTHETIC-APP',expiresAt:1797171087},201);
   }
   assert.deepEqual(body,{restaurantId,email:'admin@example.test',displayName:'Persona de prueba'});
   if(failFirst){failFirst=false;return send({error:'UNKNOWN_ERROR'},502)}
   return send({restaurantId,email:body.email,code:'SYNTHETIC-MANUAL',expiresAt:1797171087},201);
  }
  return send({orders:[],restaurants:[],couriers:[],products:[],applications:[],enabled:false,business:0});
 });
 await page.goto(origin+'/cuenta?panel=control');
 const nav=page.getByRole('navigation',{name:'Navegación principal'});
 await nav.getByRole('button',{name:'Afiliados',exact:true}).click();
 const affiliates=page.getByRole('navigation',{name:'Opciones de Afiliados'});
 await affiliates.getByRole('button',{name:'Solicitudes',exact:true}).click();
 await page.getByRole('heading',{name:'Café ficticio',exact:true}).waitFor();
 await page.getByRole('button',{name:'Aprobar y generar código',exact:true}).click();
 const code=page.getByLabel('Código de un solo uso');
 await code.waitFor();
 assert.equal(await code.inputValue(),'SYNTHETIC-APP');
 assert.equal(await page.getByRole('link',{name:'Abrir enlace de activación'}).getAttribute('href'),'/restaurantes/?mode=activate');
 await page.getByRole('button',{name:'Cerrar y ocultar código',exact:true}).click();
 assert.equal(await code.count(),0);
 await page.getByText('No hay solicitudes pendientes.').waitFor();
 await affiliates.getByRole('button',{name:'Restaurantes',exact:true}).click();
 await page.getByRole('button',{name:'+ Nuevo negocio',exact:true}).click();
 await page.getByLabel('Nuevo restaurante').fill('Negocio nuevo');
 await page.getByRole('button',{name:'Crear negocio',exact:true}).click();
 await page.getByRole('heading',{name:'Negocio nuevo',exact:true}).waitFor();
 await page.getByLabel('Nombre del propietario').fill('Persona de prueba');
 await page.getByLabel('Correo del propietario').fill('ADMIN@EXAMPLE.TEST');
 const issue=page.getByRole('button',{name:'Generar código de activación',exact:true});
 await issue.click();
 await page.getByRole('alert').filter({hasText:'El servidor no confirmó el código'}).waitFor();
 await issue.click();
 await code.waitFor();
 assert.equal(await code.inputValue(),'SYNTHETIC-MANUAL');
 await page.getByRole('button',{name:'Cerrar y ocultar código',exact:true}).click();
 assert.equal(await code.count(),0);
 assert.equal(createCount,1);
 assert.equal(submitted.length,3);
 assert.equal(submitted[1].key,submitted[2].key);
 admin=false;
 await page.reload();
 await page.locator('.dvl-account-shell').waitFor();
 assert.equal(await issue.count(),0);
 assert.deepEqual(errors,[]);
 console.log('Control: solicitud → código; negocio nuevo → código con reintento; código oculto al cerrar; controles ausentes sin sesión administradora.');
}finally{await browser?.close();server.kill();}
