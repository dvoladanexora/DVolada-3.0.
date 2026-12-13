import {ApiError,readJson,requireKeys,requireRole,requireText,requireUuid,respond} from './security.js';
export function deliveryPinPoint(value) {
 if(value==null)return undefined;
 requireKeys(value,['latitude','longitude']);
 const {latitude,longitude}=value;
 if(typeof latitude!=='number'||typeof longitude!=='number'||!Number.isFinite(latitude)||!Number.isFinite(longitude)
   ||Math.abs(latitude)>90||Math.abs(longitude)>180)throw new ApiError(400,'INVALID_DESTINATION_PIN');
 return {latitude:Math.round(latitude*1e6)/1e6||0,longitude:Math.round(longitude*1e6)/1e6||0};
}
export async function customerDestinations(req,env,actor,id){
 requireRole(actor,'customer');
 if(actor.staffRestaurantId||actor.sessionAudience==='restaurant')throw new ApiError(403,'ROLE_FORBIDDEN');
 if(req.method==='DELETE'){
  await env.DB.prepare('DELETE FROM customer_destinations WHERE customer_id=? AND id=?').bind(actor.userId,requireUuid(id)).run();
  return respond(req,env,200,{removed:true});
 }
 if(req.method==='POST'){
  const body=await readJson(req,4096);
  requireKeys(body,['label','reference','pin']);
  const label=requireText(body.label,1,40,'label');
  const reference=requireText(body.reference??'',0,300,'reference');
  const pin=deliveryPinPoint(body.pin);
  if(!pin)throw new ApiError(400,'INVALID_DESTINATION_PIN');
  const row=await env.DB.prepare(`INSERT INTO customer_destinations (id,customer_id,label,reference,latitude,longitude)
   SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM customer_destinations WHERE customer_id=? AND label=? COLLATE NOCASE)
   OR (SELECT count(*) FROM customer_destinations WHERE customer_id=?)<12
   ON CONFLICT(customer_id,label) DO UPDATE SET reference=excluded.reference,latitude=excluded.latitude,longitude=excluded.longitude
   RETURNING id,label,reference,latitude,longitude`).bind(crypto.randomUUID(),actor.userId,label,reference,pin.latitude,pin.longitude,actor.userId,label,actor.userId).first();
  if(!row)throw new ApiError(409,'DESTINATIONS_LIMIT');
  return respond(req,env,200,{destination:row});
 }
 const {results=[]}=await env.DB.prepare('SELECT id,label,reference,latitude,longitude FROM customer_destinations WHERE customer_id=? ORDER BY label COLLATE NOCASE LIMIT 12').bind(actor.userId).all();
 return respond(req,env,200,{destinations:results});
}
