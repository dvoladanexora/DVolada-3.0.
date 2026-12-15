import assert from 'node:assert/strict';
import test from 'node:test';
import {reconcileKitchenOrders} from '../src/kitchen-operations.js';

const create=(id,status='Aceptado')=>({id,status,version:1,orderNumber:id,createdAt:100,updatedAt:100,stageAt:100,deliveryMethod:'pickup',
 items:[{name:'Plato',qty:1,extras:['Sin salsa']}]});
test('unchanged kitchen refresh preserves every record and the board array',()=>{
 const previous=[create('A'),create('B')];
 assert.equal(reconcileKitchenOrders(previous,structuredClone(previous)),previous);
});
test('kitchen refresh changes only the affected cards without hiding status moves or item notes',()=>{
 const previous=[create('A'),create('B'),create('C')];
 const shape=structuredClone(previous);shape[0].status='Preparando';shape[0].version=2;shape[1].items[0].extras=['Picante'];
 const next=reconcileKitchenOrders(previous,shape);
 assert.notEqual(next,previous);
 assert.equal(next[0],shape[0]);assert.equal(next[1],shape[1]);assert.equal(next[2],previous[2]);
 assert.deepEqual(reconcileKitchenOrders(previous,[shape[2],shape[0]]),[shape[2],shape[0]]);
});
