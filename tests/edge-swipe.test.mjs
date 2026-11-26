import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {normalize} from '../src/ascii/config.js';
import {HandCamera} from '../src/ascii/tracking.js';
import {SwipeTrace} from '../src/ascii/swipeTrace.js';
import {VideoMotion,videoRegion} from '../src/ascii/videoMotion.js';

function rig(options={}){
 const config=normalize({camera:{method:'continuous',mirrorX:false,smoothing:0,minDistance:40,cooldown:400,...options}}).camera;
 const impulses=[],cursor=[];
 const c=new HandCamera(null,config,(...args)=>{impulses.push(args);return 8;},()=>{},(...args)=>cursor.push(args));
 c.lastDelivered=-Infinity;c.trace=new SwipeTrace();
 const push=(x,time,y=500)=>c.deliver({landmarks:x==null?[]:[Array(21).fill({x:x/1920,y:y/1080})],handedness:[],time});
 return {c,push,impulses,cursor};
}
for(const mirrorX of [false,true])test('partial enter, exit and fast reversals count once per direction, mirror='+mirrorX,()=>{
 const {c,push,impulses}=rig({mirrorX});
 push(10,0);assert.equal(c.motion.accepted,0);
 push(34,25);assert.equal(c.motion.accepted,1);assert.ok(impulses.length);
 push(60,50);assert.equal(c.motion.accepted,1);
 push(34,75);assert.equal(c.motion.accepted,2);
 push(9,100);push(null,125);assert.equal(c.motion.accepted,2);
 const accepted=c.trace.edgeHistory.filter(row=>row.decision==='ACCEPTED');
 assert.ok(accepted[0].labels.includes('EDGE ENTER'));
 assert.ok(accepted[1].labels.includes('EDGE EXIT')&&accepted[1].labels.includes('DIRECTION CHANGE'));
 assert.equal(accepted[0].direction,mirrorX?'LEFT':'RIGHT');
});
test('twenty short interior reversals and the first fast step after dwell pass, without repeated same-direction onsets',()=>{
 const {c,push}=rig({minDistance:32});
 for(let i=0;i<6;i++)push(700,30*i);
 for(let i=1;i<=20;i++){push(i%2?740:700,150+32*i);assert.equal(c.motion.accepted,i);}
 assert.equal(c.trace.edgeHistory.filter(e=>e.decision==='ACCEPTED'&&e.labels.includes('DIRECTION CHANGE')).length,19);
});
test('evidence stays bounded; disappearance, one sample, jitter and an unrelated hand cannot synthesize a swipe',()=>{
 const {c,push,impulses}=rig();
 push(8,0);push(null,32);push(null,70);push(8,250);push(9,275);
 assert.equal(c.motion.accepted,0);assert.equal(impulses.length,0);
 assert.ok(c.trace.edgeHistory.some(r=>r.reason.includes('ONLY ONE VISIBLE POSITION')));
 push(800,300);assert.equal(c.motion.accepted,0);
});
test('new ID after a brief edge dropout continues an already accepted direction',()=>{
 const {c,push}=rig();
 push(10,0);push(40,26);for(const time of [46,64,80,95])push(null,time);
 push(55,107);push(80,131);assert.equal(c.motion.accepted,1);
 push(50,157);assert.equal(c.motion.accepted,2);
});
test('reverse and forward optical match on two camera frames can qualify the first landmark without a second cursor update',()=>{
 const ctx=vm.createContext({self:{}});vm.runInContext(readFileSync('public/ascii/swipe-flow.worker.js','utf8'),ctx);
 const verify=vm.runInContext('previousEdgePair',ctx),w=144,h=108;
 const frame=(x,time)=>({width:w,height:h,time,gray:Uint8Array.from({length:w*h},(_,i)=>{
  const px=i%w-x,py=Math.floor(i/w)-50;
  return Math.abs(px)<=11&&Math.abs(py)<=12?80+((px*27+py*45+px*py*9)&127):36;
 })});
 const time=performance.now(),f=frame(20,time),old=frame(8,time-30);
 const pair=verify(f,old,{x:20,y:50,radius:4},true);
 assert.ok(pair);assert.equal(verify(f,frame(-25,time-30),{x:20,y:50,radius:4},true),null);
 const {c,push,cursor,impulses}=rig();
 push(20/w*1920,time,50/h*1080);
 const id=c.motion.displayHands[0].id;
 c.edgeEvidence({id,time,pair});c.edgeEvidence({id,time,pair});
 assert.equal(c.motion.accepted,1);assert.equal(cursor.length,1);assert.equal(impulses.length,1);
 assert.ok(c.trace.edgeHistory.some(r=>r.reason==='VERIFIED EDGE PAIR'));
});
test('video-only matches partially visible edges in both directions while retaining vertical band and scene-cut rejection',()=>{
 const w=160,h=120,r=videoRegion({}),frame=(x,y)=>Uint8Array.from({length:w*h},(_,i)=>{
  const u=i%w-x,v=Math.floor(i/w)-y;
  return Math.abs(u)<8&&Math.abs(v)<13?140+((u*13+v*19)&63):50;
 });
 for(const coords of [[2,12,22,12,2],[158,148,138,148,158]]){
  const d=new VideoMotion(),rows=coords.map((x,i)=>d.push(frame(x,48),w,h,i*33,r));
  assert.deepEqual(rows.filter(row=>row.segment?.onset).map(row=>row.segment.sign),coords[0]===2?[1,-1]:[-1,1]);
  assert.ok(rows[1].segment);assert.ok(rows.at(-1).segment);
 }
 for(const [y,xs] of [[106,[2,12,22]],[48,[-30,8,8]]]){
  const d=new VideoMotion();assert.ok(xs.every((x,i)=>!d.push(frame(x,y),w,h,i*33,r).segment));
 }
});
test('absolute palm correction after flow does not count as a direction change',()=>{
 const {c,push}=rig({minDistance:12,cooldown:60});push(820,0);
 const flow=(x,before,t)=>c.deliver({time:t,landmarks:[],handedness:[],observation:{
  x:x/1920,y:500/1080,from:{x:before/1920,y:500/1080,time:t-35}}});
 flow(865,820,35);flow(910,865,70);assert.equal(c.motion.accepted,1);
 push(870,105);assert.equal(c.motion.accepted,1);
 push(824,140);assert.equal(c.motion.accepted,2);
});
test('a flow re-anchor that moves the absolute center backward cannot vote against the measured forward translation',()=>{
 const {c,push}=rig({minDistance:12,cooldown:60});push(600,0);push(710,36);
 // Absolute center jumps left after re-anchoring, but both matched patches travel right.
 c.deliver({time:80,landmarks:[],handedness:[],observation:{x:675/1920,y:500/1080,from:{x:650/1920,y:500/1080,time:36}}});
 assert.equal(c.motion.accepted,1);
 assert.equal(c.trace.latest.code,'INCONSISTENT FLOW DIRECTION');
});
