import test from 'node:test';
import assert from 'node:assert/strict';
import {restaurantApplicationError} from '../src/live/restaurant-application-error.js';
test('explains phone, plan, email, field, or service fault without ambiguity',()=>{
 for(const [error,match] of [
  [{code:'INVALID_APPLICATION_PHONE',status:400},/8 dígitos/],
  [{code:'INVALID_APPLICATION_PLAN',status:400},/plan de la lista/],
  [{code:'INVALID_EMAIL',status:400},/formato de tu correo/],
  [{code:'INVALID_INPUT',status:400,details:{message:'Invalid owner'}},/nombre del propietario/],
  [{code:'SIN_CONEXION',status:0},/conexión se interrumpió/],
  [{code:'ORIGIN_FORBIDDEN',status:403},/autorizar/],
  [{code:'RATE_LIMITED',status:429},/límite/],
  [{code:'SERVICE_UNAVAILABLE',status:503},/no está disponible/],
  [{code:'RESPUESTA_INVALIDA',status:404},/navegador/]
 ])assert.match(restaurantApplicationError(error),match);
});
test('never renders untrusted error detail or claims a duplicate phone',()=>{
 for (const error of [undefined,{code:'INVALID_INPUT',status:400,details:{message:'secret details'}},{code:'SERVICE_UNAVAILABLE',status:503,details:{message:'secret details'}}]){
  assert.doesNotMatch(restaurantApplicationError(error),/secret details|ya está registrado/);
 }
});

test('restaurant app sends affiliation publicly without dropping its private role elsewhere',async()=>{
 const {createLiveApi}=await import('../src/live/live-api.js');
 const calls=[];
 const api=createLiveApi({baseUrl:'https://example.test',getSessionToken:()=>'synthetic-auth-token',
  restaurantAccess:true,fetchImpl:async(url,init)=>{calls.push({url,init});return Response.json({received:true})}});
 await api.submitRestaurantApplication({phone:'+50420000001'},'retry-1');
 await api.submitAppReport('restaurant',{summary:'Ejemplo'},'retry-2');
 assert.equal(calls[0].init.headers['X-Dvolada-Restaurant'],undefined);
 assert.equal(calls[0].init.headers['Idempotency-Key'],'retry-1');
 assert.equal(calls[1].init.headers['X-Dvolada-Restaurant'],'1');
});
