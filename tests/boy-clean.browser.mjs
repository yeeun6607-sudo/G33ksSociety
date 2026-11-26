import {chromium} from 'playwright';import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome'});const results=[],errors=[];
try{const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));const urls=[];page.on('request',r=>{if(r.url().includes('clean.png'))urls.push(r.url());});await page.goto('http://127.0.0.1:5173/?work=boy-compare');await page.locator('.boy-loading').waitFor({state:'hidden'});
assert.ok(urls.some(u=>u.endsWith('/boy_neutral_clean.png')));assert.ok(urls.some(u=>u.endsWith('/boy_smile_clean.png')));
const proof=await page.evaluate(async()=>{
 const {CompareRenderer}=await import('/src/boy/compare/renderer.js');const {prepareImage}=await import('/src/boy/storage.js');
 const config=__BOY__.getConfig();config.compare.markers=false;
 const canvas=document.createElement('canvas'),r=new CompareRenderer(canvas,config,()=>{},m=>{if(m)throw Error(m);});
 await r.load('neutral','/boy/boy_neutral_clean.png');await r.load('laugh','/boy/boy_smile_clean.png');
 const flags={...r.nativeAlpha},placement=structuredClone(config.portraits);
 r.draw();const original=canvas.toDataURL();r.model.handle('START');for(let i=0;i<660;i++)r.model.update(1/60);r.draw();const smile=r.model.smile;
 r.model.handle('END');for(let i=0;i<900;i++)r.model.update(1/60);r.draw();const restored=canvas.toDataURL()===original;
 // Gray half-alpha is intentionally a colour the old chroma key removed.
 const fixture=document.createElement('canvas');fixture.width=64;fixture.height=64;fixture.getContext('2d').fillStyle='rgba(100,100,100,.5)';fixture.getContext('2d').fillRect(0,0,64,64);
 await r.load('neutral',fixture.toDataURL());r.draw();const rgb=new Uint8Array(4);r.gl.readPixels(960,540,1,1,r.gl.RGBA,r.gl.UNSIGNED_BYTE,rgb);
 const raw=await(await fetch('/boy/boy_neutral_clean.png')).blob();const converted=await prepareImage(new File([raw],'alpha.png',{type:'image/png'}));const bitmap=await createImageBitmap(converted),probe=document.createElement('canvas');probe.width=bitmap.width;probe.height=bitmap.height;probe.getContext('2d').drawImage(bitmap,0,0);const corner=probe.getContext('2d').getImageData(0,0,1,1).data[3];bitmap.close();
 r.destroy();return{flags,smile,restored,rgba:[...rgb],uploadType:converted.type,corner,placement};
});
assert.deepEqual(proof.flags,{neutral:true,laugh:true});assert.equal(proof.smile,1);assert.equal(proof.restored,true);assert.ok(proof.rgba[0]>=48&&proof.rgba[0]<=51);assert.equal(proof.uploadType,'image/png');assert.equal(proof.corner,0);
results.push('New PNGs loaded with native alpha; gray/partial alpha bypasses chroma key and alpha threshold');results.push('Premultiplied filtering produces expected 50/255 gray from half-transparent 100/255 gray');results.push('Original smile timing and END restore neutral exactly');results.push('PNG upload remains PNG with transparent corner');assert.deepEqual(errors,[]);
await writeFile('verification/boy-clean/results.json',JSON.stringify({passed:true,results,proof,errors},null,2));console.log(results);
}finally{await browser.close();}
