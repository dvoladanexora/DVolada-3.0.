import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {nativePushIdentity} from '../backend/src/native-push-identity.js';
globalThis.crypto??=webcrypto;
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const id='01234567-89ab-4def-8123-456789abcdef';
const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const key='-----BEGIN PRIVATE KEY-----\n'+Buffer.from(await crypto.subtle.exportKey('pkcs8',keys.privateKey)).toString('base64')+'\n-----END PRIVATE KEY-----';
const env={QA_NATIVE_PUSH_IDENTITY_ENABLED:'true',QA_ONESIGNAL_APP_ID:'c16481f6-d40e-4e07-bb2e-e8d9ebb406f2',QA_ONESIGNAL_ORIGIN:origin,QA_ONESIGNAL_IDENTITY_VERIFIED:'true',QA_ONESIGNAL_SIGNING_KEY:key};
function request(role,changes={}){return new Request(origin+'/api/v1/push/identity',{method:'POST',headers:{Origin:origin,Authorization:'Bearer valid-test-session','Content-Type':'application/json',...changes},body:JSON.stringify({nativeRole:role,userId:'untrusted-user-id'})})}
function auth(user,restaurants=[]){return {async fetch(req){assert.equal(req.method,'GET');assert.equal(new URL(req.url).pathname,'/api/v1/auth/me');assert.equal(req.headers.get('Authorization'),'Bearer valid-test-session');return Response.json({user,restaurants})}}}
test('native pilot derives each role and id from existing authenticated QA API, without enabling sends',async()=>{
 for(const role of ['customer','restaurant','courier']){
  const r=await nativePushIdentity(request(role),env,auth({id,role,sessionAudience:role}));
  assert.equal(r.status,200);const value=await r.json();assert.equal(value.externalId,'dvolada-qa:'+role+':'+id);
  const [head,payload,signature]=value.jwt.split('.');
  assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},keys.publicKey,Buffer.from(signature,'base64url'),new TextEncoder().encode(head+'.'+payload)),true);
  assert.equal(r.headers.get('Cache-Control'),'no-store');
 }
 assert.equal(env.QA_ORDER_PUSH_ENABLED,undefined);
});
test('native identity rejects cross-role sessions, Google Control and foreign origins',async()=>{
 assert.equal((await nativePushIdentity(request('restaurant'),env,auth({id,role:'customer',sessionAudience:'customer'},[{staff_role:'owner'}]))).status,403);
 assert.equal((await nativePushIdentity(request('courier'),env,auth({id,role:'customer'}))).status,403);
 assert.equal((await nativePushIdentity(request('customer'),env,auth({id,role:'customer',googleAdmin:true}))).status,403);
 assert.equal((await nativePushIdentity(request('customer',{Origin:'https://example.invalid'}),env,auth({id,role:'customer'}))).status,403);
 assert.equal((await nativePushIdentity(request('customer'),{...env,QA_NATIVE_PUSH_IDENTITY_ENABLED:'false'},auth({id,role:'customer'}))).status,503);
 assert.equal((await nativePushIdentity(request('customer'),env,{fetch:async()=>Response.json({error:'SESSION_REQUIRED'},{status:401})})).status,401);
});
