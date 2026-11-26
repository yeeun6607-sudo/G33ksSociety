import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:5173/?work=archive');await p.waitForFunction(()=>window.__ASCII__?.audio.buffers.swipe&&window.__ASCII__?.renderer.ready);
await p.getByRole('button',{name:'소리',exact:true}).click();await p.getByRole('spinbutton',{name:'Audio Start Offset 값',exact:true}).fill('.75');
const snap=()=>p.evaluate(()=>window.__ASCII__.audio.snapshot());
for(let i=0;i<10;i++){await p.getByRole('button',{name:i%2?'TEST SWIPE ←':'TEST SWIPE →',exact:true}).click();if(i===0)await p.evaluate(()=>{window.firstSwipe=window.__ASCII__.audio.swipe;window.firstBgm=window.__ASCII__.audio.bgm;});await p.waitForTimeout(70);}
const continuous=await snap();assert.equal(continuous.swipeStarts,1);assert.ok(continuous.swipePosition>1);assert.equal(await p.evaluate(()=>window.__ASCII__.audio.swipe===window.firstSwipe),true);
await p.waitForFunction(()=>window.__ASCII__.audio.snapshot().musicState==='FADING');await p.waitForTimeout(250);const fading=await snap();assert.ok(fading.envelopeGain>0&&fading.envelopeGain<1);
await p.getByRole('button',{name:'TEST SWIPE →',exact:true}).click();await p.waitForTimeout(100);const resumed=await snap();assert.equal(resumed.swipeStarts,1);assert.equal(resumed.musicState,'PLAYING');assert.ok(resumed.envelopeGain>.99);assert.ok(resumed.swipePosition>fading.swipePosition);assert.equal(await p.evaluate(()=>window.__ASCII__.audio.swipe===window.firstSwipe),true);
await p.waitForTimeout(5000);const stopped=await snap();assert.equal(stopped.musicState,'STOPPED');assert.ok(Math.abs(stopped.bgmGain-.35)<.01);
await p.getByRole('button',{name:'TEST SWIPE ←',exact:true}).click();assert.equal((await snap()).swipeStarts,2);assert.ok((await snap()).swipePosition>=.75&&(await snap()).swipePosition<1);assert.equal(await p.evaluate(()=>window.__ASCII__.audio.bgm===window.firstBgm),true);
// Natural EOF does not loop, even when movement keeps the inactivity clock alive.
await p.evaluate(async()=>{const a=window.__ASCII__.audio;await a.load('swipe','/ascii/audio/swipe.wav');a.playSwipe();});const naturalStarts=(await snap()).swipeStarts;
for(let i=0;i<11;i++){await p.waitForTimeout(220);await p.evaluate(()=>window.__ASCII__.audio.touchSwipe());}
await p.waitForTimeout(600);assert.equal((await snap()).swipePlaying,false);assert.equal((await snap()).swipeStarts,naturalStarts);
assert.deepEqual(errors,[]);await fs.writeFile('verification/ascii-continuous/results.json',JSON.stringify({continuous,fading,resumed,stopped,naturalEnd:true,errors},null,2));await b.close();console.log('10 swipes same source, 3s idle, .8s fade, cancel at same position, offset restart, EOF no loop, stable BGM: PASS');
