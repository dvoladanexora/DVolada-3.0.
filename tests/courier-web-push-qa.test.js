import test from 'node:test';
import assert from 'node:assert/strict';
import {sendOrderPush} from '../backend/src/onesignal-push.js';
import {wrapAndroidOrderPush} from '../staging/qa-android-order-push.mjs';
const origin='https://dvolada-qa.dvoladanexora.workers.dev', host=new URL(origin).hostname;
const uuid='11111111-1111-4111-8111-111111111111';
const env={DVOLADA_QA_HOST:host,QA_ORDER_PUSH_ENABLED:'true',QA_ONESIGNAL_APP_ID:uuid,QA_ONESIGNAL_ORIGIN:origin,
 QA_ONESIGNAL_IDENTITY_VERIFIED:'true',QA_ONESIGNAL_SIGNING_KEY:'-----BEGIN PRIVATE KEY-----',QA_ONESIGNAL_REST_API_KEY:'test-only'};
test('allows only the explicit QA courier web enrollment config',async()=>{
 const fallback=new Response('baseline');
 const worker=wrapAndroidOrderPush({fetch:async()=>fallback});
 const request=(path)=>new Request(origin+path);
 assert.equal(await worker.fetch(request('/push-config?portal=courier'),env,{}),fallback);
 const on={...env,QA_COURIER_WEB_PUSH:'true'};
 const res=await worker.fetch(request('/push-config?portal=courier'),on,{});
 assert.deepEqual(await res.json(),{enabled:true,appId:uuid});
 assert.equal(res.headers.get('Cache-Control'),'no-store');
 assert.equal(await worker.fetch(request('/push-config'),on,{}),fallback);
 assert.equal(await worker.fetch(request('/push-config?portal=customer'),on,{}),fallback);
 assert.equal(await worker.fetch(request('/push-config?portal=courier'),{...on,BETA_DB:{}},{}),fallback);
});
test('delegates browser enrollment to existing auth without switching flags for normal requests',async()=>{
 let seen;
 const worker=wrapAndroidOrderPush({fetch:async(req,settings)=>{seen=settings;return new Response(null,{status:401})}});
 const on={...env,QA_COURIER_WEB_PUSH:'true',QA_CONTROL_REPORT_PUSH_ENABLED:'true'};
 const make=(path,headers)=>new Request(origin+path,{method:'POST',headers});
 assert.equal((await worker.fetch(make('/api/v1/push/identity?portal=courier'),on,{})).status,401);
 assert.equal(seen.QA_PUSH_ALLOWED,'true');
 assert.equal(seen.QA_CONTROL_REPORT_PUSH_ENABLED,'true');
 await worker.fetch(make('/api/v1/push/identity',{'User-Agent':'Mozilla/5.0 DvoladaAndroid/1.0.6 courier'}),on,{});
 assert.equal(seen.QA_PUSH_ALLOWED,undefined);
 await worker.fetch(make('/api/v1/push/identity'),on,{});
 assert.equal(seen.QA_PUSH_ALLOWED,undefined);
 await worker.fetch(make('/api/v1/restaurant/orders'),on,{});
 assert.equal(seen.QA_ORDER_PUSH_ENABLED,'false');
});
test('only fresh courier offers may target web alongside Android, with same idempotency key',async()=>{
 const run=async(role,kind,live)=>{
  let actual;
  const r=await sendOrderPush({PUSH_NOTIFICATIONS_ENABLED:'true',ONESIGNAL_APP_ID:uuid,ONESIGNAL_REST_API_KEY:'test-only',
   QA_ANDROID_ORDER_PUSH:'true',QA_COURIER_WEB_PUSH:live?'true':'false'},
   {role,kind,eventId:2,orderId:uuid,orderNumber:'X8',externalIds:['dvolada-qa:'+role+':'+uuid],
    fetcher:async(_url,init)=>{actual=JSON.parse(init.body);return new Response('{"id":"fake"}')}});
  assert.equal(r.sent,true);return actual;
 };
 const old=await run('courier','courier_assigned',false);
 const next=await run('courier','courier_assigned',true);
 assert.equal(old.isAnyWeb,undefined);assert.equal(next.isAnyWeb,true);
 assert.equal(next.isAndroid,true);
 assert.equal(next.existing_android_channel_id,'dvolada-orders-v1');
 assert.equal(next.idempotency_key,old.idempotency_key);
 assert.deepEqual(next.data,{type:'courier_assigned'});
 assert.equal((await run('customer','order_accepted',true)).isAnyWeb,undefined);
 assert.equal((await run('restaurant','order_created',true)).isAnyWeb,undefined);
});
test('the explicit browser endpoint fails closed for authenticated non-couriers',async()=>{
 const request=new Request(origin+'/api/v1/push/identity?portal=courier',{method:'POST'});
 const on={...env,QA_COURIER_WEB_PUSH:'true'};
 const make=(role)=>wrapAndroidOrderPush({fetch:async()=>Response.json({externalId:'dvolada-qa:'+role+':'+uuid,jwt:'fixture'})});
 assert.equal((await make('customer').fetch(request,on,{})).status,403);
 assert.equal((await make('restaurant').fetch(request,on,{})).status,403);
 assert.equal((await make('courier').fetch(request,on,{})).status,200);
});