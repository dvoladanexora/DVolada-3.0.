import React,{useId,useRef,useState} from 'react';
import './courier-pin-dialog.css';

function pinMessage(error){
 switch(error?.code){
  case 'PIN_INVALID': return 'El PIN no coincide. Confirmá los seis dígitos con el cliente.';
  case 'PIN_LOCKED': return 'Se alcanzó el límite de intentos. Contactá a soporte.';
  case 'ORDER_NOT_FOUND': return 'Este pedido ya no está asignado a tu cuenta. Actualizá tu lista.';
  case 'ORDER_VERSION_CHANGED':
  case 'VERSION_CONFLICT':
  case 'INVALID_STATUS_MOVE':
  case 'IDEMPOTENCY_KEY_REUSED': return 'El pedido cambió. Actualizá la lista y revisá su estado antes de volver a intentar.';
  case 'SESSION_INVALID':
  case 'SESSION_REQUIRED': return 'Tu sesión terminó. Volvé a iniciar sesión.';
  default: return error?.status===409?'El pedido cambió. Actualizá la lista antes de volver a intentar.':'No se confirmó la entrega. Al recuperar conexión, revisá su estado o reintentá con el mismo PIN.';
 }
}

export default function CourierPinDialog({orderNumber,busy,offline,submitPin,onPinEdit}){
 const label=useId(), hint=useId(), errorId=useId();
 const dialog=useRef(null),trigger=useRef(null),input=useRef(null),pending=useRef(false);
 const [pin,setPin]=useState(''),[error,setError]=useState(null),[sending,setSending]=useState(false);
 const locked=error?.code==='PIN_LOCKED';
 const disabled=busy||offline||sending||locked;
 function focusTrigger(){if(trigger.current?.isConnected)trigger.current.focus()}
 function reset(){
  if(pin)onPinEdit();
  setPin('');setError(null);
  focusTrigger();
 }
 function dismiss(){
  if(pending.current)return;
  dialog.current?.close();
 }
 async function confirm(event){
  event.preventDefault();
  if(pending.current||disabled||pin.length!==6)return;
  pending.current=true;setSending(true);setError(null);
  try{
   const {result,problem}=await submitPin(pin);
   if(result){
    setPin('');dialog.current?.close();
    return;
   }
   if(problem?.status>=400&&problem.status<500)setPin('');
   setError({code:problem?.code,text:pinMessage(problem)});
  }catch(problem){setError({code:problem?.code,text:pinMessage(problem)});}
  finally{pending.current=false;setSending(false);}
 }
 return <>
  <button ref={trigger} type="button" className="dvl-action" aria-haspopup="dialog"
   disabled={busy||offline||sending} onClick={()=>{
    if(!dialog.current||dialog.current.open)return;
    setPin('');setError(null);
    dialog.current.showModal();
    input.current?.focus();
   }}>Pedir PIN</button>
  <dialog ref={dialog} className="dvl-courier-pin-dialog" aria-labelledby={label} aria-describedby={hint}
   onClose={reset} onCancel={event=>{if(pending.current)event.preventDefault()}}>
   <form className="dvl-stack" onSubmit={confirm}>
    <header className="dvl-row">
     <div><small>Pedido {orderNumber}</small><h3 id={label}>Confirmar entrega</h3></div>
     <button type="button" className="dvl-action secondary dvl-pin-close" aria-label="Cerrar ventana de PIN"
      disabled={sending} onClick={dismiss}>×</button>
    </header>
    <p id={hint}>Pedile al cliente los seis dígitos cuando le entregués el pedido.</p>
    <label>PIN del cliente<input ref={input} type="password" inputMode="numeric" autoComplete="off" maxLength={6}
     required pattern="[0-9]{6}" value={pin} disabled={disabled}
     aria-describedby={error?errorId:undefined} aria-invalid={error?.code==='PIN_INVALID'||undefined}
     onChange={event=>{
      const next=event.target.value.replace(/\D/g,'').slice(0,6);
      if(next!==pin&&pin!=='')onPinEdit();
      setPin(next);setError(null);
     }}/></label>
    {offline&&<p role="status">Sin conexión. No se puede confirmar la entrega.</p>}
    {error&&<p id={errorId} className="dvl-pin-error" role="alert">{error.text}</p>}
    <button type="submit" className="dvl-action" disabled={disabled||pin.length!==6}>
     {sending?'Confirmando…':'Confirmar entrega'}
    </button>
   </form>
  </dialog>
 </>;
}
