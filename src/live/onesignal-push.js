// Web Push for Dvolada's live PWA. Intentionally not initialized on first visit:
// the browser and OneSignal permission request only run after explicit user action.
// App ID is public, not a secret. API keys must never be used in browser code.
const appId=String(import.meta.env?.VITE_ONESIGNAL_APP_ID||'').trim();
const SDK_URL='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
let clientPromise, sdkAppId;

export const isDvoladaPushConfigured=()=>/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(appId);

export function dvoladaPushCapability(configured=isDvoladaPushConfigured()){
 if(!configured)return 'not-configured';
 if(typeof window==='undefined'||typeof navigator==='undefined')return 'unsupported';
 const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent||'')||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const standalone=window.matchMedia?.('(display-mode: standalone)')?.matches||navigator.standalone===true;
 if(ios&&!standalone)return 'install-ios';
 if(!window.isSecureContext||!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))
  return 'unsupported';
 if(window.Notification.permission==='denied')return 'blocked';
 return 'available';
}

function sdk(configuredAppId=appId){
 if(clientPromise){
  if(sdkAppId!==configuredAppId)return Promise.reject(new Error('La aplicación de notificaciones cambió. Recargá Dvolada.'));
  return clientPromise;
 }
 sdkAppId=configuredAppId;
 clientPromise=new Promise((resolve,reject)=>{
  let finished=false,timer;
  const fail=e=>{if(!finished){finished=true;clearTimeout(timer);clientPromise=null;reject(e instanceof Error?e:new Error('No se pudo conectar OneSignal'))}};
  window.OneSignalDeferred=window.OneSignalDeferred||[];
  window.OneSignalDeferred.push(async instance=>{
   try{
    await instance.init({
     appId:configuredAppId,
     notifyButton:{enable:false},
     promptOptions:{slidedown:{prompts:[{type:'push',autoPrompt:false}]}},
     // Existing Dvolada PWA worker controls /. OneSignal uses a separate scope.
     serviceWorkerPath:'push/onesignal/OneSignalSDKWorker.js',
     serviceWorkerParam:{scope:'/push/onesignal/'},
     welcomeNotification:{disable:true}
    });
    if(!finished){finished=true;clearTimeout(timer);resolve(instance)}
   }catch(e){fail(e)}
  });
  timer=setTimeout(()=>fail(new Error('No se pudo iniciar el servicio de notificaciones')),15000);
  if(!document.querySelector('script[data-dvolada-onesignal]')){
   const script=document.createElement('script');
   script.src=SDK_URL;script.async=true;script.dataset.dvoladaOnesignal='1';
   script.onerror=()=>{script.remove();fail(new Error('No se pudo cargar el servicio de notificaciones'));};
   document.head.appendChild(script);
  }
 });
 return clientPromise;
}

export async function enableDvoladaPush(){
 const capability=dvoladaPushCapability();
 if(capability!=='available')return {status:capability};
 const instance=await sdk();
 await instance.Notifications.requestPermission();
 if(!instance.Notifications.permission)return {status:'blocked'};
 await instance.User.PushSubscription.optIn();
 return {status:instance.User.PushSubscription.optedIn?'enabled':'pending'};
}

export async function disableDvoladaPush(){
 if(!isDvoladaPushConfigured())return {status:'not-configured'};
 const instance=await sdk();
 await instance.User.PushSubscription.optOut();
 return {status:'disabled'};
}

// One browser subscription per OneSignal origin. A role that has not opted in
// must never disable somebody else's active subscription on sign-out.
export function androidPushShell(ua=globalThis.navigator?.userAgent||''){
 const version=ua.match(/(?:^|\s)DvoladaAndroid\/(\d+)\.(\d+)\.(\d+)(?=\s|$)/i);
 if(!version)return null;
 const [,major,minor,patch]=version.map(Number);
 return major>1||(major===1&&(minor>0||patch>=4))?'settings':'upgrade';
}

export const QA_PUSH_PREFERENCE='dvolada:qa-web-push:v1';
let localQueue=Promise.resolve();
function serial(task){
 if(navigator.locks?.request)return navigator.locks.request(QA_PUSH_PREFERENCE,task);
 const pending=localQueue.then(task,task);
 localQueue=pending.catch(()=>{});
 return pending;
}
function readQaPreference(){
 try{return JSON.parse(window.localStorage.getItem(QA_PUSH_PREFERENCE)||'null')}catch{return null}
}
export function hasQaPushPreference(owner,config){
 const saved=readQaPreference();
 return Boolean(owner&&saved?.owner===owner&&saved?.appId===config?.appId&&saved?.active===true&&window.Notification?.permission==='granted');
}
function resetPreference(owner,config){
 const saved=readQaPreference();
 if(saved?.owner===owner&&saved?.appId===config?.appId)window.localStorage.removeItem(QA_PUSH_PREFERENCE);
}

// The only identity is signed by the authenticated Worker; externalId is
// opaque to this browser. The short-lived JWT is never persisted.
export async function enableQaPush(config,getIdentity,owner,isCurrent=()=>true){
 const capability=dvoladaPushCapability(Boolean(config?.enabled&&config.appId));
 if(capability!=='available')return {status:capability};
 if(!owner||!isCurrent())return {status:'session-changed'};
 // Maintain transient user activation on installed iOS PWAs.
 if(await window.Notification.requestPermission()!=='granted')return {status:'blocked'};
 return serial(async()=>{
  if(!isCurrent())return {status:'session-changed'};
  // Record that storage is available before touching the provider. Only app,
  // local account key and opaque provider alias are stored; never a token.
  const previous=readQaPreference(),storage=window.localStorage;
  storage.setItem(QA_PUSH_PREFERENCE,JSON.stringify(previous));
  const {externalId,jwt}=await getIdentity();
  const instance=await sdk(config.appId);
  if(!isCurrent())return {status:'session-changed'};
  try{
   await instance.login(externalId,jwt);
   if(instance.User.externalId!==externalId)throw Error('OneSignal no confirmó la cuenta actual.');
   if(!isCurrent()){await instance.logout();return {status:'session-changed'};}
   storage.setItem(QA_PUSH_PREFERENCE,JSON.stringify({owner,appId:config.appId,externalId}));
   await instance.User.PushSubscription.optIn();
   if(!isCurrent()){
    try{await instance.User.PushSubscription.optOut()}finally{await instance.logout();resetPreference(owner,config)}
    return {status:'session-changed'};
   }
   const active=instance.User.PushSubscription.optedIn===true;
   storage.setItem(QA_PUSH_PREFERENCE,JSON.stringify({owner,appId:config.appId,externalId,active}));
   return {status:active?'enabled':'pending'};
  }catch(error){
   if(instance.User.externalId===externalId){
    try{await instance.User.PushSubscription.optOut()}catch{}
    try{await instance.logout()}catch{}
   }
   if(readQaPreference()?.externalId===externalId)resetPreference(owner,config);
   throw error;
  }
 });
}

export async function disableQaPush(config,owner){
 if(!config?.enabled||!owner)return;
 await serial(async()=>{
  const saved=readQaPreference();
  if(saved?.owner!==owner||saved.appId!==config.appId)return;
  const instance=await sdk(config.appId);
  if(instance.User.externalId===saved.externalId){
   // Attempt disassociation even when optOut fails. Retain the local record
   // on failure so sign-out recovery can still try the provider again.
   try{await instance.User.PushSubscription.optOut()}finally{await instance.logout();}
  }
  resetPreference(owner,config);
 });
}
