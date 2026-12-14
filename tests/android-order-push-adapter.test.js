import test from 'node:test';
import assert from 'node:assert/strict';
import {wrapAndroidOrderPush} from '../staging/qa-android-order-push.mjs';
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const env={DVOLADA_QA_HOST:new URL(origin).hostname,QA_ORDER_PUSH_ENABLED:'true',QA_CONTROL_REPORT_PUSH_ENABLED:'true'};
for(const role of ['customer','restaurant','courier'])test('routes new '+role+' APK through its published native UI',async()=>{
 let seen;
 const w=wrapAndroidOrderPush({fetch:async(req,e)=>{seen={ua:req.headers.get('User-Agent'),e,url:req.url,body:await req.text()};return new Response('native-ui')}});
 const result=await w.fetch(new Request(origin+'/api/v1/push/identity',{method:'POST',headers:{'User-Agent':'Mozilla/5.0 DvoladaAndroid/1.0.6 '+role},body:JSON.stringify({nativeRole:role})}),env,{});
 assert.equal(await result.text(),'native-ui');
 assert.match(seen.ua,new RegExp('DvoladaAndroid/1.0.5 '+role));
 assert.equal(JSON.parse(seen.body).nativeRole,role);
 assert.equal(seen.e.QA_ORDER_PUSH_ENABLED,'false');
 assert.equal(seen.e.QA_CONTROL_REPORT_PUSH_ENABLED,'true');
});
test('browser and Control responses are preserved and other hosts are untouched',async()=>{
 const response=new Response('published bell');let seen;
 const w=wrapAndroidOrderPush({fetch:async(req,e)=>{seen={ua:req.headers.get('User-Agent'),e};return response}});
 for(const ua of ['Mozilla/5.0','DvoladaAndroid/1.0.6 control','DvoladaAndroid/1.0.5 customer']){
  assert.equal(await w.fetch(new Request(origin+'/cuenta?panel=control',{headers:{'User-Agent':ua}}),env,{}),response);
  assert.equal(seen.ua,ua);
 }
 await w.fetch(new Request('https://official.invalid/'),env,{});assert.equal(seen.e,env);
});
test('one drainer is scheduled and the existing Control setting survives',async()=>{
 let seen;
 const w=wrapAndroidOrderPush({scheduled:async(_event,e)=>{seen=e}});
 await w.scheduled({},env,{});
 assert.equal(seen.QA_ORDER_PUSH_ENABLED,'false');
 assert.equal(seen.QA_CONTROL_REPORT_PUSH_ENABLED,'true');
});
