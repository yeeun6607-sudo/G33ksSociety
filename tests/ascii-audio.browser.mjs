import {chromium} from 'playwright';import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage({viewport:{width:1600,height:1000}});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:5173/?work=archive');await p.waitForFunction(()=>window.__ASCII__?.renderer?.ready&&window.__ASCII__.audio.buffers.swipe);
await p.getByRole('button',{name:'소리',exact:true}).click();await p.getByRole('button',{name:'오디오 활성화 / BGM 시작',exact:true}).click();
const snap=()=>p.evaluate(()=>window.__ASCII__.audio.snapshot());assert.equal((await snap()).bgmStarts,1);assert.ok(Math.abs((await snap()).bgmGain-.35)<.001);
await p.getByRole('button',{name:'TEST SWIPE →',exact:true}).click();await p.waitForTimeout(350);assert.ok(Math.abs((await snap()).bgmGain-.28)<.005);assert.equal((await snap()).swipeStarts,1);
await p.waitForTimeout(220);await p.getByRole('button',{name:'TEST SWIPE ←',exact:true}).click();assert.equal((await snap()).swipeStarts,1);assert.equal((await snap()).bgmStarts,1);
await p.waitForTimeout(5000);assert.ok(Math.abs((await snap()).bgmGain-.35)<.005);
// Use the existing HandMotion pipeline with synthetic landmarks, without altering its code.
await p.evaluate(()=>{const a=window.__ASCII__,m=a.camera.motion;m.reset();const t=performance.now();const frame=(x,time)=>({time,landmarks:[Array.from({length:21},()=>({x,y:.5}))],handedness:[[{categoryName:'Right',score:1}]]});m.update(frame(.35,t));m.update(frame(.42,t+40));m.update(frame(.49,t+80));});assert.equal((await snap()).swipeStarts,2);
// Same-direction continuation must not restart every tracking sample.
const loop=await p.evaluate(()=>{const a=window.__ASCII__.audio;return {source:a.bgm.loop,duration:a.buffers.bgm.duration,sourceDuration:a.originalDuration};});assert.ok(loop.source);assert.ok(Math.abs(loop.sourceDuration-22.8923125)<.01);
await p.getByRole('button',{name:'전시 시작 ↗'}).click();await p.waitForTimeout(200);assert.equal((await snap()).bgmStarts,1);assert.equal(await p.evaluate(()=>!!document.fullscreenElement),true);
await p.waitForTimeout(18500);const later=await snap();assert.equal(later.bgmStarts,1);assert.ok(later.bgmPlaying);assert.equal(later.state,'running');
await p.keyboard.press('Escape');await p.getByRole('button',{name:'소리',exact:true}).click();await p.getByRole('button',{name:'TEST SOUND',exact:true}).click();assert.ok((await snap()).swipePlaying);
assert.deepEqual(errors,[]);await fs.writeFile('verification/ascii-audio/results.json',JSON.stringify({loop,later,final:await snap(),errors},null,2));await b.close();console.log('BGM loop, both swipe directions, HandMotion pipeline, duck/recovery, no duplicate BGM, fullscreen, TEST SOUND: PASS');
