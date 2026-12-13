const closed=new Set(['Entregado','Cancelado','Rechazado']);
export const dispatchable=order=>order.deliveryMethod==='delivery'&&!order.courierId&&['Aceptado','Preparando','Listo'].includes(order.status);
export function orderPollDelay({role,orders=[],profile,tab,staffRole}){
 if(role==='courier')return profile?.available||orders.length||!profile?15000:60000;
 if(role==='customer')return orders.some(o=>!closed.has(o.status))?15000:60000;
 if(role==='admin')return 45000;
 if(role==='restaurant'){
  if(staffRole==='cashier'||staffRole==='kitchen'||['active','cash','kitchen'].includes(tab))return 15000;
  return tab==='history'?60000:0;
 }
 return 0;
}
export function visiblePoll({task,delay,visible=()=>!document.hidden&&navigator.onLine,events=document,
 setTimer=setTimeout,clearTimer=clearTimeout}){
 let running=false,stopped=false,timer=null;
 const cancel=()=>{if(timer!==null)clearTimer(timer);timer=null};
 const arm=()=>{
  cancel();
  if(stopped||running||!visible())return;
  const next=delay();
  if(next)timer=setTimer(()=>tick(),next);
 };
 const tick=async(force=false)=>{
  cancel();
  if(stopped||running||!visible())return;
  if(!force&&!delay())return;
  running=true;
  try{await task(!force)}finally{
   running=false;
   arm();
  }
 };
 function onVisibility(){if(visible())tick(true);else cancel()}
 events.addEventListener('visibilitychange',onVisibility);
 tick(true);
 const stop=()=>{stopped=true;cancel();events.removeEventListener('visibilitychange',onVisibility)};
 stop.rearm=arm;
 return stop;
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
