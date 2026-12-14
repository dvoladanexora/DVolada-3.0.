import test from 'node:test';
import assert from 'node:assert/strict';
import { courierEarningsSummary } from '../src/courier-workspace.js';

test('courier earnings: actor scope, local month boundaries and fixed per-delivery commission',async()=>{
 let params;
 const env={DB:{prepare(sql){
  for(const term of ["courier_id=?","status='Entregado'","courier_response='accepted'","delivery_method='delivery'","updated_at>=?","updated_at<?","SUM(o.delivery_fee_minor)"]) assert.ok(sql.includes(term));
  return {bind(...values){params=values;return {first:async()=>({deliveries:10,grossMinor:35000})};}};
 }}};
 assert.deepEqual(await courierEarningsSummary(env,'courier-A',Date.parse('2026-12-01T05:59:59Z')),
  {month:'2026-11',deliveries:10,grossMinor:35000,commissionMinor:5000,netMinor:30000});
 assert.deepEqual(params,['courier-A',Date.parse('2026-11-01T06:00:00Z')/1000,Date.parse('2026-12-01T06:00:00Z')/1000]);
 assert.equal((await courierEarningsSummary(env,'courier-A',Date.parse('2026-12-01T06:00:00Z'))).month,'2026-12');
});
