import test from 'node:test';
import assert from 'node:assert/strict';
import {PixelStretch,isolateHorse,sampleColumn} from '../src/horse/stretch.js';
import {normalize} from '../src/horse/config.js';
const make=()=>new PixelStretch(normalize().stretch);
test('first HIT is immediate; repeated hits increase length and density without allocating frames',()=>{
 const m=make();assert.equal(m.hit(0),true);assert.ok(m.length>0);m.advance(200);const first=m.snapshot();
 m.hit(220);m.advance(420);assert.ok(m.length>first.length);assert.ok(m.snapshot().density>first.density);
 for(let i=0;i<10000;i++)m.hit(500+i*200);m.advance(3000000);assert.equal(m.length,530);assert.equal(m.energy,1);assert.equal(m.count,9999);assert.equal(m.frames,undefined);
});
test('IDLE contracts, preserves density while contracting, and restores exactly zero',()=>{
 const m=make();for(let i=0;i<6;i++)m.hit(i*200);m.advance(1200);const density=m.snapshot().density;
 m.idle(1200);m.advance(2450);assert.equal(m.length,265);assert.equal(m.snapshot().density,density);
 m.idle(2500);assert.equal(m.reset.at,1200);m.advance(3700);assert.equal(m.length,0);assert.equal(m.snapshot().state,'IDLE');assert.equal(m.count,0);
});
test('HIT during contraction continues from current length and cancels reset',()=>{
 const m=make();for(let i=0;i<6;i++)m.hit(i*200);m.advance(1200);m.idle(1200);m.advance(2450);
 const before=m.length;m.hit(2450);assert.equal(m.reset,null);assert.ok(m.length<=before+12);m.advance(2700);assert.ok(m.length>before);assert.ok(m.length<530);
});
test('watchdog starts after precisely twelve seconds and completes after configured reset duration',()=>{
 const m=make();m.hit(0);m.advance(500);m.advance(11999,true);assert.equal(m.reset,null);m.advance(12000,true);assert.equal(m.reset.at,12000);m.advance(14500,true);assert.equal(m.count,0);
});
test('speed controls growth; settings bounds keep state finite',()=>{
 const cfg=normalize({stretch:{length:Infinity,density:2,speed:-10,accumulation:NaN,resetDuration:99}});
 assert.equal(cfg.stretch.length,530);assert.equal(cfg.stretch.density,1);assert.equal(cfg.stretch.speed,40);assert.equal(cfg.stretch.resetDuration,12);
 const m=new PixelStretch({...cfg.stretch,accumulation:1});m.hit(0);m.advance(1000);assert.equal(m.length,52);
});
test('neutral background excluded, protected highlights and sampled RGB retained',()=>{
 const width=30,height=30,data=new Uint8ClampedArray(width*height*4);
 for(let p=0;p<width*height;p++)data.set([220,220,215,255],p*4);
 for(let y=8;y<25;y++)for(let x=8;x<30;x++)data.set([130,95,70,255],(y*width+x)*4);
 // A bright mark enclosed by brown remains part of the horse.
 data.set([250,250,247,255],(15*width+15)*4);
 isolateHorse({width,height,data});assert.equal(data[3],0);assert.equal(data[(15*width+15)*4+3],255);
 const samples=sampleColumn({width,height,data},1);assert.equal(samples.x,29);assert.equal(samples.rows.length,17);
 for(const row of samples.rows)assert.deepEqual(row.rgb,[130,95,70]);
});
