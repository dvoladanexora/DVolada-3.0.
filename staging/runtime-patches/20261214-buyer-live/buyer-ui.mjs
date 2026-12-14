// Called as a React component. Uses the existing scoped fetch factory, no credential extraction.
export function createBuyerLocationUI(React){
 const h=React.createElement;
 const active=new Set(['Aceptado','Preparando','Listo','Recogido','En camino','En ubicación']);
 const canUse=order=>order?.deliveryMethod==='delivery'&&order.courierResponse==='accepted'&&active.has(order.status);
 const online=()=>navigator.onLine!==false&&!document.hidden;
 const coords=()=>new Promise((yes,no)=>navigator.geolocation.getCurrentPosition(yes,no,{enableHighAccuracy:false,timeout:12000,maximumAge:4000}));
 const message='El repartidor asignado y el equipo autorizado del restaurante pueden ver tu último punto. Solo se comparte para esta entrega, mientras esta pantalla siga abierta. Podés detenerlo cuando querrás.';
 const control='dv-buyer-location';
 function Owner({api,order,offline}){
  const current=React.useRef(null),mounted=React.useRef(false);
  const [state,setState]=React.useState('idle'),[feedback,setFeedback]=React.useState('');
  function publish(x,message=''){if(mounted.current){setState(x);setFeedback(message)}}
  async function end(s){
   if(!s.began)return false;
   try{await s.api.buyerLocation('customer',s.orderId,'DELETE',{consentId:s.token},null,true);return true}catch{return false}
  }
  function stop(show=true){
   const s=current.current;if(!s)return;current.current=null;s.cancelled=true;clearTimeout(s.timer);
   if(show)publish('idle',s.began?'Tu teléfono dejó de enviar. El último punto puede quedar visible unos segundos.':'No estás compartiendo tu ubicación.');
   void end(s).then(confirmed=>{if(show&&confirmed&&!current.current)publish('idle','Dejaste de compartir tu ubicación.');});
  }
  React.useEffect(()=>{
   mounted.current=true;
   const wake=()=>{if(document.hidden&&current.current)stop()};
   const leave=()=>{if(current.current)stop()};
   document.addEventListener('visibilitychange',wake);
   addEventListener('offline',leave);addEventListener('pagehide',leave);
   return()=>{mounted.current=false;document.removeEventListener('visibilitychange',wake);removeEventListener('offline',leave);removeEventListener('pagehide',leave);leave()};
  },[order.id]);
  React.useEffect(()=>{if((offline||!canUse(order))&&current.current)stop();},[offline,order.deliveryMethod,order.courierResponse,order.status]);
  async function start(){
   if(current.current||offline||!online()||!canUse(order))return;
   if(!navigator.geolocation||typeof crypto.randomUUID!=='function'){publish('idle','Este dispositivo no permite compartir ubicación.');return}
   const s={api,orderId:order.id,token:crypto.randomUUID(),cancelled:false,began:false,timer:0};
   current.current=s;publish('pending','Esperando permiso de ubicación…');
   async function tick(){
    if(s.cancelled||current.current!==s||!online())return;
    try{
     const p=await coords();
     if(s.cancelled||current.current!==s||!online())return;
     if(!s.began){
      await api.buyerLocation('customer',order.id,'POST',{consentId:s.token});
      s.began=true;
      if(s.cancelled||current.current!==s||!online()){await end(s);return}
     }
     await api.buyerLocation('customer',order.id,'PATCH',{consentId:s.token,latitude:p.coords.latitude,longitude:p.coords.longitude,
      accuracy:p.coords.accuracy,capturedAt:Math.floor(p.timestamp/1000)});
     if(s.cancelled||current.current!==s||!online())return;
     publish('active','Ubicación en vivo compartida.');
     s.timer=setTimeout(tick,35000);
    }catch(err){
     if(s.cancelled||current.current!==s)return;
     if(err?.status===429&&s.began){s.timer=setTimeout(tick,35000);return;}
     stop(false);
     publish('idle',err?.code===1?'No diste permiso de ubicación.':err?.status===409?'Esta entrega ya comparte ubicación desde otra pantalla.':err?.status===410?'La sesión de ubicación terminó. Si sigue activa la entrega, podés volver a compartir.':
       'No se pudo compartir la ubicación. Revisá los permisos y tu conexión.');
    }
   }
   void tick();
  }
  if(!canUse(order))return null;
  return h('details',{className:control,onToggle:event=>{if(!event.currentTarget.open&&current.current)stop()}},
   h('summary',null,'Compartir mi ubicación en vivo'),h('p',null,message),
   h('button',{type:'button',className:'secondary',disabled:offline&&state==='idle',onClick:state==='idle'?start:stop},
     state==='idle'?'Compartir ubicación en vivo':'Detener ubicación en vivo'),
   h('p',{role:'status'},feedback));
 }
 function Viewer({api,order,scope,restaurantId,offline}){
  const [open,setOpen]=React.useState(false),[look,setLook]=React.useState(null),[status,setStatus]=React.useState('Ubicación no compartida.');
  const permitted=canUse(order);
  React.useEffect(()=>{
   if(!open||!permitted||offline){setLook(null);return}
   let timer,expiry,controller,active=true;
   const clear=()=>{clearTimeout(timer);clearTimeout(expiry);controller?.abort();setLook(null)};
   async function fetchPoint(){
    clearTimeout(timer);
    if(!active||!online())return;
    controller?.abort();
    const current=new AbortController();controller=current;
    try{
     const data=await api.buyerLocation(scope,order.id,'GET',undefined,restaurantId,false,current.signal);
     if(active&&controller===current&&!current.signal.aborted){
      const point=data?.location;
      const valid=point&&Number.isFinite(point.latitude)&&Number.isFinite(point.longitude)&&Number.isFinite(point.accuracy)
       &&Number.isSafeInteger(point.updatedAt)&&Number.isFinite(point.expiresInSeconds)&&point.expiresInSeconds>0;
      clearTimeout(expiry);
      if(valid)expiry=setTimeout(()=>{if(active){setLook(null);setStatus('No hay una ubicación reciente del cliente.');}},Math.min(90,point.expiresInSeconds)*1000);
      setLook(valid?point:null);setStatus(valid?'Última ubicación compartida por el cliente.':'El cliente no comparte ubicación en vivo.');
     }
    }catch(error){if(active&&controller===current&&!current.signal.aborted){
     clearTimeout(expiry);setLook(null);setStatus(error?.status===404?'Ya no está disponible para esta entrega.':'No se pudo cargar la ubicación.');}}
    if(active&&controller===current&&!current.signal.aborted&&online())timer=setTimeout(fetchPoint,30000);
   }
   const wake=()=>{if(online())void fetchPoint();else clear()};
   wake();
   document.addEventListener('visibilitychange',wake);addEventListener('online',wake);addEventListener('offline',wake);
   return()=>{active=false;clearTimeout(timer);clearTimeout(expiry);controller?.abort();document.removeEventListener('visibilitychange',wake);removeEventListener('online',wake);removeEventListener('offline',wake)};
  },[api,open,permitted,offline,restaurantId,order.id,scope]);
  if(!permitted)return null;
  return h('details',{className:control,onToggle:event=>{const x=event.currentTarget.open;setOpen(x);if(!x)setLook(null)}},
   h('summary',null,'Ubicación en vivo del cliente'),
   open&&h(React.Fragment,null,h('p',{role:'status'},offline?'Sin internet.':status),
    !offline&&look&&h('dl',null,
     h('dt',null,'Latitud'),h('dd',null,look.latitude.toFixed(5)),h('dt',null,'Longitud'),h('dd',null,look.longitude.toFixed(5)),
     h('dt',null,'Precisión aproximada'),h('dd',null,look.accuracy+' m'))));
 }
 return {Owner,Viewer};
}
