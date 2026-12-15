import React,{useEffect,useRef,useState} from 'react';
import RestaurantLocationPicker from './RestaurantLocationPicker.jsx';
import {readPhotoAsThumbnail} from '../restaurant-menu-rules.js';

const weekdays=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const labels={cash:'Efectivo',transfer:'Transferencia',external_card:'Tarjeta externa'};
const blankOption={id:null,name:'',kind:'extra',price:'0',available:true};

function RestaurantBranding({api,id,run,busy,offline}){
 const [images,setImages]=useState(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  if(offline)return;
  let active=true;
  api.restaurantBranding(id).then(result=>{if(active){setImages(result.images||{});setError('')}})
   .catch(()=>{if(active)setError('No se pudieron cargar el logo y la portada.')});
  return()=>{active=false};
 },[api,id,offline]);
 async function upload(event,kind){
  const input=event.currentTarget,file=input.files[0];
  input.value='';
  if(!file)return;
  setSaving(true);setError('');
  try{
   const source=await readPhotoAsThumbnail(file,120*1024);
   const result=await run(()=>api.saveRestaurantImage(id,kind,source.split(',')[1]),{refresh:false});
   if(result)setImages(current=>({...current,[kind]:result.src}));
  }catch(problem){setError(problem.message||'No se pudo preparar la imagen.')}
  finally{setSaving(false)}
 }
 return <div className="dvl-stack">
  {error&&<p role="alert">{error}</p>}
  {images&&<div className="dvl-grid dvl-restaurant-branding">
   {Object.entries({logo:'Logo del restaurante',cover:'Portada del restaurante'}).map(([kind,label])=>
    <label key={kind}>{label}
     {images[kind]&&<img src={images[kind]} alt={label} className={'dvl-brand-image-'+kind}/>}
     <input type="file" aria-label={label} accept="image/png,image/jpeg,image/webp" disabled={saving||busy||offline}
      onChange={event=>upload(event,kind)}/>
    </label>)}
  </div>}
 </div>;
}

export function RestaurantProfile({api,id,run,busy,offline,showBranding=true,onSaved}){
 const [profile,setProfile]=useState(null),[error,setError]=useState('');
 const [expanded,setExpanded]=useState(new Set()),[saving,setSaving]=useState(false),[saved,setSaved]=useState(false);
 const savingNow=useRef(false);
 const disabled=busy||offline||saving;
 function toggleDay(day,value){setExpanded(current=>{const next=new Set(current);if(value??!next.has(day))next.add(day);else next.delete(day);return next})}

 useEffect(()=>{
  if(offline)return;
  let active=true;
  api.restaurantProfile(id).then(data=>{if(active){setProfile(data.profile);setError('')}})
   .catch(()=>{if(active)setError('No se pudo cargar el perfil.')});
  return()=>{active=false};
 },[api,id,offline]);
 const field=key=>({value:profile?.[key]??'',disabled,onChange:event=>{setSaved(false);setProfile({...profile,[key]:event.target.value})}});
 const changeHours=(day,hour)=>{setSaved(false);setProfile(current=>({...current,hours:current.hours.map((value,index)=>index===day?hour:value)}))};
 async function save(event){
  event.preventDefault();
  if(disabled||savingNow.current)return;
  savingNow.current=true;setSaving(true);setSaved(false);setError('');
  try{
   const number=value=>value===null||value===''?null:Number(value);
   const result=await run(()=>api.saveRestaurantProfile(id,{...profile,latitude:number(profile.latitude),longitude:number(profile.longitude)}),{refresh:false});
   if(!result?.profile){setError('No se confirmó el guardado. Tus cambios siguen abiertos.');return}
   setProfile(result.profile);setExpanded(new Set());setSaved(true);onSaved?.(result.profile);
  }catch{setError('No se confirmó el guardado. Tus cambios siguen abiertos.')}
  finally{savingNow.current=false;setSaving(false)}
 }
 return <section className="dvl-panel"><h2>Perfil del restaurante</h2>
  {error&&<p role="alert">{error}</p>}
  {showBranding&&<RestaurantBranding {...{api,id,run,busy,offline}}/>}
  {profile&&<form className="dvl-stack" onSubmit={save}>
   <label>Descripción<textarea rows={3} maxLength={500} {...field('description')}/></label>
   <label>Dirección<input maxLength={250} {...field('address')}/></label>
   <RestaurantLocationPicker key={id} point={{latitude:profile.latitude,longitude:profile.longitude}}
    disabled={disabled} onChange={point=>{setSaved(false);setProfile(current=>({...current,latitude:point?.latitude??null,longitude:point?.longitude??null}))}}/>
   <fieldset className="dvl-options"><legend>Horarios publicados · hora de Honduras</legend>
    {weekdays.map((day,index)=>{
     const hours=profile.hours[index],open=expanded.has(index);
     return <div className="dvl-stack dvl-hours-day" key={day}>
      <div className="dvl-row dvl-hours">
       <label className="dvl-favorite-filter"><input type="checkbox" checked={Boolean(hours)} disabled={disabled}
        onChange={event=>{const enabled=event.target.checked;changeHours(index,enabled?['08:00','17:00']:null);toggleDay(index,enabled)}}/>{day}</label>
       {hours?<button type="button" className="dvl-action secondary" disabled={disabled} aria-label={day+' · '+(open?'Plegar':'Editar')+' horario'}
        aria-expanded={open} aria-controls={'dvl-restaurant-hours-'+index} onClick={()=>toggleDay(index)}>{hours[0]} a {hours[1]} · {open?'Plegar':'Editar'}</button>:<small className="dvl-muted">Cerrado</small>}
      </div>
      {hours&&<div id={'dvl-restaurant-hours-'+index} hidden={!open}><div className="dvl-inline">{['Apertura','Cierre'].map((label,point)=><label key={label}>{label}
       <input aria-label={day+' '+label.toLowerCase()} type="time" value={hours[point]} disabled={disabled}
        onChange={event=>changeHours(index,hours.map((time,i)=>i===point?event.target.value:time))} required/>
      </label>)}</div></div>}
     </div>;
    })}
   </fieldset>
   <fieldset className="dvl-options"><legend>Métodos que registra Caja</legend>
    {Object.entries(labels).map(([value,label])=><label key={value} className="dvl-favorite-filter"><input type="checkbox"
     checked={profile.paymentMethods.includes(value)} disabled={disabled} onChange={event=>{setSaved(false);setProfile({...profile,paymentMethods:event.target.checked?
      [...profile.paymentMethods,value]:profile.paymentMethods.filter(item=>item!==value)})}}/>{label}</label>)}
   </fieldset>
   <button className="dvl-action" disabled={disabled||!profile.paymentMethods.length}>{saving?'Guardando…':'Guardar perfil'}</button>
   {saved&&<p role="status">Perfil guardado.</p>}
  </form>}
 </section>;
}

export function RestaurantStaff({api,id,owner,run,busy,offline}){
 const [staff,setStaff]=useState([]),[error,setError]=useState('');
 const roles={owner:'Propietario',manager:'Gerencia',kitchen:'Cocina',cashier:'Caja'};
 useEffect(()=>{
  if(offline)return;
  let active=true;
  api.staffRoster(id).then(data=>{if(active){setStaff(data.staff);setError('')}})
   .catch(()=>{if(active)setError('No se pudo cargar el personal.')});
  return()=>{active=false};
 },[api,id,offline]);
 async function update(idUser,staffRole,active){
  const data=await run(()=>api.saveStaff(id,{userId:idUser,role:staffRole,active}),{refresh:false});
  if(data)setStaff(data.staff)
 }
 return <section className="dvl-panel"><h2>Personal y permisos</h2>
  <p>Accesos vinculados al negocio desde el Centro de Control.</p>
  {error&&<p role="alert">{error}</p>}
  <ul>{staff.filter(row=>!row.managed).map(row=><li key={row.user_id} className="dvl-row">
   <span>{row.display_name} · {roles[row.staff_role]} · {row.active?'Activo':'Inactivo'}</span>
   {owner&&row.staff_role!=='owner'&&<button type="button" className="dvl-action secondary" disabled={busy||offline}
    onClick={()=>update(row.user_id,row.staff_role,!row.active)}>{row.active?'Retirar acceso':'Restaurar acceso'}</button>}
  </li>)}</ul>
 </section>;
}

export function ProductDetails({api,id,product,run,busy,offline,onSaved}){
 const [description,setDescription]=useState(product.description||'');
 const [category,setCategory]=useState(product.category||''),[options,setOptions]=useState(null),[option,setOption]=useState(blankOption);
 const [error,setError]=useState('');
 async function load(){const data=await api.menuOptions(id,product.id);setOptions(data.options)}
 async function picture(event){
  const file=event.target.files?.[0];
  if(!file)return;
  if(file.size>122880||!['image/jpeg','image/png','image/webp'].includes(file.type)){
   setError('Elegí JPG, PNG o WebP de hasta 120 KB.');return;
  }
  const bytes=new Uint8Array(await file.arrayBuffer());
  setError('');
  if(await run(()=>api.saveProductPhoto(id,product.id,btoa(String.fromCharCode(...bytes.slice(0,60000))+
    String.fromCharCode(...bytes.slice(60000,120000))+String.fromCharCode(...bytes.slice(120000)))),{refresh:false}))onSaved();
 }
 async function saveOption(event){
  event.preventDefault();
  const data=await run(()=>api.saveMenuOption(id,product.id,option.id,{name:option.name,kind:option.kind,
   priceMinor:Math.round(Number(option.price)*100),available:option.available}),{refresh:false});
  if(data){setOption(blankOption);await load().catch(()=>setError('No se pudieron actualizar las opciones.'))}
 }
 return <details className="dvl-stack"><summary>Editar descripción, categoría, foto y opciones de {product.name}</summary>
  {error&&<p role="alert">{error}</p>}
  {product.photoUrl&&<img className="dvl-menu-photo" src={product.photoUrl} alt={product.name} loading="lazy"/>}
  <label className="dvl-input-row">Foto (JPG, PNG o WebP)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={picture} disabled={busy||offline}/></label>
  <form className="dvl-grid" onSubmit={async event=>{event.preventDefault();
   if(await run(()=>api.updateProduct(id,product.id,{category,description:description.trim()}),{refresh:false}))onSaved()}}>
   <label>Categoría<input maxLength={60} value={category} onChange={event=>setCategory(event.target.value)}/></label>
   <label>Descripción (opcional)<textarea rows={2} maxLength={220} value={description} onChange={event=>setDescription(event.target.value)} disabled={busy||offline}/></label>
   <button className="dvl-action secondary" disabled={busy||offline}>Guardar detalles</button>
  </form>
  <button type="button" className="dvl-action secondary" disabled={busy||offline}
   onClick={()=>load().catch(()=>setError('No se pudieron cargar las opciones.'))}>Ver variantes y extras</button>
  {options&&<>
   <ul>{options.map(item=><li key={item.id}>{item.name} · {item.kind==='variant'?'Variante':'Extra'} · {item.available?'Disponible':'Agotado'}
    <button type="button" className="dvl-action secondary" onClick={()=>setOption({...item,price:String(item.price_minor/100),available:Boolean(item.available)})}>Editar</button>
   </li>)}</ul>
   <form className="dvl-grid" onSubmit={saveOption}>
    <label>Nombre de opción<input value={option.name} onChange={event=>setOption({...option,name:event.target.value})} required maxLength={100}/></label>
    <label>Tipo<select value={option.kind} onChange={event=>setOption({...option,kind:event.target.value})}><option value="extra">Extra</option><option value="variant">Variante</option></select></label>
    <label>Precio adicional (L)<input type="number" min="0" max="100000" step=".01" value={option.price} onChange={event=>setOption({...option,price:event.target.value})} required/></label>
    <label className="dvl-favorite-filter"><input type="checkbox" checked={option.available} onChange={event=>setOption({...option,available:event.target.checked})}/> Disponible</label>
    <button className="dvl-action" disabled={busy||offline}>Guardar opción</button>
    {option.id&&<button className="dvl-action secondary" type="button" onClick={()=>setOption(blankOption)}>Nueva opción</button>}
   </form>
  </>}
 </details>;
}
