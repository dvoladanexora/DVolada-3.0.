import {issueQaPushIdentity,qaPushAppId} from './qa-push-identity.js';
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const json=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});

// The deployed QA worker remains the authority for authentication. Its /me
// response contains only server-derived identity, audience and memberships.
// This adapter allows subscription pilots while order delivery remains disabled.
export async function nativePushIdentity(request,env,base,ctx){
 if(new URL(request.url).origin!==origin||env.QA_NATIVE_PUSH_IDENTITY_ENABLED!=='true'||!qaPushAppId(request,env))return json(503,{error:'PUSH_SETUP_PENDING'});
 if(request.method!=='POST'||request.headers.get('Origin')!==origin)return json(403,{error:'ORIGIN_FORBIDDEN'});
 let input;
 try{const body=await request.text();if(body.length>1024)return json(400,{error:'INVALID_REQUEST'});input=JSON.parse(body)}catch{return json(400,{error:'INVALID_REQUEST'})}
 const role=input.nativeRole;
 if(!['customer','restaurant','courier'].includes(role))return json(400,{error:'ROLE_REQUIRED'});
 const headers=new Headers(request.headers);headers.delete('Content-Type');headers.delete('Content-Length');
 const response=await base.fetch(new Request(origin+'/api/v1/auth/me',{method:'GET',headers}),env,ctx);
 if(!response.ok)return json(response.status,{error:response.status===401?'SESSION_REQUIRED':'ROLE_FORBIDDEN'});
 const me=await response.json().catch(()=>null),user=me?.user;
 if(!user?.id||user.googleAdmin||user.role==='platform_admin')return json(403,{error:'ROLE_FORBIDDEN'});
 if(user.sessionAudience&&user.sessionAudience!==role)return json(403,{error:'ROLE_FORBIDDEN'});
 const allowed=user.role===role||(role==='restaurant'&&me.restaurants?.some(m=>['owner','manager','kitchen'].includes(m.staff_role)));
 if(!allowed)return json(403,{error:'ROLE_FORBIDDEN'});
 try{return json(200,await issueQaPushIdentity(request,env,{userId:user.id,role}))}
 catch{return json(503,{error:'PUSH_SETUP_PENDING'})}
}
