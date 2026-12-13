import {restaurantStatus,withRestaurantStatus,withinBusinessHours,restaurantOrderBlockReason} from '../src/restaurant-availability.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {offeredExtrasFor,validateCartCatalog,splitRestaurantCart,cartCheckoutTotal,sameCartLine,changeCartQuantity,changeCartInstruction,resolveCartProduct} from '../src/customer-order-rules.js';
import {canMoveRestaurantOrder,kitchenQueues,scheduledOrderState} from '../src/kitchen-operations.js';
import {applyOrderStatus,decisionForOrder} from '../src/restaurant-order-flow.js';
import {cancelDemoOrder,changeDemoRestaurantOrder,persistDemoOrders,mutateDemoOrders} from '../src/order-demo-operations.js';
import {safeReadStored,validStoredOrders,validStoredRestaurants,corruptDemoSnapshot} from '../src/browser-storage.js';
import {courierQueues,applyCourierAction,courierViewOrder,validateCourierAction} from '../src/courier-workflow.js';

const today=new Date('2026-11-19T10:00:00.000Z');
const restaurant=(id,name,item)=>({id,name,items:[item],hours:null,isOpen:true});
const item=(id,name,price,extras=[])=>({id,name,price,available:true,extras});
const a=restaurant(1,'Restaurante A',item(101,'Baleada grande',95,['Queso extra','Salsa extra']));
const b=restaurant(2,'Restaurante B',item(202,'Pizza',120,['Queso extra']));
const first={id:'101-x',productId:101,placeId:1,placeName:a.name,name:'Baleada grande + Queso extra',qty:2,price:105,extras:['Queso extra']};
const second={id:'202',productId:202,placeId:2,placeName:b.name,name:'Pizza',qty:1,price:120,extras:[]};

test('Carrito de dos restaurantes mantiene extras permitidos, tarifas separadas y suma exacta',()=>{
 assert.equal(validateCartCatalog([first,second],[a,b]),null);
 const groups=splitRestaurantCart([first,second],[a,b],7.25,15.5);
 assert.equal(groups.length,2);
 assert.deepEqual(groups.map(g=>g.id),['1','2']);
 assert.equal(groups[0].subtotal,210);
 assert.equal(groups[0].total,232.75);
 assert.equal(groups[1].total,142.75);
 assert.equal(cartCheckoutTotal(groups),375.5);
 assert.equal(groups.reduce((sum,g)=>sum+g.total,0),375.5);
 assert.equal(groups[0].items[0].placeId,1);
 assert.equal(groups[1].items[0].placeId,2);
});
test('Importes fraccionarios se calculan en centavos sin añadir cargos invisibles',()=>{
 const x={...a,items:[item(101,'Baleada grande',25.15,[])]};
 const lines=[{id:'101',placeId:1,name:'Baleada grande',price:25.15,qty:3,extras:[]}];
 assert.equal(validateCartCatalog(lines,[x]),null);
 const groups=splitRestaurantCart(lines,[x],0.1,0.2);
 assert.equal(groups[0].subtotal,75.45);
 assert.equal(groups[0].total,75.75);
 assert.equal(cartCheckoutTotal(groups),75.75);
});
test('Cambios de catálogo, extras inexistentes y productos agotados impiden confirmar',()=>{
 assert.match(validateCartCatalog([{...first,extras:['Hamburguesa extra']}],[a,b]),/extras/);
 assert.match(validateCartCatalog([{...first,extras:['Queso extra','Queso extra'],price:115}],[a,b]),/extras/);
 assert.match(validateCartCatalog([{...first,price:106}],[a,b]),/precio/);
 assert.match(validateCartCatalog([{...first,qty:100}],[a,b]),/cantidad/);
 assert.match(validateCartCatalog([first],[{...a,items:[{...a.items[0],soldOut:true}]}]),/agotado/);
 assert.match(validateCartCatalog([first],[{...a,isOpen:false}]),/cerrado/);
 assert.match(validateCartCatalog([first],[{...a,isOpen:false}],{scheduleMode:'later'}),/cerrado/);
 assert.match(validateCartCatalog([],[]),/vacío/);
 assert.deepEqual(offeredExtrasFor({id:1,name:'Fresco de limón',price:25}),['Azúcar extra','Leche extra','Sin hielo']);
 assert.deepEqual(offeredExtrasFor(item(1,'Fresco de limón',25,[])),[]);
 const withoutExtras={...a,items:[{...a.items[0],extras:[]}]};
 assert.match(validateCartCatalog([first],[withoutExtras]),/extras/);
});
test('El cliente y el editor de restaurante usan la misma fuente de extras',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(app.includes('offeredExtrasFor(foodChoice.item).map'));
 assert.ok(app.includes('validateCartCatalog(cart,places,{scheduleMode})'));
 assert.ok(app.includes('splitRestaurantCart(cart,places,serviceFee,deliveryFee)'));
 assert.ok(app.includes('cartCheckoutTotal(cartGroups)'));
 assert.ok(app.includes('total:group.total'));
});
test('Pedido completo Cliente → Caja → Cocina → Repartidor → Entregado',()=>{
 const order={id:'demo-a',orderNo:'#DV-demo-a',kind:'food',delivery:'delivery',placeId:1,placeName:a.name,
  name:'Cliente ficticio',address:'Dirección ficticia',items:[first],payment:'Efectivo',pin:'123456',status:'Pendiente',
  createdAt:today.toISOString()};
 const ride='demo-rider-1',rider2='demo-rider-2';
 assert.equal(kitchenQueues([order],1,Date.parse(today)).pending.length,1);
 assert.equal(canMoveRestaurantOrder(order.status,'Aceptado','cashier'),true);
 let o=applyOrderStatus(order,'Aceptado',{},today);
 assert.equal(courierQueues([o],ride).offers.length,1);
 const projected=courierViewOrder(o,ride);
 assert.equal(Object.hasOwn(projected,'address'),false);
 assert.equal(Object.hasOwn(projected,'pin'),false);
 let assigned=applyCourierAction([o],o.id,'accept',ride,{online:true},today);
 assert.ok(assigned.ok);
 assert.equal(validateCourierAction(assigned.orders,o.id,'accept',rider2,{online:true}).ok,false);
 o=applyOrderStatus(assigned.order,'Preparando',{},today);
 assert.equal(kitchenQueues([o],1,Date.parse(today)).preparing.length,1);
 o=applyOrderStatus(o,'Listo',{},today);
 assert.equal(kitchenQueues([o],1,Date.parse(today)).ready.length,1);
 assigned=applyCourierAction([o],o.id,'pickup',ride,{},today);
 assert.ok(assigned.ok);
 assigned=applyCourierAction(assigned.orders,o.id,'route',ride,{},today);
 assert.ok(assigned.ok);
 assigned=applyCourierAction(assigned.orders,o.id,'arrive',ride,{demoSimulation:true},today);
 assert.ok(assigned.ok);
 assert.equal(validateCourierAction(assigned.orders,o.id,'deliver',ride,{pin:'000000'}).ok,false);
 assigned=applyCourierAction(assigned.orders,o.id,'deliver',ride,{pin:'123456'},today);
 assert.ok(assigned.ok);
 assert.equal(assigned.order.status,'Entregado');
 assert.equal(courierQueues(assigned.orders,ride).history.length,1);
 assert.equal(courierQueues(assigned.orders,ride).slotsRemaining,2);
});
test('Cancelación aceptada detiene recogida hasta que Caja responda',()=>{
 const order={id:'cancel',kind:'food',delivery:'delivery',placeId:1,status:'Aceptado',pin:'123456'};
 const rider='demo-rider-1';
 let result=applyCourierAction([order],order.id,'accept',rider,{online:true},today);
 assert.ok(result.ok);
 const inReview=applyOrderStatus(result.order,'Cancelación solicitada',{},today);
 assert.equal(courierQueues([inReview],rider).active.length,1);
 assert.equal(validateCourierAction([inReview],order.id,'pickup',rider).ok,false);
 const approved=applyOrderStatus(inReview,decisionForOrder(inReview,'approve-cancel').status,{},today);
 assert.equal(approved.status,'Cancelado');
 assert.equal(courierQueues([approved],rider).active.length,0);
 const rejected=decisionForOrder(inReview,'deny-cancel','Ya se está preparando');
 assert.equal(rejected.status,'Aceptado');
});
test('Programado solo llega a Caja cuando vence y nunca se ofrece directamente a repartidor',()=>{
 const pending={id:'scheduled',kind:'food',delivery:'delivery',placeId:1,status:'Programado',scheduledFor:'2026-11-19T09:00:00Z'};
 assert.equal(scheduledOrderState(pending,Date.parse(today)),'due');
 assert.equal(courierQueues([pending],'demo-rider-1').offers.length,0);
 assert.equal(canMoveRestaurantOrder(pending.status,'Pendiente','cashier'),true);
 const active=applyOrderStatus(pending,'Pendiente',{},today);
 assert.equal(kitchenQueues([active],1,Date.parse(today)).pending.length,1);
});
test('Deslizar confirma solo tras validación correcta; permite reintento',()=>{
 const slider=readFileSync(new URL('../src/SlideConfirm.jsx',import.meta.url),'utf8');
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(slider.includes('if(confirmed!==true)'));
 assert.ok(slider.includes('locked.current=false;setDone(false);setProgress(0)'));
 assert.ok(slider.includes('await onConfirm?.()'));
 const start=app.indexOf('function placeOrder(){'),end=app.indexOf('function sendMandado(){',start);
 const checkout=app.slice(start,end);
 assert.ok((checkout.match(/return false/g)||[]).length>=13);
 assert.ok(checkout.includes("registrado · PIN privado generado');return true"));
});
test('PWA cachea shell público, nunca intercepta llamadas API o version.json',async()=>{
 const source=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 const events={};const added=[],stored=[],deleted=[];
 const caches={
  open:async()=>({add:async x=>{added.push(x)},put:async (...args)=>{stored.push(args)}}),
  keys:async()=>['dvolada-shell-old','other-cache'],
  delete:async key=>{deleted.push(key)},
  match:async()=>undefined
 };
 const self={location:{origin:'https://dvoladanexora.github.io'},clients:{claim:async()=>{}},
  addEventListener:(event,callback)=>{events[event]=callback},skipWaiting:()=>{}};
 const fetchImpl=async()=>({ok:true,type:'basic',clone(){return this}});
 runInNewContext(source,{self,caches,fetch:fetchImpl,URL,Response,Promise});
 assert.equal(typeof events.install,'function');
 let installing;events.install({waitUntil:p=>{installing=p}});await installing;
 assert.ok(added.includes('/DVolada-3.0./'));
 assert.ok(added.includes('/DVolada-3.0./index.html'));
 let intercepted=false;
 const mockRequest=path=>({method:'GET',url:'https://dvoladanexora.github.io'+path,mode:'navigate'});
 events.fetch({request:mockRequest('/DVolada-3.0./api/v1/orders'),respondWith:()=>{intercepted=true}});
 assert.equal(intercepted,false);
 events.fetch({request:mockRequest('/DVolada-3.0./version.json'),respondWith:()=>{intercepted=true}});
 assert.equal(intercepted,false);
 events.fetch({request:{method:'GET',url:'https://dvoladanexora.github.io/DVolada-3.0./uploads/private-avatar.png',mode:'no-cors'},respondWith:()=>{intercepted=true}});
 assert.equal(intercepted,false);
 assert.ok(source.includes('STATIC_PUBLIC.has(url.pathname)'));
 let responsePromise;
 events.fetch({request:mockRequest('/DVolada-3.0./'),respondWith:p=>{responsePromise=p}});
 assert.ok(responsePromise);
 assert.ok((await responsePromise).ok);
 await Promise.resolve();
 assert.equal(source.includes("req.method!=='GET'"),true);
});
test('La ruta pública mantiene los accesos internos cerrados hasta autenticación',()=>{
 const flags=readFileSync(new URL('../src/release-flags.js',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 for(const route of ['driver','admin','delivery-panel'])assert.ok(flags.includes("'"+route+"'"));
 assert.ok(flags.includes('import.meta.env.DEV'));
 assert.ok(main.includes("page==='delivery-panel'&&INTERNAL_PREVIEW_ENABLED&&previewCourierId"));
 assert.ok(main.includes("orders={courierViewOrders(orders,previewCourierId)}"));
});

test('Cliente puede borrar únicamente datos locales Dvolada con confirmación explícita',()=>{
 const src=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const start=src.indexOf('function clearLocalDemoData()'),end=src.indexOf("const nav=[['home'",start);
 assert.ok(start>0&&end>start);
 const action=src.slice(start,end);
 assert.ok(action.includes('window.confirm(confirmation)'));
 assert.ok(action.includes("key.startsWith('dv_')"));
 assert.ok(action.includes('localStorage.removeItem(key)'));
 assert.ok(action.includes('window.location.assign(import.meta.env.BASE_URL)'));
 assert.ok(src.includes('Borrar datos de prueba de este dispositivo'));
});

test('Cancelación abierta en Pendiente se reevalúa si Caja aceptó antes de confirmar',()=>{
 const base={id:'stale-1',kind:'food',placeId:1,status:'Pendiente',delivery:'delivery'};
 const accepted=applyOrderStatus(base,'Aceptado',{},today);
 const result=cancelDemoOrder([accepted],base.id,'Me equivoqué al pedir',today);
 assert.equal(result.ok,true);
 assert.equal(result.immediate,false);
 assert.equal(result.order.status,'Cancelación solicitada');
 assert.equal(result.order.statusBeforeCancellation,'Aceptado');
 assert.equal(result.order.cancelReason,'Me equivoqué al pedir');
});
test('Cancelación cliente no puede borrar pedidos listos, entregados ni ya cancelados',()=>{
 for(const status of ['Listo','Recogido','En camino','En ubicación','Entregado','Cancelado','Rechazado','Cancelación solicitada']){
  const current={id:'stale-2',kind:'food',placeId:1,status};
  const result=cancelDemoOrder([current],current.id,'Cambio de dirección',today);
  assert.equal(result.ok,false,status);
  assert.strictEqual(result.orders[0],current);
 }
});
test('Cancelar un pedido programado o pendiente conserva auditoría e inmediatez',()=>{
 for(const status of ['Programado','Pendiente']){
  const o={id:status,kind:'food',placeId:1,status};
  const result=cancelDemoOrder([o],o.id,'El cliente ya no desea comer',today);
  assert.equal(result.ok,true);
  assert.equal(result.immediate,true);
  assert.equal(result.order.status,'Cancelado');
  assert.equal(result.order.statusBeforeCancellation,status);
  assert.ok(result.order.cancelRequestedAt);
  assert.ok(result.order.cancelledAt);
 }
});
test('Caja rechaza aceptación duplicada y pedidos de otros negocios',()=>{
 const original={id:'ca-1',kind:'food',placeId:1,status:'Pendiente'};
 const accepted=changeDemoRestaurantOrder([original],{orderId:original.id,restaurantId:1,expectedStatus:'Pendiente',toStatus:'Aceptado',area:'cashier'},today);
 assert.equal(accepted.ok,true);
 assert.equal(accepted.order.status,'Aceptado');
 const stale=changeDemoRestaurantOrder(accepted.orders,{orderId:original.id,restaurantId:1,expectedStatus:'Pendiente',toStatus:'Aceptado',area:'cashier'},today);
 assert.equal(stale.ok,false);
 assert.match(stale.reason,/cambió/);
 const wrongBusiness=changeDemoRestaurantOrder([original],{orderId:original.id,restaurantId:2,expectedStatus:'Pendiente',toStatus:'Aceptado',area:'cashier'},today);
 assert.equal(wrongBusiness.ok,false);
 assert.match(wrongBusiness.reason,/restaurante/);
});
test('Cocina no puede saltar de Aceptado a Listo ni modificar órdenes canceladas',()=>{
 const o={id:'k-1',kind:'food',placeId:1,status:'Aceptado'};
 const skip=changeDemoRestaurantOrder([o],{orderId:o.id,restaurantId:1,expectedStatus:'Aceptado',toStatus:'Listo',area:'kitchen'},today);
 assert.equal(skip.ok,false);
 const first=changeDemoRestaurantOrder([o],{orderId:o.id,restaurantId:1,expectedStatus:'Aceptado',toStatus:'Preparando',area:'kitchen'},today);
 assert.equal(first.ok,true);
 const second=changeDemoRestaurantOrder(first.orders,{orderId:o.id,restaurantId:1,expectedStatus:'Preparando',toStatus:'Listo',area:'kitchen'},today);
 assert.equal(second.ok,true);
 assert.equal(second.order.status,'Listo');
 const cancelled=changeDemoRestaurantOrder([{...o,status:'Cancelado'}],{orderId:o.id,restaurantId:1,expectedStatus:'Cancelado',toStatus:'Preparando',area:'kitchen'},today);
 assert.equal(cancelled.ok,false);
});
test('Programados solo pueden activarse después de hora y desde Caja',()=>{
 const o={id:'p-1',kind:'food',placeId:1,status:'Programado',scheduledFor:'2026-11-19T11:00:00.000Z'};
 const before=changeDemoRestaurantOrder([o],{orderId:o.id,restaurantId:1,expectedStatus:'Programado',toStatus:'Pendiente',area:'cashier'},today);
 assert.equal(before.ok,false);
 const after=changeDemoRestaurantOrder([o],{orderId:o.id,restaurantId:1,expectedStatus:'Programado',toStatus:'Pendiente',area:'cashier'},new Date('2026-11-19T11:00:00Z'));
 assert.equal(after.ok,true);
 const kitchen=changeDemoRestaurantOrder([o],{orderId:o.id,restaurantId:1,expectedStatus:'Programado',toStatus:'Pendiente',area:'kitchen'},new Date('2026-11-19T11:00:00Z'));
 assert.equal(kitchen.ok,false);
});
test('Rechazo y revisión de cancelación requieren motivo y etapa válida',()=>{
 const pending={id:'r-1',kind:'food',placeId:1,status:'Pendiente'};
 const noReason=changeDemoRestaurantOrder([pending],{orderId:pending.id,restaurantId:1,expectedStatus:'Pendiente',toStatus:'Rechazado',area:'cashier'},today);
 assert.equal(noReason.ok,false);
 const declined=changeDemoRestaurantOrder([pending],{orderId:pending.id,restaurantId:1,expectedStatus:'Pendiente',toStatus:'Rechazado',area:'cashier',metadata:{rejectionReason:'Fuera de cobertura'}},today);
 assert.equal(declined.ok,true);
 assert.equal(declined.order.rejectionReason,'Fuera de cobertura');
 const cancelled={id:'r-2',kind:'food',placeId:1,status:'Cancelación solicitada',statusBeforeCancellation:'Preparando'};
 const invalidRestore=changeDemoRestaurantOrder([cancelled],{orderId:cancelled.id,restaurantId:1,expectedStatus:'Cancelación solicitada',toStatus:'Aceptado',area:'cashier',metadata:{cancelResponseReason:'Pedido en curso'}},today);
 assert.equal(invalidRestore.ok,false);
 const denied=changeDemoRestaurantOrder([cancelled],{orderId:cancelled.id,restaurantId:1,expectedStatus:'Cancelación solicitada',toStatus:'Preparando',area:'cashier',metadata:{cancelResponseReason:'La comida ya está lista'}},today);
 assert.equal(denied.ok,true);
 assert.equal(denied.order.cancelResponse,'Rechazada');
});
test('Cliente, Caja y Cocina muestran conflicto en lugar de falso éxito',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const restaurant=readFileSync(new URL('../src/OnlineWorkspace.jsx',import.meta.url),'utf8');
 assert.ok(main.includes('cancelDemoOrder(latest,cancelOrder.id,reason)'));
 assert.ok(main.includes('changeDemoRestaurantOrder(latest,{orderId:id,restaurantId,expectedStatus,toStatus:status,area,metadata})'));
 assert.ok(restaurant.includes('if(!response?.ok)'));
 assert.ok(restaurant.includes('currentOrder.status,area,business?.id'));
 assert.ok(restaurant.includes("decisionOrder.status,'cashier',business?.id"));
});

test('Almacenamiento con formato corrupto no deja la pantalla cliente en blanco',()=>{
 const get=value=>({getItem:()=>value});
 assert.deepEqual(safeReadStored(get('{mal JSON'),'dv_orders',[]),[]);
 assert.deepEqual(safeReadStored(get('{"admin":true}'),'dv_orders',[]),[]);
 assert.deepEqual(safeReadStored(get('[null]'),'dv_orders',[]),[]);
 assert.deepEqual(safeReadStored(get('[{"id":"x"}]'),'dv_orders',[]),[]);
 assert.deepEqual(safeReadStored(get('[{"id":"x","status":"Pendiente"}]'),'dv_orders',[]),[{id:'x',status:'Pendiente'}]);
 assert.deepEqual(safeReadStored(get('[{"id":"a","items":null}]'),'dv_places',[a]),[a]);
 assert.deepEqual(safeReadStored(get('[{"id":"1","name":"Comedor","items":[]}]'),'dv_places',[]),[{id:'1',name:'Comedor',items:[]}]);
 assert.deepEqual(safeReadStored(get('[{"id":"p"}]'),'dv_cart',[]),[{id:'p'}]);
});
test('Permisos de almacenamiento denegados y tipos no coincidentes usan valores seguros',()=>{
 const denied={getItem:()=>{throw Error('SecurityError')}};
 assert.deepEqual(safeReadStored(denied,'dv_orders',[{id:'seed'}]),[{id:'seed'}]);
 assert.equal(safeReadStored({getItem:()=>'"incorrecto"'},'dv_theme','dark'),'incorrecto');
 assert.equal(safeReadStored({getItem:()=>'"incorrecto"'},'dv_sound_enabled',true),true);
 assert.deepEqual(safeReadStored({getItem:()=> '[]'},'dv_local_profile',{name:'Invitado'}),{name:'Invitado'});
 assert.deepEqual(safeReadStored({getItem:()=> '{"name":"Cliente"}'},'dv_local_profile',{name:''}),{name:'Cliente'});
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(main.includes("safeReadStored(localStorage,key,fallback)"));
 assert.ok(main.includes("try{c=localStorage.getItem('dv_invite_code')||''}catch{}"));
});

test('Restaurante Abierto/Pausado/Cerrado controla checkout del mismo navegador por negocio',()=>{
 const open=withRestaurantStatus(a,'Abierto');
 const paused=withRestaurantStatus(open,'Pausado');
 const closed=withRestaurantStatus(open,'Cerrado');
 assert.equal(restaurantStatus(open),'Abierto');
 assert.equal(restaurantStatus(paused),'Pausado');
 assert.equal(restaurantStatus(closed),'Cerrado');
 assert.equal(restaurantStatus(a),'Abierto');
 assert.equal(open.isOpen,true);
 assert.equal(paused.isPaused,true);
 assert.equal(closed.isOpen,false);
 assert.equal(validateCartCatalog([first],[open]),null);
 assert.match(validateCartCatalog([first],[paused]),/pausa/);
 assert.match(validateCartCatalog([first],[closed]),/cerrado/);
 assert.match(validateCartCatalog([first],[paused],{scheduleMode:'later'}),/pausa/);
 assert.match(validateCartCatalog([first],[closed],{scheduleMode:'later'}),/cerrado/);
 assert.throws(()=>withRestaurantStatus(a,'Pausado '),/inválido/);
});
test('Estado de un restaurante no altera menús ni disponibilidad de otro',()=>{
 const places=[withRestaurantStatus(a,'Pausado'),withRestaurantStatus(b,'Abierto')];
 assert.match(validateCartCatalog([first],places),/pausa/);
 assert.equal(validateCartCatalog([second],places),null);
 const next=places.map(p=>p.id===1?withRestaurantStatus(p,'Abierto'):p);
 assert.equal(validateCartCatalog([first,second],next),null);
 assert.equal(restaurantStatus(next[1]),'Abierto');
});
test('Horario configurado bloquea pedido inmediato fuera de turno y admite programación futura',()=>{
 const hours={4:{open:'08:00',close:'15:00'}};
 const place={...a,hours};
 const early=new Date('2026-11-19T07:30:00'); // jueves, zona local del test
 const daytime=new Date('2026-11-19T13:00:00');
 const late=new Date('2026-11-19T15:30:00');
 assert.equal(withinBusinessHours(place,early),false);
 assert.equal(withinBusinessHours(place,daytime),true);
 assert.equal(withinBusinessHours(place,late),false);
 assert.match(restaurantOrderBlockReason(place,{at:early}),/fuera de su horario/);
 assert.equal(restaurantOrderBlockReason(place,{scheduleMode:'later',at:early}),null);
 assert.equal(withinBusinessHours({...a,hours:null},early),null);
});
test('El estado se persiste en catálogo individual y ya no se usa solo como etiqueta visual',()=>{
 const ws=readFileSync(new URL('../src/OnlineWorkspace.jsx',import.meta.url),'utf8');
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const affiliate=readFileSync(new URL('../src/AffiliateOnline.jsx',import.meta.url),'utf8');
 assert.ok(ws.includes('const operatingStatus=restaurantStatus(business)'));
 assert.ok(ws.includes("onRestaurantStatusChange(business.id,next)"));
 assert.ok(!ws.includes("set('status')(s)"));
 assert.ok(app.includes('function saveRestaurantOperatingStatus(restaurantId,status)'));
 assert.ok(app.includes('withRestaurantStatus(place,status)'));
 assert.ok(app.includes('onRestaurantStatusChange={saveRestaurantOperatingStatus}'));
 assert.ok(affiliate.includes('onRestaurantStatusChange={onRestaurantStatusChange}'));
});

test('Preferencias de Caja y Cocina se guardan por restaurante sin sobrescribir otro',()=>{
 const ws=readFileSync(new URL('../src/OnlineWorkspace.jsx',import.meta.url),'utf8');
 const af=readFileSync(new URL('../src/AffiliateOnline.jsx',import.meta.url),'utf8');
 assert.ok(ws.includes("get('settings_'+prefId,{})"));
 assert.ok(ws.includes("get('pauseUntil_'+prefId,null)"));
 assert.ok(ws.includes("get('kitchenAlertMinutes_'+prefId,20)"));
 assert.ok(ws.includes("savePreference('settings_'+prefId,settings)"));
 assert.ok(ws.includes("savePreference('pauseUntil_'+prefId,pauseUntil)"));
 assert.ok(ws.includes("savePreference('kitchenAlertMinutes_'+prefId,kitchenAlertMinutes)"));
 assert.ok(af.includes("key={String(restaurantId??'')}"));
 assert.ok(!ws.includes("localStorage.setItem('dv_online_settings'"));
});

test('Carrito rechaza precios nulos, negativos, infinitos o con más de dos decimales',()=>{
 const badBases=[null,undefined,'',-5,0,10.005,'Infinity','NaN',10000.01];
 for(const invalidPrice of badBases){
  const malformed={...a,items:[{...a.items[0],price:invalidPrice}]};
  const orderLine={...first,price:Number(invalidPrice)+10};
  assert.match(validateCartCatalog([orderLine],[malformed]),/precio/i,JSON.stringify(invalidPrice));
 }
 for(const invalidLine of [null,'',-1,Infinity,105.005,Number.NaN]){
  assert.match(validateCartCatalog([{...first,price:invalidLine}],[a]),/precio/i,String(invalidLine));
 }
 const maxBase={...a,items:[{...a.items[0],price:10000,extras:['Queso extra']}]};
 assert.equal(validateCartCatalog([{...first,price:10010}],[maxBase]),null);
});

test('Horarios incompletos o inválidos no se interpretan como restaurante abierto',()=>{
 const time=new Date('2026-11-19T12:30:00');
 const wrongHours=[
  {4:{open:'25:00',close:'27:00'}},
  {4:{open:'13:30',close:'13:30'}},
  {4:{open:'08:00',close:'08:00'}},
  {4:{open:'no',close:'18:00'}},
  {5:{open:'08:00',close:'18:00'}},
 ];
 for(const hours of wrongHours){
  assert.equal(withinBusinessHours({...a,hours},time),false,JSON.stringify(hours));
 }
 assert.equal(restaurantOrderBlockReason({...a,hours:null},{at:time}),null);
});


test('Mismo ID de producto en dos restaurantes no comparte cantidad ni instrucciones',()=>{
 const lines=[
  {id:'sku-1',placeId:'negocio-a',name:'Baleada',qty:2,price:25,instructions:''},
  {id:'sku-1',placeId:'negocio-b',name:'Pizza',qty:4,price:99,instructions:''},
 ];
 assert.equal(sameCartLine(lines[0],'sku-1','negocio-a'),true);
 assert.equal(sameCartLine(lines[1],'sku-1','negocio-a'),false);
 const changed=changeCartQuantity(lines,'sku-1','negocio-a',-1);
 assert.deepEqual(changed.map(i=>i.qty),[1,4]);
 assert.strictEqual(changed[1],lines[1]);
 const edited=changeCartInstruction(changed,'sku-1','negocio-b','Sin cebolla');
 assert.equal(edited[0].instructions,'');
 assert.equal(edited[1].instructions,'Sin cebolla');
 const removed=changeCartQuantity(edited,'sku-1','negocio-a',-1);
 assert.deepEqual(removed.map(i=>i.placeId),['negocio-b']);
 assert.equal(changeCartQuantity(edited,'sku-1','negocio-b',200)[1].qty,99);
 assert.equal(changeCartInstruction(edited,'sku-1','negocio-b','x'.repeat(250))[1].instructions.length,200);
});

test('Checkout preserva carrito si falla el guardado local; valida horario con regla compartida',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const start=app.indexOf('function placeOrder(){');
 const end=app.indexOf('function sendMandado(){',start);
 const checkout=app.slice(start,end);
 assert.ok(checkout.includes('withinBusinessHours(p,d)===false'));
 assert.ok(checkout.includes('courierOrdersRef.current=savedOrders'));
 assert.ok(checkout.includes('mutateDemoOrders(localStorage,courierOrdersRef.current??orders,latest=>'));
 assert.ok(checkout.indexOf('mutateDemoOrders(localStorage,')<checkout.indexOf('setCart([])'));
 assert.ok(checkout.includes('checkoutCommittedRef.current=true'));
 assert.ok(checkout.includes('tu carrito sigue intacto'));
 const persistence=app.slice(app.indexOf(' const previous=persisted.current,next='),app.indexOf(' persisted.current=next;'));
 assert.ok(persistence.includes('next[key]=serialized}'));
 assert.ok(!persistence.includes('const serialized=JSON.stringify(value);next[key]=serialized'));
});

test('Caja permite filtrar entrega/retiro y ordenar las solicitudes sin tocar estados',()=>{
 const cash=readFileSync(new URL('../src/RestaurantCashierConsole.jsx',import.meta.url),'utf8');
 assert.ok(cash.includes("pendingView==='delivery'"));
 assert.ok(cash.includes("value={pendingSort}"));
 assert.ok(cash.includes('aria-pressed={pendingView===id}'));
 assert.ok(cash.includes('Los pedidos nuevos de prueba aparecerán'));
});

test('Horarios nocturnos: jueves abierto hasta viernes de madrugada, con límites exactos',()=>{
 const place={...a,hours:{4:{open:'18:00',close:'01:30'}}};
 for(const date of ['2026-11-19T18:00:00','2026-11-19T23:59:00','2026-11-20T01:29:00'])
  assert.equal(withinBusinessHours(place,new Date(date)),true,date);
 for(const date of ['2026-11-19T17:59:00','2026-11-20T01:30:00','2026-11-20T19:00:00'])
  assert.equal(withinBusinessHours(place,new Date(date)),false,date);
 assert.equal(restaurantOrderBlockReason(place,{at:new Date('2026-11-20T00:30:00')}),null);
 assert.match(restaurantOrderBlockReason(place,{at:new Date('2026-11-20T02:00:00')}),/fuera de su horario/);
});
test('Turno de sábado a domingo conserva el cierre del domingo y no abre días vacíos',()=>{
 const place={...a,hours:{6:{open:'21:00',close:'02:00'}}};
 assert.equal(withinBusinessHours(place,new Date('2026-11-21T23:00:00')),true);
 assert.equal(withinBusinessHours(place,new Date('2026-11-22T01:59:00')),true);
 assert.equal(withinBusinessHours(place,new Date('2026-11-22T02:00:00')),false);
 assert.equal(withinBusinessHours(place,new Date('2026-11-22T21:00:00')),false);
});

test('El catálogo del Cliente usa la misma regla que Caja y checkout para pausa y turnos nocturnos',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(app.includes("const dvIsOpen=p=>restaurantStatus(p)==='Abierto'?withinBusinessHours(p):false"));
 assert.ok(app.includes('turno iniciado ayer'));
 const schedule={4:{open:'18:00',close:'01:30'}};
 const place={...a,hours:schedule};
 const now=new Date('2026-11-20T00:30:00');
 assert.equal(withinBusinessHours(place,now),true);
 assert.equal(restaurantOrderBlockReason(place,{at:now}),null);
 assert.match(restaurantOrderBlockReason(withRestaurantStatus(place,'Pausado'),{at:now}),/pausa/);
 assert.match(restaurantOrderBlockReason(withRestaurantStatus(place,'Cerrado'),{at:now}),/cerrado/);
});

test('Tarjetas de restaurantes distinguen pausa, cierre y fuera de horario',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(app.includes("availabilityLabel=status==='Pausado'?'En pausa'"));
 assert.ok(app.includes("'Fuera de horario';const cheapest="));
 assert.ok(app.includes("restaurantStatus(activePlace)==='Pausado'?'En pausa'"));
 const open={...a,hours:null};
 const paused=withRestaurantStatus(open,'Pausado');
 assert.equal(restaurantStatus(paused),'Pausado');
 assert.equal(restaurantOrderBlockReason(paused), 'El restaurante '+open.name+' está en pausa y no recibe pedidos nuevos.');
});

test('La tienda no importa los paneles internos en el paquete inicial',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(!app.includes("import {AffiliateLogin,AffiliateOnlinePanel} from './AffiliateOnline.jsx'"));
 assert.ok(!app.includes("import CourierOnlineDashboard from './CourierOnlineDashboard.jsx'"));
 assert.ok(app.includes("React.lazy(()=>import('./AffiliateOnline.jsx')"));
 assert.ok(app.includes("React.lazy(()=>import('./CourierOnlineDashboard.jsx'))"));
 assert.ok(app.includes('<React.Suspense fallback={panelLoading}><AffiliateOnlinePanel'));
 assert.ok(app.includes('<React.Suspense fallback={panelLoading}><CourierOnlineDashboard'));
 assert.ok(app.includes('role="status" aria-live="polite"'));
});

test('Deslizador muestra importe y modo programado sin confirmar al pulsar una flecha',()=>{
 const slider=readFileSync(new URL('../src/SlideConfirm.jsx',import.meta.url),'utf8');
 assert.ok(slider.includes('confirmed!==true'), 'la confirmación debe ser explícitamente verdadera');
 assert.ok(slider.includes("label.toLowerCase().includes('program')"));
 assert.ok(slider.includes('{!done&&amount&&<small>{amount}</small>}'));
 assert.ok(slider.includes("if(['Enter',' '].includes(e.key))"));
 assert.ok(slider.includes("if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key))"));
 assert.ok(!slider.includes("['Enter',' ','ArrowRight','End']"),'las flechas no pueden enviar pedidos por sí solas');
});

test('Caja limita tarjetas iniciales a 20, permite cargar más y reinicia al filtrar',()=>{
 const cashier=readFileSync(new URL('../src/RestaurantCashierConsole.jsx',import.meta.url),'utf8');
 assert.ok(cashier.includes("useState(20)"));
 assert.ok(cashier.includes("useEffect(()=>setShownLimit(20),[restaurantId,query,pendingView,pendingSort])"));
 assert.ok(cashier.includes("shownPending.slice(0,shownLimit).map(order"));
 assert.ok(cashier.includes("shownPending.length>shownLimit"));
 assert.ok(cashier.includes("setShownLimit(limit=>limit+20)"));
 assert.ok(cashier.includes("onAccept(order)"));
});

test('Cambios de pedidos solo indican éxito después de guardar el lote en la demo',()=>{
 const writes=[],storage={setItem(key,value){writes.push([key,value])}};
 const rows=[{id:'DV-X-1',status:'Pendiente',kind:'food'}];
 assert.deepEqual(persistDemoOrders(storage,rows),{ok:true});
 assert.equal(writes.length,1);
 assert.equal(writes[0][0],'dv_orders');
 assert.deepEqual(JSON.parse(writes[0][1]),rows);
 const blocked={setItem(){throw Error('QuotaExceededError')}};
 assert.match(persistDemoOrders(blocked,rows).reason,/No se pudo guardar/);
 assert.equal(persistDemoOrders(blocked,rows).ok,false);
 assert.equal(persistDemoOrders(null,rows).ok,false);
 assert.equal(persistDemoOrders(storage,[{id:'x'}]).ok,false);
 assert.equal(persistDemoOrders(storage,Array.from({length:501},(_,id)=>({id,status:'Pendiente'}))).ok,false);
 assert.equal(persistDemoOrders(storage,[{id:1,status:'Pendiente',notes:'x'.repeat(3_500_000)}]).ok,false);
 assert.equal(writes.length,1,'nunca escribe registros inválidos o que superen el límite');
});

test('Caja, cliente y repartidor persisten antes de notificar un estado completado',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const cashier=app.slice(app.indexOf('function updateOrder('),app.indexOf('useEffect(()=>{courierOrdersRef.current=',app.indexOf('function updateOrder(')));
 const cancel=app.slice(app.indexOf('function confirmCancelOrder()'),app.indexOf('function saveRestaurantProfile(',app.indexOf('function confirmCancelOrder()')));
 const courier=app.slice(app.indexOf('function handleCourierAction('),app.indexOf('function repeatOrder(',app.indexOf('function handleCourierAction(')));
 for(const source of [cashier,cancel,courier]){
  assert.ok(source.includes('mutateDemoOrders(localStorage,'),'debe usar la versión actual antes de modificar UI');
  const write=source.indexOf('mutateDemoOrders(localStorage,');
  assert.ok(write<source.indexOf('courierOrdersRef.current='));
  assert.ok(/if\(!(?:result|outcome)\.ok\)/.test(source),'debe detenerse si falla el guardado');
 }
 assert.ok(cashier.includes('if(!outcome.ok)return {ok:false,reason:outcome.reason};'));
 assert.ok(courier.includes('if(!result.ok)return {ok:false,reason:result.reason};'));
});

test('Catálogo heredado corrupto no rompe la pantalla de Cliente ni los menús',()=>{
 const fallback=[a];
 const get=rows=>({getItem:()=>JSON.stringify(rows)});
 const broken=[
  [{id:'restaurant',items:[null]}],
  [{id:'restaurant',items:[{id:1,name:'Pollo',price:Infinity}]}],
  [{id:'restaurant',items:[{id:1,name:null,price:50}]}],
  [{id:'restaurant',items:[{name:'Baleada',price:45}]}],
  [{id:'restaurant',items:[{id:1,name:'Baleada',price:{amount:45}}]}],
 ];
 for(const rows of broken){
  assert.equal(validStoredRestaurants(rows),false);
  assert.deepEqual(safeReadStored(get(rows),'dv_places',fallback),fallback);
 }
 const accepted=[{id:99,name:'Restaurante de prueba',items:[{id:'SKU',name:'Baleada',price:45}]}];
 assert.equal(validStoredRestaurants(accepted),true);
 assert.deepEqual(safeReadStored(get(accepted),'dv_places',fallback),accepted);
 assert.equal(validStoredRestaurants([]),true);
});

test('Dos pestañas secuenciales conservan cambios independientes al releer el último lote',()=>{
 const map=new Map();
 const disk={getItem:key=>map.has(key)?map.get(key):null,setItem:(key,val)=>map.set(key,val)};
 const original=[
  {id:'A',kind:'food',placeId:1,status:'Pendiente'},
  {id:'B',kind:'food',placeId:1,status:'Pendiente'},
 ];
 assert.equal(persistDemoOrders(disk,original).ok,true);
 const staleTabA=structuredClone(original),staleTabB=structuredClone(original);
 const first=mutateDemoOrders(disk,staleTabB,latest=>changeDemoRestaurantOrder(latest,{
  orderId:'A',restaurantId:1,expectedStatus:'Pendiente',toStatus:'Aceptado',area:'cashier'
 }));
 assert.equal(first.ok,true);
 const second=mutateDemoOrders(disk,staleTabA,latest=>changeDemoRestaurantOrder(latest,{
  orderId:'B',restaurantId:1,expectedStatus:'Pendiente',toStatus:'Aceptado',area:'cashier'
 }));
 assert.equal(second.ok,true);
 assert.deepEqual(JSON.parse(map.get('dv_orders')).map(o=>o.status),['Aceptado','Aceptado']);
 assert.equal(second.orders[0].status,'Aceptado','no se pierde el cambio previo de otra pestaña');
});

test('Caja y repartidor rechazan tarjetas antiguas tras actualización de otra pestaña',()=>{
 const disk=new Map([['dv_orders',JSON.stringify([{id:'A',kind:'food',placeId:1,status:'Pendiente'}])]]);
 const storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
 const stale=JSON.parse(disk.get('dv_orders'));
 const first=mutateDemoOrders(storage,stale,latest=>changeDemoRestaurantOrder(latest,{
  orderId:'A',restaurantId:1,expectedStatus:'Pendiente',toStatus:'Aceptado',area:'cashier'
 }));
 assert.equal(first.ok,true);
 const afterFirst=disk.get('dv_orders');
 const duplicate=mutateDemoOrders(storage,stale,latest=>changeDemoRestaurantOrder(latest,{
  orderId:'A',restaurantId:1,expectedStatus:'Pendiente',toStatus:'Aceptado',area:'cashier'
 }));
 assert.equal(duplicate.ok,false);
 assert.match(duplicate.reason,/cambió/);
 assert.equal(disk.get('dv_orders'),afterFirst,'un intento con estado antiguo no sobrescribe datos');
});

test('Lectura corrupta, cuotas agotadas y excepciones no permiten mutaciones parciales',()=>{
 let writes=0;const disk=new Map();
 const storage={getItem:key=>disk.get(key)??null,setItem:(key,value)=>{writes++;disk.set(key,value)}};
 const seed=[{id:'A',status:'Pendiente',kind:'food'}];
 const malformed=['{','{}','[null]','[{"id":"A"}]'];
 for(const value of malformed){
  disk.set('dv_orders',value);
  const result=mutateDemoOrders(storage,seed,()=>({ok:true,orders:[]}));
  assert.equal(result.ok,false);
  assert.equal(disk.get('dv_orders'),value,'una lectura inválida no puede sobrescribir almacenamiento');
 }
 assert.equal(writes,0);
 disk.delete('dv_orders');
 assert.equal(mutateDemoOrders(storage,seed,()=>{throw Error('Fallo inesperado')}).ok,false);
 assert.equal(mutateDemoOrders(storage,seed,()=>({ok:false,reason:'Rechazado'})).ok,false);
 assert.equal(writes,0);
 const blocked={getItem:()=>JSON.stringify(seed),setItem(){throw Error('QuotaExceededError')}};
 assert.equal(mutateDemoOrders(blocked,seed,latest=>({ok:true,orders:latest})).ok,false);
 assert.equal(mutateDemoOrders(null,seed,()=>({ok:true,orders:seed})).ok,false);
});

test('Checkout bloquea una segunda confirmación sin cerrar ni volver a abrir la compra',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const checkout=app.slice(app.indexOf('function placeOrder(){'),app.indexOf('function sendMandado(){'));
 assert.ok(checkout.includes('if(checkoutCommittedRef.current)'));
 assert.ok(checkout.indexOf('checkoutCommittedRef.current=true')<checkout.indexOf('setCart([])'));
 assert.ok(app.includes('function openCustomerCheckout(){if(connected){window.location.assign(accountPath+\'#carrito\');return}if(!DEMO_ORDER_WRITES_ENABLED)'));
 assert.ok(app.includes('checkoutCommittedRef.current=false;'));
});

test('Disminuir una cantidad no borra silenciosamente otros productos dañados',()=>{
 const untouched={id:'una-foto',placeId:2,qty:0,name:'Producto antiguo'};
 const target={id:'plato',placeId:1,qty:2,name:'Baleada'};
 const cart=[untouched,target];
 const next=changeCartQuantity(cart,'plato',1,-1);
 assert.equal(next.length,2);
 assert.strictEqual(next[0],untouched);
 assert.equal(next[1].qty,1);
 const removed=changeCartQuantity(next,'plato',1,-1);
 assert.deepEqual(removed,[untouched]);
 assert.deepEqual(cart,[untouched,target],'el carrito anterior se mantiene intacto');
});

test('Pedidos repetidos y restaurantes sin nombre no entran al estado restaurado',()=>{
 const order={id:'ORD-1',status:'Pendiente'};
 const doubled=[order,{id:'ORD-1',status:'Aceptado'}];
 assert.equal(validStoredOrders(doubled),false);
 assert.equal(persistDemoOrders({setItem(){throw Error('NO DEBE ESCRIBIR')}},doubled).ok,false);
 assert.deepEqual(safeReadStored({getItem:()=>JSON.stringify(doubled)},'dv_orders',[]),[]);
 const badPlaces=[
  [{id:1,items:[]}],
  [{id:1,name:'Negocio',items:[{id:1,name:'Café',price:25},{id:'1',name:'Café doble',price:30}]}],
  [{id:1,name:'Negocio',items:[]},{id:'1',name:'Duplicado',items:[]}],
  [{id:1,name:'Negocio',items:[{id:11,name:'',price:25}]}],
 ];
 for(const bad of badPlaces){
  assert.equal(validStoredRestaurants(bad),false);
  assert.deepEqual(safeReadStored({getItem:()=>JSON.stringify(bad)},'dv_places',[]),[]);
 }
 const good=[{id:1,name:'Negocio',items:[{id:11,name:'Café',price:25}]}];
 assert.equal(validStoredRestaurants(good),true);
});

test('Datos locales dañados sobreviven al arranque sin sobrescritura silenciosa',()=>{
 assert.equal(corruptDemoSnapshot('dv_orders','{'),true);
 assert.equal(corruptDemoSnapshot('dv_orders','[{"id":1,"status":"Pendiente"},{"id":1,"status":"Listo"}]'),true);
 assert.equal(corruptDemoSnapshot('dv_places','[{"id":1,"items":[]}]'),true);
 assert.equal(corruptDemoSnapshot('dv_orders','[]'),false);
 assert.equal(corruptDemoSnapshot('dv_places','[]'),false);
 assert.equal(corruptDemoSnapshot('dv_orders',null),false);
 assert.equal(corruptDemoSnapshot('dv_cart','mal-formado'),false);
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const effect=main.slice(main.indexOf(' const values={dv_local_sales:'),main.indexOf(' persisted.current=next;'));
 assert.ok(effect.includes("corruptDemoSnapshot(key,localStorage.getItem(key))"));
 assert.ok(effect.indexOf("corruptDemoSnapshot(key,localStorage.getItem(key))")<effect.indexOf("localStorage.setItem(key,serialized)"));
 assert.ok(effect.includes('next[key]=serialized;'),'el estado local temporal no debe forzar reescrituras');
});

test('Los cambios de órdenes y catálogos de todos los paneles pasan por guardado común',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 for(const name of ['function placeOrder(){','function confirmCancelOrder(){','function updateOrder(','function handleCourierAction(','function seedDemo(){','function adminChange(']){
  const start=app.indexOf(name);
  assert.ok(start>=0,'función ausente: '+name);
  assert.ok(app.slice(start,start+4200).includes('mutateDemoOrders(localStorage,'),'mutación sin guardado: '+name);
 }
 for(const name of ['function saveRestaurantProfile(','function saveRestaurantOperatingStatus(','function saveRestaurantMenu(']){
  const start=app.indexOf(name);
  assert.ok(start>=0,'función ausente: '+name);
  assert.ok(app.slice(start,start+1900).includes('mutateDemoPlaces(localStorage,'),'ficha sin guardado: '+name);
 }
 assert.ok(!app.includes('setOrders(prev=>prev.map'),'sin cambios de órdenes por estado obsoleto');
 assert.ok(!app.includes('setOrders(previous=>[...samples'),'los pedidos demo se guardan antes de mostrar éxito');
});

test('Deslizador describe el avance y las instrucciones para lectores de pantalla',()=>{
 const slider=readFileSync(new URL('../src/SlideConfirm.jsx',import.meta.url),'utf8');
 assert.ok(slider.includes("const hintId=useId()"));
 assert.ok(slider.includes('aria-describedby={hintId}'));
 assert.ok(slider.includes('aria-valuetext={done?'));
 assert.ok(slider.includes('aria-atomic="true"'));
 assert.ok(slider.includes('id={hintId}'));
 assert.ok(slider.includes('role={error?"alert":"note"}'));
 assert.ok(slider.includes('Con teclado usá las flechas'));
 assert.ok(slider.includes("aria-label={label+(amount?' · Total '+amount:'')}"));
 assert.ok(slider.includes('if(confirmed!==true)'));
});

test('Módulos secundarios del Cliente se importan de forma diferida con indicador accesible',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 for(const file of ['ShareInstallHub','SponsorInquiryModal','CourierDemoLogin','OperationsExtras','GrowthFeatures']){
  assert.ok(app.includes("React.lazy(()=>import('./"+file+".jsx'))"),'debe importar bajo demanda: '+file);
  assert.ok(!app.includes("import "+file+" from './"+file+".jsx'"),'no debe precargar '+file);
 }
 assert.ok(app.includes('const featureLoading=<p className="dv-feature-loading" role="status"'));
 assert.ok(app.includes('<React.Suspense fallback={featureLoading}><ShareInstallHub'));
 assert.ok(app.includes('<React.Suspense fallback={featureLoading}><SponsorInquiryModal'));
 assert.ok(app.includes('<React.Suspense fallback={featureLoading}><GrowthFeatures'));
 assert.ok(app.includes('<React.Suspense fallback={featureLoading}><CourierDemoLogin'));
 assert.ok(!app.includes("import CourierGpsArrival from './CourierGpsArrival.jsx'"));
 assert.ok(!app.includes("import CourierMap from './CourierMap.jsx'"));
 assert.ok(css.includes('.dv-feature-loading'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
});

test('Una descarga diferida fallida no deja Cliente o Repartidor en una pantalla vacía',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const courier=readFileSync(new URL('../src/CourierOnlineDashboard.jsx',import.meta.url),'utf8');
 const boundary=readFileSync(new URL('../src/LazyPanelBoundary.jsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.ok(app.includes('<LazyPanelBoundary><App/></LazyPanelBoundary>'));
 assert.ok(app.includes('<LazyPanelBoundary><PwaUpdatePrompt/></LazyPanelBoundary>'));
 assert.equal(courier.split('<LazyPanelBoundary><React.Suspense').length-1,3);
 assert.equal(courier.split('</React.Suspense></LazyPanelBoundary>').length-1,3);
 assert.ok(boundary.includes('static getDerivedStateFromError()'));
 assert.ok(boundary.includes('role="alert"'));
 assert.ok(boundary.includes('window.location.reload()'));
 assert.ok(boundary.includes('Tu carrito y tus pedidos de prueba guardados'));
 assert.ok(css.includes('.dv-load-failure button:focus-visible'));
});

test('UUID creados en el menú pueden comprarse y repetirse sin romper el identificador',()=>{
 const uid='9baf03dd-8f42-4b51-984a-9d9483aa0b2b';
 const meal={id:uid,name:'Baleada especial',price:65,available:true};
 const p=restaurant('local-1','Comedor',[meal][0]);
 const simple={id:uid,placeId:'local-1',name:meal.name,price:65,qty:1};
 assert.equal(resolveCartProduct(simple,[meal]),meal);
 assert.equal(validateCartCatalog([simple],[p]),null);
 const withId={...simple,productId:uid};
 assert.equal(validateCartCatalog([withId],[p]),null);
 const customized={...simple,id:uid+'-abc123',productId:uid};
 assert.equal(resolveCartProduct(customized,[meal]),meal);
 assert.equal(validateCartCatalog([customized],[p]),null);
 const numeric={id:'101-random-custom',placeId:2,price:90,qty:1};
 assert.equal(resolveCartProduct(numeric,[{id:101,name:'Almuerzo',price:90}])?.id,101);
 assert.equal(resolveCartProduct({id:uid+'-missing'},[meal]),null,
  'no usar el primer segmento de un UUID como alias');
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(app.includes('productId:item.productId??item.id'));
 assert.ok(app.includes('const current=resolveCartProduct(item,place.items)'));
 assert.ok(app.includes('const base=resolveCartProduct(line,place.items)'));
});

test('Estrés de 120 pedidos mantiene el aislamiento de tres negocios y el cupo de repartidor',()=>{
 const createdAt='2026-11-19T10:00:00.000Z';
 const originals=Array.from({length:120},(_,n)=>({
  id:'STRESS-'+n,orderNo:'#STRESS-'+n,kind:'food',placeId:n%3+1,
  placeName:'Restaurante '+(n%3+1),delivery:'delivery',status:'Pendiente',pin:'123456',
  items:[{id:100+n,name:'Producto '+n,price:25,qty:1}],createdAt
 }));
 const disk=new Map();
 const storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
 assert.equal(persistDemoOrders(storage,originals).ok,true);
 const apply=(id,change)=>{
  const out=mutateDemoOrders(storage,originals,latest=>change(latest));
  assert.equal(out.ok,true,out.reason);
  return out;
 };
 for(const n of [0,3,6]){
  const id='STRESS-'+n;
  for(const [from,to,area] of [['Pendiente','Aceptado','cashier'],['Aceptado','Preparando','kitchen'],['Preparando','Listo','kitchen']]){
   apply(id,latest=>changeDemoRestaurantOrder(latest,{orderId:id,restaurantId:1,expectedStatus:from,toStatus:to,area},today));
  }
 }
 const saved=()=>JSON.parse(disk.get('dv_orders'));
 assert.equal(saved().length,120);
 assert.equal(kitchenQueues(saved(),1,Date.now()).ready.length,3);
 assert.equal(kitchenQueues(saved(),2,Date.now()).ready.length,0);
 assert.equal(kitchenQueues(saved(),3,Date.now()).pending.length,40);
 const r='demo-rider-1';
 for(const id of ['STRESS-0','STRESS-3'])
  apply(id,latest=>applyCourierAction(latest,id,'accept',r,{online:true},today));
 const blocked=mutateDemoOrders(storage,originals,latest=>applyCourierAction(latest,'STRESS-6','accept',r,{online:true},today));
 assert.equal(blocked.ok,false);
 assert.match(blocked.reason,/dos entregas/);
 assert.equal(courierQueues(saved(),r).active.length,2);
 assert.equal(saved().find(x=>x.id==='STRESS-6').courierAccepted,undefined);
 for(const [action,options] of [['pickup',{}],['route',{}],['arrive',{gpsVerified:true}]]){
  apply('STRESS-0',latest=>applyCourierAction(latest,'STRESS-0',action,r,options,today));
 }
 assert.equal(validateCourierAction(saved(),'STRESS-0','deliver',r,{pin:'654321'}).ok,false);
 apply('STRESS-0',latest=>applyCourierAction(latest,'STRESS-0','deliver',r,{pin:'123456'},today));
 assert.equal(courierQueues(saved(),r).active.length,1);
 apply('STRESS-6',latest=>applyCourierAction(latest,'STRESS-6','accept',r,{online:true},today));
 assert.equal(courierQueues(saved(),r).active.length,2);
 assert.equal(courierQueues(saved(),r).history.length,1);
 assert.equal(saved().length,120);
 assert.equal(saved().filter(x=>x.placeId===2&&x.status!=='Pendiente').length,0);
});

test('Un build público sin backend no permite pedidos locales que aparenten ser reales',()=>{
 const app=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const flags=readFileSync(new URL('../src/release-flags.js',import.meta.url),'utf8');
 assert.ok(flags.includes('export const DEMO_ORDER_WRITES_ENABLED=INTERNAL_PREVIEW_ENABLED;'));
 assert.ok(flags.includes("import.meta.env.DEV&&import.meta.env.VITE_DVOLADA_INTERNAL_PREVIEW==='true'"),
  'no se debe habilitar la demostración con una bandera en build de producción');
 const opening=app.slice(app.indexOf('function openCustomerCheckout(){'),app.indexOf('function saveAddress(){'));
 const checkout=app.slice(app.indexOf('function placeOrder(){'),app.indexOf('function sendMandado(){'));
 const grocery=app.slice(app.indexOf('function sendMandado(){'),app.indexOf('function rateOrder(){'));
 assert.ok(opening.startsWith('function openCustomerCheckout(){if(connected){window.location.assign(accountPath+\'#carrito\');return}if(!DEMO_ORDER_WRITES_ENABLED)'));
 assert.ok(checkout.startsWith('function placeOrder(){if(connected)return false;if(!DEMO_ORDER_WRITES_ENABLED)'));
 assert.ok(grocery.startsWith('function sendMandado(){if(!DEMO_ORDER_WRITES_ENABLED)'));
 assert.ok(opening.includes('todavía no están habilitados'));
 assert.ok(checkout.includes('No se puede confirmar un pedido real'));
 assert.ok(app.includes('DEMO_ORDER_WRITES_ENABLED,isPubliclyHidden'));
});
