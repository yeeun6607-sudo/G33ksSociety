// Deterministic replay: translated/rotated hand photograph, real local MediaPipe WASM.
// "drop" withholds model outputs on sixteen of every eighteen moving frames.
import {chromium} from 'playwright';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const image=await sharp('verification/ascii/hand-fixture.jpg').extract({left:0,top:0,width:360,height:382}).resize(220,234).png().toBuffer();
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 await page.goto((process.env.TEST_URL||'http://127.0.0.1:5173')+'/?work=archive');
 const results=await page.evaluate(async encoded=>{
  const {HandCamera}=await import('/src/ascii/tracking.js'),{defaults}=await import('/src/ascii/config.js');
  const photo=await createImageBitmap(await(await fetch('data:image/png;base64,'+encoded)).blob());
  const canvas=new OffscreenCanvas(640,480),ctx=canvas.getContext('2d');
  const request=(worker,msg,transfer=[])=>new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data.type==='error'?reject(Error(data.message)):resolve(data);
   worker.onerror=reject;worker.postMessage(msg,transfer);
  });
  const runs=[];
  for(const drop of [false,true])for(const method of ['baseline','improved','hybrid']){
   const model=new Worker('/ascii/hand-worker.js'),hybrid=method==='hybrid',flow=hybrid?new Worker('/ascii/swipe-flow.worker.js'):null;
   const camera=new HandCamera(null,{...defaults.camera,method,mirrorX:false},()=>{},()=>{},()=>{});
   camera.lastDelivered=-Infinity;
   const records=[];let detected=0,workerMs=0,flowMs=0,frames=0;
   try{
    await request(model,{type:'init',...camera.modelOptions()});
    const frame=async(x,moving)=>{
     const t=++frames*35;
     ctx.fillStyle='#eee';ctx.fillRect(0,0,640,480);
     ctx.save();ctx.translate(x+110,237);ctx.rotate(moving?.025*Math.sin(frames*.27):0);ctx.drawImage(photo,-110,-117);ctx.restore();
     const bitmap=await createImageBitmap(canvas);
     const small=hybrid?await createImageBitmap(canvas,{resizeWidth:144,resizeHeight:108}):null;
     const [d,f]=await Promise.all([request(model,{type:'frame',bitmap,time:t},[bitmap]),hybrid?request(flow,{type:'frame',bitmap:small,time:t},[small]):null]);
     workerMs+=d.inferenceMs;flowMs+=f?.ms||0;
     if(drop&&moving&&frames%18>=2)d.landmarks=[];
     detected+=Number(!!d.landmarks.length);
     if(d.landmarks.length&&flow)flow.postMessage({type:'anchor',time:t,landmarks:d.landmarks});
     const n=camera.motion.accepted;
     if(d.landmarks.length||!f?.observation)camera.deliver(d);
     if(f?.observation)camera.deliver({time:t,observation:f.observation,landmarks:[],handedness:[]});
     if(camera.motion.accepted>n)records.push({direction:camera.motion.diagnostic.direction,t});
    };
    const steps=5,start=100,stride=35;
    for(let j=0;j<8;j++)await frame(start,false);
    const stationary=records.length,delays=[];
    let correct=0,duplicate=0,wrong=0;
    for(let i=0;i<20;i++){
     const first=records.length,sign=i%2?-1:1,base=i%2?start+steps*stride:start,t0=frames*35;
     for(let j=1;j<=steps;j++)await frame(base+sign*j*stride,true);
     const events=records.slice(first),good=events.filter(e=>e.direction===(sign>0?'RIGHT':'LEFT'));
     if(good.length){correct++;delays.push(good[0].t-t0);}
     wrong+=events.length-good.length;duplicate+=Math.max(0,good.length-1);
    }
    runs.push({method,drop,correct,missed:20-correct,duplicate,wrong,stationary,detected,frames,delayMs:delays.length?Math.round(delays.reduce((a,b)=>a+b,0)/delays.length):null,modelMs:+(workerMs/frames).toFixed(1),flowMs:+(flowMs/frames).toFixed(2)});
   }finally{model.terminate();flow?.terminate();}
  }
  return runs;
 },image.toString('base64'));
 console.table(results);
 for(const r of results){assert.equal(r.stationary,0);if(!r.drop||r.method==='hybrid'){assert.equal(r.correct,20);assert.equal(r.wrong+r.duplicate,0);}}
 assert.ok(results[5].correct>results[4].correct);
}finally{await browser.close();}
