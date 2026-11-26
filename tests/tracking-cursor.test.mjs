import test from 'node:test';
import assert from 'node:assert/strict';
import {TrackingCursor} from '../src/ascii/trackingCursor.js';
import {HandCamera} from '../src/ascii/tracking.js';

function point(x,id=1){return {id,measured:true,rawX:x,rawY:540,x:0,y:0,source:'landmark'};}
test('cursor follows raw measurements between worker results; brief lead has a spatial cap and reverses promptly',()=>{
 const cursor=new TrackingCursor();
 cursor.observe([point(200)],0);assert.equal(cursor.draw(0)[0].x,200);
 cursor.observe([point(280)],32);cursor.draw(32);
 cursor.observe([point(360)],64);const start=cursor.draw(64)[0].x;
 const next=cursor.draw(80)[0].x;assert.ok(next>start);
 assert.ok(next>=360 && cursor.draw(96)[0].x<=384);
 cursor.observe([point(260)],100);assert.ok(cursor.draw(112)[0].x<280);
 assert.equal(cursor.points[0].lead,0);
});
test('stationary noise is attenuated, first real point appears immediately and missing data never seeds a track',()=>{
 const cursor=new TrackingCursor();
 cursor.observe([{id:1,measured:false,x:300,y:400}],0);assert.equal(cursor.draw(0).length,0);
 cursor.observe([point(300)],16);assert.equal(cursor.draw(16)[0].x,300);
 for(let i=2;i<22;i++){
  cursor.observe([point(300+(-1)**i)],16*i);
  assert.ok(Math.abs(cursor.draw(16*i)[0].x-300)<0.6);
 }
});
test('dropout holds then hides, independent hands expire, stale observations cannot revive the old position',()=>{
 const cursor=new TrackingCursor();
 cursor.observe([point(300),point(900,2)],100);cursor.draw(100);
 cursor.observe([point(340),point(860,2)],132);const held=cursor.draw(140)[0].x;
 cursor.observe([{id:1,measured:false,x:900,y:999},point(820,2)],165);
 const missing=cursor.draw(185)[0];assert.equal(missing.x,held);assert.ok(missing.missing);
 cursor.observe([point(20)],120);assert.equal(cursor.draw(240)[0].rawX,340);
 assert.deepEqual(cursor.draw(282).map(p=>p.id),[2]);
 cursor.observe([point(1600,3)],310);assert.equal(cursor.draw(320)[0].x,1600);
 cursor.clear();assert.equal(cursor.draw(330).length,0);
});
test('worker finishing while newest frame is still current processes it once without replaying earlier busy frames',()=>{
 const cam=new HandCamera({readyState:2},{method:'hybrid',rate:30},()=>{},()=>{},()=>{});
 Object.assign(cam,{workerReady:true,lastFlowTime:-Infinity,lastModelTime:-Infinity,nextModelTime:-Infinity,worker:{},flowWorker:{},busy:true,flowBusy:false});
 const dispatched=[];cam.dispatch=(_,__,time,flow)=>{dispatched.push([time,flow]);if(flow)cam.flowBusy=true;else cam.busy=true;};
 for(const time of [100,133,166]){cam.latestFrame={time};cam.scheduleFrame();}
 cam.busy=false;cam.flowBusy=false;cam.scheduleFrame();
 cam.busy=false;cam.flowBusy=false;cam.scheduleFrame();
 assert.deepEqual(dispatched,[[100,true],[166,true],[166,false]]);
});
test('slow inference can bridge a normal 125ms interval; a stalled worker cannot revive stale coordinates',()=>{
 const cursor=new TrackingCursor();
 cursor.observe([point(500)],0,75);assert.equal(cursor.draw(175).length,1);
 cursor.observe([point(525)],125,185);assert.equal(cursor.draw(190).length,1);
 cursor.observe([point(900)],160,600);assert.equal(cursor.draw(600).length,0);
});
