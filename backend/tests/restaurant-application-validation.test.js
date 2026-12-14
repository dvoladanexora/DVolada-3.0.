import test from 'node:test';
import assert from 'node:assert/strict';
import {submitRestaurantApplication} from '../src/restaurant-applications.js';
const origin='https://example.test';
const valid={business:'Negocio de prueba',owner:'Persona ficticia',phone:'+50420000001',email:'qa@example.test',location:'Pruebas',type:'Restaurante',plan:'ONLINE',notes:''};
const send=(changes)=>submitRestaurantApplication(new Request(origin+'/api/v1/restaurant-applications',{
 method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({...valid,...changes})
}),{DB:{prepare(){assert.fail('invalid data should not reach D1');}}});
test('calls out invalid phone, plan, and email before database use',async()=>{
 await assert.rejects(send({phone:'+504123'}),{status:400,code:'INVALID_APPLICATION_PHONE'});
 await assert.rejects(send({phone:50420000001}),{status:400,code:'INVALID_APPLICATION_PHONE'});
 await assert.rejects(send({plan:'OTHER'}),{status:400,code:'INVALID_APPLICATION_PLAN'});
 await assert.rejects(send({email:'invalid'}),{status:400,code:'INVALID_EMAIL'});
});
