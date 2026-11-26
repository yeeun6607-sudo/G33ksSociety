import {chromium} from 'playwright';import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const b=await chromium.launch({channel:'chrome',headless:true});
async function open(platform){const p=await b.newPage();await p.addInitScript(platform=>Object.defineProperty(navigator,'platform',{get:()=>platform}),platform);await p.goto('http://127.0.0.1:5173/?work=horse');await p.waitForFunction(()=>window.__HORSE__?.audio.buffers.neigh&&window.__HORSE__.snapshot().ready);return p;}
const p=await open('MacIntel');const errors=[];p.on('pageerror',e=>errors.push(e.message));const snap=()=>p.evaluate(()=>window.__HORSE__.snapshot());
assert.equal(await p.evaluate(()=>window.__HORSE__.getConfig().input.keyboardTests),true);
await p.keyboard.press('h');await p.waitForTimeout(250);assert.equal((await snap()).count,1);assert.equal(await p.evaluate(()=>window.__HORSE__.audio.starts),1);
await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyH',repeat:true})));await p.waitForTimeout(50);assert.equal((await snap()).count,1);
await p.keyboard.press('6');await p.keyboard.press('7');assert.equal((await snap()).count,1);
await p.getByRole('button',{name:'전시 시작 ↗'}).click();await p.waitForTimeout(200);assert.equal(await p.evaluate(()=>!!document.fullscreenElement),true);assert.equal((await snap()).count,1);assert.equal(await p.evaluate(()=>window.__HORSE__.audio.ctx.state),'running');
await p.keyboard.press('h');await p.waitForTimeout(250);assert.equal((await snap()).count,2);
await p.keyboard.press('r');assert.equal((await snap()).state,'RELEASE');
await p.keyboard.press('Escape');await p.getByRole('button',{name:'센서·소리'}).click();
await p.getByRole('checkbox',{name:'H/R 키보드 테스트 (전체 화면 포함)'}).uncheck();await p.keyboard.press('h');assert.equal((await snap()).count,2);
await p.evaluate(()=>window.__HORSE__.renderer.clear());await p.waitForTimeout(160);await p.getByRole('button',{name:/TEST HIT/}).click();assert.equal((await snap()).count,1);
await p.waitForTimeout(150);
const coalesce=await p.evaluate(()=>{const h=window.__HORSE__;h.renderer.clear();h.router.last=null;h.input.receive('03,HIT');h.input.dispatch('HIT','keyboard');const once=h.snapshot().count;h.input.receive('03,HIT');const twice=h.snapshot().count;h.input.receive('03,IDLE');return {once,twice,state:h.snapshot().state,suppressed:h.router.suppressed};});assert.equal(coalesce.once,1);assert.equal(coalesce.twice,2);assert.equal(coalesce.state,'RELEASE');
const windows=await open('Win32');assert.equal(await windows.evaluate(()=>window.__HORSE__.getConfig().input.keyboardTests),false);await windows.keyboard.press('h');assert.equal(await windows.evaluate(()=>window.__HORSE__.snapshot().count),0);
assert.deepEqual(errors,[]);await fs.writeFile('verification/horse-input/results.json',JSON.stringify({macDevelopment:true,fullscreenKeys:true,repeatIgnored:true,numericIgnored:true,windowsDefaultOff:true,coalesce,errors},null,2));await b.close();console.log('H/R, fullscreen/audio, setting, numeric/repeat ignored, cross-route coalescing, Windows default: PASS');
