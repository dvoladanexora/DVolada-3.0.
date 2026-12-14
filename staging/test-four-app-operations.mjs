import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {wrapFourAppOperations} from './qa-four-app-operations.mjs';
const origin='https://dvolada-qa.dvoladanexora.workers.dev',env={DVOLADA_QA_HOST:new URL(origin).hostname};
const id='2754ab81-8654-44fd-802f-77768fd360ce';
test('four-app overlay preserves HTML features and strips stale compressed headers',async()=>{
 const html='<html><head><script type="module" src="/app.js"></script></head><body><button>Campanita</button></body></html>';
 for(const path of ['/cliente/','/cliente/cuenta/','/restaurantes/','/repartidores/','/cuenta?panel=control']){
  const base={scheduled(){},fetch:async()=>new Response(gzipSync(html),{headers:{'Content-Type':'text/html; charset=utf-8','Content-Encoding':'gzip','Content-Length':'99',ETag:'old'}})};
  const wrapped=wrapFourAppOperations(base,{css:'test',script:'test'}),r=await wrapped.fetch(new Request(origin+path),env,{}),text=await r.text();
  assert.equal(wrapped.scheduled,base.scheduled);assert.equal(r.status,200);assert.equal(r.headers.get('Content-Encoding'),null);assert.equal(r.headers.get('Content-Length'),null);assert.equal(r.headers.get('ETag'),null);
  assert.ok(text.includes('Campanita'));assert.ok(text.indexOf('/control.js')<text.indexOf('/app.js'));
 }
});
test('overlay stays in QA and does not wrap push API responses',async()=>{
 let n=0;const base={fetch:async()=>{n++;return new Response('unchanged')}};
 const wrapped=wrapFourAppOperations(base,{css:'polish',script:'ops'});
 assert.equal(await (await wrapped.fetch(new Request('https://official.example/cliente/'),env,{})).text(),'unchanged');
 assert.equal(await (await wrapped.fetch(new Request(origin+'/api/v1/orders'),env,{})).text(),'unchanged');
 assert.equal(await (await wrapped.fetch(new Request(origin+'/qa/four-app-operations/v1/control.js'),{...env,BETA_DB:{}},{})).text(),'unchanged');
 assert.equal(await (await wrapped.fetch(new Request(origin+'/qa/four-app-operations/v1/control.js'),env,{})).text(),'ops');assert.equal(n,3);
});
test('publication rejects foreign origins, unauthenticated accounts and unauthorized roles before touching DB',async()=>{
 let calls=0,me={user:{id,role:'customer'}};const base={fetch:async()=>{calls++;return new Response(JSON.stringify(me),{headers:{'Content-Type':'application/json'}})}};
 const wrapped=wrapFourAppOperations(base,{css:'',script:''});
 const call=(method='POST',headers={})=>wrapped.fetch(new Request(origin+'/api/v1/admin/control/spot-requests/'+id+'/publish',{method,headers}),env,{});
 assert.equal((await call('GET')).status,405);
 assert.equal((await call('POST',{Origin:'https://attacker.example','X-Dvolada-Admin':'1'})).status,403);assert.equal(calls,0);
 assert.equal((await call('POST',{Origin:origin})).status,401);assert.equal(calls,0);
 assert.equal((await call('POST',{Origin:origin,'X-Dvolada-Admin':'1'})).status,403);
 me={user:{id,role:'platform_admin'}};assert.equal((await call('POST',{Origin:origin,'X-Dvolada-Admin':'1'})).status,403);
});
test('existing overlay tag is not duplicated and compressed headers are still removed',async()=>{
 const html='<head><script src="/qa/four-app-operations/v1/control.js"></script></head>';
 const wrapped=wrapFourAppOperations({fetch:async()=>new Response(gzipSync(html),{headers:{'Content-Type':'text/html','Content-Encoding':'gzip'}})},{css:'',script:''});
 const r=await wrapped.fetch(new Request(origin+'/cuenta'),env,{});assert.equal(r.headers.get('Content-Encoding'),null);assert.equal(await r.text(),html);
});
test('approved inbox decorates linked spots only after the original admin authorization',async()=>{
 const row={id,status:'accepted',business:'Comercio ficticio'};let queries=0,allowed=true;
 const base={fetch:async()=>allowed?Response.json({requests:[row],next:null}):Response.json({error:'SESSION_REQUIRED'},{status:401})};
 const wrapped=wrapFourAppOperations(base,{css:'',script:''});
 const db={prepare(sql){assert.match(sql,/SELECT id,active FROM commercial_spots WHERE id IN/);queries++;return {bind(...ids){assert.deepEqual(ids,[id]);return {all:async()=>({results:[{id,active:0}]})}}}}};
 const url=origin+'/api/v1/admin/control/spots/requests?status=accepted';
 const data=await (await wrapped.fetch(new Request(url),{...env,DB:db},{})).json();assert.equal(data.requests[0].published_spot_id,id);assert.equal(data.requests[0].published_spot_active,0);
 allowed=false;assert.equal((await wrapped.fetch(new Request(url),{...env,DB:db},{})).status,401);assert.equal(queries,1);
});
