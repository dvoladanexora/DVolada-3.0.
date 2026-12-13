import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDeliveryPoint,googleDestinationUrl} from '../src/live/delivery-destination.js';
import {deliveryPinPoint} from '../backend/src/delivery-destination.js';

test('parses only direct GPS points and allows zero',()=>{
 const point={latitude:14.43,longitude:-89.15};
 assert.deepEqual(parseDeliveryPoint('14.43, -89.15'),point);
 assert.deepEqual(parseDeliveryPoint('https://www.google.com/maps/search/?api=1&query=14.43%2C-89.15'),point);
 assert.deepEqual(parseDeliveryPoint('https://www.google.com/maps/place/Casa/data=!3d14.43!4d-89.15'),point);
 assert.deepEqual(parseDeliveryPoint('https://www.openstreetmap.org/?mlat=14.43&mlon=-89.15'),point);
 assert.deepEqual(parseDeliveryPoint('0,0'),{latitude:0,longitude:0});
 for(const bad of ['https://maps.app.goo.gl/short','https://attacker.invalid/maps?q=14.43,-89.15','http://www.google.com/maps?q=14.43,-89.15','https://www.google.com/maps/@14.43,-89.15,15z','https://u@www.google.com/maps?q=14.43,-89.15','91,2','0,181'])assert.equal(parseDeliveryPoint(bad),null,bad);
 const route=new URL(googleDestinationUrl(point));
 assert.equal(route.hostname,'www.google.com');assert.equal(route.searchParams.get('destination'),'14.43,-89.15');
});
test('server validates numeric coordinate pairs and rounds only once',()=>{
 assert.deepEqual(deliveryPinPoint({latitude:14.430000006,longitude:-89.15}),{latitude:14.43,longitude:-89.15});
 assert.throws(()=>deliveryPinPoint({latitude:'14.43',longitude:-89.15}));
 assert.throws(()=>deliveryPinPoint({latitude:14.43}));
 assert.throws(()=>deliveryPinPoint({latitude:Infinity,longitude:-89.15}));
 assert.throws(()=>deliveryPinPoint({latitude:14.43,longitude:181}));
});
