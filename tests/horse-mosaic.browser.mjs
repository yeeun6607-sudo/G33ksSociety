import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1600,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:5173/?work=horse');
await page.waitForFunction(()=>window.__HORSE__?.snapshot().ready);
await page.waitForTimeout(800);
const result=await page.evaluate(async()=>{
 const r=window.__HORSE__.renderer;
 const a=r.mosaic.ctx.getImageData(0,0,1920,1080).data;
 const before=Array.from(a);
 await new Promise(resolve=>setTimeout(resolve,1200));
 const b=r.mosaic.ctx.getImageData(0,0,1920,1080).data;
 let opaque=true,changed=0,black=0;
 for(let i=0;i<b.length;i+=4){if(b[i+3]!==255)opaque=false;if(b[i]!==before[i])changed++;if(b[i]+b[i+1]+b[i+2]===0)black++;}
 const config=structuredClone(r.config);config.mosaic.size=96;r.setConfig(config);
 return {opaque,changed,black,state:r.snapshot().state,size:r.config.mosaic.size};
});
assert.ok(result.opaque);assert.ok(result.changed>0);assert.equal(result.black,0);assert.equal(result.state,'IDLE');
await page.evaluate(()=>{const r=window.__HORSE__.renderer; const c=structuredClone(r.config);c.mosaic.size=48;r.setConfig(c);});
const data=await page.locator('.horse-stage canvas').evaluate(c=>c.toDataURL().split(',')[1]);
await fs.writeFile('verification/horse-mosaic/idle.png',Buffer.from(data,'base64'));
await page.screenshot({path:'verification/horse-mosaic/studio.png'});
assert.deepEqual(errors,[]);
await fs.writeFile('verification/horse-mosaic/results.json',JSON.stringify(result,null,2));
await browser.close();console.log(result);
