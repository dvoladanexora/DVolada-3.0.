/* Run only with local Miniflare and temporary synthetic D1. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes} from 'node:crypto';
import {hmacHex} from '../backend/src/security.js';
import {purgeExpiredOrderLocations} from '../backend/src/order-live-location.js';

const require=createRequire(import.meta.url);
const wrangler=process.env.DVOLADA_QA_WRANGLER||'wrangler';
const {unstable_splitSqlQuery:splitSql}=require(wrangler);
const {Miniflare:NativeMiniflare,convertV4MiniflareOptions}=createRequire(require.resolve(wrangler))('miniflare');
class Miniflare extends NativeMiniflare {constructor(opts){super(convertV4MiniflareOptions?convertV4MiniflareOptions(opts):opts)}}
const host='dvolada-qa.dvoladanexora.workers.dev',origin='https://'+host;
const bindings={DVOLADA_QA_HOST:host,CORS_ORIGINS:origin,QA_CLIENT_ACCESS:'true',
 DVOLADA_ORDER_TRACKING:'true',SESSION_PEPPER:'test-only-dvolada-location-session-pepper',
 PIN_SECRET:'different-test-only-dvolada-location-pin-secret'};
const compatibilityDate=process.env.DVOLADA_LOCAL_COMPAT_DATE||'2026-11-20';
const scriptPath=fileURLToPath(new URL('../dist/qa-worker.mjs',import.meta.url));
const mf=new Miniflare({modules:true,scriptPath,compatibilityDate,bindings,d1Databases:{DB:'temporary-tracking'},
 outboundService:()=>new Response(null,{status:503})});
try {
 const DB=await mf.getD1Database('DB');
 const dir=new URL('../backend/migrations/',import.meta.url);
 for(const file of (await readdir(dir)).filter(p=>/^\d{4}_.*\.sql$/.test(p)).sort()){
  await DB.batch(splitSql(await readFile(new URL(file,dir),'utf8')).map(sql=>DB.prepare(sql)));
 }
 async function user(role){
  const id=randomUUID(),session=randomUUID(),token=randomBytes(32).toString('base64url');
  await DB.batch([
   DB.prepare('INSERT INTO users(id,display_name,account_role) VALUES(?,?,?)').bind(id,'Persona de prueba',role),
   DB.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,unixepoch()+300)')
    .bind(session,id,await hmacHex(bindings.SESSION_PEPPER,'session:v1:'+token)),
   ...(role==='courier'?[DB.prepare('INSERT INTO courier_profiles(user_id,active) VALUES(?,1)').bind(id)]:[])
  ]);
  return {id,token};
 }
 const [owner,otherCustomer,courier,otherCourier]=await Promise.all([
  user('customer'),user('customer'),user('courier'),user('courier')
 ]);
 const restaurant=randomUUID(),id=randomUUID();
 await DB.prepare("INSERT INTO restaurants(id,name,plan,subscription_status,online_state) VALUES(?,?,'ONLINE','active','open')").bind(restaurant,'Restaurante de prueba').run();
 await DB.prepare(`INSERT INTO online_orders(id,restaurant_id,customer_id,courier_id,order_number,delivery_method,status,
  subtotal_minor,delivery_fee_minor,total_minor,courier_response,customer_phone_e164)
  VALUES(?,?,?,?,?,'delivery','En camino',100,0,100,'accepted','+50400000000')`)
 .bind(id,restaurant,owner.id,courier.id,'GPS-ficticio').run();
 const route=(kind)=>'/api/v1/'+kind+'/orders/'+id+'/location';
 const write=(u,params,method='POST')=>call(route('courier'),u,method,params);
 const read=u=>call(route('customer'),u);
 const now=()=>Math.floor(Date.now()/1000);
 const sample=(patch={})=>({latitude:14.44953,longitude:-89.16168,accuracy:16,capturedAt:now(),...patch});
 async function call(path,u,method='GET',body){
  const headers=new Headers({'origin':origin});
  if(u)headers.set('authorization','Bearer '+u.token);
  if(body!==undefined)headers.set('content-type','application/json');
  const response=await mf.dispatchFetch(origin+path,{method,headers,...body!==undefined&&{body:JSON.stringify(body)}});
  assert.equal(response.headers.get('cache-control'),'no-store');
  return {status:response.status,body:await response.json()};
 }
 assert.equal((await read(null)).status,401);
 assert.equal((await read(courier)).status,403);
 assert.equal((await read(otherCustomer)).status,404);
 assert.equal((await write(owner,sample())).status,403);
 assert.equal((await write(otherCourier,sample())).status,404);
 for(const invalid of [sample({latitude:91}),sample({longitude:-181}),sample({accuracy:-1}),sample({capturedAt:now()-60}),sample({capturedAt:now()+20})])
  assert.equal((await write(courier,invalid)).status,400);
 assert.equal((await write(courier,sample())).status,200);
 const received=(await read(owner)).body.location;
 assert.deepEqual({...received,updatedAt:0},{latitude:14.44953,longitude:-89.16168,accuracy:16,updatedAt:0});
 assert.ok(Math.abs(received.updatedAt-now())<=2);
 assert.equal((await write(courier,sample({capturedAt:now()+1}))).status,429);
 assert.equal((await write(otherCourier,undefined,'DELETE')).status,200,'opaque stop acknowledgment for ineligible order');
 assert.notEqual((await read(owner)).body.location,null);
 assert.equal((await write(courier,undefined,'DELETE')).status,200);
 assert.equal((await read(owner)).body.location,null);
 assert.equal((await write(courier,sample())).status,429,'an in-flight sample cannot resume sharing');
 // Simulate elapsed cooldown without sleeping or changing the server clock.
 await DB.prepare('UPDATE order_live_locations SET captured_at=unixepoch()-11,updated_at=unixepoch()-11 WHERE order_id=?').bind(id).run();
 assert.equal((await write(courier,sample())).status,200);
 await DB.prepare('UPDATE order_live_locations SET captured_at=unixepoch()-91,updated_at=unixepoch()-91 WHERE order_id=?').bind(id).run();
 assert.equal((await read(owner)).body.location,null);
 await purgeExpiredOrderLocations({...bindings,DB});
 assert.equal(await DB.prepare('SELECT latitude FROM order_live_locations WHERE order_id=?').bind(id).first(),null);
 assert.equal((await write(courier,sample())).status,200);
 await DB.prepare('UPDATE online_orders SET courier_id=? WHERE id=?').bind(otherCourier.id,id).run();
 assert.equal(await DB.prepare('SELECT latitude FROM order_live_locations WHERE order_id=?').bind(id).first(),null);
 assert.equal((await write(courier,sample())).status,404);
 assert.equal((await write(otherCourier,sample())).status,200);
 await DB.prepare("UPDATE online_orders SET status='Entregado' WHERE id=?").bind(id).run();
 assert.equal(await DB.prepare('SELECT latitude FROM order_live_locations WHERE order_id=?').bind(id).first(),null);
 assert.equal((await read(owner)).body.location,null);
 assert.equal((await write(otherCourier,sample())).status,404);
 console.log('GPS D1 temporal: permisos por pedido, validación, límites, suspensión, edad, reasignación y cierre.');
}finally{await mf.dispose();}
