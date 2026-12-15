/* Test packaged QA Worker against a fresh, synthetic D1 only. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes} from 'node:crypto';
import {hmacHex} from '../backend/src/security.js';
import {buildRestaurantEmailInvitation} from '../backend/src/restaurant-email-access.js';
import {qaPushAudience} from '../backend/src/qa-order-push.js';
const require=createRequire(import.meta.url);
const runtime=process.env.DVOLADA_QA_WRANGLER||'wrangler';
const {unstable_splitSqlQuery:split}=require(runtime);
const {Miniflare:NativeMiniflare,convertV4MiniflareOptions}=createRequire(require.resolve(runtime))('miniflare');
class Miniflare extends NativeMiniflare {constructor(opts){super(convertV4MiniflareOptions?convertV4MiniflareOptions(opts):opts)}}
const host='dvolada-qa.dvoladanexora.workers.dev',origin='https://'+host;
const bindings={DVOLADA_QA_HOST:host,CORS_ORIGINS:origin,QA_CLIENT_ACCESS:'true',QA_PUBLIC_AUTH:'true',
 QA_PUSH_ALLOWED:'false',DVOLADA_RESTAURANT_EMAIL_ACCESS:'true',SESSION_PEPPER:'fixture-only-auto-offer-session-secret-2026',
 PIN_SECRET:'fixture-only-auto-offer-separate-pin-secret-2026'};
let outbound=0;
const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL('../dist/qa-worker.mjs',import.meta.url)),
 compatibilityDate:process.env.DVOLADA_LOCAL_COMPAT_DATE||'2026-11-20',bindings,
 d1Databases:{DB:'temporary-restaurant-auto-offer'},outboundService:()=>{outbound++;return new Response(null,{status:503});}});
try{
 const db=await mf.getD1Database('DB');
 const migrations=new URL('../backend/migrations/',import.meta.url);
 for(const file of (await readdir(migrations)).filter(f=>/^\d{4}_.*\.sql$/.test(f)).sort()){
  await db.batch(split(await readFile(new URL(file,migrations),'utf8')).map(sql=>db.prepare(sql)));
 }
 const [r1,r2]=[randomUUID(),randomUUID()];
 for(const r of [r1,r2])await db.prepare("INSERT INTO restaurants(id,name,plan,subscription_status,online_state) VALUES(?,?,'ONLINE','active','open')")
  .bind(r,'Negocio ficticio').run();
 async function user({role='customer',restaurant,staffRole,active=1,available=1,max=2,locked=0}={}){
  const id=randomUUID(),token=randomBytes(32).toString('base64url');
  await db.batch([
   db.prepare('INSERT INTO users(id,display_name,account_role,admin_locked) VALUES(?,?,?,?)').bind(id,'Cuenta ficticia',role,locked),
   db.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,unixepoch()+300)')
    .bind(randomUUID(),id,await hmacHex(bindings.SESSION_PEPPER,'session:v1:'+token)),
   ...restaurant?[db.prepare('INSERT INTO restaurant_memberships(restaurant_id,user_id,staff_role) VALUES(?,?,?)')
    .bind(restaurant,id,staffRole)]:[],
   ...role==='courier'?[db.prepare('INSERT INTO courier_profiles(user_id,active,available,max_active_orders) VALUES(?,?,?,?)')
    .bind(id,active,available,max)]:[]
  ]);
  return {id,token};
 }
 const [owner,manager,otherOwner,kitchen,buyer,busy,free,capped,unavailable,inactive,locked]=await Promise.all([
  user({restaurant:r1,staffRole:'owner'}),user({restaurant:r1,staffRole:'manager'}),user({restaurant:r2,staffRole:'owner'}),
  user({restaurant:r1,staffRole:'kitchen'}),user(),
  user({role:'courier'}),user({role:'courier'}),user({role:'courier',max:1}),
  user({role:'courier',available:0}),user({role:'courier',active:0}),user({role:'courier',locked:1})
 ]);
 async function order({restaurant=r1,status='Aceptado',courier=null,response='unassigned',expires=null,method='delivery'}={}){
  const id=randomUUID();
  await db.prepare(`INSERT INTO online_orders(id,restaurant_id,customer_id,courier_id,order_number,delivery_method,
   status,subtotal_minor,delivery_fee_minor,total_minor,customer_phone_e164,courier_response,courier_offer_expires_at)
   VALUES(?,?,?,?,?,?,?,100,0,100,'+50400000000',?,?)`)
   .bind(id,restaurant,buyer.id,courier,id.slice(0,8),method,status,response,expires).run();
  return id;
 }
 async function call(path,actor,body,{restaurant,key=randomUUID(),method='PATCH',cookies,scoped=false}={}){
  const headers=new Headers({'content-type':'application/json','idempotency-key':key,'origin':origin});
  if(scoped)headers.set('x-dvolada-restaurant','1');
  if(cookies){headers.set('cookie',cookies);headers.set('x-client-account',actor.id);}
  else if(actor)headers.set('authorization','Bearer '+actor.token);
  if(restaurant)headers.set('x-restaurant-id',restaurant);
  const response=await mf.dispatchFetch(origin+path,{headers,method,body:JSON.stringify(body)});
  assert.equal(response.headers.get('cache-control'),'no-store');
  return {status:response.status,body:await response.json()};
 }
 const restaurantAction=(id,action,actor,body,opt={})=>call('/api/v1/restaurant/orders/'+id+'/'+action,actor,body,{restaurant:r1,...opt});
 const auto=(id,actor,options={})=>restaurantAction(id,'assign-available',actor,{expectedVersion:1},options);
 const select=id=>db.prepare('SELECT courier_id,version,courier_response,courier_offer_expires_at FROM online_orders WHERE id=?').bind(id).first();
 await order({courier:busy.id,response:'accepted',status:'En camino'});
 await order({courier:capped.id,response:'accepted',status:'Recogido'});
 // An expired offer does not count against the current load.
 await order({courier:free.id,response:'offered',expires:1});
 const id=await order(),key=randomUUID(),outside=await order({restaurant:r2});
 assert.equal((await auto(id,null)).status,401);
 assert.equal((await auto(id,kitchen)).status,403);
 assert.equal((await auto(outside,owner)).status,404);
 assert.equal((await auto(id,otherOwner,{restaurant:r2})).status,404);
 assert.equal((await auto(await order({method:'pickup'}),owner)).body.error,'ORDER_CHANGED');
 assert.equal((await auto(await order({status:'Pendiente'}),owner)).body.error,'ORDER_CHANGED');

 const first=await auto(id,owner,{key});
 assert.deepEqual(first,{status:200,body:{order:{id,courierId:free.id,version:2,courierResponse:'offered'},replayed:false}});
 assert.equal((await select(id)).courier_response,'offered');
 assert.ok((await select(id)).courier_offer_expires_at>Math.floor(Date.now()/1000)+880);
 const event=await db.prepare(`SELECT p.event_id,p.kind,p.audience
  FROM order_push_outbox p JOIN online_order_events e ON e.id=p.event_id WHERE e.order_id=? AND p.kind='courier_assigned'`).bind(id).first();
 assert.ok(event);
 assert.deepEqual((await qaPushAudience(db,event)).externalIds,['dvolada-qa:'+free.id]);
 const again=await auto(id,owner,{key});
 assert.equal(again.body.replayed,true);assert.deepEqual(again.body.order,first.body.order);
 assert.equal((await auto(await order(),owner,{key})).body.error,'IDEMPOTENCY_KEY_REUSED');
 assert.equal((await restaurantAction(id,'assign',owner,{expectedVersion:1,courierId:free.id},{key})).body.error,'IDEMPOTENCY_KEY_REUSED');
 assert.equal((await auto(id,owner)).body.error,'ORDER_CHANGED');

 const reject=await call('/api/v1/courier/orders/'+id+'/offer',free,{expectedVersion:2,action:'reject'},{method:'POST'});
 assert.equal(reject.status,200);
 // The explicitly declined rider is not immediately offered the same work again.
 const invitation=await buildRestaurantEmailInvitation({...bindings,DB:db},{email:'manager@example.test',userId:manager.id,restaurantId:r1});
 await invitation.statement.run();
 const activated=await mf.dispatchFetch(origin+'/api/v1/auth/restaurant/password/activate',{
  method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify({
   email:invitation.email,code:invitation.code,password:'fake-auto-offer-test-password'
  })
 });
 assert.equal(activated.status,200);
 const scopedCookie=activated.headers.get('set-cookie').split(';')[0];
 const changed=await restaurantAction(id,'assign-available',manager,{expectedVersion:3},{cookies:scopedCookie,scoped:true});
 assert.equal(changed.status,200);assert.equal(changed.body.order.courierId,busy.id);
 const accept=await call('/api/v1/courier/orders/'+id+'/offer',busy,{expectedVersion:4,action:'accept'},{method:'POST'});
 assert.equal(accept.status,200);assert.equal((await select(id)).courier_response,'accepted');

 const concurrentId=await order(),raceKey=randomUUID();
 const repeated=await Promise.all([auto(concurrentId,owner,{key:raceKey}),auto(concurrentId,owner,{key:raceKey})]);
 assert.deepEqual(repeated.map(x=>x.status),[200,200]);
 assert.deepEqual(repeated.map(x=>x.body.replayed).sort(),[false,true]);
 assert.equal(repeated[0].body.order.courierId,repeated[1].body.order.courierId);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM order_assignments WHERE order_id=?').bind(concurrentId).first()).n,1);
 const collision=await order();
 const race=await Promise.all([
  auto(collision,owner), restaurantAction(collision,'assign',manager,{expectedVersion:1,courierId:free.id})
 ]);
 assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM order_assignments WHERE order_id=?').bind(collision).first()).n,1);
 const empty=await auto(await order(),owner);
 assert.equal(empty.status,409);assert.equal(empty.body.error,'NO_COURIER_AVAILABLE');
 // Restore one courier slot and compete with distinct orders.
 await db.prepare("UPDATE online_orders SET status='Cancelado' WHERE id=?").bind(collision).run();
 const capacity=await Promise.all([auto(await order(),owner),auto(await order(),manager)]);
 assert.deepEqual(capacity.map(x=>x.status).sort(),[200,409]);
 assert.equal(capacity.find(x=>x.status===409).body.error,'NO_COURIER_AVAILABLE');
 assert.equal(outbound,0);
 console.log('D1 temporal: menor carga, elegibilidad, oferta no aceptada, rechazo, idempotencia, competencia manual, outbox y cero conexiones externas.');
}finally{await mf.dispose();}
