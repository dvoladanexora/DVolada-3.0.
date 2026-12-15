import React,{useEffect,useRef,useState} from 'react';
import {BookOpen,Camera,Image,MapPin,Pencil,Star,Trash2,X} from 'lucide-react';
import {RestaurantProfile} from './RestaurantSettings.jsx';
import {readPhotoAsThumbnail} from '../restaurant-menu-rules.js';

const labels={logo:'Logo',cover:'Portada'};
const imageSrc=s=>typeof s==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(s)?s:null;
export default function RestaurantProfilePanel({api,id,name,run,busy,offline,money,openMenu}){
 const [profile,setProfile]=useState(null),[images,setImages]=useState({}),[score,setScore]=useState(null);
 const [menu,setMenu]=useState([]),[publicView,setPublicView]=useState(false),[editing,setEditing]=useState(false);
 const [zoom,setZoom]=useState(null),[working,setWorking]=useState(false),[error,setError]=useState('');
 const [loadErrors,setLoadErrors]=useState([]),[confirm,setConfirm]=useState(false);
 const modal=useRef(null),fileInput=useRef(null),busyImage=useRef(false);
 useEffect(()=>{
  if(offline)return;
  let active=true;
  setLoadErrors([]);
  const load=(promise,done,key)=>promise.then(result=>{if(active)done(result)}).catch(()=>{if(active)setLoadErrors(all=>[...all,key])});
  load(api.restaurantProfile(id),r=>setProfile(r.profile),'perfil');
  load(api.restaurantBranding(id),r=>setImages(r.images||{}),'imágenes');
  load(api.restaurantReputation(id),r=>setScore(r),'valoraciones');
  load(api.restaurantProducts(id),r=>setMenu((r.products||[]).filter(p=>p.available)),'menú');
  return()=>{active=false};
 },[api,id,offline]);
 useEffect(()=>{if(zoom&&!modal.current?.open)modal.current?.showModal()},[zoom]);
 const enabled=!busy&&!offline&&!working;
 const open=kind=>{setError('');setConfirm(false);setZoom(kind)};
 const close=()=>modal.current?.close();
 async function updateImage(action,file){
  if(!zoom||!enabled||busyImage.current)return;
  const kind=zoom;
  busyImage.current=true;setWorking(true);setError('');
  try{
   if(action==='upload'){
    const result=await readPhotoAsThumbnail(file,120*1024);
    const saved=await run(()=>api.saveRestaurantImage(id,kind,result.split(',')[1]),{refresh:false});
    if(!imageSrc(saved?.src))throw Error('No se confirmó el cambio de imagen.');
    setImages(old=>({...old,[kind]:saved.src}));
   }else{
    const result=await run(()=>api.removeRestaurantImage(id,kind),{refresh:false});
    if(!result?.removed)throw Error('No se confirmó la eliminación de la imagen.');
    setImages(old=>({...old,[kind]:null}));setConfirm(false);
   }
  }catch(problem){setError(problem.message||'No se pudo cambiar la imagen.')}
  finally{busyImage.current=false;setWorking(false)}
 }
 const assets=kind=>imageSrc(images[kind]);
 const assetButton=kind=><button type="button" onClick={()=>open(kind)} className={'dvl-store-image dvl-store-'+kind}
  aria-label={assets(kind)?'Ampliar '+labels[kind].toLowerCase():publicView?undefined:'Agregar '+labels[kind].toLowerCase()}
  disabled={publicView&&!assets(kind)}>
  {assets(kind)?<img src={assets(kind)} alt=""/>:kind==='logo'?<Camera size={25} aria-hidden="true"/>:<Image size={32} aria-hidden="true"/>}
 </button>;
 return <section className="dvl-store-profile" aria-label="Perfil del restaurante">
  <div className="dvl-store-cover-group">{assetButton('cover')}{assetButton('logo')}</div>
  <div className="dvl-store-profile-body">
   <h1>{name||'Mi restaurante'}</h1>
   {profile?.address&&<p className="dvl-store-fact"><MapPin size={16} aria-hidden="true"/>{profile.address}</p>}
   {score&&<p className="dvl-store-fact"><Star size={17} aria-hidden="true"/>
    {score.ratingCount>0?score.averageStars+' de 5 · '+score.ratingCount+' valoraciones':'Todavía sin valoraciones'}</p>}
   {profile?.description&&<p>{profile.description}</p>}
   {!publicView&&loadErrors.length>0&&<p className="dvl-muted" role="status">No se pudo cargar: {loadErrors.join(', ')}.</p>}
   {offline&&<p role="status">Sin conexión. No se pueden guardar cambios.</p>}
   <div className="dvl-inline dvl-store-profile-actions">
    <button type="button" className="dvl-action secondary" aria-pressed={publicView}
     onClick={()=>{setEditing(false);setPublicView(v=>!v)}}>{publicView?'Volver a mi perfil':'Vista del cliente'}</button>
    {!publicView&&<button type="button" className="dvl-action" disabled={!enabled} aria-expanded={editing}
     onClick={()=>setEditing(v=>!v)}><Pencil size={16} aria-hidden="true"/>{editing?'Cerrar editor':'Editar perfil'}</button>}
   </div>
   {editing&&!publicView&&<RestaurantProfile api={api} id={id} run={run} busy={busy} offline={offline} showBranding={false}
    onSaved={next=>{setProfile(next);setEditing(false)}}/>}
   {!publicView&&score&&<details className="dvl-store-comments"><summary>Comentarios privados</summary>
    <p>Solo el personal autorizado del restaurante puede verlos.</p>
    {score.comments?.length?<ul>{score.comments.map((note,i)=><li key={i}>{note.text}</li>)}</ul>:<p>No hay comentarios todavía.</p>}
   </details>}
   <div className="dvl-store-menu-title"><h2>Menú</h2>
    {!publicView&&<button type="button" className="dvl-action secondary" onClick={openMenu}><BookOpen size={16} aria-hidden="true"/> Gestionar menú</button>}</div>
   {menu.length?<ul className="dvl-store-menu">{menu.map(item=><li key={item.id}><div><strong>{item.name}</strong>{item.description&&<p>{item.description}</p>}</div><span>{money(item.price_minor)}</span></li>)}</ul>:<p className="dvl-muted">{loadErrors.includes('menú')?'Menú no disponible.':'No hay platos disponibles para mostrar.'}</p>}
  </div>
  <dialog className="dvl-store-media" ref={modal} aria-labelledby="dvl-store-media-title" onClose={()=>{setZoom(null);setConfirm(false)}} onCancel={e=>{if(working)e.preventDefault()}}>
   {zoom&&<><header><h2 id="dvl-store-media-title">{labels[zoom]} del restaurante</h2>
    <button type="button" className="dvl-rest-header-icon" onClick={close} disabled={working} aria-label="Cerrar imagen"><X size={20}/></button></header>
    {assets(zoom)&&<img src={assets(zoom)} alt={labels[zoom]+' del restaurante'}/>}
    {!publicView&&<div className="dvl-inline dvl-store-profile-actions">
     <input hidden ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp"
      onChange={e=>{const file=e.currentTarget.files[0];e.currentTarget.value='';if(file)updateImage('upload',file)}}/>
     <button type="button" className="dvl-action secondary" disabled={!enabled} onClick={()=>fileInput.current?.click()}><Pencil size={16} aria-hidden="true"/>{assets(zoom)?'Cambiar imagen':'Agregar imagen'}</button>
     {assets(zoom)&&!confirm&&<button type="button" className="dvl-action secondary" disabled={!enabled} onClick={()=>setConfirm(true)}><Trash2 size={16} aria-hidden="true"/> Eliminar</button>}
     {confirm&&<><span>¿Quitar esta imagen del perfil?</span><button type="button" className="dvl-action" disabled={!enabled} onClick={()=>updateImage('remove')}>Sí, quitar</button>
      <button type="button" className="dvl-action secondary" disabled={!enabled} onClick={()=>setConfirm(false)}>Cancelar</button></>}
    </div>}
    {working&&<p role="status">Guardando imagen…</p>}{error&&<p role="alert">{error}</p>}
   </>}
  </dialog>
 </section>;
}
