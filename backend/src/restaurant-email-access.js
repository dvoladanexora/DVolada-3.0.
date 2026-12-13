import {ApiError,hmacHex,readJson,requireKeys,requireUuid,respond} from './security.js';
import {clientAccessEnabled,randomSecret,readSecretCookie,secretCookie,secretPattern,sessionSeconds} from './client-access.js';

const cookie='__Host-dvolada-restaurant';
const now=()=>Math.floor(Date.now()/1000);
const encoder=new TextEncoder();
const allowedMembership=`u.status='active' AND u.admin_locked=0 AND u.account_role='customer'
 AND m.active=1 AND m.staff_role IN ('owner','manager','cashier','kitchen')
 AND r.plan IN ('ONLINE','PLUS')`;
const joined=`FROM restaurant_email_credentials c JOIN users u ON u.id=c.user_id
 JOIN restaurants r ON r.id=c.restaurant_id
 JOIN restaurant_memberships m ON m.user_id=c.user_id AND m.restaurant_id=c.restaurant_id`;
const digest=(env,purpose,value)=>hmacHex(env.SESSION_PEPPER,'restaurant-email:'+purpose+':v1:'+value);
const denied=()=>new ApiError(401,'RESTAURANT_CREDENTIAL_INVALID');

export const restaurantEmailEnabled=(req,env)=>env.DVOLADA_RESTAURANT_EMAIL_ACCESS==='true'&&clientAccessEnabled(req,env);
export const changeRestaurantCookie=(res,value)=>secretCookie(res,cookie,value,value?sessionSeconds:0);
export function canonicalRestaurantEmail(value){
 const email=typeof value==='string'?value.trim().toLowerCase():'';
 const match=/^([a-z0-9!#$%&'*+\/=?^_`{|}~.-]{1,64})@([a-z0-9.-]+)$/.exec(email);
 if(email.length>254||!match||match[1].split('.').some(p=>!p)||
  !match[2].includes('.')||match[2].split('.').some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))
  throw new ApiError(400,'INVALID_EMAIL');
 return email;
}
export async function buildRestaurantEmailInvitation(env,{email,userId,restaurantId}){
 email=canonicalRestaurantEmail(email);userId=requireUuid(userId);restaurantId=requireUuid(restaurantId);
 const code=randomSecret(),expiresAt=now()+86400;
 const statement=env.DB.prepare(`INSERT INTO restaurant_email_credentials(email,user_id,restaurant_id,invitation_hash,invitation_expires_at)
 VALUES(?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET invitation_hash=CASE
 WHEN restaurant_email_credentials.user_id=excluded.user_id AND restaurant_email_credentials.restaurant_id=excluded.restaurant_id
  AND restaurant_email_credentials.password_hash IS NULL THEN excluded.invitation_hash ELSE '' END,
 invitation_expires_at=excluded.invitation_expires_at,updated_at=unixepoch()`).bind(email,userId,restaurantId,await digest(env,'invite',code),expiresAt);
 return {email,code,expiresAt,statement};
}
function passwordValue(v){
 if(typeof v!=='string'||v.length<12||v.length>128||encoder.encode(v).length>512)
  throw new ApiError(400,'PUBLIC_PASSWORD_FORMAT');
 return v;
}
async function passwordHash(env,password,salt=randomSecret()){
 const key=await crypto.subtle.importKey('raw',encoder.encode(await digest(env,'password',password)),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256);
 return 'p2$100000$'+salt+'$'+Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
}
const hashFormat=/^p2\$100000\$([A-Za-z0-9_-]{43})\$[a-f0-9]{64}$/;
function equal(a,b){
 if(!b||a.length!==b.length)return false;
 let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);
 return x===0;
}
async function rate(env,by,max){
 const source=await digest(env,'rate',by);
 const r=await env.DB.prepare(`INSERT INTO client_auth_throttle(source_hash,time_bucket,attempts) VALUES(?,?,1)
 ON CONFLICT(source_hash) DO UPDATE SET attempts=CASE WHEN time_bucket=excluded.time_bucket THEN attempts+1 ELSE 1 END,time_bucket=excluded.time_bucket RETURNING attempts`)
 .bind(source,Math.floor(now()/600)).first();
 if(r.attempts>max)throw new ApiError(429,'LOGIN_RATE_LIMITED');
}
async function insertSession(env,email,hash,token){
 return env.DB.prepare(`INSERT INTO auth_sessions(id,user_id,token_hash,device_label,expires_at,staff_restaurant_id)
 SELECT ?,c.user_id,?,'Dvolada Restaurantes',?,c.restaurant_id ${joined}
 WHERE c.email=? AND c.password_hash=? AND ${allowedMembership}`)
 .bind(crypto.randomUUID(),await digest(env,'session',token),now()+sessionSeconds,email,hash);
}
export async function restaurantEmailAuthenticate(req,env,action){
 if(!restaurantEmailEnabled(req,env))throw new ApiError(404,'NOT_FOUND');
 if(req.headers.get('origin')!==new URL(req.url).origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
 const body=await readJson(req,4096);
 requireKeys(body,action==='login'?['email','password']:['email','code','password']);
 const email=canonicalRestaurantEmail(body.email),password=passwordValue(body.password);
 await rate(env,'ip:'+(req.headers.get('cf-connecting-ip')||'unknown'),20);
 await rate(env,'email:'+email,8);
 const token=randomSecret();
 if(action==='login'){
  const row=await env.DB.prepare(`SELECT c.password_hash ${joined} WHERE c.email=? AND ${allowedMembership}`).bind(email).first();
  const stored=row?.password_hash,m=typeof stored==='string'&&hashFormat.exec(stored);
  const calculated=await passwordHash(env,password,m?m[1]:'A'.repeat(43));
  if(!m||!equal(calculated,stored))throw denied();
  const r=await (await insertSession(env,email,stored,token)).run();
  if(r.meta.changes!==1)throw denied();
 }else if(action==='activate'){
  if(typeof body.code!=='string'||!secretPattern.test(body.code))throw denied();
  const code=await digest(env,'invite',body.code),hash=await passwordHash(env,password);
  const results=await env.DB.batch([
   env.DB.prepare(`UPDATE restaurant_email_credentials SET password_hash=?,invitation_hash=NULL,invitation_expires_at=NULL,updated_at=unixepoch()
    WHERE email=? AND invitation_hash=? AND invitation_expires_at>unixepoch() AND password_hash IS NULL
     AND EXISTS(SELECT 1 ${joined} WHERE c.email=restaurant_email_credentials.email AND ${allowedMembership})`).bind(hash,email,code),
   await insertSession(env,email,hash,token)
  ]);
  if(results[0].meta.changes!==1||results[1].meta.changes!==1)throw denied();
 }else throw new ApiError(404,'NOT_FOUND');
 return changeRestaurantCookie(respond(req,env,200,{ok:true}),token);
}

export async function restaurantEmailIdentity(req,env){
 if(!restaurantEmailEnabled(req,env))throw new ApiError(404,'NOT_FOUND');
 if(req.method!=='GET'&&new URL(req.url).origin!==req.headers.get('origin'))throw new ApiError(403,'ORIGIN_FORBIDDEN');
 const token=readSecretCookie(req,cookie);
 if(!token)throw new ApiError(401,'SESSION_REQUIRED');
 const row=await env.DB.prepare(`SELECT s.id AS session_id,c.user_id,c.restaurant_id,u.display_name ${joined}
  JOIN auth_sessions s ON s.user_id=c.user_id AND s.staff_restaurant_id=c.restaurant_id
  WHERE s.token_hash=? AND s.expires_at>unixepoch() AND s.revoked_at IS NULL AND c.password_hash IS NOT NULL AND ${allowedMembership}`)
  .bind(await digest(env,'session',token)).first();
 if(!row)throw new ApiError(401,'SESSION_INVALID');
 return {sessionId:row.session_id,userId:row.user_id,displayName:row.display_name,role:'customer',
  staffRestaurantId:row.restaurant_id,sessionAudience:'restaurant',privilegedPasskey:false};
}
