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


 const otherFree=await user({role:'courier'});
 const first=await auto(id,owner,{key});
 assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.body.broadcast,true);
 assert.equal(first.body.order.courierResponse,'unassigned');assert.ok(first.body.eligibleCount>=2);
 assert.equal((await select(id)).courier_id,null);
 assert.equal((await auto(id,owner,{key})).body.replayed,true);
 const take=actor=>call('/api/v1/courier/orders/'+id+'/take',actor,{expectedVersion:1},{method:'POST'});
 const results=await Promise.all([take(free),take(otherFree)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409],JSON.stringify(results));
 const won=await select(id);assert.ok([free.id,otherFree.id].includes(won.courier_id));assert.equal(won.courier_response,'accepted');
 assert.equal((await take(unavailable)).status,409);
 assert.equal(outbound,0);console.log('PASS: deployed Worker on temporary D1, only eligible recipients, unassigned broadcast, retry idempotency, two couriers racing: exactly one winner, no external push.');
}finally{await mf.dispose();}
