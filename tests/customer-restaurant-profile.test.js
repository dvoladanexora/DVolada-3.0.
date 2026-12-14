import test from 'node:test';
import assert from 'node:assert/strict';
import {customerRestaurantProfile} from '../src/restaurant-public-profile.js';

test('maps owner values to the customer storefront and keeps Mon–Sun order',()=>{
 const logo='/api/v1/catalog/photos/food?storefront=logo';
 const row={id:'food',address:'Dirección QA',description:'Descripción QA',latitude:0,longitude:-89.02,
  hours:JSON.stringify([['08:00','17:00'],null,null,null,null,null,['09:00','15:00']]),logoUrl:logo,
  coverUrl:'/api/v1/catalog/photos/food?storefront=cover'};
 const profile=customerRestaurantProfile(row,'food');
 assert.equal(profile.liveProfile,true);
 assert.equal(profile.address,row.address);
 assert.equal(profile.description,row.description);
 assert.equal(profile.logoImage,logo);
 assert.equal(profile.coverImage,row.coverUrl);
 assert.deepEqual(profile.hours[1],{open:'08:00',close:'17:00'});
 assert.deepEqual(profile.hours[0],{open:'09:00',close:'15:00'});
 assert.deepEqual(profile.hours[2],{closed:true});
 assert.deepEqual(profile.hourRecords[0],['Lunes','08:00 – 17:00']);
 assert.equal(new URL(profile.mapUrl).searchParams.get('query'),'0,-89.02');
});
test('rejects mixed ids, arbitrary media and malformed hours or locations',()=>{
 assert.deepEqual(customerRestaurantProfile({id:'other',address:'secret'},'food'),{liveProfile:true});
 const profile=customerRestaurantProfile({id:'food',hours:'anything',latitude:90.5,longitude:-89.02,coverUrl:'https://other.example/cover'},'food');
 assert.equal(profile.hours,undefined);
 assert.equal(profile.hourRecords,null);
 assert.equal(profile.mapUrl,null);
 assert.equal(profile.coverImage,null);
});
