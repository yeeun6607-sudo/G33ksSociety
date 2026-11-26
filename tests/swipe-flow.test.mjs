import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {HandCamera} from '../src/ascii/tracking.js';
import {normalize} from '../src/ascii/config.js';
const context=vm.createContext({self:{}});
vm.runInContext(readFileSync('public/ascii/swipe-flow.worker.js','utf8'),context);
const Flow=vm.runInContext('SwipeFlow',context);
const w=144,h=108,cx=54,cy=50;
const hand=Array.from({length:21},(_,i)=>({x:(cx+(i===5?-10:i===17?10:0))/w,y:cy/h}));
function frame(t,dx=0,{pan=0,light=0,distractor=0}={}){
 const gray=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x-pan,k=x-cx-dx;
  let l=38+((u*31+y*79+u*y*5)&127);
  if(Math.abs(k)<16&&Math.abs(y-cy)<17)l=38+((k*29+y*61+k*y*7)&127);
  if(distractor&&x>95&&x<95+distractor)l=180;
  gray[y*w+x]=l+light;
 }
 return {time:t,width:w,height:h,gray};
}
function seeded(){
 const f=new Flow();f.push(frame(0));f.anchor([hand],0);return f;
}
test('no trigger on unseeded motion, stationary hand, exposure change, background walker or global pan',()=>{
 for(const options of [{},{light:30},{distractor:18},{pan:8}]){
  const f=seeded();assert.equal(f.push(frame(35,options.pan||0,options)),null);
 }
 const f=new Flow();f.push(frame(0));assert.equal(f.push(frame(35,10)),null);
});
test('direction from local evidence survives exposure change, late anchor replay and rapid reversal',()=>{
 const f=new Flow();f.push(frame(0));f.push(frame(35,8));f.anchor([hand],0);
 const right=f.push(frame(70,16,{light:18})),left=f.push(frame(105,8));
 assert.ok(right.x>right.from.x);assert.ok(left.x<left.from.x);
 assert.equal(f.push(frame(1210,16)),null);
});
test('changing to multiple hands cancels single-hand flow',()=>{
 const f=seeded();f.anchor([hand,hand],0);assert.equal(f.push(frame(35,10)),null);
});
test('delayed landmarks and flow on the same frame cannot replay a stroke',()=>{
 const c=new HandCamera(null,normalize().camera,()=>{},()=>{},()=>{});
 c.lastDelivered=-Infinity;
 const sample=(x,time)=>({time,landmarks:[],handedness:[],observation:{x,y:.45}});
 c.deliver(sample(.4,10));c.deliver(sample(.48,45));c.deliver(sample(.32,45));c.deliver(sample(.20,30));
 assert.equal(c.motion.accepted,1);assert.equal(c.lastDelivered,45);
});
test('camera settings retain old opt-out and expose the applied detector options for each mode',()=>{
 assert.equal(normalize({camera:{palmAssist:false}}).camera.method,'baseline');
 for(const method of ['baseline','improved','hybrid']){
  const config=normalize({camera:{method,threshold:.7,presence:.61,overlap:.32}}).camera;
  const camera=new HandCamera(null,config,()=>{},()=>{},()=>{});
  const {presence,overlap}=camera.modelOptions();
  assert.deepEqual([presence,overlap],method==='baseline'?[.7,.7]:[.61,.32]);
 }
});
