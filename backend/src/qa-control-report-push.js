import { ApiError, requireUuid, respond } from './security.js';
import { googleAdminConfiguration } from './google-admin-identity.js';
import { googleControlActor } from './google-admin-session.js';
import { qaPushAppId } from './qa-push-identity.js';

const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const host=new URL(origin).hostname;
export const controlPushIdentityPath='/api/v1/admin/control/report-push/identity';
export const newReportRequest=/^\/api\/v1\/(customer|restaurant|courier)\/app-reports$/;
const alias=id=>'dvolada-qa:control-session:'+requireUuid(id);
const encoder=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const encode=data=>b64(encoder.encode(JSON.stringify(data)));
const signedApp=env=>qaPushAppId(new Request(origin),env);

export function controlReportPushConfigured(env){
 return env.DVOLADA_QA_HOST===host&&!env.DVOLADA_BETA_HOST&&!env.BETA_DB&&
  env.GOOGLE_ADMIN_ONLY==='true'&&env.QA_CONTROL_REPORT_PUSH_ENABLED==='true'&&
  Boolean(env.QA_ONESIGNAL_REST_API_KEY&&signedApp(env));
}

export async function controlReportPushIdentity(req,env){
 try {
  if(new URL(req.url).origin!==origin)throw new ApiError(404,'NOT_FOUND');
  if(req.method!=='POST')throw new ApiError(405,'METHOD_NOT_ALLOWED');
  if(req.headers.get('Origin')!==origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
  if(req.headers.get('X-Dvolada-Admin')!=='1')throw new ApiError(401,'SESSION_REQUIRED');
  const actor=await googleControlActor(req,env);
  if(!controlReportPushConfigured(env))throw new ApiError(503,'PUSH_SETUP_PENDING');
  const row=await env.DB.prepare("SELECT id FROM auth_sessions WHERE id=? AND user_id=? AND device_label='Dvolada Control Android' AND revoked_at IS NULL AND expires_at>unixepoch()")
   .bind(actor.sessionId,actor.userId).first();
  if(!row)throw new ApiError(403,'ROLE_FORBIDDEN');
  const externalId=alias(row.id),appId=signedApp(env);
  const pem=env.QA_ONESIGNAL_SIGNING_KEY.replace('-----BEGIN PRIVATE KEY-----','')
   .replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),
   {name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const expiresAt=Math.floor(Date.now()/1000)+300;
  const message=encode({alg:'ES256',typ:'JWT'})+'.'+encode({iss:appId,exp:expiresAt,identity:{external_id:externalId}});
  const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(message));
  await env.DB.prepare('INSERT OR IGNORE INTO control_report_push_enrollments(session_id) VALUES(?)').bind(row.id).run();
  return respond(req,env,200,{appId,externalId,jwt:message+'.'+b64(new Uint8Array(sig)),expiresAt});
 } catch(error) {
  return respond(req,env,error instanceof ApiError?error.status:503,{error:error instanceof ApiError?error.code:'PUSH_SETUP_PENDING'});
 }
}

export async function drainQaControlReportPush(env,fetcher=fetch){
 if(!controlReportPushConfigured(env))return;
 const allowed=[...googleAdminConfiguration(env).emails];
 if(!allowed.length)return;
 for(let index=0;index<6;index++){
  const job=await env.DB.prepare(`UPDATE control_report_push_outbox
   SET available_at=unixepoch()+120,attempts=attempts+1
   WHERE report_id=(SELECT report_id FROM control_report_push_outbox WHERE finished_at IS NULL
    AND available_at<=unixepoch() ORDER BY available_at,report_id LIMIT 1)
   RETURNING report_id,attempts`).first();
  if(!job)return;
  const current=await env.DB.prepare("SELECT id FROM app_failure_reports WHERE id=? AND status='open' AND opened_at>unixepoch()-3600")
   .bind(job.report_id).first();
  const rows=current?await env.DB.prepare(`SELECT s.id FROM control_report_push_enrollments p
   JOIN auth_sessions s ON s.id=p.session_id JOIN users u ON s.user_id=u.id
   WHERE s.device_label='Dvolada Control Android' AND s.revoked_at IS NULL AND s.expires_at>unixepoch()
   AND u.account_role='platform_admin' AND u.status='active' AND u.admin_locked=0
   AND u.firebase_uid LIKE 'google-admin:%' AND u.verified_email IN (${allowed.map(()=>'?').join(',')})
   ORDER BY s.created_at DESC,s.id LIMIT 25`).bind(...allowed).all():null;
  const targets=(rows?.results??[]).map(row=>alias(row.id));
  let outcome=targets.length?'failed':'skipped';
  if(targets.length){
   try{
    const response=await fetcher('https://api.onesignal.com/notifications',{
     method:'POST',signal:AbortSignal.timeout(8000),
     headers:{Authorization:'Key '+env.QA_ONESIGNAL_REST_API_KEY,'Content-Type':'application/json'},
     body:JSON.stringify({app_id:signedApp(env),target_channel:'push',
      isAndroid:true,existing_android_channel_id:'dvolada-control-app-reports-v1',android_visibility:0,priority:10,
      include_aliases:{external_id:targets},idempotency_key:job.report_id,
      headings:{en:'New app report',es:'Nuevo reporte de fallo'},
      contents:{en:'Open Dvolada Control to review it.',es:'Abrí Dvolada Control para revisarlo.'},
      data:{type:'control-app-report',report:job.report_id},ttl:900})
    });
    if(response.ok)outcome=(await response.json()).id?'sent':'skipped';
   }catch{/* Retry the same provider idempotency key when the lease expires. */}
  }
  if(outcome!=='failed'||job.attempts>=3)
   await env.DB.prepare('UPDATE control_report_push_outbox SET finished_at=unixepoch(),outcome=? WHERE report_id=? AND attempts=?')
    .bind(outcome,job.report_id,job.attempts).run();
 }
}
