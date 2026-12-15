import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../src/live/LiveApp.jsx',import.meta.url),'utf8');
const nav=readFileSync(new URL('../src/live/RestaurantNavigation.jsx',import.meta.url),'utf8');
test('owner navigation replaces generic shortcuts and keeps four frequent sections in one row',()=>{
 assert.match(src,/workspace&&\!\(scope==='restaurant'&&canManage\)&&<nav className="dvl-shortcuts"/);
 assert.match(src,/canManage&&<RestaurantNavigation/);
 assert.match(nav,/const main=\[\['active','Pedidos',Package\],\['menu','Menú',BookOpen\],\['cash','Caja',Wallet\],\['kitchen','Cocina',ChefHat\]\]/);
});
test('more exposes permitted secondary sections and keeps configuration last',()=>{
 assert.match(nav,/const extra=\[\['history','Historial',History\],\['settlements','Liquidaciones',Receipt\],\['profile','Perfil',UserRound\],\['settings','Configuración',Settings\]\]/);
 assert.match(nav,/id!=='settlements'\|\|commercial/);
 assert.match(nav,/aria-haspopup="dialog"/);
 assert.match(nav,/onClose=.*focus/);
});
