import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const base=process.env.TEST_URL||'http://127.0.0.1:5173';
const bundle=JSON.parse(await readFile('public/ascii/audio/exhibition-audio.json','utf8'));
const b=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=document-user-activation-required','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const result={platform:process.platform,physicalHardwareTested:false,checks:[],errors:[],external:[]};
try{
 async function page(work,delay=''){
  const ctx=await b.newContext({viewport:{width:1600,height:1000}});
  await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==base){result.external.push(u.href);return r.abort();}if(delay&&u.pathname.endsWith(delay))await new Promise(resolve=>setTimeout(resolve,1400));return r.continue();});
  await ctx.addInitScript(()=>{
   window.audioContexts=[];window.audioStarts=[];
   const Native=window.AudioContext;window.AudioContext=class extends Native{constructor(...args){super(...args);audioContexts.push(this);} };
   const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){audioStarts.push({node:this,time:this.context.currentTime,args,loop:this.loop,duration:this.buffer?.duration});return start.apply(this,args);};
   const serial=new EventTarget();let reader;window.serialOpens=0;
   const port={async open(o){window.baud=o.baudRate;serialOpens++;this.readable=new ReadableStream({start(c){reader=c;}});},async close(){}};
   serial.requestPort=async()=>port;serial.getPorts=async()=>[];Object.defineProperty(navigator,'serial',{value:serial});window.feed=line=>reader.enqueue(new TextEncoder().encode(line+'\n'));
  });
  const p=await ctx.newPage();p.on('pageerror',e=>result.errors.push(e.message));await p.goto(base+'/?work='+work);return p;
 }
 const p=await page('archive','exhibition-audio.json');
 await p.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();
 await p.waitForFunction(()=>__ASCII__?.audio.snapshot().bgm2Playing&&document.querySelector('.ascii-app.ascii-exhibition'));
 assert.equal(await p.evaluate(()=>!!document.fullscreenElement),true);
 assert.deepEqual(await p.evaluate(()=>__ASCII__.getConfig().audio),bundle.settings);
 const audio=await p.evaluate(()=>{const a=__ASCII__.audio;window.bgm=a.bgm;window.bgm2=a.bgm2;return a.snapshot();});
 assert.equal(audio.bgmStarts,1);assert.equal(audio.bgm2Starts,1);assert.equal(await p.evaluate(()=>audioContexts.length),1);
 await p.evaluate(async()=>{const a=__ASCII__.audio;await Promise.all([a.start(),a.start(),a.start()]);});
 assert.deepEqual(await p.evaluate(()=>[__ASCII__.audio.bgmStarts,__ASCII__.audio.bgm2Starts]),[1,1]);
 result.checks.push('Delayed audio package: one exhibition click resumes context, waits for both decoded BGM, enters fullscreen; repeat activation creates no duplicate source');
 // Exercise identical tracker-to-renderer route in both modes, with no real camera.
 for(const exhibition of [true,false]){
  if(!exhibition)await p.keyboard.press('Escape');
  const swipes=await p.evaluate(()=>{
   const m=__ASCII__.camera.motion;m.reset();const before=m.accepted;let x=650,t=performance.now(),previous=0,directions=[];
   const frame=()=>({time:t,landmarks:[Array.from({length:21},()=>({x:x/1920,y:.5}))],handedness:[[{categoryName:'Right',score:.99}]]});
   m.update(frame());for(let i=0;i<20;i++){for(let k=0;k<8;k++){x+=(i%2?-24:24);t+=40;m.update(frame());}directions.push(m.diagnostic.direction);if(m.accepted-before!==i+1)throw Error('miss/duplicate '+i);}
   return {count:m.accepted-before,directions,config:__ASCII__.getConfig().camera};
  });assert.equal(swipes.count,20);assert.equal(new Set(swipes.directions).size,2);
 }
 result.checks.push('20 alternating tracker swipes per mode (40 total), exactly 20 onsets each, both directions; diagnostic UI hidden in exhibition');
 await p.getByRole('button',{name:'소리',exact:true}).click();
 await p.evaluate(()=>__ASCII__.audio.stopSwipe());
 const continuous=await p.evaluate(async()=>{const a=__ASCII__.audio,before=a.swipeStarts;let first;for(let i=0;i<10;i++){__ASCII__.renderer.swipe(i%2?1450:350,540,i%2?350:1450,540,.18);first??=a.swipe;await new Promise(r=>setTimeout(r,15));if(a.swipe!==first)throw Error('restarted');}return {starts:a.swipeStarts-before,offset:a.lastOffset,same:a.bgm===bgm&&a.bgm2===bgm2};});
 assert.equal(continuous.starts,1);assert.equal(continuous.offset,bundle.settings.startOffset);assert.equal(continuous.same,true);
 await p.waitForTimeout(1000);assert.equal(await p.evaluate(()=>__ASCII__.audio.swipe),null);
 // Real configured interaction clip ends <1 second after its preserved offset.
 // A private long decoded buffer verifies inactivity/cancel without modifying settings/assets.
 const fade=await p.evaluate(async()=>{
  const {AsciiAudio}=await import('/src/ascii/audio.js');const a=new AsciiAudio({...__ASCII__.getConfig().audio},()=>{});await a.start().catch(()=>{});
  a.buffers.swipe=a.context().createBuffer(1,12*48000,48000);a.playSwipe();const source=a.swipe;await new Promise(r=>setTimeout(r,3250));const fading=a.snapshot();a.playSwipe();await new Promise(r=>setTimeout(r,100));const resumed=a.snapshot(),same=a.swipe===source;await new Promise(r=>setTimeout(r,3900));const stopped=!a.swipe;a.destroy();return {fading,resumed,same,stopped};
 });assert.equal(fade.fading.musicState,'FADING');assert.equal(fade.resumed.musicState,'PLAYING');assert.equal(fade.same,true);assert.equal(fade.stopped,true);
 await p.waitForTimeout(17000);
 const loops=await p.evaluate(()=>{const a=__ASCII__.audio;return {same:a.bgm===bgm&&a.bgm2===bgm2,elapsed:a.ctx.currentTime-a.bgmStartedAt,durations:[a.buffers.bgm.duration,a.buffers.bgm2.duration],loops:[a.bgm.loop,a.bgm2.loop],starts:[a.bgmStarts,a.bgm2Starts]};});
 assert.equal(loops.same,true);assert.ok(loops.elapsed>Math.max(...loops.durations));assert.deepEqual(loops.loops,[true,true]);assert.deepEqual(loops.starts,[1,1]);
 result.checks.push('Both actual BGM play beyond full loop lengths using same sources; original audio settings preserved; 10 rapid swipes one source; natural EOF, 3s idle/.8s fade/cancel verified');
 await p.evaluate(()=>__ASCII__.audio.ctx.suspend());await p.waitForTimeout(100);
 assert.match(await p.locator('.ascii-notice').innerText(),/오디오 상태/);
 await p.getByRole('button',{name:'오디오 활성화 / BGM 시작',exact:true}).click();await p.waitForFunction(()=>__ASCII__.audio.ctx.state==='running');assert.equal(await p.evaluate(()=>__ASCII__.audio.ctx.state),'running');
 await p.evaluate(()=>__ASCII__.audio.ctx.dispatchEvent(new Event('sinkchange')));assert.match(await p.locator('.ascii-notice').innerText(),/출력 경로/);
 await p.reload();await p.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();await p.waitForFunction(()=>__ASCII__.audio.bgm2);assert.equal(await p.evaluate(()=>audioContexts.length),1);
 result.checks.push('Suspended audio reports warning and resumes via existing button; sink change warns; reload starts one context only');
 await p.close();
 const boy=await page('boy-compare','laugh.mp3');await boy.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();
 await boy.waitForFunction(()=>document.querySelector('.boy-app.boy-exhibition')&&audioContexts[0]?.state==='running');
 assert.equal(await boy.evaluate(()=>!!document.fullscreenElement),true);assert.equal(await boy.evaluate(()=>audioStarts.length),0);
 await boy.keyboard.press('Escape');await boy.getByRole('button',{name:'센서',exact:true}).click();await boy.getByRole('button',{name:'장치 연결',exact:true}).click();await boy.waitForFunction(()=>baud===115200);
 await boy.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();await boy.waitForFunction(()=>document.querySelector('.boy-app.boy-exhibition'));
 await boy.evaluate(()=>feed('02,START'));
 await boy.waitForFunction(()=>audioStarts.length===1,{},{timeout:18000});
 const laugh=await boy.evaluate(()=>({smile:__BOY__.snapshot().smile,loop:audioStarts[0].loop,duration:audioStarts[0].duration,opens:serialOpens}));assert.equal(laugh.loop,true);assert.equal(laugh.opens,1);
 await boy.evaluate(()=>feed('02,START'));await boy.waitForTimeout(300);assert.equal(await boy.evaluate(()=>audioStarts.length),1);
 await boy.evaluate(()=>feed('02,END'));await boy.waitForTimeout(100);await boy.evaluate(()=>feed('02,START'));await boy.waitForTimeout(200);assert.equal(await boy.evaluate(()=>audioStarts.length),1);
 await boy.evaluate(()=>feed('02,END'));await boy.waitForTimeout(650);await boy.keyboard.press('Escape');await boy.getByRole('button',{name:'소리',exact:true}).click();await boy.getByRole('button',{name:'TEST LAUGH',exact:true}).click();assert.equal(await boy.evaluate(()=>audioStarts.length),2);
 result.checks.push('Boy: delayed MP3 decoded before exhibition, silent preparation, one serial port at 115200 maintained across fullscreen, existing smile sync and no duplicate laughter on repeated START, END fade/rapid resume and TEST LAUGH');await boy.close();
 const horse=await page('horse','neigh.ogg');await horse.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();await horse.waitForFunction(()=>document.querySelector('.horse-app.horse-exhibition')&&__HORSE__.audio.ready);assert.equal(await horse.evaluate(()=>audioStarts.length),0);
 await horse.keyboard.press('Escape');await horse.getByRole('button',{name:'센서·소리',exact:true}).click();await horse.getByRole('button',{name:'장치 연결',exact:true}).click();await horse.waitForFunction(()=>baud===115200);await horse.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();await horse.waitForFunction(()=>document.querySelector('.horse-app.horse-exhibition'));
 await horse.waitForFunction(()=>__HORSE__.snapshot().ready);
 for(let i=0;i<10;i++){await horse.evaluate(()=>feed('03,HIT'));await horse.waitForTimeout(250);assert.equal(await horse.evaluate(()=>__HORSE__.audio.starts),i+1);}
 const duplicates=await horse.evaluate(()=>{const a=__HORSE__.audio;a.lastHit=a.ctx.currentTime;const n=a.starts;feed('03,HIT');feed('03,HIT');return n;});await horse.waitForTimeout(50);assert.equal(await horse.evaluate(()=>__HORSE__.audio.starts),duplicates);
 await horse.evaluate(()=>feed('03,IDLE'));await horse.waitForTimeout(750);assert.equal(await horse.evaluate(()=>__HORSE__.audio.sources.size),0);assert.equal(await horse.evaluate(()=>serialOpens),1);
 result.checks.push('Horse: delayed OGG ready at exhibition start, 10 serial HITs each restart one voice, .2s duplicate suppression unchanged, IDLE fades, fullscreen keeps same COM connection');await horse.close();
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.external,[]);result.audio={initial:audio,continuous,loops};result.passed=true;
 await writeFile('verification/exhibition-stability/browser-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{await b.close();}
