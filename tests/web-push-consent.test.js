import test from 'node:test';
import assert from 'node:assert/strict';
import {androidPushShell,dvoladaPushCapability,enableQaPush,disableQaPush,hasQaPushPreference,QA_PUSH_PREFERENCE} from '../src/live/onesignal-push.js';

const config={appId:'01234567-89ab-cdef-0123-456789abcdef',enabled:true};
test('installed iOS guidance precedes unavailable APIs; unsupported tabs never prompt',async()=>{
 Object.defineProperty(globalThis,'navigator',{value:{userAgent:'Mozilla iPhone',standalone:false},configurable:true});
 globalThis.window={isSecureContext:true};
 assert.equal(dvoladaPushCapability(true),'install-ios');
 navigator.standalone=true;
 assert.equal(dvoladaPushCapability(true),'unsupported');
 navigator.userAgent='Mozilla Macintosh';navigator.standalone=false;navigator.platform='MacIntel';navigator.maxTouchPoints=5;
 assert.equal(dvoladaPushCapability(true),'install-ios');
 assert.equal(dvoladaPushCapability(false),'not-configured');
});

test('native controls require the app shell versioned UA, not Android Chrome',()=>{
 assert.equal(androidPushShell('Mozilla Android Chrome'),null);
 assert.equal(androidPushShell('Mozilla DvoladaAndroid/1.0.3 customer'),'upgrade');
 assert.equal(androidPushShell('Mozilla DvoladaAndroid/1.0.4 courier'),'settings');
 assert.equal(androidPushShell('Mozilla DvoladaAndroid/1.1.0 restaurant'),'settings');
 assert.equal(androidPushShell('Mozilla DvoladaAndroid/2.0.0'),'settings');
 assert.equal(androidPushShell('xDvoladaAndroid/9.9.9 bogus'),null);
});

test('opt in from a user gesture, use opaque signed identity, guard sign-out by role, preserve grants across page reload state',async()=>{
 const seen=[],data=new Map();let auth=true;
 Object.defineProperty(globalThis,'navigator',{value:{userAgent:'Mozilla Firefox',serviceWorker:{}},configurable:true});
 globalThis.window={isSecureContext:true,PushManager:{},Notification:{permission:'default',requestPermission:async()=>{seen.push('prompt');window.Notification.permission='granted';return 'granted'}},localStorage:{getItem:key=>data.get(key),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
 const sdk={init:async(o)=>{seen.push('init');assert.equal(o.serviceWorkerParam.scope,'/push/onesignal/');assert.equal(o.promptOptions.slidedown.prompts[0].autoPrompt,false);},User:{externalId:null,PushSubscription:{optedIn:false,async optIn(){seen.push('on');this.optedIn=true},async optOut(){seen.push('off');this.optedIn=false}}},async login(alias,token){assert.equal(token,'secret-not-persisted');this.User.externalId=alias;seen.push('login:'+alias);},async logout(){this.User.externalId=null;seen.push('logout')}};
 globalThis.document={querySelector:()=>null,createElement:()=>({dataset:{}}),head:{appendChild:()=>queueMicrotask(()=>window.OneSignalDeferred.shift()(sdk))}};
 const identity=role=>async()=>{seen.push('identity');return {externalId:'opaque:'+role,jwt:'secret-not-persisted'}};
 await disableQaPush(config,'restaurant:1');assert.deepEqual(seen,[]);
 assert.deepEqual(await enableQaPush(config,identity('customer'),'customer:1',()=>auth),{status:'enabled'});
 assert.deepEqual(seen,['prompt','identity','init','login:opaque:customer','on']);
 assert.equal(hasQaPushPreference('customer:1',config),true);
 assert.equal(hasQaPushPreference('restaurant:1',config),false);
 assert.doesNotMatch(data.get(QA_PUSH_PREFERENCE),/secret-not-persisted/);
 await disableQaPush(config,'restaurant:1');assert.equal(sdk.User.externalId,'opaque:customer');
 assert.deepEqual(await enableQaPush(config,identity('restaurant'),'restaurant:1',()=>auth),{status:'enabled'});
 await disableQaPush(config,'customer:1');assert.equal(sdk.User.externalId,'opaque:restaurant');
 await disableQaPush(config,'restaurant:1');assert.equal(sdk.User.externalId,null);assert.equal(data.has(QA_PUSH_PREFERENCE),false);
 auth=false;
 assert.deepEqual(await enableQaPush(config,identity('customer'),'customer:1',()=>auth),{status:'session-changed'});
});
