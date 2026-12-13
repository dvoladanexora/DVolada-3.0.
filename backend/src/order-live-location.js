import {ApiError,readJson,requireKeys,requireRole,requireUuid} from './security.js';

const ttl=90, minimumSeconds=10, maximumSampleAge=30, futureSkew=5;
export const orderTrackingEnabled=env=>env.DVOLADA_ORDER_TRACKING==='true';
const active=`o.delivery_method='delivery' AND o.status IN ('En camino','En ubicación')
 AND o.courier_response='accepted'`;
const rider=`JOIN courier_profiles c ON c.user_id=o.courier_id
 JOIN users u ON u.id=o.courier_id AND u.account_role='courier' AND u.status='active' AND u.admin_locked=0`;
const writable=`SELECT o.id,o.courier_id FROM online_orders o ${rider}
 WHERE o.id=? AND o.courier_id=? AND c.active=1 AND ${active}`;
const timestamp=()=>Math.floor(Date.now()/1000);
const disabled=()=>new ApiError(404,'NOT_FOUND');
function demandEnabled(env){if(!orderTrackingEnabled(env))throw disabled();}
function coordinate(v,min,max){
 if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw new ApiError(400,'INVALID_LOCATION');
 return v;
}
function allowedTime(t){
 const now=timestamp();
 return Number.isSafeInteger(t)&&t>=now-maximumSampleAge&&t<=now+futureSkew;
}
const data=({latitude,longitude,accuracy,updated_at})=>latitude===null?null:{latitude,longitude,accuracy,updatedAt:updated_at};

function cleanupStatement(env){
 return env.DB.prepare(`DELETE FROM order_live_locations WHERE order_id IN
 (SELECT order_id FROM order_live_locations WHERE updated_at<=unixepoch()-? ORDER BY updated_at LIMIT 200)`).bind(ttl);
}
export async function purgeExpiredOrderLocations(env){
 if(orderTrackingEnabled(env))await cleanupStatement(env).run();
}
export async function customerOrderLocation(env,actor,orderId){
 demandEnabled(env);requireRole(actor,'customer');
 if(actor.staffRestaurantId)throw new ApiError(403,'ROLE_FORBIDDEN');
 const id=requireUuid(orderId);
 const row=await env.DB.prepare(`SELECT l.latitude,l.longitude,l.accuracy,min(l.captured_at,l.updated_at) AS updated_at FROM online_orders o
 LEFT JOIN order_live_locations l ON l.order_id=o.id AND l.courier_id=o.courier_id AND min(l.captured_at,l.updated_at)>unixepoch()-?
  AND ${active} AND EXISTS(SELECT 1 FROM courier_profiles c JOIN users u ON u.id=c.user_id
    WHERE c.user_id=o.courier_id AND c.active=1 AND u.status='active' AND u.admin_locked=0 AND u.account_role='courier')
 WHERE o.id=? AND o.customer_id=?`).bind(ttl,id,actor.userId).first();
 if(!row)throw new ApiError(404,'ORDER_NOT_FOUND');
 return {location:data(row)};
}
export async function courierOrderLocation(req,env,actor,orderId){
 demandEnabled(env);requireRole(actor,'courier');
 if(req.headers.get('origin')!==new URL(req.url).origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
 const id=requireUuid(orderId);
 if(req.method==='DELETE'){
  const stop=env.DB.prepare(`INSERT INTO order_live_locations(order_id,courier_id,captured_at,updated_at)
   SELECT x.id,x.courier_id,unixepoch()+?,unixepoch() FROM (${writable}) x WHERE 1
   ON CONFLICT(order_id) DO UPDATE SET courier_id=excluded.courier_id,latitude=NULL,longitude=NULL,
     accuracy=NULL,captured_at=excluded.captured_at,updated_at=excluded.updated_at`).bind(futureSkew,id,actor.userId);
  // Keep the stop marker for at most the same short validity window as a sample.
  await stop.run();
  return {location:null};
 }
 const params=await readJson(req,1024);
 requireKeys(params,['latitude','longitude','accuracy','capturedAt']);
 const lat=coordinate(params.latitude,-90,90),lng=coordinate(params.longitude,-180,180);
 const acc=coordinate(params.accuracy,0,5000);
 const captured=params.capturedAt;
 if(!allowedTime(captured))throw new ApiError(400,'STALE_LOCATION');
 const upsert=env.DB.prepare(`INSERT INTO order_live_locations(order_id,courier_id,latitude,longitude,accuracy,captured_at,updated_at)
  SELECT x.id,x.courier_id,?,?,?,?,unixepoch() FROM (${writable}) x
  WHERE ? BETWEEN unixepoch()-? AND unixepoch()+?
  ON CONFLICT(order_id) DO UPDATE SET courier_id=excluded.courier_id,latitude=excluded.latitude,
   longitude=excluded.longitude,accuracy=excluded.accuracy,captured_at=excluded.captured_at,updated_at=excluded.updated_at
  WHERE excluded.captured_at>order_live_locations.captured_at AND
   (order_live_locations.latitude IS NULL OR order_live_locations.updated_at<=unixepoch()-?)
  RETURNING latitude,longitude,accuracy,min(captured_at,updated_at) AS updated_at`).bind(
   Number(lat.toFixed(5)),Number(lng.toFixed(5)),Math.round(acc),captured,id,actor.userId,captured,maximumSampleAge,futureSkew,minimumSeconds);
 const result=await upsert.all();
 const row=result.results?.[0];
 if(!row){
  if(!await env.DB.prepare(writable).bind(id,actor.userId).first())throw new ApiError(404,'ORDER_NOT_FOUND');
  throw new ApiError(429,'LOCATION_NOT_UPDATED');
 }
 return {location:data(row)};
}
