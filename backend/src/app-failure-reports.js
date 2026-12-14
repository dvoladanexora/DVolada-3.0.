import {ApiError,idempotencyKey,readJson,requireKeys,requireRole,requireText,requireUuid,respond,restaurantAccess} from './security.js';
import {appReportCategories} from '../../src/app-report-categories.js';

export async function submitAppFailure(req,env,actor,role){
 if(req.method!=='POST')throw new ApiError(405,'METHOD_NOT_ALLOWED');
 if(req.headers.get('origin')!==new URL(req.url).origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
 let restaurantId=null;
 if(role==='restaurant')restaurantId=(await restaurantAccess(req,env,actor)).restaurantId;
 else requireRole(actor,role);
 const body=await readJson(req,6000);requireKeys(body,['category','detail','appVersion']);
 if(!Object.hasOwn(appReportCategories,body.category))throw new ApiError(400,'INVALID_INPUT');
 const detail=typeof body.detail==='string'?body.detail.trim():null;
 if(detail===null||detail.length>1600||(body.category==='other'&&detail.length<8))throw new ApiError(400,'REPORT_DETAIL_REQUIRED');
 const appVersion=typeof body.appVersion==='string'?body.appVersion.trim():null;
 if(appVersion===null||appVersion.length>80||!/^[\w .+\-]*$/.test(appVersion))throw new ApiError(400,'INVALID_INPUT');
 const key=idempotencyKey(req);
 const saved=await env.DB.prepare(`INSERT INTO app_failure_reports(id,reporter_id,app_role,restaurant_id,category,detail,app_version,request_key)
  SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM app_failure_reports WHERE reporter_id=? AND opened_at>unixepoch()-3600)<5
  ON CONFLICT(reporter_id,request_key) DO NOTHING RETURNING id,status`)
  .bind(crypto.randomUUID(),actor.userId,role,restaurantId,body.category,detail,appVersion,key,actor.userId).first();
 if(saved)return respond(req,env,201,{report:saved});
 const prior=await env.DB.prepare(`SELECT id,status,app_role,restaurant_id,category,detail,app_version FROM app_failure_reports
  WHERE reporter_id=? AND request_key=?`).bind(actor.userId,key).first();
 if(prior){
  if(prior.app_role!==role||prior.restaurant_id!==restaurantId||prior.category!==body.category||prior.detail!==detail||prior.app_version!==appVersion)
   throw new ApiError(409,'IDEMPOTENCY_KEY_REUSED');
  return respond(req,env,200,{report:{id:prior.id,status:prior.status},replayed:true});
 }
 throw new ApiError(429,'APP_REPORT_LIMIT');
}

export async function controlAppFailures(req,env,actor,id){
 requireRole(actor,'platform_admin');
 if(req.method==='GET'&&id){
  requireUuid(id);
  const report=await env.DB.prepare(`SELECT f.id,f.app_role,f.category,f.detail,f.app_version,f.status,f.version,f.opened_at,f.updated_at,f.resolution,
   u.display_name AS reporter_name,r.name AS restaurant_name FROM app_failure_reports f JOIN users u ON u.id=f.reporter_id
   LEFT JOIN restaurants r ON r.id=f.restaurant_id WHERE f.id=?`).bind(id).first();
  if(!report)throw new ApiError(404,'APP_REPORT_NOT_FOUND');
  return respond(req,env,200,{report});
 }
 if(req.method==='GET'&&!id){
  const url=new URL(req.url),state=url.searchParams.get('status')||'open',role=url.searchParams.get('app')||'',before=url.searchParams.get('before');
  if(!['open','review','resolved'].includes(state)||role&&!['customer','restaurant','courier'].includes(role))throw new ApiError(400,'INVALID_INPUT');
  if(url.searchParams.get('summary')==='1'){
   const {results=[]}=await env.DB.prepare(`SELECT id,app_role,category FROM app_failure_reports
    WHERE status='open' ORDER BY opened_at DESC,id DESC LIMIT 8`).all();
   return respond(req,env,200,{reports:results});
  }
  let cursor=[];
  if(before){const [time,key,...rest]=before.split(':');if(rest.length||!/^\d{1,12}$/.test(time))throw new ApiError(400,'INVALID_CURSOR');requireUuid(key);cursor=[Number(time),key];}
  const {results=[]}=await env.DB.prepare(`SELECT f.id,f.app_role,f.category,f.detail,f.app_version,f.status,f.version,f.opened_at,f.updated_at,f.resolution,
   u.display_name AS reporter_name,r.name AS restaurant_name FROM app_failure_reports f JOIN users u ON u.id=f.reporter_id
   LEFT JOIN restaurants r ON r.id=f.restaurant_id WHERE f.status=?${role?' AND f.app_role=?':''}${cursor.length?' AND (f.opened_at,f.id)<(?,?)':''}
   ORDER BY f.opened_at DESC,f.id DESC LIMIT 31`).bind(state,...role?[role]:[],...cursor).all();
  const reports=results.slice(0,30),last=reports.at(-1);
  return respond(req,env,200,{reports,next:results.length>30?last.opened_at+':'+last.id:null});
 }
 if(req.method==='PATCH'&&id){
  requireUuid(id);const body=await readJson(req,6000);requireKeys(body,['status','resolution','version']);
  if(!['review','resolved'].includes(body.status)||!Number.isSafeInteger(body.version)||body.version<1)throw new ApiError(400,'INVALID_INPUT');
  const resolution=body.status==='resolved'?requireText(body.resolution,8,1600,'resolution'):'';
  const [result]=await env.DB.batch([
   env.DB.prepare(`UPDATE app_failure_reports SET status=?,resolution=?,version=version+1,updated_at=unixepoch(),resolved_by=?
    WHERE id=? AND version=? AND status IN ('open','review')`).bind(body.status,resolution,actor.userId,id,body.version),
   env.DB.prepare(`INSERT INTO control_audit(actor_id,subject,action,detail)
    SELECT ?,?,'app_failure_updated',? WHERE changes()=1`).bind(actor.userId,id,JSON.stringify({status:body.status}))
  ]);
  if(result.meta.changes!==1)throw new ApiError(409,'APP_REPORT_CHANGED');
  return respond(req,env,200,{updated:true});
 }
 throw new ApiError(405,'METHOD_NOT_ALLOWED');
}
