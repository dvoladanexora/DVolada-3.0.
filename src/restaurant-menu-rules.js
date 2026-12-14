/** Product rules for Dvolada Online menu editor (local prototype).
 * Work will replace local writes with authenticated server operations.
 */
export const MENU_CATEGORIES=Object.freeze(['Almuerzos','Desayunos','Baleadas','Hamburguesas','Pizza','Pollo','Bebidas','Postres','Combos','Otros']);
export const MENU_IMAGE_LIMIT=220_000;
export const MAX_MENU_IMAGE_FILE=5*1024*1024;
const validImageMime=new Set(['image/jpeg','image/png','image/webp']);
/** Bloquea direcciones locales en imágenes proporcionadas por terceros.
 * No se pretende validar DNS aquí: en producción las fotos se deben
 * almacenar y servir desde un host de medios confiable.
 */
export function safeCatalogImage(value){
 const s=String(value||'').trim();
 if(!s)return '';
 if(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)&&s.length<=MENU_IMAGE_LIMIT*1.42)return s;
 try{
  const url=new URL(s);
  if(url.protocol!=='https:'||url.username||url.password||url.href.length>1500)return '';
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  // URL normaliza variantes IPv4 como 127.1, 0x7f000001 y 2130706433.
  if(!host||!host.includes('.')||/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
   ||host.startsWith('[')
   ||/(?:^|\.)(?:localhost|local|internal|lan|home|intranet|onion|test|invalid)$/.test(host)
   ||host==='metadata.google.internal')return '';
  return url.href;
 }catch{return ''}
}
export const cleanMenuExtras=(value,limit=8)=>{
 const vals=Array.isArray(value)?value:String(value||'').split(/[,\n]/);
 const seen=new Set(),result=[];
 for(const raw of vals){
  const v=String(raw||'').trim().replace(/\s+/g,' ').slice(0,45);
  if(!v||seen.has(v.toLocaleLowerCase('es')))continue;
  seen.add(v.toLocaleLowerCase('es'));result.push(v);
  if(result.length>=limit)break;
 }
 return result;
};
export const menuProductId=()=>typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():('dv-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8));
export function validateMenuDraft(draft,existing=[],editingId=null){
 const errors={};
 const name=String(draft.name||'').trim();
 const priceRaw=String(draft.price??'').trim().replace(',','.');
 const price=Number(priceRaw);
 const category=String(draft.category||'').trim();
 const prep=Number(draft.prepTime);
 const items=Array.isArray(existing)?existing:[];
 if(name.length<3||name.length>80)errors.name='Escribí un nombre entre 3 y 80 caracteres.';
 else if(items.some(i=>String(i.id)!==String(editingId)&&String(i.name||'').trim().toLocaleLowerCase('es')===name.toLocaleLowerCase('es')))errors.name='Ya existe un producto con ese nombre.';
 if(!priceRaw||!Number.isFinite(price)||price<=0||price>10000||Math.abs(Math.round(price*100)-price*100)>1e-6)errors.price='Ingresá un precio válido entre L 0.01 y L 10,000 (máximo 2 decimales).';
 if(!MENU_CATEGORIES.includes(category))errors.category='Elegí una categoría del menú.';
 if(!Number.isInteger(prep)||prep<1||prep>180)errors.prepTime='Tiempo estimado: 1 a 180 minutos.';
 if(String(draft.description||'').length>220)errors.description='Descripción máxima: 220 caracteres.';
 if(String(draft.image||'').trim()&&!safeCatalogImage(draft.image))errors.image='Usá una imagen HTTPS o cargá una foto compatible.';
 if(cleanMenuExtras(draft.extras,9).length>8)errors.extras='Máximo 8 extras. Quitá uno antes de guardar.';
 return errors;
}
export function makeMenuProduct(draft,existing=[],editingId=null){
 const errors=validateMenuDraft(draft,existing,editingId);
 if(Object.keys(errors).length)throw Object.assign(new Error('Revisá los datos del producto.'),{errors});
 const old=(Array.isArray(existing)?existing:[]).find(i=>String(i.id)===String(editingId));
 const available=draft.available!==false;
 return {...(old||{}),id:old?.id??menuProductId(),name:String(draft.name).trim().replace(/\s+/g,' '),price:Number(String(draft.price).replace(',','.')),category:String(draft.category),description:String(draft.description||'').trim(),prepTime:Number(draft.prepTime),image:safeCatalogImage(draft.image),extras:cleanMenuExtras(draft.extras),available,soldOut:!available};
}
export function menuSummary(items=[]){
 const all=Array.isArray(items)?items:[];
 return {total:all.length,active:all.filter(x=>x.available!==false&&x.soldOut!==true).length,soldOut:all.filter(x=>x.available===false||x.soldOut===true).length,missingPhoto:all.filter(x=>!safeCatalogImage(x.image)).length};
}
export const MAX_MENU_IMAGE_PIXELS=30_000_000;
export function readPhotoAsThumbnail(file,maxBytes=MENU_IMAGE_LIMIT){
 if(!file||!validImageMime.has(file.type)||!Number.isSafeInteger(file.size)
  ||file.size<1||file.size>MAX_MENU_IMAGE_FILE)
  return Promise.reject(Error('Elegí una foto JPG, PNG o WebP de máximo 5 MB.'));
 if(typeof document==='undefined'||typeof FileReader==='undefined'||typeof Image==='undefined')
  return Promise.reject(Error('Este navegador no permite procesar la foto.'));
 return new Promise((resolve,reject)=>{
  const reader=new FileReader(),img=new Image();
  let completed=false;
  const done=(error,value)=>{
   if(completed)return;
   completed=true;
   clearTimeout(timeout);
   img.onload=null;img.onerror=null;
   reader.onload=null;reader.onerror=null;reader.onabort=null;
   if(reader.readyState===1)try{reader.abort()}catch{}
   img.removeAttribute('src');
   if(error)reject(error);else resolve(value);
  };
  // Evita que un archivo de imagen dañado deje colgado el editor.
  const timeout=setTimeout(()=>done(Error('La fotografía tardó demasiado en procesarse. Probá con otra imagen.')),18_000);
  img.onload=()=>{
   if(completed)return;
   try{
    const widthOriginal=img.naturalWidth,heightOriginal=img.naturalHeight;
    if(!Number.isSafeInteger(widthOriginal)||!Number.isSafeInteger(heightOriginal)
     ||widthOriginal<1||heightOriginal<1||widthOriginal*heightOriginal>MAX_MENU_IMAGE_PIXELS)
     throw Error('La fotografía supera la resolución permitida. Reducí la imagen antes de cargarla.');
    const scale=Math.min(1,720/Math.max(widthOriginal,heightOriginal));
    const width=Math.max(1,Math.round(widthOriginal*scale)),height=Math.max(1,Math.round(heightOriginal*scale));
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');if(!context)throw Error('Tu navegador no pudo procesar esta imagen.');
    context.drawImage(img,0,0,width,height);
    let data=canvas.toDataURL('image/jpeg',.70);
    if(data.length>MENU_IMAGE_LIMIT*1.42){
     canvas.width=Math.max(1,Math.round(width*.70));canvas.height=Math.max(1,Math.round(height*.70));
     context.drawImage(img,0,0,canvas.width,canvas.height);
     data=canvas.toDataURL('image/jpeg',.55);
    }
    for(let attempt=0;data.split(',')[1]?.length>Math.floor(maxBytes/3)*4&&attempt<5;attempt++){
     canvas.width=Math.max(1,Math.round(canvas.width*.75));canvas.height=Math.max(1,Math.round(canvas.height*.75));
     context.drawImage(img,0,0,canvas.width,canvas.height);data=canvas.toDataURL('image/jpeg',.55);
    }
    if(!safeCatalogImage(data)||data.split(',')[1]?.length>Math.floor(maxBytes/3)*4)throw Error('Foto demasiado grande. Probá otra imagen más sencilla.');
    done(null,data);
   }catch(error){done(error)}
  };
  img.onerror=()=>done(Error('No se pudo leer la fotografía.'));
  reader.onerror=()=>done(Error('No se pudo abrir el archivo. Probá seleccionarlo desde la Galería o Archivos.'));
  reader.onabort=()=>done(Error('Se canceló la lectura de la fotografía.'));
  reader.onload=()=>{
   if(completed)return;
   const data=reader.result;
   if(typeof data!=='string'||!/^data:image\/(?:jpeg|png|webp);base64,/i.test(data))
    return done(Error('Elegí un archivo JPG, PNG o WebP válido.'));
   // The app allows data: photos. Blob URLs are not allowed by the Worker CSP.
   img.src=data;
  };
  try{reader.readAsDataURL(file)}catch{done(Error('No se pudo abrir el archivo. Probá seleccionarlo desde la Galería o Archivos.'));}
 });
}
