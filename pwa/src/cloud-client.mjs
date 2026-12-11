const formatOrigin=/^https:\/\/[a-z0-9]{20}\.supabase\.co$/;
const snapshotArrays=['products','sales','moves','expenses','income','customers','credits','orders','suppliers','cash','audit'];
const snapshotLimit=20*1024*1024+65536;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function previewCounts(payload){
  if(!plain(payload)||payload.version!==1||!plain(payload.settings)||!Number.isSafeInteger(payload.seq)||payload.seq<1||
     snapshotArrays.some(k=>!Array.isArray(payload[k]))||
     payload.products.some(p=>!plain(p)||typeof p.id!=='string'||typeof p.code!=='string'||!Number.isFinite(p.stock)||p.stock<0))
    throw Error('La copia no tiene un formato compatible.');
  return Object.freeze(Object.fromEntries(snapshotArrays.map(key=>[key,payload[key].length])));
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readOnlyBackupClient(config, transport=globalThis.fetch?.bind(globalThis)){
  if(!config?.enabled||!formatOrigin.test(config.origin)||!/^sb_publishable_[A-Za-z0-9_-]{20,150}$/.test(config.key)||!transport)
    return null;
  let epoch=0,session=null;
  const clear=()=>{epoch++;session=null};
  async function request(path,opts={}){
    const hdr={'Cache-Control':'no-store',apikey:config.key};
    if(opts.token)hdr.Authorization='Bearer '+opts.token;
    if(opts.data)hdr['Content-Type']='application/json';
    const res=await transport(config.origin+path,{method:opts.data?'POST':'GET',headers:hdr,body:opts.data?JSON.stringify(opts.data):undefined,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error('No se pudo verificar la cuenta o el respaldo.');
    const max=opts.max||65536;
    if(!res.body||Number(res.headers.get('Content-Length'))>max)throw Error('Respuesta de nube inesperada.');
    const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
    let total=0,raw='';
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        total+=value.byteLength;
        if(total>max){await reader.cancel();throw Error('Respuesta de nube inesperada.');}
        raw+=decoder.decode(value,{stream:true});
      }
      return JSON.parse(raw+decoder.decode());
    }finally{reader.releaseLock();}
  }
  async function ownBackup(includePayload=false,expectedRevision){
    const s=session,turn=epoch;
    if(!s||s.expires<=Date.now()){clear();throw Error('Iniciá sesión de nuevo.');}
    const query=new URLSearchParams({owner_id:'eq.'+s.id,select:'owner_id,revision,updated_at'+(includePayload?',payload':''),limit:'2'});
    const rows=await request('/rest/v1/pulpe_go_backups?'+query,{token:s.token,max:includePayload?snapshotLimit:undefined});
    if(turn!==epoch||s.expires<=Date.now()||!Array.isArray(rows)||rows.length>1||rows.some(x=>x.owner_id!==s.id||!Number.isSafeInteger(x.revision)||x.revision<1||!Number.isFinite(Date.parse(x.updated_at)))){
      if(turn===epoch)clear();
      throw Error('No se pudo verificar la identidad de la copia.');
    }
    const row=rows[0];
    if(includePayload&&(!row||row.revision!==expectedRevision))throw Error('La revisión cambió. Consultá el estado de nuevo.');
    if(!row)return null;
    const status={revision:row.revision,updatedAt:row.updated_at};
    return includePayload?{...status,counts:previewCounts(row.payload)}:status;
  }
  return Object.freeze({
    async signIn(email,password){
      clear(); const turn=epoch;
      const auth=await request('/auth/v1/token?grant_type=password',{data:{email,password}});
      const token=auth?.access_token;
      if(turn!==epoch||typeof token!=='string'||token.length<20||token.length>65536||!uuid.test(auth?.user?.id)||!Number.isFinite(auth?.expires_in)||auth.expires_in<=0)
        throw Error('No se pudo verificar la sesión.');
      const user=await request('/auth/v1/user',{token});
      if(turn!==epoch||user?.id!==auth.user.id)throw Error('No se pudo verificar la cuenta.');
      session={id:user.id,token,expires:Date.now()+Math.min(600,auth.expires_in)*1000};
      return this.backupStatus();
    },
    backupStatus:()=>ownBackup(),
    async previewBackup(expectedRevision){
      if(config.snapshotPreview!==true||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)
        throw Error('Vista previa no habilitada.');
      return ownBackup(true,expectedRevision);
    },
    signOut:clear
  });
}
