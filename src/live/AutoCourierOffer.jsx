import React,{useRef} from 'react';

export default function AutoCourierOffer({order,restaurantId,api,busy,offline,run,onSent}){
 const retry=useRef(null),inFlight=useRef(false);
 async function offer(){
  if(inFlight.current||busy||offline)return;
  const prior=retry.current;
  const key=prior?.version===order.version&&prior.restaurantId===restaurantId?prior.key:crypto.randomUUID();
  retry.current={version:order.version,restaurantId,key};
  inFlight.current=true;
  try{
   const result=await run(()=>api.assignAvailableCourier(restaurantId,order,key));
   if(result?.broadcast||result?.order?.courierResponse==='offered'){
    retry.current=null;
    onSent(result);
   }
  }finally{inFlight.current=false}
 }
 return <div className="dvl-stack">
  <button type="button" className="dvl-action" disabled={busy||offline} onClick={offer}>Ofrecer a disponibles</button>
  <small>En Pruebas, todos los repartidores disponibles con cupo pueden verla. El primero en tomarla se queda con el pedido.</small>
 </div>;
}
