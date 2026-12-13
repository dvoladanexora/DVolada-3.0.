import {ApiError,readJson,requireKeys,requireRole,requireText,requireUuid,respond} from './security.js';

const reasons=new Set(['address_not_found','customer_unresponsive','order_problem']);
const activeOrder="id=? AND courier_id=? AND courier_response='accepted' AND status IN ('Aceptado','Preparando','Listo','Recogido','En camino','En ubicación')";

export async function reportCourierIncident(req,env,actor,orderId){
 requireRole(actor,'courier');
 if(req.headers.get('origin')!==new URL(req.url).origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
 const id=requireUuid(orderId), input=await readJson(req,1024);
 requireKeys(input,['reason']);
 if(!reasons.has(input.reason))throw new ApiError(400,'INVALID_INPUT');
 const result=await env.DB.prepare(`INSERT INTO courier_order_incidents(id,order_id,courier_id,reason)
  SELECT ?,id,courier_id,? FROM online_orders WHERE ${activeOrder}
  ON CONFLICT(order_id,courier_id,reason) DO NOTHING RETURNING id`)
  .bind(crypto.randomUUID(),input.reason,id,actor.userId).first();
 if(result)return respond(req,env,201,{received:true});
 const repeat=await env.DB.prepare(`SELECT 1 FROM courier_order_incidents i
  WHERE i.order_id=? AND i.courier_id=? AND i.reason=? AND EXISTS(SELECT 1 FROM online_orders WHERE ${activeOrder})`)
  .bind(id,actor.userId,input.reason,id,actor.userId).first();
 if(!repeat)throw new ApiError(404,'ORDER_NOT_FOUND');
 return respond(req,env,200,{received:true});
}

export async function listCourierIncidents(env,state,q){
 if(state==='review')return [];
 const {results=[]}=await env.DB.prepare(`SELECT i.id,i.reason,i.status,i.opened_at,i.resolved_at,i.resolution,
  o.order_number,r.name AS restaurant_name,u.display_name AS courier_name
  FROM courier_order_incidents i JOIN online_orders o ON o.id=i.order_id
  JOIN restaurants r ON r.id=o.restaurant_id JOIN users u ON u.id=i.courier_id
  WHERE (?='' OR i.status=?) AND (?='' OR instr(lower(o.order_number),lower(?))>0)
  ORDER BY (i.status='resolved'),i.opened_at DESC,i.id LIMIT 50`).bind(state,state,q,q).all();
 return results;
}

export async function resolveCourierIncident(req,env,actor,incidentId){
 requireRole(actor,'platform_admin');
 const id=requireUuid(incidentId),body=await readJson(req,4096);
 requireKeys(body,['resolution']);
 const resolution=requireText(body.resolution,8,800,'resolution');
 const [result]=await env.DB.batch([
  env.DB.prepare(`UPDATE courier_order_incidents SET status='resolved',resolution=?,resolved_at=unixepoch(),resolved_by=?
   WHERE id=? AND status='open'`).bind(resolution,actor.userId,id),
  env.DB.prepare(`INSERT INTO control_audit(actor_id,subject,action,detail)
   SELECT ?,?,'courier_incident_resolved','{}' WHERE changes()=1`).bind(actor.userId,id)
 ]);
 if(result.meta.changes!==1)throw new ApiError(409,'ADMIN_CLAIM_CHANGED');
 return {resolved:true};
}
