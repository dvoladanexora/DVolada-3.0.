/* Intended to be inlined into QA Worker only. Never ship migrations without validating deployed DB. */
export function makeBuyerLiveBackend({ now=()=>Math.floor(Date.now()/1000), readJson, ApiError, requireRole }) {
 const origin='https://dvolada-qa.dvoladanexora.workers.dev';
 const host=new URL(origin).host, pattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const lease=90, minWriteGap=20;
 const routeRE=/^\/api\/v1\/(customer|restaurant|courier)\/orders\/([0-9a-f-]+)\/buyer-location$/i;
 const active=`o.delivery_method='delivery' AND o.courier_response='accepted'
   AND o.status IN ('Aceptado','Preparando','Listo','Recogido','En camino','En ubicación')
   AND c.active=1 AND u.status='active' AND u.admin_locked=0 AND u.account_role='courier'`;
 const joinedOrders=`online_orders o JOIN courier_profiles c ON c.user_id=o.courier_id JOIN users u ON u.id=o.courier_id`;
 const payload=(status,body)=>new Response(body===undefined?null:JSON.stringify(body),{status,headers:{
  'Content-Type':'application/json; charset=utf-8','Cache-Control':'private,no-store','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
 }});
 const bound=(req,env)=>env.DVOLADA_QA_HOST===host&&new URL(req.url).origin===origin&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST;
 const denied=()=>new ApiError(404,'ORDER_NOT_FOUND');
 const targeted=(path,role)=>{const p=routeRE.exec(path);return p?.[1]===role?p[2]:null;};
 async function body(req,expected){
  if(req.headers.get('origin')!==origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
  if(!req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase().endsWith('/json'))throw new ApiError(415,'JSON_REQUIRED');
  const b=await readJson(req,1024);
  if(!b||Array.isArray(b)||Object.keys(b).length!==expected.length||!expected.every(k=>Object.hasOwn(b,k))||!pattern.test(b.consentId||''))throw new ApiError(400,'INVALID_LOCATION_CONSENT');
  return b;
 }
 async function owner(req,env,a,orderId){
  requireRole(a,'customer');if(a.staffRestaurantId)throw new ApiError(403,'ROLE_FORBIDDEN');
  if(!pattern.test(orderId)||!a.sessionId)throw denied();
  const tm=now();
  if(req.method==='POST'){
   const {consentId}=await body(req,['consentId']);
   const result=await env.DB.prepare(`INSERT INTO order_buyer_live(order_id,customer_id,restaurant_id,courier_id,owner_session_id,consent_id,expires_at)
      SELECT o.id,o.customer_id,o.restaurant_id,o.courier_id,?,?,?
      FROM ${joinedOrders} WHERE o.id=? AND o.customer_id=? AND ${active}
      ON CONFLICT(order_id) DO UPDATE SET customer_id=excluded.customer_id,restaurant_id=excluded.restaurant_id,
       courier_id=excluded.courier_id,owner_session_id=excluded.owner_session_id,consent_id=excluded.consent_id,
       expires_at=excluded.expires_at,latitude=NULL,longitude=NULL,accuracy=NULL,captured_at=NULL,updated_at=NULL
      WHERE order_buyer_live.expires_at<=?
      RETURNING expires_at`).bind(a.sessionId,consentId,tm+lease,orderId,a.userId,tm).first();
   if(!result){
    const existing=await env.DB.prepare(`SELECT 1 FROM ${joinedOrders} WHERE o.id=? AND o.customer_id=? AND ${active}`).bind(orderId,a.userId).first();
    if(!existing)throw denied();
    throw new ApiError(409,'BUYER_LOCATION_ALREADY_SHARED');
   }
   return payload(201,{expiresAt:result.expires_at});
  }
  if(req.method==='DELETE'){
   const {consentId}=await body(req,['consentId']);
   await env.DB.prepare('DELETE FROM order_buyer_live WHERE order_id=? AND customer_id=? AND owner_session_id=? AND consent_id=?').bind(orderId,a.userId,a.sessionId,consentId).run();
   return payload(204);
  }
  if(req.method==='PATCH'){
   const b=await body(req,['consentId','latitude','longitude','accuracy','capturedAt']);
   const valid=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
   if(!valid(b.latitude,-90,90)||!valid(b.longitude,-180,180)||!valid(b.accuracy,0,5000)||
      !Number.isSafeInteger(b.capturedAt)||b.capturedAt<tm-30||b.capturedAt>tm+5)
    throw new ApiError(400,'INVALID_LOCATION');
   const row=await env.DB.prepare(`UPDATE order_buyer_live
     SET latitude=?,longitude=?,accuracy=?,captured_at=?,updated_at=?,expires_at=?
     WHERE order_id=? AND customer_id=? AND owner_session_id=? AND consent_id=? AND expires_at>?
      AND (captured_at IS NULL OR captured_at<?) AND (updated_at IS NULL OR updated_at<=?)
      AND EXISTS(SELECT 1 FROM ${joinedOrders}
       WHERE o.id=order_buyer_live.order_id AND o.customer_id=order_buyer_live.customer_id AND o.restaurant_id=order_buyer_live.restaurant_id
        AND o.courier_id=order_buyer_live.courier_id AND ${active})
     RETURNING expires_at`)
    .bind(+b.latitude.toFixed(5),+b.longitude.toFixed(5),Math.round(b.accuracy),b.capturedAt,tm,tm+lease,orderId,a.userId,a.sessionId,b.consentId,tm,b.capturedAt,tm-minWriteGap).first();
   if(!row){
    const viable=await env.DB.prepare(`SELECT 1 FROM ${joinedOrders} JOIN order_buyer_live l ON o.id=l.order_id AND o.customer_id=l.customer_id
     AND o.restaurant_id=l.restaurant_id AND o.courier_id=l.courier_id
     WHERE l.order_id=? AND l.customer_id=? AND l.owner_session_id=? AND l.consent_id=? AND l.expires_at>? AND ${active}`)
     .bind(orderId,a.userId,a.sessionId,b.consentId,tm).first();
    if(!viable)throw new ApiError(410,'BUYER_LOCATION_STOPPED');
    throw new ApiError(429,'LOCATION_NOT_UPDATED');
   }
   return payload(200,{expiresAt:row.expires_at});
  }
  throw new ApiError(405,'METHOD_NOT_ALLOWED');
 }
 async function view(req,env,a,orderId,scope,access){
  if(req.method!=='GET')throw new ApiError(405,'METHOD_NOT_ALLOWED');
  if(!pattern.test(orderId)||!a.sessionId)throw denied();
  if(scope==='courier'){requireRole(a,'courier');if(a.staffRestaurantId)throw new ApiError(403,'ROLE_FORBIDDEN')}
  // Access comes only from the existing authenticated restaurant guard, not from request identifiers.
  if(scope==='restaurant'&&(!access||!['owner','manager'].includes(access.staff_role)||!pattern.test(access.restaurantId||'')))throw new ApiError(403,'ROLE_FORBIDDEN');
  const actorColumn=scope==='courier'?'o.courier_id':'o.restaurant_id';
  const actorValue=scope==='courier'?a.userId:access.restaurantId;
  const tm=now();
  const row=await env.DB.prepare(`SELECT l.latitude,l.longitude,l.accuracy,MIN(l.updated_at,l.captured_at) AS updated_at
    FROM ${joinedOrders}
    LEFT JOIN order_buyer_live l ON l.order_id=o.id AND l.customer_id=o.customer_id AND l.restaurant_id=o.restaurant_id
     AND l.courier_id=o.courier_id AND l.expires_at>? AND MIN(l.updated_at,l.captured_at)>?
     AND EXISTS(SELECT 1 FROM auth_sessions s JOIN users bu ON bu.id=s.user_id
      WHERE s.id=l.owner_session_id AND s.user_id=o.customer_id AND s.revoked_at IS NULL AND s.expires_at>? AND bu.status='active' AND bu.admin_locked=0)
    WHERE o.id=? AND ${actorColumn}=? AND ${active}`).bind(tm,tm-lease,tm,orderId,actorValue).first();
  if(!row)throw denied();
  return payload(200,{location:row.latitude==null?null:{latitude:row.latitude,longitude:row.longitude,accuracy:row.accuracy,updatedAt:row.updated_at,expiresInSeconds:Math.max(0,row.updated_at+lease-tm)}});
 }
 async function route(req,env,a,path,scope,access){
  const key=targeted(path,scope);
  if(!key||!bound(req,env))return null;
  return scope==='customer'?owner(req,env,a,key):view(req,env,a,key,scope,access);
 }
 async function cleanup(env){await env.DB.prepare('DELETE FROM order_buyer_live WHERE order_id IN (SELECT order_id FROM order_buyer_live WHERE expires_at<=unixepoch() ORDER BY expires_at LIMIT 200)').run();}
 return {route,bound,cleanup};
}
