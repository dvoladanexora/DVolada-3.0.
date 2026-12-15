/* Run against the locally packaged QA Worker, never against a deployed endpoint.
 * From repo root: npm ci && VITE_DVOLADA_LIVE_MODE=true npm run build
 * node scripts/package-qa-worker.mjs
 * DVOLADA_QA_WRANGLER=/path/to/wrangler node scripts/check-local-qa-worker-order.mjs
 * Requires Wrangler 4 (bundled Miniflare and SQL migration splitter), Node 22+.
 * If the local workerd does not support the deployed date yet, set
 * DVOLADA_LOCAL_COMPAT_DATE explicitly; the output will report the date used.
 */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID} from 'node:crypto';
import {createLiveApi} from '../src/live/live-api.js';
import {hmacHex} from '../backend/src/security.js';

const require=createRequire(import.meta.url);
const wrangler=process.env.DVOLADA_QA_WRANGLER||'wrangler';
const {unstable_splitSqlQuery:splitSql}=require(wrangler);
const {Miniflare:NativeMiniflare,convertV4MiniflareOptions}=createRequire(require.resolve(wrangler))('miniflare');
class Miniflare extends NativeMiniflare {constructor(opts){super(convertV4MiniflareOptions?convertV4MiniflareOptions(opts):opts)}}
const host='dvolada-qa.dvoladanexora.workers.dev';
const origin='https://'+host;
const bindings={
 DVOLADA_QA_HOST:host,CORS_ORIGINS:origin,QA_CLIENT_ACCESS:'true',QA_PUBLIC_AUTH:'true',
 QA_PUSH_ALLOWED:'false',ORDER_CREATION_ENABLED:'true',
 SESSION_PEPPER:'synthetic-only-session-pepper-never-deploy-1234567890',
 PIN_SECRET:'synthetic-only-delivery-pin-key-never-deploy-0987654321',
};
const compatibilityDate=process.env.DVOLADA_LOCAL_COMPAT_DATE||'2026-11-20';
let outboundAttempts=0;
const mf=new Miniflare({modules:true,
 scriptPath:fileURLToPath(new URL('../dist/qa-worker.mjs',import.meta.url)),
 compatibilityDate, outboundService:()=>{outboundAttempts++;return new Response(null,{status:503})},
 d1Databases:{DB:'volatile-order-qa'},bindings,
});
try{
 const DB=await mf.getD1Database('DB');
 const migrations=new URL('../backend/migrations/',import.meta.url);
 for(const file of (await readdir(migrations)).filter(p=>/^\d{4}_.*\.sql$/.test(p)).sort()){
  const sql=await readFile(new URL(file,migrations),'utf8');
  await DB.batch(splitSql(sql).map(statement=>DB.prepare(statement)));
 }
 const [restaurant,otherRestaurant,product]=Array.from({length:3},()=>randomUUID());
 for(const [id,name] of [[restaurant,'Comedor ficticio A'],[otherRestaurant,'Comedor ficticio B']]){
  await DB.prepare(`INSERT INTO restaurants(id,name,plan,subscription_status,online_state,delivery_fee_minor)
   VALUES(?,?,'ONLINE','active','open',500)`).bind(id,name).run();
 }
 await DB.prepare('INSERT INTO products(id,restaurant_id,name,price_minor) VALUES(?,?,?,?)')
  .bind(product,restaurant,'Baleada ficticia',5000).run();

 async function seededSession(name,role,membership){
  const token=randomBytes(32).toString('base64url'), id=randomUUID();
  await DB.prepare('INSERT INTO users(id,display_name,account_role) VALUES(?,?,?)').bind(id,name,role).run();
  await DB.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)')
   .bind(randomUUID(),id,await hmacHex(bindings.SESSION_PEPPER,'session:v1:'+token),Math.floor(Date.now()/1000)+3600).run();
  if(membership) await DB.prepare("INSERT INTO restaurant_memberships(restaurant_id,user_id,staff_role) VALUES(?,?,'manager')")
   .bind(membership,id).run();
  if(role==='courier') await DB.prepare('INSERT INTO courier_profiles(user_id,active,max_active_orders) VALUES(?,1,2)').bind(id).run();
  return {id,api:client(()=>token)};
 }

 function client(getSessionToken=()=>null){
  let cookie='', account=null;
  return createLiveApi({baseUrl:origin,getSessionToken,getClientAccount:()=>account,
   fetchImpl:async(url,init)=>{
    // Crucial: dispatch locally even though the production-built code expects the HTTPS QA host.
    assert.equal(new URL(url).origin,origin);
    const headers=new Headers(init.headers);
    headers.set('origin',origin);
    if(cookie)headers.set('cookie',cookie);
    const response=await mf.dispatchFetch(url,{...init,headers});
    const setCookie=response.headers.get('set-cookie');
    if(setCookie?.startsWith('__Host-dvolada-client=')){
     assert.match(setCookie,/; Secure; HttpOnly; SameSite=Strict/);
     cookie=setCookie.split(';')[0];
    }
    if(new URL(url).pathname==='/api/v1/auth/me'&&response.ok){
     account=(await response.clone().json()).user.id;
    }
    return response;
   },
  });
 }

 const shell=await mf.dispatchFetch(origin+'/');
 assert.equal(shell.status,200); assert.match(await shell.text(),/\/assets\/[^"'<>]+\.js/);
 assert.equal((await mf.dispatchFetch('https://example.invalid/')).status,404);
 const {version}=await (await mf.dispatchFetch(origin+'/version.json')).json();
 assert.match(version,/^[0-9a-f]{40}$/);
 if(process.env.DVOLADA_EXPECTED_BUILD) assert.equal(version,process.env.DVOLADA_EXPECTED_BUILD);
 const customer=client(), otherCustomer=client();
 for(const [api,suffix] of [[customer,'a'],[otherCustomer,'b']]){
  const login='qa.local.order.'+suffix,password='solo-local-orden-123456';
  await api.clientPassword('register',{login,password,displayName:'Cliente ficticio '+suffix,phone:'+5040000000'+(suffix==='a'?1:2)});
  await api.clientPassword('login',{login,password});
  assert.equal((await api.me(true)).user.role,'customer');
 }
 const [staff,otherStaff,courier,otherCourier]=await Promise.all([
  seededSession('Gerencia A','customer',restaurant),seededSession('Gerencia B','customer',otherRestaurant),
  seededSession('Repartidor A','courier'),seededSession('Repartidor B','courier'),
 ]);
 const intent={restaurantId:restaurant,items:[{productId:product,quantity:2}],deliveryMethod:'delivery',
  deliveryAddress:'Dirección ficticia QA interna',phone:'+50400000001',expectedTotalMinor:10500};
 const control=await seededSession('Operador ficticio','platform_admin');
 const key=randomUUID();
 const created=await customer.createOrder(intent,key);
 const repeated=await customer.createOrder(intent,key);
 const {id}=created.order;
 assert.equal(repeated.order.id,id);assert.equal(repeated.replayed,true);
 assert.equal(created.order.totalMinor,10500);
 assert.match(created.deliveryPin,/^[0-9]{6}$/);
 assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM online_orders').first()).n,1);
 await assert.rejects(otherCustomer.customerOrder(id),{status:404});
 await assert.rejects(otherCustomer.customerDeliveryPin(id),{status:404});
 assert.deepEqual(await customer.customerDeliveryPin(id),{deliveryPin:created.deliveryPin});
 await assert.rejects(otherStaff.api.restaurantOrder(otherRestaurant,id),{status:404});
 const ticket=(await staff.api.restaurantOrder(restaurant,id)).order;
 assert.equal(ticket.deliveryPin,undefined);
 assert.equal(ticket.items[0].quantity,2);
 async function check(status){
  const {order}=await customer.customerOrder(id);
  assert.equal(order.status,status);
  return order;
 }
 let order=await check('Pendiente');
 for(const status of ['Aceptado','Preparando','Listo']){
  await staff.api.restaurantStatus(restaurant,order,status,randomUUID());
  order=await check(status);
 }
 await staff.api.assignCourier(restaurant,order,courier.id,randomUUID());
 assert(!(await otherCourier.api.courierOrders()).orders.some(x=>x.id===id));
 order=(await courier.api.courierOrders()).orders.find(x=>x.id===id);
 assert.equal(order.courierResponse,'offered');
 await assert.rejects(courier.api.courierReportIncident(id,'address_not_found'),{status:404});
 await courier.api.courierOffer(order,'accept',randomUUID());
 order=(await courier.api.courierOrders()).orders.find(x=>x.id===id);
 assert.equal(order.courierResponse,'accepted');
 await assert.rejects(otherCourier.api.courierReportIncident(id,'customer_unresponsive'),{status:404});
 await assert.rejects(customer.courierReportIncident(id,'order_problem'),{status:403});
 await assert.rejects(courier.api.courierReportIncident(id,'unknown'),{status:400});
 assert.deepEqual(await courier.api.courierReportIncident(id,'address_not_found'),{received:true});
 assert.deepEqual(await courier.api.courierReportIncident(id,'address_not_found'),{received:true});
 assert.deepEqual(await courier.api.courierReportIncident(id,'customer_unresponsive'),{received:true});
 await check('Listo');
 assert.equal((await customer.claim(id)).claim,null,'Customer claims are independent of courier incidents');
 const alerts=await control.api.control('claims');
 assert.deepEqual(alerts.courierIncidents.map(i=>i.reason).sort(),['address_not_found','customer_unresponsive']);
 assert.equal(alerts.courierIncidents[0].courier_name,'Repartidor A');
 await assert.rejects(otherCourier.api.control('claims'),{status:403});
 const incidentId=alerts.courierIncidents.find(i=>i.reason==='address_not_found').id;
 await control.api.control('courier-incidents/'+incidentId,{method:'PATCH',body:{resolution:'Dirección confirmada con el negocio.'}});
 assert.equal((await control.api.control('claims?status=resolved')).courierIncidents[0].id,incidentId);

 for(const status of ['Recogido','En camino','En ubicación']){
  await courier.api.courierStatus(order,status,randomUUID());
  order=await check(status);
 }
 const wrong=created.deliveryPin==='000000'?'000001':'000000';
 await assert.rejects(courier.api.courierDeliver(order,wrong,randomUUID()),{code:'PIN_INVALID'});
 await check('En ubicación');
 await courier.api.courierDeliver(order,created.deliveryPin,randomUUID());
 await check('Entregado');
 assert.deepEqual(await customer.customerDeliveryPin(id),{deliveryPin:null});
 await assert.rejects(courier.api.courierReportIncident(id,'order_problem'),{status:404});
 const {events}=await staff.api.restaurantChanges(restaurant);
 assert(events.some(e=>e.order_id===id&&e.to_status==='Entregado'));
 assert.equal(outboundAttempts,0,'The ordering flow must not attempt calls to third parties');
 console.log({version,compatibilityDate});
 console.log('Local QA Worker + D1: customer password/cookie, isolated roles, one order on retry, correct total, and delivery only with valid PIN.');
}finally{await mf.dispose();}
