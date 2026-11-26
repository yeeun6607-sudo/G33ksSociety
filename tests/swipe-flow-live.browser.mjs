// Wall-clock replay through the real UI, camera pump and two asynchronous workers.
// The camera stream is a generated moving photograph, not a physical USB device.
import {chromium} from 'playwright';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const encoded=(await sharp('verification/ascii/hand-fixture.jpg').extract({left:0,top:0,width:360,height:382}).resize(220,234).png().toBuffer()).toString('base64');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
 const page=await browser.newPage();
 await page.addInitScript(encoded=>{
  const RealWorker=window.Worker;
  window.Worker=class extends RealWorker{
   constructor(url,...options){
    super(url,...options);
    if(String(url).endsWith('/hand-worker.js')){
     this.addEventListener('message',event=>{
      if(event.data.type!=='result'||!window.waveStart||event.data.time<window.waveStart)return;
      if(Math.floor((event.data.time-window.waveStart)/110)%5!==0)event.data.landmarks=[];
     });
    }
   }
  };
  navigator.mediaDevices.getUserMedia=async()=>{
   const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   const ctx=canvas.getContext('2d');
   function draw(){
    const t=performance.now(),stroke=window.waveStart?Math.max(0,(t-window.waveStart)/185):0;
    const pos=Math.min(stroke,20)%2;
    ctx.fillStyle='#eee';ctx.fillRect(0,0,640,480);
    ctx.drawImage(img,100+180*(pos<1?pos:2-pos),120);
    requestAnimationFrame(draw);
   }
   draw();return canvas.captureStream(30);
  };
 },encoded);
 await page.goto((process.env.TEST_URL||'http://127.0.0.1:5173')+'/?work=archive');
 await page.getByRole('button',{name:'웹캠',exact:true}).click();
 await page.getByRole('button',{name:'웹캠 연결 / 재연결'}).click();
 await page.waitForFunction(()=>window.__ASCII__?.camera.status.state==='TRACKING');
 const selector=page.getByLabel('스와이프 감지 방식');
 for(const mode of ['baseline','improved','hybrid']){
  await selector.selectOption(mode);
  await page.waitForFunction(m=>__ASCII__.camera.config.method===m,mode);
  await page.waitForTimeout(300);
  await page.getByRole('button',{name:'비교 측정 시작'}).click();
  await page.evaluate(()=>{
   const camera=__ASCII__.camera;
   if(!window.startTimes){
    const deliver=camera.deliver.bind(camera);
    camera.deliver=data=>{
     const count=camera.motion.accepted;deliver(data);
     if(camera.motion.accepted>count)window.startTimes.push({t:performance.now(),direction:camera.motion.diagnostic.direction});
    };
   }
   window.startTimes=[];window.waveStart=performance.now()+160;
  });
  await page.waitForTimeout(4020);
  const scores=await page.evaluate(()=>{
   const used=new Set(),latencies=[];let wrong=0,duplicate=0;
   for(const event of window.startTimes){
    const elapsed=event.t-window.waveStart,index=Math.floor(elapsed/185);
    if(index<0||index>=20||event.direction!==(index%2?'RIGHT':'LEFT')){wrong++;continue;}
    if(used.has(index))duplicate++;
    else{used.add(index);latencies.push(elapsed-index*185);}
   }
   window.waveStart=null;
   return {matched:used.size,wrong,duplicate,meanDelay:latencies.reduce((v,n)=>v+n,0)/(latencies.length||1)};
  });
  console.log(mode,scores);
  await page.getByRole('button',{name:'측정 종료'}).click();
  await page.getByLabel('실제 손짓 수').fill('20');
  await page.getByLabel('반대 방향 인식 수').fill(String(scores.wrong));
  await page.getByLabel('관찰 중복 수').fill(String(scores.duplicate));
 }
 const summaries=await page.locator('.ascii-note').filter({hasText:'관찰 중복'}).allTextContents();
 console.log(JSON.stringify(summaries,null,2));
 assert.equal(summaries.length,3);
 const hybrid=summaries.find(s=>s.includes('하이브리드'));
 assert.ok(hybrid.includes('실제 손짓 20회'));
 assert.match(hybrid,/영상 보조 [1-9]\d*회/);
 assert.ok(Number(hybrid.match(/인식 (\d+)회/)[1])>=15);
 await page.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();
 await selector.waitFor({state:'hidden',timeout:15000});
 assert.ok(await page.evaluate(()=>__ASCII__.camera.connected));
 await page.evaluate(()=>{window.startTimes=[];window.waveStart=performance.now()+120;});
 await page.waitForFunction(()=>window.startTimes.length>=4,null,{timeout:5000});
}finally{await browser.close();}
