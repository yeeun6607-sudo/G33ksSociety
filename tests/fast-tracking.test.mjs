import test from 'node:test';import assert from 'node:assert/strict';
import {HandMotion} from '../src/ascii/tracking.js';import {normalize} from '../src/ascii/config.js';
const frame=(x,time,scale=1)=>({time,landmarks:x===null?[]:[Array.from({length:21},(_,i)=>({x:x/1920,y:.5+(i===9?.05*scale:0)}))],handedness:[[{categoryName:'Right',score:.95}]]});
function create(extra={}){const impulses=[],m=new HandMotion({...normalize().camera,mirrorX:false,...extra},(...s)=>impulses.push(s));return {m,impulses};}
for(const fast of [false,true])test(`${fast?'fast two-frame':'slow'} alternating swipes 20 times, including high smoothing`,()=>{
 for(const smoothing of [.35,.8]){const {m,impulses}=create({smoothing});let t=0,x=600;m.update(frame(x,t));for(let i=0;i<20;i++){const sign=i%2?-1:1;for(let j=0;j<(fast?2:10);j++){t+=fast?40:50;x+=sign*(fast?170:12);m.update(frame(x,t));}assert.equal(m.accepted,i+1,`swipe ${i}, smoothing ${smoothing}`);assert.equal(m.diagnostic.direction,sign>0?'RIGHT':'LEFT');assert.equal(Math.sign(impulses.at(-1)[2]-impulses.at(-1)[0]),sign);}}
});
test('stationary jitter for 200 frames retains identity and generates no impulses',()=>{const {m,impulses}=create();let id;for(let i=0;i<200;i++){const h=m.update(frame(500+Math.sin(i)*1.5,i*40));id??=h[0].id;assert.equal(h[0].id,id);}assert.equal(m.accepted,0);assert.equal(impulses.length,0);});
test('three missed frames predict display only; measured fast reacquisition follows established trajectory',()=>{
 const {m,impulses}=create({smoothing:0});m.update(frame(400,0));const id=m.update(frame(500,30))[0].id;const count=impulses.length;
 for(const t of [60,90,120]){assert.equal(m.update(frame(null,t)).length,0);assert.equal(impulses.length,count);assert.equal(m.displayHands[0].measured,false);assert.ok(m.displayHands[0].x<=560);}
 const h=m.update(frame(900,150));assert.equal(h[0].id,id);assert.equal(h[0].measured,true);assert.equal(m.diagnostic.recovered,true);assert.equal(m.accepted,1);assert.equal(impulses.length,count+1);
});
test('distant off-trajectory hand, incompatible palm scale, and expired grace never bridge a swipe',()=>{
 for(const mode of ['wrong-direction','scale','expired']){const {m,impulses}=create({smoothing:0});m.update(frame(400,0));m.update(frame(500,30));const count=impulses.length;m.update(frame(null,60));m.update(frame(mode==='wrong-direction'?150:900,mode==='expired'?260:150,mode==='scale'?3:1));assert.equal(impulses.length,count,mode);}
});
