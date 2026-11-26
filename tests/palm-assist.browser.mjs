import {chromium} from 'playwright';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const source=await sharp('verification/ascii/hand-fixture.jpg').extract({left:0,top:0,width:360,height:382}).resize(220,234).png().toBuffer();
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();await page.goto(process.env.TEST_URL||'http://127.0.0.1:5173');
 const results=await page.evaluate(async(encoded)=>{
  const {HandMotion}=await import('/src/ascii/tracking.js'),{defaults}=await import('/src/ascii/config.js');
  const img=await createImageBitmap(await(await fetch('data:image/png;base64,'+encoded)).blob());
  const canvas=new OffscreenCanvas(640,480),ctx=canvas.getContext('2d');
  const runs=[];
  for(const drop of [false,true])for(const assist of [false,true]){
   const worker=new Worker('/ascii/hand-worker.js');const request=(msg,transfer=[])=>new Promise((resolve,reject)=>{worker.onmessage=({data})=>data.type==='error'?reject(Error(data.message)):resolve(data);worker.onerror=reject;worker.postMessage(msg,transfer);});
   try{await request({type:'init',threshold:.5});const motion=new HandMotion({...defaults.camera,mirrorX:false},()=>{});
    let recordedDirection;
    let t=0,measured=0,patches=0,ms=0,matched=0,extras=0,wrong=0;
    const frame=async(x,hide)=>{ctx.fillStyle='#eee';ctx.fillRect(0,0,640,480);ctx.drawImage(img,x,120);const bitmap=await createImageBitmap(canvas);const d=await request({type:'frame',bitmap,time:t+=40,assist,patchOnly:hide},[bitmap]);ms+=d.assistMs;measured+=Number(d.landmarks.length>0);patches+=Number(!!d.observation);const count=motion.accepted;motion.update(d);if(motion.accepted>count)recordedDirection=motion.diagnostic.direction;};
    for(let i=0;i<20;i++){
     const sign=i%2?-1:1,base=sign>0?110:250;
     for(let j=0;j<8;j++)await frame(base,false);
     const before=motion.accepted;
     for(let j=1;j<=4;j++)await frame(base+sign*35*j,drop);
     const n=motion.accepted-before;if(n){if(recordedDirection===(sign>0?'RIGHT':'LEFT'))matched++;else wrong++;extras+=n-1;}
    }
    runs.push({drop,assist,matched,extras,wrong,detectedFrames:measured,patchFrames:patches,assistMsPerFrame:ms/240,starts:motion.accepted});
   }finally{worker.terminate();}
  }
  return runs;
 },source.toString('base64'));console.table(results);
 await mkdir('verification/palm-assist',{recursive:true});await writeFile('verification/palm-assist/worker-comparison.json',JSON.stringify(results,null,2));
 assert.ok(results[3].matched>results[2].matched);assert.equal(results[3].wrong,0);assert.equal(results[3].extras,0);
}finally{await browser.close();}
