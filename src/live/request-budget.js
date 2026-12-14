const closed=new Set(['Entregado','Cancelado','Rechazado']);
export const dispatchable=order=>order.deliveryMethod==='delivery'&&!order.courierId&&['Aceptado','Preparando','Listo'].includes(order.status);
export function orderPollDelay({role,orders=[],profile,tab,staffRole,efficient=false}){
 if(role==='courier'){
  if(!efficient)return profile?.available||orders.length||!profile?15000:60000;
  if(profile?.available&&orders.length<(profile.capacity??2))return 10000;
  return orders.length||!profile?15000:60000;
 }
 if(role==='customer')return orders.some(o=>!closed.has(o.status))?(efficient?20000:15000):(efficient?75000:60000);
 if(role==='admin')return 45000;
 if(role==='restaurant'){
  if(staffRole==='cashier'||staffRole==='kitchen'||['active','cash','kitchen'].includes(tab))return efficient?20000:15000;
  return tab==='history'?(efficient?90000:60000):0;
 }
 return 0;
}
export function visiblePoll({task,delay,visible=()=>!document.hidden&&navigator.onLine,events=document,focusEvents=null,now=Date.now,
 setTimer=setTimeout,clearTimer=clearTimeout}){
 let running=false,stopped=false,timer=null,lastRun=-Infinity;
 const cancel=()=>{if(timer!==null)clearTimer(timer);timer=null};
 const arm=()=>{
  cancel();
  if(stopped||running||!visible())return;
  const next=delay();
  if(next)timer=setTimer(()=>tick(),next);
 };
 const tick=async(force=false,ordersOnly=false)=>{
  cancel();
  if(stopped||running||!visible())return;
  if(!force&&!delay())return;
  running=true;lastRun=now();
  try{await task(ordersOnly||!force)}finally{
   running=false;
   arm();
  }
 };
 function resume(){if(visible()&&now()-lastRun>=1500)tick(true,true);}
 function onVisibility(){if(!visible())cancel();else if(focusEvents){if(now()-lastRun>=1500)resume();else arm();}else tick(true);}
 events.addEventListener('visibilitychange',onVisibility);
 for(const type of ['online','pageshow','focus'])focusEvents?.addEventListener(type,resume);
 tick(true);
 const stop=()=>{stopped=true;cancel();events.removeEventListener('visibilitychange',onVisibility);for(const type of ['online','pageshow','focus'])focusEvents?.removeEventListener(type,resume)};
 stop.rearm=arm;
 return stop;
}
// Per in-memory login + view. No browser storage and no caching of private payloads.
export function orderSyncScope(sessions,session,key){
 let views=sessions.get(session);
 if(!views){views=new Map();sessions.set(session,views)}
 if(!views.has(key)&&views.size>=16)views.delete(views.keys().next().value);
 if(!views.has(key))views.set(key,{revision:null,fullAt:-Infinity,rosterAt:-Infinity});
 return views.get(key);
}
export function orderSyncToken(state,poll,now){
 return poll&&state.revision&&now-state.fullAt<90000?state.revision:'full';
}
export function acceptOrderSync(state,result,now){
 state.revision=/^[a-f0-9]{64}$/.test(result?.revision||'')?result.revision:null;
 if(!result?.unchanged)state.fullAt=now;
}
export function shouldReadRoster(state,poll,now,canDispatch){
 return canDispatch&&(!poll||now-state.rosterAt>=60000);
}
export function locationWorthSending(now,last,sample){
 if(!last)return true;
 const elapsed=now-last.sentAt;
 if(elapsed<12000||sample.capturedAt<=last.capturedAt)return false;
 const rad=Math.PI/180, dLat=(sample.latitude-last.latitude)*rad,dLon=(sample.longitude-last.longitude)*rad;
 const a=Math.sin(dLat/2)**2+Math.cos(sample.latitude*rad)*Math.cos(last.latitude*rad)*Math.sin(dLon/2)**2;
 const metres=12742000*Math.asin(Math.min(1,Math.sqrt(a)));
 return elapsed>=40000||metres>=Math.max(22,Math.min(55,sample.accuracy/2));
}
