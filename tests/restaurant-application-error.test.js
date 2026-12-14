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
