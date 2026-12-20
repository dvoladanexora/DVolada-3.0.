// Synthetic-only. Every request goes to a disposable Miniflare instance.
const {Miniflare}=require('../../siac-piloto-qa/app/node_modules/miniflare');
const {readFileSync}=require('node:fs');
const {randomUUID,randomBytes,createHmac}=require('node:crypto');
const assert=require('node:assert/strict');
const qa='https://dvolada-qa.dvoladanexora.workers.dev';
const secret='Dvolada isolated test session pepper current!';
const layer='../release-1216/dvolada-caja-addon/';
const mf=new Miniflare({modules:true,script:readFileSync(layer+'qa-restaurant-chrome-online.mjs','utf8'),
 compatibilityDate:'2026-05-22',d1Databases:{DB:'orders-native-contract'},bindings:{
 DVOLADA_QA_HOST:new URL(qa).hostname,CORS_ORIGINS:qa,SESSION_PEPPER:secret,PIN_SECRET:'Synthetic different 32 byte test PIN key!',QA_CLIENT_ACCESS:'true',
 QA_PUBLIC_AUTH:'true',QA_RESTAURANT_COMMERCIAL:'true',DVOLADA_ORDER_TRACKING:'true',
 },outboundService:()=>new Response('no outbound in this isolated test',{status:503})});
(async()=>{
 const db=await mf.getD1Database('DB'),stmt=(sql,...a)=>db.prepare(sql).bind(...a);
 for(const statement of JSON.parse(readFileSync(layer+'qa-schema.json')))await stmt(statement).run();
 const [restaurant,customer,courier,other,active,pending,delivered,product]=Array.from({length:8},randomUUID);
 await stmt("INSERT INTO restaurants(id,name,plan,subscription_status,online_state,delivery_fee_minor) VALUES(?, 'Restaurante Ficticio','ONLINE','active','open',1400)",restaurant).run();
 const tokens={};
 for(const [id,role] of [[customer,'customer'],[courier,'courier'],[other,'customer']]){
  await stmt('INSERT INTO users(id,display_name,account_role) VALUES(?,?,?)',id,'Cuenta ficticia '+role,role).run();
  const token=randomBytes(32).toString('base64url');tokens[id]=token;
  const hash=createHmac('sha256',secret).update('session:v1:'+token).digest('hex');
  await stmt('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,unixepoch()+300)',randomUUID(),id,hash).run();
 }
 await stmt('INSERT INTO courier_profiles(user_id,active) VALUES(?,1)',courier).run();
 await stmt("INSERT INTO products(id,restaurant_id,name,price_minor) VALUES(?,?,'Almuerzo ficticio',4000)",product,restaurant).run();
 for(const [id,number,status,rider] of [[active,'DV-01','En camino',courier],[pending,'DV-02','Pendiente',null],[delivered,'DV-03','Entregado',courier]]){
  await stmt(`INSERT INTO online_orders(id,restaurant_id,customer_id,courier_id,courier_response,order_number,status,delivery_method,delivery_address,
   delivery_latitude,delivery_longitude,subtotal_minor,delivery_fee_minor,total_minor,customer_phone_e164)
   VALUES(?,?,?,?,?,?,?,'delivery','Destino ficticio',14.4,-89.1,4000,1400,5400,'+50400000000')`,id,restaurant,customer,rider,rider?'accepted':'unassigned',number,status).run();
  await stmt(`INSERT INTO online_order_items(id,order_id,product_id,name_snapshot,unit_price_minor,quantity,line_total_minor)
   VALUES(?,?,?,'Almuerzo ficticio',4000,1,4000)`,randomUUID(),id,product).run();
 }
 await stmt('INSERT INTO order_live_locations(order_id,courier_id,latitude,longitude,accuracy,captured_at) VALUES(?,?,14.401,-89.105,7,unixepoch())',active,courier).run();
 await stmt('INSERT INTO dv_profile_reputation_pilot(id,starts_at) VALUES(1,unixepoch()-60)').run();
 await stmt("INSERT INTO online_order_events(order_id,restaurant_id,actor_id,event_kind,from_status,to_status,version) VALUES(?,?,?,'status','En ubicación','Entregado',1)",delivered,restaurant,courier).run();

 const call=async (path,{actor=customer,body,key}={})=>{
  const headers={'cookie':'__Host-dvolada-client='+tokens[actor],'X-Client-Account':actor,...(body?{'origin':qa,'content-type':'application/json',...(key?{'Idempotency-Key':key}:{})}:{})};
  const r=await mf.dispatchFetch(qa+path,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,body:await r.json()};
 };
 const orders='/api/v1/customer/orders', order=orders+'/'+active, chat='/api/v1/orders/'+active+'/chat/courier', claim='/api/v1/orders/'+active+'/claim';
 const ok=async(path,options)=>{const r=await call(path,options);assert.equal(r.status,200,path+' '+JSON.stringify(r.body));return r.body};
 assert.equal((await ok(orders)).orders.length,3);
 const d=(await ok(order)).order;
 assert.equal(d.totalMinor,5400);assert.equal(d.items[0].name_snapshot,'Almuerzo ficticio');assert.ok(d.deliveryDestination);
 assert.match((await ok(order+'/pin')).deliveryPin,/^\d{3,8}$/);
 assert.equal((await ok(orders+'/'+delivered+'/pin')).deliveryPin,null);
 assert.equal((await ok(order+'/location')).location.latitude,14.401);
 for(const p of [order,order+'/pin',order+'/location',chat,claim])assert.equal((await call(p,{actor:other})).status,404,p);
 const chatKey=randomUUID();
 const message={message:'Mensaje de verificación ficticio'};
 assert.equal((await ok(chat,{body:message,key:chatKey})).messages.length,1);
 assert.equal((await ok(chat,{body:message,key:chatKey})).messages.length,1);
 assert.equal((await ok(claim,{body:{category:'entrega',message:'Reclamo sintético'}})).claim.status,'open');
 assert.equal((await ok(claim)).claim.body,'Reclamo sintético');
 const cancel=orders+'/'+pending+'/cancel',key=randomUUID();
 assert.equal((await ok(cancel,{body:{expectedVersion:1},key})).order.status,'Cancelado');
 assert.equal((await ok(cancel,{body:{expectedVersion:1},key})).replayed,true);
 const rating='/api/v1/customer/visible-rating/restaurant/'+delivered;
 const feedback={action:'rate',stars:5,note:'Comentario privado ficticio'};
 assert.equal((await ok(rating,{body:feedback})).saved,true);
 assert.equal((await ok(rating,{body:feedback})).replayed,true);
 assert.equal((await call(rating,{body:feedback,actor:other})).status,404);
 assert.equal((await stmt("SELECT note FROM dv_profile_reputation WHERE order_id=? AND subject_role='restaurant'",delivered).first()).note,feedback.note);
 const publicScore=(await ok('/api/v1/customer/profile-reputation/order/'+delivered)).ratings.restaurant;
 assert.equal(publicScore.averageStars,5);
 assert.doesNotMatch(JSON.stringify(publicScore),/privado ficticio/);
 console.log('PASS exact QA worker and synthetic D1: Customer session and history/details; private PIN/position; tenant-safe chat/idempotency; claim; idempotent cancellation; public stars/private note.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>mf.dispose());
