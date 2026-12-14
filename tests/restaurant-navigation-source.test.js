import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('owner navigation replaces generic shortcuts and keeps settings and all workspaces',()=>{
 const src=readFileSync(new URL('../src/live/LiveApp.jsx',import.meta.url),'utf8');
 assert.match(src,/workspace&&\!\(scope==='restaurant'&&canManage\)&&<nav className="dvl-shortcuts"/);
 assert.match(src,/settings:\['Configuración',Settings\],kitchen:\['Cocina',ChefHat\],history:\['Historial',History\]/);
 assert.match(src,/settlements:\['Liquidaciones',Receipt\]/);
});
