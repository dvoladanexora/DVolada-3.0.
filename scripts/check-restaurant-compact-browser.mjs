import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const types={html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp',png:'image/png',svg:'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{
  let path=new URL(req.url,'http://localhost').pathname;if(path.endsWith('/'))path+='index.html';
  const body=await readFile(new URL('../dist'+path,import.meta.url));
  res.writeHead(200,{'content-type':types[path.split('.').at(-1)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=process.env.DVOLADA_BROWSER_BASE_URL||'http://127.0.0.1:'+server.address().port;
const curl=promisify(execFile),assets=new Map();
async function publicAsset(r,u){if(r.request().method()!=='GET')return r.abort();if(!assets.has(u.href))assets.set(u.href,curl('curl',['--fail','--compressed','--silent','--show-error','--max-time','40',u.href],{encoding:'buffer',maxBuffer:12000000}));const {stdout}=await assets.get(u.href);return r.fulfill({body:stdout,contentType:types[u.pathname.split('.').at(-1)]||'text/html; charset=utf-8'})}
let browser;
try{
 for(const width of [320,390,1280]){
  for(const colorScheme of ['light','dark']){
   browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
   const ctx=await browser.newContext({viewport:{width,height:760},isMobile:width<600,hasTouch:width<600,colorScheme,serviceWorkers:'block'});
   let multiple=false,kitchenFetches=0;
   const ticketTime=Math.floor(Date.now()/1000);
   const tickets=Array.from({length:45},(_,i)=>({id:'test-order-'+i,orderNumber:'COC-'+i,status:['Aceptado','Preparando','Listo'][i%3],
    deliveryMethod:'pickup',createdAt:ticketTime-i*15,updatedAt:ticketTime,stageAt:ticketTime,version:2,
    items:[{name:'Plato ficticio',qty:1,extras:['Sin cebolla']}]}));
   await ctx.route('**/*',r=>{
    const u=new URL(r.request().url()),p=u.pathname,send=json=>r.fulfill({status:200,json});
    if(u.origin!==base)return r.abort();
    if(process.env.DVOLADA_BROWSER_BASE_URL&&!p.startsWith('/api/')&&p!=='/push-config')return publicAsset(r,u);
    if(p==='/push-config')return send({enabled:false});
    if(p.endsWith('/auth/client/config'))return send({enabled:true,commercial:true,publicAuth:true});
    if(p.endsWith('/auth/me'))return send({user:{id:'sample-user',displayName:'Dueño de prueba',role:'customer',sessionAudience:'restaurant'},restaurants:[{restaurant_id:'sample-shop',name:'Negocio ficticio',staff_role:'owner'},...(multiple?[{restaurant_id:'sample-shop-two',name:'Segundo negocio ficticio',staff_role:'owner'}]:[])]});
    if(p.endsWith('/restaurant/branding/logo')&&r.request().method()==='DELETE')return send({removed:true});
    if(p.endsWith('/restaurant/branding'))return send({images:{logo:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII='}});
    if(p.endsWith('/profile-reputation'))return send({ratingCount:3,averageStars:4.3,comments:[{text:'Comentario de prueba privado'}]});
    if(p.endsWith('/restaurant/orders')&&u.searchParams.get('view')==='kitchen'){kitchenFetches++;return send({orders:tickets});}
    if(p.endsWith('/restaurant/products'))return send({products:[{id:'dish',name:'Baleada',description:'Con frijoles',available:true,price_minor:3500},{id:'off',name:'No disponible de prueba',available:false}]});
    if(p.startsWith('/api/'))return send({orders:[],couriers:[],products:[],onlineState:'open',settlements:[],staff:[],history:[],transfers:[]});
    return r.continue();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(5000);page.on('pageerror',e=>console.error('Page error:',e.message));
   await page.goto(base+'/restaurantes/',{waitUntil:'domcontentloaded',timeout:60000});
   const nav=page.getByRole('navigation',{name:'Secciones de Restaurante Cloud'});
   const buttons=nav.locator(':scope > button');
   await buttons.last().waitFor();
   assert.deepEqual(await buttons.allTextContents(),['Pedidos','Menú','Caja','Cocina','Más']);
   assert.equal(new Set(await buttons.evaluateAll(bs=>bs.map(b=>Math.round(b.getBoundingClientRect().top)))).size,1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   const header=page.locator('.dvl-restaurant-header');
   assert.ok((await header.boundingBox()).height<=60);
   await header.getByText('Negocio ficticio',{exact:true}).waitFor();
   assert.equal(await page.getByText('Centro de pedidos',{exact:true}).count(),0);
   assert.equal(await page.getByRole('button',{name:'Subir comida',exact:true}).count(),0);
   await header.getByRole('button',{name:colorScheme==='dark'?'Cambiar a modo claro':'Cambiar a modo oscuro'}).click();
   await page.waitForFunction(mode=>document.documentElement.dataset.theme===mode,colorScheme==='dark'?'light':'dark');
   await header.getByLabel('Opciones de cuenta').click();
   await header.getByRole('button',{name:'Configuración',exact:true}).waitFor();
   await header.getByRole('button',{name:'Cerrar sesión',exact:true}).waitFor();
   await header.getByRole('button',{name:'Mi perfil',exact:true}).click();
   const profile=page.getByRole('region',{name:'Perfil del restaurante'});
   await profile.getByRole('heading',{name:'Negocio ficticio'}).waitFor();
   await profile.getByText('4.3 de 5 · 3 valoraciones').waitFor();
   await profile.getByText('Baleada',{exact:true}).waitFor();
   assert.equal(await profile.getByText('No disponible de prueba').count(),0);
   await profile.getByText('Comentarios privados',{exact:true}).click();
   await profile.getByText('Comentario de prueba privado').waitFor();
   await profile.getByRole('button',{name:'Vista del cliente'}).click();
   assert.equal(await profile.getByText('Comentario de prueba privado').count(),0);
   assert.equal(await profile.getByRole('button',{name:'Editar perfil'}).count(),0);
   await profile.getByRole('button',{name:'Volver a mi perfil'}).click();
   await profile.getByRole('button',{name:'Ampliar logo'}).click();
   const image=page.getByRole('dialog',{name:'Logo del restaurante'});
   await image.getByRole('button',{name:'Eliminar',exact:true}).click();
   await image.getByRole('button',{name:'Sí, quitar'}).click();
   await image.getByRole('button',{name:'Agregar imagen'}).waitFor();
   await image.getByRole('button',{name:'Cerrar imagen'}).click();
   await nav.getByRole('button',{name:'Pedidos',exact:true}).click();
   await page.getByRole('button',{name:'Ver en cuadrícula'}).click();
   assert.equal(await page.locator('.dvl-rest-orders-grid').count(),1);
   await page.getByRole('button',{name:'Ver en lista'}).click();
   assert.equal(await page.locator('.dvl-rest-orders-list').count(),1);
   for(const name of ['Menú','Caja','Cocina','Pedidos']){
    const button=nav.getByRole('button',{name,exact:true});
    await button.click();assert.equal(await button.getAttribute('aria-current'),'page');
   }
   const more=nav.getByRole('button',{name:'Más',exact:true});
   for(const name of ['Historial','Liquidaciones','Perfil','Configuración']){
    await more.click();
    const dialog=page.getByRole('dialog',{name:'Más opciones'});
    await dialog.getByRole('button',{name,exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    await more.click();
    assert.equal(await dialog.getByRole('button',{name,exact:true}).getAttribute('aria-current'),'page');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(await more.evaluate(b=>b===document.activeElement),true);
   }
   assert.equal(await page.getByRole('combobox',{name:'Cambiar restaurante'}).count(),0);
   await nav.getByRole('button',{name:'Cocina',exact:true}).click();
   const lanes=page.locator('.dv-kitchen-lanes');
   await lanes.waitFor();
   await page.locator('.dv-kitchen-order').last().waitFor();
   assert.equal(await page.locator('.dv-kitchen-order').count(),45);
   assert.equal(await page.getByRole('combobox',{name:'Cambiar restaurante'}).count(),0);
   await page.getByRole('button',{name:'Cocina en lista'}).click();
   assert.equal(await lanes.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
   const laneChildren=page.locator('.dv-kitchen-lane-orders');
   assert.deepEqual(await laneChildren.evaluateAll(els=>els.map(el=>getComputedStyle(el).overflowY)),['visible','visible','visible']);
   // Touch directly on a long lane, not on the page margin. A nested scroller traps this gesture.
   await laneChildren.first().evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
   const cdp=await ctx.newCDPSession(page),before=await page.evaluate(()=>window.scrollY);
   const view=page.viewportSize();
   const swipe=async(x,y,distance)=>{
    if(width>=600){await page.mouse.move(x,y);await page.mouse.wheel(0,distance);return}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=8;i++){
     await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-Math.round(distance*i/8)}]});
     await new Promise(r=>setTimeout(r,22));
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   };
   await swipe(Math.round(view.width/2),Math.min(480,view.height-145),275);
   await page.waitForFunction(old=>window.scrollY>old+100,before);
   assert.equal(await laneChildren.first().evaluate(el=>el.scrollTop),0);
   const originalCard=await page.locator('.dv-kitchen-order').first().elementHandle();
   const previousCalls=kitchenFetches;
   await page.getByRole('button',{name:'Actualizar',exact:true}).click();
   assert.ok(kitchenFetches>previousCalls);
   assert.equal(await page.locator('.dv-kitchen-order').first().evaluate((current,old)=>current===old,originalCard),true);
   await page.setViewportSize({width:844,height:390});
   await page.getByRole('button',{name:'Cocina en columnas'}).click();
   assert.equal(await lanes.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3);
   await page.getByRole('button',{name:'Ampliar pantalla de Cocina'}).click();
   const expanded=page.locator('.dv-kitchen-expanded');
   await expanded.waitFor();
   await swipe(420,270,170);
   await page.waitForFunction(()=>document.querySelector('.dv-kitchen-expanded')?.scrollTop>100);
   assert.equal(await laneChildren.first().evaluate(el=>el.scrollTop),0);
   await page.getByRole('button',{name:'Restaurar pantalla de Cocina'}).click();
   await page.locator('.dv-kitchen-expanded').waitFor({state:'hidden'});
   if(width===390&&colorScheme==='dark'){
    multiple=true;await page.reload();await nav.getByRole('button',{name:'Pedidos',exact:true}).waitFor();
    assert.equal(await page.getByRole('combobox',{name:'Cambiar restaurante'}).count(),0);
    await page.getByLabel('Opciones de cuenta').click();
    await page.locator('.dvl-rest-account-panel').getByRole('button',{name:'Configuración',exact:true}).click();
    const business=page.getByRole('combobox',{name:'Cambiar restaurante'});
    await business.selectOption('sample-shop-two');
    await page.locator('.dvl-rest-name').getByText('Segundo negocio ficticio',{exact:true}).waitFor();
    assert.equal(await business.count(),0);
   }
   console.log(width,colorScheme,"PASS");
   await browser.close();browser=null;
  }
 }
 console.log('PASS: Restaurantes: ocho secciones, una fila, teclado, tema y encabezado en 320/390/1280 px, claro y oscuro.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
