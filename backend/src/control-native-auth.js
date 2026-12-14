import {ApiError,hmacHex,readJson,requireKeys} from './security.js';
import {googleAdminConfiguration} from './google-admin-identity.js';

const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const issuePath='/api/v1/auth/control/native-ticket';
const loginPath='/api/v1/auth/control/native-login';
const seconds=8*3600;
const hash=(env,value)=>hmacHex(env.SESSION_PEPPER,'google-control:v1:'+value);
const random=bytes=>Array.from(crypto.getRandomValues(new Uint8Array(bytes)),n=>n.toString(16).padStart(2,'0')).join('');
function json(status,value,headers={}){return new Response(status===204?null:JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}})}
export function isNativeControlPath(path){return path===issuePath||path===loginPath}

export async function controlNativeAuth(req,env,base,context={}){
 try{
  const url=new URL(req.url);
  if(url.origin!==origin||env.DVOLADA_QA_HOST!==url.hostname||env.GOOGLE_ADMIN_ONLY!=='true')throw new ApiError(404,'NOT_FOUND');
  if(!isNativeControlPath(url.pathname))throw new ApiError(404,'NOT_FOUND');
  if(req.method!=='POST')throw new ApiError(405,'METHOD_NOT_ALLOWED');
  if(req.headers.get('Origin')!==origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
  const {emails}=googleAdminConfiguration(env),allowed=[...emails],now=Math.floor(Date.now()/1000);
  if(env.DVOLADA_PUBLIC_APPLICATION_LIMIT){const check=await env.DVOLADA_PUBLIC_APPLICATION_LIMIT.limit({key:'native-control:'+req.headers.get('cf-connecting-ip')});if(!check.success)throw new ApiError(429,'LOGIN_RATE_LIMITED')}
  const body=await readJson(req,1500);
  if(url.pathname===issuePath){
   requireKeys(body,[]);
   if(req.headers.get('X-Dvolada-Admin')!=='1')throw new ApiError(401,'SESSION_REQUIRED');
   const me=await base.fetch(new Request(origin+'/api/v1/auth/me',{headers:req.headers}),env,context);
   if(!me.ok)throw new ApiError(401,'SESSION_REQUIRED');
   const {user}=await me.json();if(!user?.googleAdmin||user.role!=='platform_admin')throw new ApiError(403,'GOOGLE_ADMIN_REQUIRED');
   const row=await env.DB.prepare("SELECT verified_email FROM users WHERE id=? AND account_role='platform_admin' AND firebase_uid LIKE 'google-admin:%' AND status='active' AND admin_locked=0").bind(user.id).first();
   if(!row||!emails.has(row.verified_email))throw new ApiError(403,'GOOGLE_ADMIN_REQUIRED');
   const code=random(16),id=crypto.randomUUID(),digest=await hash(env,'native-ticket:'+code);
   const [cleanup,created]=await env.DB.batch([
    env.DB.prepare('DELETE FROM control_native_tickets WHERE id IN (SELECT id FROM control_native_tickets WHERE expires_at<=? LIMIT 32)').bind(now),
    env.DB.prepare(`INSERT INTO control_native_tickets(id,user_id,code_hash,expires_at) SELECT ?,?,?,? WHERE
     (SELECT COUNT(*) FROM control_native_tickets WHERE user_id=? AND used_at IS NULL AND expires_at>?)<3`).bind(id,user.id,digest,now+300,user.id,now)
   ]);
   if(created.meta.changes!==1)throw new ApiError(429,'NATIVE_TICKET_LIMIT');
   await env.DB.prepare("INSERT INTO control_audit(actor_id,subject,action,detail) VALUES(?,?,'native_control_ticket','{}')").bind(user.id,user.id).run();
   return json(201,{code:code.toUpperCase().match(/.{4}/g).join('-'),expiresAt:now+300,sessionHours:8});
  }
  requireKeys(body,['code']);
  const code=typeof body.code==='string'?body.code.replace(/[\s-]/g,'').toLowerCase():'';
  if(!/^[a-f0-9]{32}$/.test(code))throw new ApiError(400,'NATIVE_TICKET_INVALID');
  const ip=await hash(env,'native-login-ip:'+(req.headers.get('cf-connecting-ip')||'unknown'));
  const counter=await env.DB.prepare(`INSERT INTO client_auth_throttle(source_hash,time_bucket,attempts) VALUES(?,?,1)
   ON CONFLICT(source_hash) DO UPDATE SET attempts=CASE WHEN time_bucket=excluded.time_bucket THEN attempts+1 ELSE 1 END,time_bucket=excluded.time_bucket RETURNING attempts`).bind(ip,Math.floor(now/600)).first();
  if(counter.attempts>12)throw new ApiError(429,'LOGIN_RATE_LIMITED');
  const digest=await hash(env,'native-ticket:'+code),token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
  const sessionId=crypto.randomUUID(),sessionHash=await hash(env,'session:'+token);
  const [session]=await env.DB.batch([
   env.DB.prepare(`INSERT INTO auth_sessions(id,user_id,token_hash,device_label,expires_at)
    SELECT ?,u.id,?,'Dvolada Control Android',? FROM control_native_tickets t JOIN users u ON u.id=t.user_id
    WHERE t.code_hash=? AND t.used_at IS NULL AND t.expires_at>? AND u.status='active' AND u.admin_locked=0
    AND u.account_role='platform_admin' AND u.firebase_uid LIKE 'google-admin:%' AND u.verified_email IN (${allowed.map(()=>'?').join(',')})`)
    .bind(sessionId,sessionHash,now+seconds,digest,now,...allowed),
   env.DB.prepare('UPDATE control_native_tickets SET used_at=? WHERE code_hash=? AND changes()=1').bind(now,digest),
   env.DB.prepare("INSERT INTO control_audit(actor_id,subject,action,detail) SELECT user_id,user_id,'native_control_login','{}' FROM auth_sessions WHERE id=?").bind(sessionId)
  ]);
  if(session.meta.changes!==1)throw new ApiError(401,'NATIVE_TICKET_INVALID');
  return json(204,null,{'Set-Cookie':'__Host-dvolada-control='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+seconds});
 }catch(error){return json(error instanceof ApiError?error.status:503,{error:error instanceof ApiError?error.code:'SERVICE_UNAVAILABLE'})}
}
