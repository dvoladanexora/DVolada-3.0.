import {ApiError,hmacHex,readJson,requireKeys,requireRole,requireText,requireUuid,respond} from './security.js';
import {changeClientCookie,randomSecret,secretPattern,sessionSeconds} from './client-access.js';
import {passwordHash,verifyPassword,publicAuthEnabled} from './public-auth.js';
import {canonicalRestaurantEmail as canonicalEmail} from './restaurant-email-access.js';

const now=()=>Math.floor(Date.now()/1000);
const signature=(env,kind,text)=>hmacHex(env.SESSION_PEPPER,'courier-email:'+kind+':v1:'+text);
const denied=()=>new ApiError(401,'COURIER_CREDENTIAL_INVALID');
export const courierEmailEnabled=(req,env)=>publicAuthEnabled(req,env);
function accessible(req,env){
 if(!courierEmailEnabled(req,env))throw new ApiError(404,'NOT_FOUND');
 if(req.method!=='GET'&&req.headers.get('origin')!==new URL(req.url).origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
}
async function limit(req,env,flow,email){
 const keys=[flow+':ip:'+(req.headers.get('cf-connecting-ip')||'unknown'),flow+':email:'+email];
 for(const [i,key] of keys.entries()){
  const row=await env.DB.prepare(`INSERT INTO client_auth_throttle(source_hash,time_bucket,attempts) VALUES(?,?,1)
    ON CONFLICT(source_hash) DO UPDATE SET attempts=CASE WHEN time_bucket=excluded.time_bucket THEN attempts+1 ELSE 1 END,
    time_bucket=excluded.time_bucket RETURNING attempts`).bind(await signature(env,'rate',key),Math.floor(now()/600)).first();
  if(row.attempts>(i===0?20:6))throw new ApiError(429,'LOGIN_RATE_LIMITED');
 }
}
export async function submitCourierEmailApplication(req,env){
 accessible(req,env);
 const data=await readJson(req,3072);
 requireKeys(data,['email','displayName','phone','transport','zone']);
 const email=canonicalEmail(data.email);
 const displayName=requireText(data.displayName,2,80,'displayName');
 const zone=requireText(data.zone,2,120,'zone');
 const phone=typeof data.phone==='string'?data.phone.trim():'';
 if(!/^\+504[0-9]{8}$/.test(phone))throw new ApiError(400,'PHONE_REQUIRED');
 if(!['moto','bicicleta','auto','otro'].includes(data.transport))throw new ApiError(400,'COURIER_TRANSPORT_REQUIRED');
 await limit(req,env,'request',email);
 // Repeat submissions do not overwrite contact details or reveal whether an email is registered.
 await env.DB.prepare(`INSERT INTO courier_email_applications(id,email,display_name,phone_e164,transport,zone)
  VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING`).bind(crypto.randomUUID(),email,displayName,phone,data.transport,zone).run();
 return respond(req,env,202,{received:true});
}
export async function controlCourierEmailApplication(req,env,actor,id){
 accessible(req,env);requireRole(actor,'platform_admin');
 if(!actor.googleAdmin&&!actor.privilegedPasskey)throw new ApiError(403,'ROLE_FORBIDDEN');
 if(req.method==='GET'&&!id){
  const url=new URL(req.url),status=url.searchParams.get('status')||'pending',before=url.searchParams.get('before');
  if(!['pending','approved','rejected','active'].includes(status))throw new ApiError(400,'INVALID_INPUT');
  let cursor=[];
  if(before){const parts=before.split(':');if(parts.length!==2||!/^\d{1,12}$/.test(parts[0]))throw new ApiError(400,'INVALID_CURSOR');cursor=[Number(parts[0]),requireUuid(parts[1])]}
  const {results=[]}=await env.DB.prepare(`SELECT id,email,display_name,phone_e164,transport,zone,status,revision,created_at,invitation_expires_at
   FROM courier_email_applications WHERE status=?${cursor.length?' AND (created_at,id)<(?,?)':''}
   ORDER BY created_at DESC,id DESC LIMIT 31`).bind(status,...cursor).all();
  const rows=results.slice(0,30),last=rows.at(-1);
  return respond(req,env,200,{applications:rows,next:results.length>30?last.created_at+':'+last.id:null});
 }
 if(req.method!=='PATCH'||!id)throw new ApiError(405,'METHOD_NOT_ALLOWED');
 id=requireUuid(id);const data=await readJson(req,2048);requireKeys(data,['action','revision']);
 if(!['approve','reissue','reject'].includes(data.action)||!Number.isSafeInteger(data.revision)||data.revision<1)
  throw new ApiError(400,'INVALID_INPUT');
 const needsCode=data.action!=='reject',expiresAt=needsCode?now()+86400:null;
 const code=needsCode?randomSecret():null,hash=code?await signature(env,'invite',code):null;
 const status=needsCode?'approved':'rejected';
 const from=data.action==='approve'?'pending':'approved';
 const row=needsCode?await env.DB.prepare('SELECT email,phone_e164 FROM courier_email_applications WHERE id=? AND status=? AND revision=?')
  .bind(id,from,data.revision).first():null;
 if(needsCode&&!row)throw new ApiError(409,'COURIER_APPLICATION_CHANGED');
 const [updated]=await env.DB.batch([
  env.DB.prepare(`UPDATE courier_email_applications SET status=?,invitation_hash=?,invitation_expires_at=?,
   revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND ((?='reject' AND status IN ('pending','approved')) OR (?<>'reject' AND status=?))`)
   .bind(status,hash,expiresAt,id,data.revision,data.action,data.action,from),
  env.DB.prepare(`INSERT INTO control_audit(actor_id,subject,action,detail) SELECT ?,?,?,? WHERE changes()=1`)
   .bind(actor.userId,id,'courier_email_'+data.action,JSON.stringify({expiresAt}))
 ]);
 if(updated.meta.changes!==1)throw new ApiError(409,'COURIER_APPLICATION_CHANGED');
 return respond(req,env,200,code?{...row,code,expiresAt}:{updated:true});
}
export async function courierEmailAccess(req,env,action){
 accessible(req,env);
 const data=await readJson(req,4096);
 requireKeys(data,action==='login'?['email','password']:['email','code','password']);
 const email=canonicalEmail(data.email);
 await limit(req,env,action,email);
 if(action==='activate'){
  if(typeof data.code!=='string'||!secretPattern.test(data.code))throw denied();
  const password=await passwordHash(env,data.password),hash=await signature(env,'invite',data.code);
  // D1 batch is transactional; the freshly salted password ties provisioning to this exact activation.
  const [activated]=await env.DB.batch([
   env.DB.prepare(`UPDATE courier_email_applications SET status='active',password_hash=?,invitation_hash=NULL,invitation_expires_at=NULL,
    revision=revision+1,updated_at=unixepoch() WHERE email=? AND status='approved' AND invitation_hash=? AND invitation_expires_at>unixepoch()`)
    .bind(password,email,hash),
   env.DB.prepare(`INSERT INTO users(id,display_name,account_role,phone_e164)
    SELECT id,display_name,'courier',phone_e164 FROM courier_email_applications WHERE email=? AND status='active' AND password_hash=?`).bind(email,password),
   env.DB.prepare(`INSERT INTO courier_profiles(user_id,active,max_active_orders,available)
    SELECT id,1,2,0 FROM courier_email_applications WHERE email=? AND status='active' AND password_hash=?`).bind(email,password)
  ]);
  if(activated.meta.changes!==1)throw denied();
  return respond(req,env,204);
 }
 const joined=`FROM courier_email_applications a JOIN users u ON u.id=a.id JOIN courier_profiles p ON p.user_id=u.id
  WHERE a.status='active' AND u.status='active' AND u.admin_locked=0 AND u.account_role='courier' AND p.active=1 AND a.email=?`;
 const row=await env.DB.prepare('SELECT a.password_hash '+joined).bind(email).first();
 if(!await verifyPassword(env,data.password,row?.password_hash))throw denied();
 const token=randomSecret();
 const inserted=await env.DB.prepare(`INSERT INTO auth_sessions(id,user_id,token_hash,device_label,expires_at)
  SELECT ?,u.id,?,'Dvolada Repartidores',? ${joined} AND a.password_hash=?`).bind(crypto.randomUUID(),
   await hmacHex(env.SESSION_PEPPER,'session:v1:'+token),now()+sessionSeconds,email,row.password_hash).run();
 if(inserted.meta.changes!==1)throw denied();
 return changeClientCookie(respond(req,env,204),token);
}
