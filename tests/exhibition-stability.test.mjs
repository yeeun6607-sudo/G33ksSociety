import test from 'node:test';
import assert from 'node:assert/strict';
import {HandMotion} from '../src/ascii/tracking.js';
import {normalize} from '../src/ascii/config.js';
import {activateAudio,preloadAudio,startAudioExhibition,observeAudioContext} from '../src/audio/activation.js';
const frame=(x,time)=>({time,landmarks:x===null?[]:[Array.from({length:21},()=>({x:x/1920,y:.5}))],handedness:x===null?[]:[[{categoryName:'Right',score:.95}]]});
function motion(extra={}){const strokes=[],m=new HandMotion({...normalize().camera,mirrorX:false,...extra},(...s)=>strokes.push(s));return {m,strokes};}
test('20 alternating natural swipes: one onset each, correct direction, continuous particle segments',()=>{
 for(const smoothing of [0,.35,.7]){
  const {m,strokes}=motion({smoothing});let x=650,t=0;m.update(frame(x,t));
  for(let i=0;i<20;i++){
   const sign=i%2?-1:1,start=strokes.length;
   for(let step=0;step<8;step++){x+=sign*24;t+=40;m.update(frame(x,t));}
   assert.equal(m.accepted,i+1,`gesture ${i+1}, smoothing ${smoothing}`);
   assert.equal(m.diagnostic.direction,sign>0?'RIGHT':'LEFT');
   assert.ok(strokes.length>start);
   const s=strokes.at(-1);assert.equal(Math.sign(s[2]-s[0]),sign);
  }
 }
});
test('long swipe is one onset; micro movement accumulates instead of being lost each frame',()=>{
 const {m,strokes}=motion({smoothing:0});let x=500;m.update(frame(x,0));
 for(let i=1;i<=60;i++){x+=1.9;m.update(frame(x,i*20));}
 assert.equal(m.accepted,1);assert.ok(strokes.length>30);assert.ok(m.distance>90);
});
test('stationary jitter and slow drift do not activate; very brief occlusion recovers without a duplicate',()=>{
 const {m,strokes}=motion({smoothing:0});m.update(frame(500,0));
 for(let i=1;i<=50;i++)m.update(frame(500+(i%2?2:-2),i*40));
 assert.equal(m.accepted,0);assert.equal(strokes.length,0);
 for(let i=51;i<=80;i++)m.update(frame(500+(i-50)*.7,i*40));
 assert.equal(m.accepted,0);
 m.reset();m.update(frame(500,4000));m.update(frame(530,4040));m.update(frame(null,4080));m.update(frame(580,4120));
 assert.equal(m.accepted,1);assert.equal(m.diagnostic.recovered,true);
 const before=strokes.length;m.update(frame(null,4160));m.update(frame(1200,4200));assert.equal(strokes.length,before);
 m.update(frame(null,4240));m.update(frame(1210,4500));assert.equal(strokes.length,before);
});
test('mirror mapping preserves left/right and cooldown bounds new onsets without stopping ongoing force',()=>{
 const {m,strokes}=motion({smoothing:0,mirrorX:true});m.update(frame(600,0));m.update(frame(630,40));assert.equal(m.diagnostic.direction,'LEFT');
 m.update(frame(600,80));assert.equal(m.accepted,1);assert.equal(m.diagnostic.reason,'쿨다운 중');
 m.update(frame(570,160));assert.equal(m.accepted,2);assert.equal(m.diagnostic.direction,'RIGHT');assert.equal(strokes.length,2);
 const c=normalize({camera:{minDistance:18,minSpeed:80,swipeWindow:200,cooldown:160},audio:{startOffset:2.88,bgm2Volume:.46}});
 assert.equal(c.camera.minDistance,18);assert.equal(c.audio.startOffset,2.88);assert.equal(c.audio.bgm2Volume,.46);
});
test('a long configured cooldown does not lock out a continued reversal',()=>{
 const {m}=motion({smoothing:0,cooldown:500});m.update(frame(500,0));m.update(frame(540,40));
 for(let i=1;i<=15;i++)m.update(frame(540-i*8,40+i*40));
 assert.equal(m.accepted,2);assert.equal(m.diagnostic.direction,'LEFT');
});
test('single click invokes resume and fullscreen before pending decode; failure leaves controls available; retry is possible',async()=>{
 let finish,calls=[],entered=false;const context={state:'suspended',resume(){calls.push('resume');this.state='running';return Promise.resolve();}};
 const prep=preloadAudio(()=>new Promise(r=>finish=r));
 const running=startAudioExhibition(()=>activateAudio(context,prep),()=>{calls.push('fullscreen');return Promise.resolve();},()=>entered=true,e=>assert.fail(e));
 assert.deepEqual(calls,['resume','fullscreen']);assert.equal(entered,false);await Promise.resolve();finish();await running;assert.equal(entered,true);
 let attempts=0;const retry=preloadAudio(async()=>{if(++attempts===1)throw Error('decode failed');});let error;
 entered=false;await startAudioExhibition(()=>activateAudio(context,retry),async()=>{},()=>entered=true,e=>error=e);assert.equal(error,'decode failed');assert.equal(entered,false);
 await activateAudio(context,retry);await activateAudio(context,retry);assert.equal(attempts,2);
});
test('audio interruption and sink changes are reported, listeners removed on destroy',()=>{
 const ctx=new EventTarget();ctx.state='suspended';const warnings=[],stop=observeAudioContext(ctx,s=>warnings.push(s));
 ctx.state='running';ctx.dispatchEvent(new Event('statechange'));ctx.state='interrupted';ctx.dispatchEvent(new Event('statechange'));ctx.dispatchEvent(new Event('sinkchange'));
 assert.equal(warnings.length,2);stop();ctx.dispatchEvent(new Event('sinkchange'));assert.equal(warnings.length,2);
});
