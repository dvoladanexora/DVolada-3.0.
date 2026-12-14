import test from 'node:test';
import assert from 'node:assert/strict';
import {HONDURAS_MAP_START,mapPoint,projectPin,unprojectPin,visibleTiles} from '../src/live/restaurant-location-map.js';
test('round trips a restaurant pin and rejects invalid coordinates',()=>{
 const {x,y}=projectPin(HONDURAS_MAP_START,17);
 assert.deepEqual(unprojectPin(x,y,17),HONDURAS_MAP_START);
 assert.equal(mapPoint({latitude:91,longitude:0}),null);
 assert.equal(mapPoint({latitude:'14',longitude:-89}),null);
 assert.deepEqual(mapPoint({latitude:0,longitude:0}),{latitude:0,longitude:0});
});
test('loads only the visible map tiles and keeps them on the existing tile host',()=>{
 assert.deepEqual(visibleTiles(HONDURAS_MAP_START,15,0,248),[]);
 const tiles=visibleTiles(HONDURAS_MAP_START,16,390,248);
 assert.ok(tiles.length>0&&tiles.length<=6);
 assert.ok(tiles.every(t=>t.url.startsWith('https://tile.openstreetmap.org/16/')));
});
