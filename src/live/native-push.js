const PREFERENCE='dvolada-native-push-qa-v1';
let sequence=0,listener=null;
const waiting=new Map();
export function nativePushAvailable(){return typeof window!=='undefined'&&typeof window.DvoladaPush?.postMessage==='function';}
function channel(action,payload={}){
 if(!nativePushAvailable())return Promise.reject(Error('La APK necesita actualizar Android System WebView para activar los avisos.'));
 const bridge=window.DvoladaPush;
 if(listener!==bridge){
  bridge.onmessage=event=>{
   let value;try{value=JSON.parse(event.data)}catch{return}
   const request=waiting.get(value.id);if(!request)return;
   waiting.delete(value.id);clearTimeout(request.timer);
   if(value.error)request.reject(Error('No se pudieron configurar los avisos de Android.'));
   else request.resolve(value);
  };
  listener=bridge;
 }
 const id=++sequence;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{waiting.delete(id);reject(Error('Android no respondió. Volvé a intentar.'));},20000);
  waiting.set(id,{resolve,reject,timer});
  try{bridge.postMessage(JSON.stringify({id,action,...payload}))}
  catch(error){waiting.delete(id);clearTimeout(timer);reject(error)}
 });
}
function saved(){try{return JSON.parse(window.localStorage.getItem(PREFERENCE))}catch{return null}}
export function hasNativePushPreference(owner){return Boolean(owner&&saved()?.owner===owner);}
export async function enableNativePush(getIdentity,owner,isCurrent=()=>true){
 const identity=await getIdentity();
 if(!isCurrent())return {status:'session-changed'};
 const state=await channel('enable',identity);
 if(!isCurrent()){await disableNativePush();return {status:'session-changed'};}
 if(!state.permission||!state.optedIn){window.localStorage.removeItem(PREFERENCE);return {status:'blocked'};}
 // Persist only consent ownership, never JWTs or credentials.
 window.localStorage.setItem(PREFERENCE,JSON.stringify({owner}));
 return {status:state.registered?'enabled':'pending'};
}
export async function disableNativePush(){
 if(!nativePushAvailable())return;
 await channel('disable');window.localStorage.removeItem(PREFERENCE);
}
export async function refreshNativePush(getIdentity,owner,isCurrent=()=>true){
 if(!nativePushAvailable())return;
 if(saved()?.owner&&saved().owner!==owner){await disableNativePush();return;}
 if(!hasNativePushPreference(owner))return;
 const identity=await getIdentity();if(!isCurrent())return;
 await channel('refresh',identity);
 if(!isCurrent())await disableNativePush();
}
