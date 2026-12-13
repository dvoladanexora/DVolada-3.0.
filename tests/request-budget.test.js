import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchable,locationWorthSending,orderPollDelay,visiblePoll} from '../src/live/request-budget.js';

test('las pantallas operativas no pierden frecuencia; se desacelera solo el reposo',()=>{
 assert.equal(orderPollDelay({role:'courier',profile:{available:true}}),15000);
 assert.equal(orderPollDelay({role:'courier',profile:{available:false},orders:[{status:'Listo'}]}),15000);
 assert.equal(orderPollDelay({role:'courier',profile:{available:false}}),60000);
 assert.equal(orderPollDelay({role:'customer',orders:[{status:'Entregado'}]}),60000);
 assert.equal(orderPollDelay({role:'customer',orders:[{status:'En camino'}]}),15000);
 assert.equal(orderPollDelay({role:'restaurant',tab:'active'}),15000);
 assert.equal(orderPollDelay({role:'restaurant',tab:'menu'}),0);
 assert.equal(orderPollDelay({role:'restaurant',tab:'menu',staffRole:'cashier'}),15000);
 assert.ok(dispatchable({deliveryMethod:'delivery',status:'Listo'}));
 assert.ok(!dispatchable({deliveryMethod:'pickup',status:'Listo'}));
 assert.ok(!dispatchable({deliveryMethod:'delivery',status:'Listo',courierId:'assigned'}));
});
test('el GPS limita ruido, conserva desplazamientos y reenvía solo muestras frescas',()=>{
 const first={latitude:14,longitude:-89,accuracy:20,capturedAt:0};
 const count=moving=>{
  let pings=0,last;
  for(let t=0;t<3600;t++){
   const p={...first,capturedAt:t,latitude:first.latitude+(moving?t*0.000025:(t%2)*0.00002)};
   if(locationWorthSending(t*1000,last,p)){pings++;last={...p,sentAt:t*1000}}
  }
  return pings;
 };
 assert.equal(count(false),90);
 assert.equal(count(true),300);
 assert.equal(locationWorthSending(45000,{...first,sentAt:0},{...first,latitude:15}),false);
});
test('no hay lecturas ocultas ni simultáneas; volver al frente actualiza de inmediato',async()=>{
 const events=new EventTarget();
 let visible=false,handler,calls=[],release;
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const stop=visiblePoll({events,visible:()=>visible,delay:()=>15000,
  setTimer(fn){handler=fn;return 1},clearTimer(){handler=null},
  task(poll){calls.push(poll);return new Promise(resolve=>release=resolve)}});
 await flush();assert.deepEqual(calls,[]);
 visible=true;events.dispatchEvent(new Event('visibilitychange'));
 events.dispatchEvent(new Event('visibilitychange'));
 assert.deepEqual(calls,[false]);release();await flush();
 assert.equal(typeof handler,'function');
 visible=false;events.dispatchEvent(new Event('visibilitychange'));assert.equal(handler,null);
 visible=true;events.dispatchEvent(new Event('visibilitychange'));release();await flush();
 handler();release();await flush();
 assert.deepEqual(calls,[false,false,true]);
 stop();assert.equal(handler,null);
});
