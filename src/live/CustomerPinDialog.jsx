import React,{useEffect,useId,useRef,useState} from 'react';
import './customer-pin-dialog.css';

export const mayViewPin=order=>order.deliveryMethod==='delivery'&&!['Entregado','Cancelado','Rechazado'].includes(order.status);

export default function CustomerPinDialog({api,order,offline}){
 const dialog=useRef(null);
 const request=useRef(null);
 const title=useId(),description=useId();
 const [open,setOpen]=useState(false),[pin,setPin]=useState(''),[state,setState]=useState('');
 const eligible=mayViewPin(order)&&!offline;
 function reset(){
  request.current?.abort();request.current=null;
  setOpen(false);setPin('');setState('');
 }
 function close(){if(dialog.current?.open)dialog.current.close();reset()}
 useEffect(()=>{
  const hide=()=>{if(document.hidden)close()};
  document.addEventListener('visibilitychange',hide);
  return()=>{document.removeEventListener('visibilitychange',hide);request.current?.abort()};
 },[]);
 useEffect(()=>{if(!eligible&&open)close()},[eligible,open]);
 async function show(){
  if(!eligible||dialog.current?.open||!dialog.current)return;
  setPin('');setState('Consultando PIN…');setOpen(true);dialog.current.showModal();
  const active=new AbortController();request.current=active;
  try{
   const {deliveryPin}=await api.customerDeliveryPin(order.id,active.signal);
   if(active.signal.aborted||request.current!==active)return;
   if(typeof deliveryPin==='string'&&/^\d{6}$/.test(deliveryPin)){setPin(deliveryPin);setState('')}
   else setState('Este pedido ya no tiene un PIN disponible.');
  }catch(e){
   if(active.signal.aborted||request.current!==active)return;
   setState(e.status===401?'Tu sesión venció. Volvé a iniciar sesión.':'No se pudo consultar el PIN. Cerrá la ventana e intentá de nuevo.');
  }
 }
 if(!mayViewPin(order))return null;
 return <>
  <button type="button" className="secondary dvl-action" aria-haspopup="dialog" disabled={!eligible} onClick={show}>Ver PIN</button>
  <dialog ref={dialog} className="dv-customer-pin-dialog" aria-labelledby={title} aria-describedby={description} onClose={reset} onCancel={e=>{e.preventDefault();close()}}>
   {open&&<>
    <h2 id={title}>PIN de entrega</h2>
    <p id={description}>Pedido {order.orderNumber||''}. Mostráselo al repartidor solo cuando recibás el pedido.</p>
    {state&&<p role="status">{state}</p>}
    {pin&&<p className="dv-customer-pin-number" aria-label={'PIN de entrega: '+Array.from(pin).join(' ')}>{pin}</p>}
    <button type="button" className="secondary dvl-action" onClick={close} autoFocus>Cerrar</button>
   </>}
  </dialog>
 </>;
}
