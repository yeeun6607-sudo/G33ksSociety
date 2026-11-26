import {chromium} from 'playwright';import fs from 'node:fs/promises';import assert from 'node:assert/strict';import sharp from 'sharp';
const b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage({viewport:{width:1920,height:1080}});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:5173/?work=horse');await p.waitForFunction(()=>window.__HORSE__?.snapshot().ready);
const snap=()=>p.evaluate(()=>window.__HORSE__.snapshot());
const shot=async name=>{const d=await p.locator('.horse-stage canvas').evaluate(c=>c.toDataURL().split(',')[1]);await fs.writeFile(`verification/horse-twelve/${name}.png`,Buffer.from(d,'base64'));};
await shot('idle');await p.waitForFunction(()=>window.__HORSE__.snapshot().loopCount>=1,{},{timeout:12000});assert.equal((await snap()).captureCount,0);
await p.evaluate(()=>{const r=window.__HORSE__.renderer;r.hit();const a=r.texture.getContext('2d').getImageData(0,0,r.texture.width,r.texture.height).data,b=r.live.getContext('2d').getImageData(0,0,r.live.width,r.live.height).data;window.captureExact=a.every((v,i)=>v===b[i]);window.originalTiles=r.tiles;});
assert.equal(await p.evaluate(()=>window.captureExact),true);const results=[];
for(let i=1;i<=12;i++){
 if(i>1)await p.getByRole('button',{name:/TEST HIT/}).click();await p.waitForTimeout(460);
 const s=await p.evaluate(()=>{const r=window.__HORSE__.renderer;return {...r.snapshot(),sameTiles:r.tiles===window.originalTiles,rearCount:r.tiles.filter(t=>t.rear).length,rearMoved:r.tiles.filter(t=>t.rear).every(t=>Math.hypot(t.current.x-t.home.x,t.current.y-t.home.y)>1),coords:r.tiles.map(t=>[t.current.x,t.current.y,t.current.a])};});
 assert.ok(s.rearCount>0);assert.ok(s.rearMoved,`rear moved ${i}`);assert.ok(s.sameTiles);assert.equal(s.captureCount,1);results.push(s);await shot(`state-${i}`);
}
assert.equal(new Set(results.map(s=>s.state)).size,12);assert.equal(new Set(results.map(s=>JSON.stringify(s.coords))).size,12);
await p.getByRole('button',{name:/TEST IDLE/}).click();await p.waitForTimeout(100);assert.equal((await snap()).state,'RELEASE');await p.waitForTimeout(2600);assert.equal((await snap()).state,'ORIGINAL');assert.equal((await snap()).fragments,0);await shot('restored');
const t=(await snap()).mediaTime;await p.waitForTimeout(300);assert.notEqual((await snap()).mediaTime,t);assert.equal((await snap()).rect.x+(await snap()).rect.w,1920);
await p.getByRole('button',{name:/TEST HIT/}).click();assert.equal((await snap()).captureCount,2);await p.getByRole('button',{name:/TEST IDLE/}).click();await p.waitForTimeout(300);await p.getByRole('button',{name:/TEST HIT/}).click();assert.equal((await snap()).captureCount,2);assert.notEqual((await snap()).state,'RELEASE');
assert.deepEqual(errors,[]);await fs.writeFile('verification/horse-twelve/results.json',JSON.stringify({results,errors},null,2));await b.close();
const images=[];for(let i=1;i<=12;i++)images.push({input:await sharp(`verification/horse-twelve/state-${i}.png`).resize(384,216).png().toBuffer(),left:((i-1)%4)*384,top:Math.floor((i-1)/4)*216});await sharp({create:{width:1536,height:648,channels:3,background:'#ddd'}}).composite(images).png().toFile('verification/horse-twelve/contact.png');console.log('12 structures, rear movement, single capture, looping MP4, fade return and interruption: PASS');
