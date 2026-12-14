import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
test('report confirmation explains that the team will review it; Control shows reference before expanding',()=>{
 const report=readFileSync(new URL('../src/live/CommunicationHub.jsx',import.meta.url),'utf8');
 const queue=readFileSync(new URL('../src/live/AppFailureQueue.jsx',import.meta.url),'utf8');
 assert.match(report,/Reporte recibido\. Nuestro equipo lo atenderá\. Referencia:/);
 assert.doesNotMatch(report,/Lo veremos en Dvolada Control/);
 assert.match(queue,/<summary>[^\n]+Ref\. \{report.id.slice\(0,8\)\}<\/summary>/);
});
