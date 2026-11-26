// Mac Chrome simulation: video frames only, no landmark injection or physical camera.
import {chromium} from 'playwright';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const photo=await sharp('verification/ascii/hand-fixture.jpg').extract({left:0,top:0,width:360,height:382}).resize(205,218).png().toBuffer();
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage(),errors=[],modelRequests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/\/ascii\/(mediapipe\/|hand-worker\.js)/.test(r.url()))modelRequests.push(r.url());});
 await page.addInitScript(async encoded=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   window.opens=(window.opens||0)+1;
   const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   // Drive the simulated camera independently of the page's ASCII render loop.
   const code=`let ctx,img,start=Infinity;
    onmessage=({data})=>{
     if(data.start){start=data.start;return;}
     ctx=data.canvas.getContext('2d');img=data.img;
     const draw=()=>{
      const elapsed=performance.timeOrigin+performance.now()-start;
      const phase=Math.min(20,Math.max(0,elapsed/180));
      ctx.fillStyle='#eee';ctx.fillRect(0,0,640,480);
      ctx.drawImage(img,120+165*(1-Math.abs(1-phase%2)),85);
     };
     draw();setInterval(draw,1000/60);
    };`;
   const worker=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
   const surface=canvas.transferControlToOffscreen(),bitmap=await createImageBitmap(img);
   worker.postMessage({canvas:surface,img:bitmap},[surface,bitmap]);
   window.startWave=delay=>{
    window.wave=performance.now()+delay;
    worker.postMessage({start:performance.timeOrigin+window.wave});
   };
   return canvas.captureStream(30);
  };
 },photo.toString('base64'));
 await page.goto((process.env.TEST_URL||'http://127.0.0.1:5173')+'/?work=archive');
 await page.getByRole('button',{name:'웹캠',exact:true}).click();
 const method=page.getByLabel('스와이프 감지 방식');
 await method.selectOption('video');
 const overlay=page.getByLabel('스와이프 실시간 진단');
 await overlay.getByText('INTERACTION TRIGGERED',{exact:true}).waitFor();
 await page.getByRole('button',{name:'첫 손짓 기록 시작'}).click();
 await page.getByRole('button',{name:'웹캠 연결 / 재연결'}).click();
 await page.waitForFunction(()=>window.__ASCII__?.camera.workerReady&&__ASCII__.camera.status.flowFps>0);
 await page.getByRole('button',{name:'비교 측정 시작'}).click();
 await page.evaluate(()=>{
  const cam=__ASCII__.camera,original=cam.videoResult.bind(cam);
  window.events=[];window.samples=[];
  cam.videoResult=data=>{
   original(data);
   window.samples.push([Math.round(data.time-window.wave),data.segment?.sign||data.reason]);
   if(data.segment?.onset)window.events.push({t:data.time,dir:cam.status.gesture.direction});
  };
  window.startWave(300);
 });
 await page.waitForFunction(()=>performance.now()-window.wave>3850);
 const results=await page.evaluate(()=>{
  const cam=__ASCII__.camera,expected=new Set();let duplicates=0,wrong=0;
  for(const {t,dir} of window.events){
   // A captured exposure can be presented one video frame after a reversal.
   const elapsed=t-window.wave;
   const i=[Math.floor(elapsed/180),Math.floor((elapsed-34)/180)].find(i=>i>=0&&i<20&&dir===(i%2?'RIGHT':'LEFT'));
   if(i===undefined)wrong++;
   else if(expected.has(i))duplicates++;
   else expected.add(i);
  }
  return {trace:expected.size!==20?window.samples:undefined,active:__ASCII__.snapshot().active,matched:expected.size,duplicates,wrong,trial:cam.trialResult(),fps:cam.status.flowFps,render:__ASCII__.renderer.snapshot().fps};
 });
 const trace=await page.evaluate(()=>{
  const t=__ASCII__.camera.trace;
  return {frames:t.frames,ready:t.readyAt-t.started,first:t.firstAccepted,marked:t.mark?.trigger,submitted:t.submitted};
 });
 console.log(JSON.stringify({...results,traceSummary:trace}));
 assert.ok(trace.frames>0&&trace.submitted.video>0&&trace.first.affected>0&&trace.first.latency>=0);
 assert.equal(trace.first.time,trace.marked.time);
 await page.getByRole('button',{name:'첫 손짓 완료',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'진단 기록 JSON 저장'}).click();
 const stream=await (await download).createReadStream();let json='';
 for await(const chunk of stream)json+=chunk;
 const log=JSON.parse(json);
 assert.ok(log.markedAttempt.end>=log.markedAttempt.start&&log.markedAttempt.frames>0);
 assert.equal(log.firstAccepted.effect,'APPLIED');assert.ok(log.recentDecisions.length<=240);
 assert.ok(results.active>0);assert.equal(results.matched,20);assert.equal(results.duplicates+results.wrong,0);
 assert.equal(results.trial.model,0);assert.equal(results.trial.LEFT,10);assert.equal(results.trial.RIGHT,10);
 assert.deepEqual(modelRequests,[]);
 await page.getByRole('button',{name:'측정 종료'}).click();
 await page.getByRole('button',{name:'실제로 20회 수행했음'}).click();
 await page.getByText('실제 손짓 20회 / 인식 20회',{exact:false}).waitFor();
 await method.selectOption('baseline');
 await page.waitForFunction(()=>__ASCII__.camera.workerReady&&__ASCII__.camera.status.inferenceFps>0);
 await method.selectOption('video');
 await page.waitForFunction(()=>__ASCII__.camera.workerReady&&__ASCII__.camera.status.inferenceFps===0);
 assert.equal(await page.evaluate(()=>window.opens),1);
 await page.getByRole('button',{name:'전시 시작 ↗'}).click();await method.waitFor({state:'hidden'});await overlay.waitFor({state:'hidden'});
 await page.evaluate(()=>{window.events=[];window.startWave(150);});
 await page.waitForFunction(()=>window.events.length>=4,null,{timeout:5000});
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
