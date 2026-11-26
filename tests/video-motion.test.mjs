import test from 'node:test';
import assert from 'node:assert/strict';
import {VideoMotion,videoRegion} from '../src/ascii/videoMotion.js';

const w=160,h=120,region=videoRegion({});
function frame(cx,cy,{width=23,height=19,light=0,texture=true,pan=0}={}){
 const gray=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x-cx,v=y-cy;
  const bg=70+(((x-pan)*23+y*13+11*(x-pan)*y)&31);
  gray[y*w+x]=light+(Math.abs(u)<width/2&&Math.abs(v)<height/2?(texture?145+((u*17+v*23)&63):180):bg);
 }
 return gray;
}
const push=(d,t,x,y=48,opts)=>d.push(frame(x,y,opts),w,h,t,region);
for(const texture of [true,false])test('twenty rapid alternating strokes from a cold start, textured='+texture,()=>{
 const d=new VideoMotion(),events=[];let t=10,x=43;
 push(d,t,x,48,{texture});
 for(let i=0;i<20;i++){
  const sign=i%2?-1:1;
  for(let j=0;j<4;j++){
   x+=sign*10;
   const s=push(d,t+=31,x,48,{texture}).segment;
   if(s?.onset)events.push(s.sign);
  }
 }
 assert.deepEqual(events,Array.from({length:20},(_,i)=>i%2?-1:1));
});
test('short two-frame swipe, pause and a second swipe in the same direction',()=>{
 const d=new VideoMotion();push(d,0,35);
 assert.equal(push(d,33,55).segment?.onset,true);
 for(let i=2;i<9;i++)assert.equal(push(d,i*33,55).segment,undefined);
 assert.equal(push(d,9*33,75).segment?.onset,true);
});
test('no stroke from stillness, light, out-of-zone motion, upright body, vertical motion or camera pan',()=>{
 for(const scenario of ['still','light','outside','body','vertical','pan']){
  const d=new VideoMotion();
  for(let i=0;i<8;i++){
   const shift=i*5,opts={};
   let x=45,y=48;
   if(scenario==='light')opts.light=i%2?36:0;
   if(scenario==='outside'){x+=shift;y=101;}
   if(scenario==='body'){x+=shift;y=67;opts.width=65;opts.height=82;}
   if(scenario==='vertical')y+=shift;
   if(scenario==='pan'){opts.pan=shift;x+=shift;}
   assert.equal(push(d,i*32,x,y,opts).segment,undefined,scenario);
  }
 }
});
test('a stale frame pair is discarded and ROI follows mirrored preview',()=>{
 const d=new VideoMotion();push(d,0,45);assert.equal(push(d,300,90).segment,undefined);
 const r={regionY:.2,regionWidth:.7,regionHeight:.3};
 assert.ok(Math.abs(videoRegion(r,true).top+videoRegion(r).top+.3-1)<1e-8);
});
test('horizontal motion blur and uneven camera intervals preserve alternating onsets',()=>{
 const detector=new VideoMotion(),events=[];
 let x=47,t=0;
 for(let n=0;n<=80;n++){
  const sign=Math.floor((n-1)/4)%2===0?1:-1;
  if(n)x+=sign*8;
  const sharp=frame(x,51),blur=sharp.slice();
  for(let y=0;y<h;y++)for(let i=3;i<w-3;i++){
   let sum=0;for(let k=-3;k<=3;k++)sum+=sharp[y*w+i+k];blur[y*w+i]=sum/7;
  }
  const {segment}=detector.push(blur,w,h,t,region);
  if(segment?.onset)events.push(segment.sign);
  t+=[22,37,50][n%3];
 }
 assert.deepEqual(events,Array.from({length:20},(_,i)=>i%2?-1:1));
});
