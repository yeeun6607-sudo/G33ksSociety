import {chromium} from 'playwright';import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import sharp from 'sharp';import {cloneCompare} from '../src/boy/compare/config.js';
const base=process.env.TEST_URL||'http://127.0.0.1:4173';await mkdir('verification/boy-datamosh',{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[],shots={};
const cropDiff=async(a,b,region)=>{const x=await sharp(a).extract(region).removeAlpha().raw().toBuffer(),y=await sharp(b).extract(region).removeAlpha().raw().toBuffer();let sum=0,changed=0,max=0;for(let i=0;i<x.length;i++){sum+=Math.abs(x[i]-y[i]);max=Math.max(max,Math.abs(x[i]-y[i]));if(x[i]!==y[i])changed++;}return {mean:sum/x.length,changed:changed/x.length,max};};
try{
 for(const variant of ['off','on','warp','both','clipped']){
  const config=cloneCompare();config.compare.datamosh=['on','both','clipped'].includes(variant)?config.compare.datamosh:0;config.compare.rearWarp=['warp','both','clipped'].includes(variant)?config.compare.rearWarp:0;if(variant==='clipped')config.compare.moshSpill=0;
  const c=await browser.newContext({viewport:{width:1600,height:1000}});await c.addInitScript(config=>{localStorage.setItem('g33ks.boy.compare.settings.v1',JSON.stringify(config));let t=0,id=0,callbacks=new Map();window.requestAnimationFrame=cb=>{callbacks.set(++id,cb);return id;};window.cancelAnimationFrame=id=>callbacks.delete(id);window.__step=n=>{for(let i=0;i<n;i++){t+=1000/60;const batch=[...callbacks.values()];callbacks.clear();for(const cb of batch)cb(t);}};},config);
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/?work=boy-compare&mode=exhibit');await p.waitForFunction(()=>window.__BOY__&&!document.querySelector('.boy-loading'),null,{polling:50});
  const save=async name=>{const bytes=Buffer.from(await p.locator('canvas').evaluate(c=>c.toDataURL().split(',')[1]),'base64');await writeFile(`verification/boy-datamosh/${variant}-${name}.png`,bytes);return bytes;};
  await p.evaluate(()=>window.__step(30));const idle=await save('idle');await p.keyboard.press('Digit4');await p.evaluate(()=>window.__step(270));const mid=await save('mid');const diagnostic=await p.evaluate(()=>window.__BOY__.renderer());assert.equal(await p.locator('canvas').evaluate(c=>c.getContext('webgl').getError()),0);
  await p.evaluate(()=>window.__step(310));const end=await save('end');assert.equal(await p.evaluate(()=>window.__BOY__.renderer().mosh),0);
  await p.keyboard.press('Digit5');await p.evaluate(()=>window.__step(60));const release=await save('release');if(['on','both','clipped'].includes(variant))assert.ok(await p.evaluate(()=>window.__BOY__.renderer().mosh)>0);await p.evaluate(()=>window.__step(600));assert.deepEqual(await save('restored'),idle);
  shots[variant]={idle,mid,end,release,diagnostic};await c.close();
 }
 assert.deepEqual(shots.on.idle,shots.off.idle);assert.deepEqual(shots.on.end,shots.off.end);
 const rear=await cropDiff(shots.on.mid,shots.off.mid,{left:640,top:170,width:200,height:340});
 const face=await cropDiff(shots.on.mid,shots.off.mid,{left:1020,top:430,width:250,height:280});
 const body=await cropDiff(shots.on.mid,shots.off.mid,{left:620,top:800,width:180,height:240});
 assert.ok(rear.mean>2);assert.ok(face.mean<25,'facial expression remains readable under the continuous texture field');assert.ok(body.mean>.5);assert.ok(body.changed>.25);
 const crown=await cropDiff(shots.on.mid,shots.off.mid,{left:980,top:140,width:180,height:180});const neck=await cropDiff(shots.on.mid,shots.off.mid,{left:820,top:570,width:130,height:170});assert.ok(crown.mean>.5&&neck.mean>.5,'texture must connect crown, neck and shoulder instead of an isolated rear mask');
 const front=await cropDiff(shots.on.mid,shots.off.mid,{left:1060,top:930,width:35,height:100});assert.ok(front.mean<25,'fine surface damage retains torso tones');
 let artificialColors=0;
 for(const region of [{left:640,top:170,width:200,height:340},{left:620,top:800,width:180,height:240}]){
  const pixels=await sharp(shots.both.mid).extract(region).removeAlpha().raw().toBuffer();
  for(let i=0;i<pixels.length;i+=3){const [r,g,b]=pixels.subarray(i,i+3);if((g>r+12||b>g+12)&&Math.max(r,g,b)-Math.min(r,g,b)>35)artificialColors++;}
 }
 assert.equal(artificialColors,0,'rear texture must retain the warm photographic palette');
 const releaseDiff=await cropDiff(shots.on.release,shots.off.release,{left:650,top:200,width:550,height:800});assert.ok(releaseDiff.mean>1);
 for(const region of [{left:80,top:0,width:250,height:1080},{left:1550,top:0,width:300,height:1080}]){const bytes=await sharp(shots.on.mid).extract(region).removeAlpha().raw().toBuffer();assert.equal(bytes.some(v=>v!==0),false);}
 const warped=await cropDiff(shots.warp.mid,shots.off.mid,{left:550,top:100,width:400,height:650});
 const before=await sharp(shots.off.mid).removeAlpha().raw().toBuffer(),after=await sharp(shots.warp.mid).removeAlpha().raw().toBuffer();let silhouettePixels=0;
 for(let y=100;y<750;y++)for(let x=550;x<950;x++){const i=(y*1920+x)*3;const a=before[i]+before[i+1]+before[i+2],b=after[i]+after[i+1]+after[i+2];if((a===0&&b>30)||(b===0&&a>30))silhouettePixels++;}
 assert.ok(silhouettePixels>100,'rear geometry must change the actual silhouette');assert.ok(warped.mean>1);
 for(const region of [{left:80,top:0,width:250,height:1080},{left:1550,top:0,width:300,height:1080}]){assert.equal((await sharp(shots.both.mid).extract(region).removeAlpha().raw().toBuffer()).some(v=>v!==0),false);}
 const clipped=await sharp(shots.clipped.mid).removeAlpha().raw().toBuffer(),extended=await sharp(shots.both.mid).removeAlpha().raw().toBuffer();
 let spillPixels=0,maxSpillDistance=0;
 for(let y=100;y<550;y++){
  let edge=950;for(let x=350;x<950;x++){const i=(y*1920+x)*3;if(clipped[i]+clipped[i+1]+clipped[i+2]>30){edge=x;break;}}
  if(edge===950)continue;
  for(let x=350;x<edge-1;x++){const i=(y*1920+x)*3;if(extended[i]+extended[i+1]+extended[i+2]>30){spillPixels++;maxSpillDistance=Math.max(maxSpillDistance,edge-x);}}
 }
 assert.ok(spillPixels>500,'hair packets must visibly occupy the black margin behind the head');assert.ok(maxSpillDistance>20&&maxSpillDistance<240);
 assert.deepEqual(shots.both.idle,shots.clipped.idle);assert.deepEqual(shots.both.end,shots.clipped.end);
 assert.deepEqual(errors,[]);const result={crown,neck,spillPixels,maxSpillDistance,rear,face,body,front,artificialColors,releaseDiff,warped,silhouettePixels,diagnostic:shots.on.diagnostic,idleAndEndUnchanged:true,releaseUsesSameEffect:true,restoredExactly:true,backgroundRGB:[0,0,0],errors};await writeFile('verification/boy-datamosh/results.json',JSON.stringify(result,null,2));console.log('PASS continuous original-color packet texture over crown/neck/body, sparse silhouette fragments, far black background and exact restore',JSON.stringify(result));
}finally{await browser.close();}
