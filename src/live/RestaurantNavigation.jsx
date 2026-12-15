import React,{useRef,useState} from 'react';
import {BookOpen,ChefHat,Ellipsis,History,Package,Receipt,Settings,UserRound,Wallet,X} from 'lucide-react';

const main=[['active','Pedidos',Package],['menu','Menú',BookOpen],['cash','Caja',Wallet],['kitchen','Cocina',ChefHat]];
const extra=[['history','Historial',History],['settlements','Liquidaciones',Receipt],['profile','Perfil',UserRound],['settings','Configuración',Settings]];

export default function RestaurantNavigation({tab,onSelect,busy,commercial}){
 const dialog=useRef(null);
 const trigger=useRef(null);
 const [open,setOpen]=useState(false);
 const selectedExtra=extra.some(([id])=>id===tab);
 const dismiss=()=>dialog.current?.close();
 const choose=id=>{dismiss();onSelect(id)};
 return <nav className="dvl-restaurant-nav" aria-label="Secciones de Restaurante Cloud">
  {main.map(([id,label,Icon])=><button type="button" key={id} aria-current={tab===id?'page':undefined}
   disabled={busy} className={'dvl-action '+(tab===id?'':'secondary')} onClick={()=>choose(id)}>
   <Icon size={19} aria-hidden="true"/><span>{label}</span></button>)}
  <button type="button" ref={trigger} className={'dvl-action '+(selectedExtra?'':'secondary')} aria-haspopup="dialog"
   aria-expanded={open} onClick={()=>{dialog.current.showModal();setOpen(true)}}>
   <Ellipsis size={19} aria-hidden="true"/><span>Más</span></button>
  <dialog className="dvl-restaurant-more" ref={dialog} aria-labelledby="restaurant-more-title"
   onClose={()=>{setOpen(false);trigger.current?.focus({preventScroll:true})}}
   onClick={e=>{if(e.target===e.currentTarget)dismiss()}}>
   <div className="dvl-restaurant-more-inner">
    <div className="dvl-restaurant-more-title"><h2 id="restaurant-more-title">Más opciones</h2>
     <button type="button" className="dvl-rest-header-icon" aria-label="Cerrar más opciones" onClick={dismiss}><X size={20}/></button></div>
    {extra.filter(([id])=>id!=='settlements'||commercial).map(([id,label,Icon])=>
     <button key={id} type="button" className="dvl-restaurant-more-link" aria-current={tab===id?'page':undefined}
      disabled={busy} onClick={()=>choose(id)}><Icon size={20} aria-hidden="true"/>{label}</button>)}
   </div>
  </dialog>
 </nav>;
}
