import test from 'node:test';
import assert from 'node:assert/strict';
import {nativePushAvailable,enableNativePush,disableNativePush,hasNativePushPreference,refreshNativePush} from '../src/live/native-push.js';

test('native consent keeps JWT transient, separates accounts and rejects a session race',async()=>{
 const data=new Map(),calls=[];
 const bridge={postMessage(raw){const request=JSON.parse(raw);calls.push(request);queueMicrotask(()=>bridge.onmessage({data:JSON.stringify({id:request.id,permission:true,optedIn:true,registered:true})}));}};
 globalThis.window={DvoladaPush:bridge,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
 assert.equal(nativePushAvailable(),true);
 const identity=async()=>({externalId:'dvolada-qa:customer:01234567-89ab-cdef-0123-456789abcdef',jwt:'private.test.jwt'});
 assert.deepEqual(await enableNativePush(identity,'customer:1'),{status:'enabled'});
 assert.equal(hasNativePushPreference('customer:1'),true);
 assert.equal(hasNativePushPreference('customer:2'),false);
 assert.doesNotMatch([...data.values()].join(''),/private|jwt|externalId/);
 await refreshNativePush(identity,'customer:2');assert.equal(calls.length,2);assert.equal(calls.at(-1).action,'disable');
 assert.equal(hasNativePushPreference('customer:1'),false);
 await enableNativePush(identity,'customer:1');
 await refreshNativePush(identity,'customer:1');assert.equal(calls.at(-1).action,'refresh');
 let current=true;
 const raced=async()=>{current=false;return identity()};
 assert.deepEqual(await enableNativePush(raced,'customer:2',()=>current),{status:'session-changed'});
 assert.equal(calls.length,4);
 current=true;
 const original=bridge.postMessage;
 bridge.postMessage=raw=>{current=false;original(raw)};
 assert.deepEqual(await enableNativePush(identity,'customer:2',()=>current),{status:'session-changed'});
 assert.equal(calls.at(-1).action,'disable');assert.equal(hasNativePushPreference('customer:1'),false);
 await disableNativePush();assert.equal(data.size,0);
 delete window.DvoladaPush;assert.equal(nativePushAvailable(),false);
});

test('permission denied never persists native consent',async()=>{
 const data=new Map();const bridge={postMessage(raw){const {id}=JSON.parse(raw);queueMicrotask(()=>bridge.onmessage({data:JSON.stringify({id,permission:false,optedIn:false,registered:false})}));}};
 globalThis.window={DvoladaPush:bridge,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
 assert.deepEqual(await enableNativePush(async()=>({externalId:'opaque',jwt:'transient'}),'customer:1'),{status:'blocked'});
 assert.equal(data.size,0);
});
