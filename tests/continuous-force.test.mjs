import test from 'node:test';
import assert from 'node:assert/strict';
import {HandMotion} from '../src/ascii/tracking.js';
import {normalize} from '../src/ascii/config.js';
import {CharacterPhysics,createGrid} from '../src/ascii/physics.js';
import {measuredForce} from '../src/ascii/continuousForce.js';

function simulate(method, xs, y=.44){
 const config=normalize({camera:{method,mirrorX:false,minDistance:100,cooldown:400}}).camera;
 const impulses=[],sounds=[];
 const motion=new HandMotion(config,(...args)=>{impulses.push(args);return 21;});
 motion.onSoundStroke=(...args)=>sounds.push(args);
 xs.forEach((x,i)=>motion.update({time:i*33,landmarks:x===null?[]:[Array(21).fill({x:x/1920,y})],handedness:[]}));
 return {impulses,sounds,motion};
}
test('first real pair drives particles before onset; each measured reversal drives exactly once without an audio stroke',()=>{
 const xs=[700,720,740,720,700,720,720,720];
 const c=simulate('continuous',xs);
 assert.deepEqual(c.impulses.map(([a,,b])=>Math.round(b-a)),[20,20,-20,-20,20]);
 assert.equal(c.motion.accepted,0);assert.equal(c.sounds.length,0);
 assert.equal(simulate('hybrid',xs).impulses.length,0);
});
test('continuous mode keeps the old qualified path for music; it does not apply it to physics a second time',()=>{
 const xs=[700,755,820,875,740,650,710,800];
 const b=simulate('hybrid',xs),c=simulate('continuous',xs);
 assert.ok(b.impulses.length>0);assert.deepEqual(c.sounds,b.impulses);
 assert.equal(c.impulses.length,xs.length-1);
});
test('force ignores jitter, missing observations, reacquisition jumps and motion outside the ROI',()=>{
 assert.equal(simulate('continuous',[700,701,699,700,null,null,780,780]).impulses.length,0);
 assert.equal(simulate('continuous',[700,740,840],.9).impulses.length,0);
 const c=simulate('continuous',[160,260]);
 assert.ok(Math.abs(c.impulses[0][0]-192)<.01);
 assert.ok(Math.abs((c.impulses[0][2]-c.impulses[0][0])/c.impulses[0][4]-100/.033)<.01);
});
test('slow coherent samples accumulate; verified flow cannot reapply a pair already consumed by a landmark',()=>{
 assert.ok(simulate('continuous',[700,701,702,703,704,705,706]).impulses.length>=1);
 const c=normalize().camera;
 assert.ok(!measuredForce({time:100,rawX:500,rawY:500},{x:550,y:500},130,{from:{x:.4,y:.5,time:70}},c).segment);
});
test('contact-only legacy sound query leaves physics, elapsed time and spin untouched',()=>{
 const cfg=normalize(),p=new CharacterPhysics(createGrid(cfg.ascii),cfg.physics);
 const rect={x:0,y:0,w:1920,h:1080},args=[500,540,530,540,.03,rect];
 assert.equal(p.swipe(...args,true),1);assert.equal(p.timeSinceSwipe,Infinity);
 assert.ok(p.vx.every(v=>v===0));assert.ok(p.spin.every(v=>v===0));
 assert.ok(p.swipe(...args)>1);assert.equal(p.timeSinceSwipe,0);
});
test('first movement after a stationary dwell never waits for a fresh baseline',()=>{
 for(let frames=2;frames<18;frames++){
  const c=simulate('continuous',[...Array(frames).fill(700),710]);
  assert.equal(c.impulses.length,1);
 }
});
