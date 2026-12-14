import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {wrapControlReportPush} from '../staging/qa-control-report-push.mjs';

const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const env={DVOLADA_QA_HOST:new URL(origin).hostname};
const html='<html><head><script defer src="/native/v1.0.3/control-access.js"></script></head><body><button aria-label="Notificaciones de fallos">Campana publicada</button></body></html>';
const fixture=()=>new Response(gzipSync(html),{headers:{'Content-Type':'text/html; charset=utf-8','Content-Encoding':'gzip','ETag':'old'}});
const base={fetch:async()=>fixture()};
const wrapped=wrapControlReportPush(base,{pairingUi:'paired-control-1.0.6',notificationUi:'control-push-1.0.6'});
const request=(ua,path='/cuenta?panel=control',host=origin)=>new Request(host+path,{headers:{'User-Agent':ua}});

test('only Control 1.0.6 gets pairing and opt-in, preserving the published bell',async()=>{
 const result=await wrapped.fetch(request('Mozilla/5.0 DvoladaAndroid/1.0.6 control'),env,{});
 const body=await result.text();
 assert.match(body,/Campana publicada/);
 assert.match(body,/native\/v1.0.6\/control-access.js/);
 assert.match(body,/native\/v1.0.6\/control-report-push.js/);
 assert.doesNotMatch(body,/native\/v1.0.3/);
 assert.equal(result.headers.get('Content-Encoding'),null);
 assert.equal(result.headers.get('ETag'),null);
 assert.equal(result.headers.get('Cache-Control'),'no-store');
});

for(const ua of ['Mozilla/5.0','DvoladaAndroid/1.0.3 control','DvoladaAndroid/1.0.5 customer','DvoladaAndroid/1.0.5 restaurant','DvoladaAndroid/1.0.5 courier']){
 test('preserves base response for '+ua,async()=>{
  const result=await wrapped.fetch(request(ua),env,{});
  assert.equal(result.headers.get('Content-Encoding'),'gzip');
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),gzipSync(html));
 });
}
test('ignores other hosts and other Control routes',async()=>{
 for(const req of [request('DvoladaAndroid/1.0.6 control','/cuenta'),request('DvoladaAndroid/1.0.6 control','/cuenta?panel=control','https://official.invalid')]){
  const result=await wrapped.fetch(req,env,{});
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),gzipSync(html));
 }
});
test('serves the versioned Control shims independently of login',async()=>{
 for(const [path,body] of [['control-access.js','paired-control-1.0.6'],['control-report-push.js','control-push-1.0.6']]){
  const result=await wrapped.fetch(new Request(origin+'/native/v1.0.6/'+path),env,{});
  assert.equal(result.status,200);
  assert.equal(await result.text(),body);
 }
});
