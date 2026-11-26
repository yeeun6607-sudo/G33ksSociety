import test from 'node:test';
import assert from 'node:assert/strict';
import {VideoMotion,videoRegion} from '../src/ascii/videoMotion.js';
import {HandCamera} from '../src/ascii/tracking.js';
import {normalize} from '../src/ascii/config.js';
import {SwipeTrace,effectResult} from '../src/ascii/swipeTrace.js';

const w=160,h=120,roi=videoRegion({});
function frame(x){
 return Uint8Array.from({length:w*h},(_,i)=>{
  const u=i%w-x,v=Math.floor(i/w)-49;
  return Math.abs(u)<6&&Math.abs(v)<12?145+((u*17+v*23)&63):70;
 });
}
const replay=xs=>{const d=new VideoMotion();return xs.map((x,i)=>d.push(frame(x),w,h,i*33,roi));};
test('entry requires two measured positions; an outside-to-inside crossing works on its first pair',()=>{
 const [first,entry,following]=replay([3,25,46]);
 assert.equal(first.code,'NOT INITIALIZED');assert.equal(entry.segment?.onset,true);assert.equal(entry.segment.sign,1);
 assert.equal(following.segment.onset,false);
 assert.ok(replay([-100,45,45,45]).every(r=>!r.segment));
});
test('sparse 45-pixel reversals each count once on the first valid pair',()=>{
 const xs=Array.from({length:21},(_,i)=>i%2?85:40);
 assert.deepEqual(replay(xs).slice(1).map(r=>[r.segment?.sign,r.segment?.onset]),xs.slice(1).map((_,i)=>[i%2?-1:1,true]));
});
test('one duplicate frame between weak measurements preserves evidence, expiry does not',()=>{
 const rows=replay([46,48,48,50,50,52]);
 assert.equal(rows[1].code,'INSUFFICIENT DISTANCE');assert.equal(rows[2].code,'NO CHANGE');
 assert.equal(rows[3].segment.onset,true);assert.equal(rows[5].segment.onset,false);
 assert.ok(replay([46,48,48,48,48,48,50]).every(r=>!r.segment));
});

const position=(x,time)=>({time,landmarks:[Array(21).fill({x,y:.5})],handedness:[]});
function camera(affected=4){
 const c=new HandCamera(null,{...normalize().camera,smoothing:0,minSpeed:200,mirrorX:false},()=>affected,()=>{},()=>{});
 c.trace=new SwipeTrace();c.lastDelivered=-Infinity;return c;
}
test('first departure after dwell uses the measured motion interval; a strong 33 ms reversal passes',()=>{
 const c=camera();for(let i=0;i<20;i++)c.deliver(position(.4,i*33));
 c.deliver(position(.41,660));
 assert.equal(c.trace.firstAccepted.time,660);assert.equal(c.trace.firstAccepted.interval,33);assert.equal(c.trace.firstAccepted.affected,4);
 c.deliver(position(.38,693));assert.equal(c.trace.accepted,2);assert.equal(c.trace.latest.direction,'LEFT');
});
test('decision and physics delivery are separate; a rejected baseline never generates an effect',()=>{
 const c=camera(0);c.deliver(position(.4,0));
 assert.equal(c.trace.latest.code,'FIRST COORDINATE');assert.equal(c.trace.latest.effect,'NOT DISPATCHED');
 c.deliver(position(.44,33));assert.equal(c.trace.latest.decision,'ACCEPTED');
 assert.equal(c.trace.latest.effect,'NO PARTICLES AFFECTED');assert.equal(c.trace.applied,0);
 assert.equal(effectResult(0,{ready:false}),'RENDERER NOT READY');
});
test('manual first attempt records even when no movement qualifies; bounded log retains first decision',()=>{
 const t=new SwipeTrace();t.startMark();const start=t.mark.start;
 t.frame(start+1,false);t.result({source:'model',time:start+2,hand:0,code:'NO HAND',decision:'WAITING'});
 t.endMark();assert.equal(t.mark.frames,1);assert.equal(t.mark.accepted,0);assert.equal(t.mark.reasons['NOT INITIALIZED'],1);
 for(let i=0;i<300;i++)t.result({source:'video',time:start+10+i,decision:'ACCEPTED',code:'ACCEPTED',evidence:true,affected:2});
 assert.equal(t.history.length,240);assert.equal(t.firstAccepted.time,start+10);
});
