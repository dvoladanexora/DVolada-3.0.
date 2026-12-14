import {ApiError,readJson,requireKeys,requireRole,respond} from './security.js';
const options=Object.freeze({order_preparing:'preparing',order_ready:'ready',order_on_the_way:'on_the_way'});
export const defaultOrderPushPreferences=Object.freeze({preparing:false,ready:true,onTheWay:false});
const qaHost='dvolada-qa.dvoladanexora.workers.dev';
export async function clientOrderPushPreferences(req,env,actor){
 if(env.BETA_DB||env.DVOLADA_BETA_HOST||env.DVOLADA_QA_HOST!==qaHost||new URL(req.url).origin!=='https://'+qaHost)throw new ApiError(404,'NOT_FOUND');
 requireRole(actor,'customer');
 if(actor.staffRestaurantId||actor.sessionAudience==='restaurant')throw new ApiError(403,'ROLE_FORBIDDEN');
 if(req.method==='PATCH'){
  const p=await readJson(req);
  requireKeys(p,['preparing','ready','onTheWay']);
  const columns={preparing:'preparing',ready:'ready',onTheWay:'on_the_way'};
  const keys=Object.keys(p);
  if(keys.length!==1||!Object.hasOwn(columns,keys[0])||typeof p[keys[0]]!=='boolean')throw new ApiError(400,'INVALID_INPUT');
  const col=columns[keys[0]], value=Number(p[keys[0]]);
  await env.DB.prepare(`INSERT INTO customer_order_push_preferences(user_id,${col}) VALUES(?,?)
   ON CONFLICT(user_id) DO UPDATE SET ${col}=excluded.${col}`).bind(actor.userId,value).run();
 }
 const row=await env.DB.prepare('SELECT preparing,ready,on_the_way FROM customer_order_push_preferences WHERE user_id=?').bind(actor.userId).first();
 return respond(req,env,200,row?{preparing:!!row.preparing,ready:!!row.ready,onTheWay:!!row.on_the_way}:defaultOrderPushPreferences);
}
export function permittedCustomerAudience(db,userId,kind){
 const col=Object.hasOwn(options,kind)?options[kind]:null;
 if(!col)return db.prepare("SELECT id FROM users WHERE id=? AND status='active'").bind(userId).all();
 return db.prepare(`SELECT id FROM users WHERE id=? AND status='active'
 AND COALESCE((SELECT ${col} FROM customer_order_push_preferences WHERE user_id=users.id),?)=1`)
 .bind(userId,kind==='order_ready'?1:0).all();
}
