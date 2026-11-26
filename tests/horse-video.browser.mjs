import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const base=process.env.TEST_URL||'http://127.0.0.1:4173',out='verification/horse-video';
const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const results=[],errors=[],external=[];
try{
 const c=await b.newContext({viewport:{width:1600,height:1000}});
 await c.route('**/*',route=>{if(['localhost','127.0.0.1'].includes(new URL(route.request().url()).hostname))route.continue();else{external.push(route.request().url());route.abort();}});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/?work=horse');await p.waitForFunction(()=>window.__HORSE__?.snapshot().ready);
 const snap=()=>p.evaluate(()=>__HORSE__.snapshot());
 let s=await snap();assert.equal(s.width,1920);assert.equal(s.height,1080);assert.ok(s.duration>6&&s.duration<6.1);assert.equal(s.videoPaused,false);
 await p.waitForTimeout(1400);assert.ok((await snap()).frameCount>20);results.push('Provided 1920×1080, 6.04s video autoplays locally');
 await p.getByRole('button',{name:'영상·샘플',exact:true}).click();await p.getByRole('button',{name:'영상 일시정지',exact:true}).click();await p.waitForTimeout(150);
 const proof=await p.evaluate(()=>{
  const r=__HORSE__.renderer;r.clear();r.draw();const before=r.ctx.getImageData(0,0,1920,1080).data;
  for(let i=0;i<6;i++)r.hit();r.model.advance(performance.now()+600);r.draw();
  const after=r.ctx.getImageData(0,0,1920,1080).data,rear=Math.round(r.rect.x+r.rect.w);
  let foregroundChanged=0,trailChanged=0,backgroundChanged=0;
  for(let y=0;y<1080;y++)for(let x=0;x<1920;x++){const i=(y*1920+x)*4;if(before[i]===after[i]&&before[i+1]===after[i+1]&&before[i+2]===after[i+2])continue;if(x<rear)foregroundChanged++;else{trailChanged++;if(y<440)backgroundChanged++;}}
  const visited=new Set();let exact=0,bad=0;
  for(const row of r.samples.rows){const y=Math.round(r.rect.y+row.y*r.rect.scale);if(visited.has(y)||y>=1080)continue;visited.add(y);const a=r.ctx.getImageData(rear+10,y,1,1).data;if(a[0]===255&&a[1]===255&&a[2]===255)continue;const z=r.ctx.getImageData(rear+400,y,1,1).data;for(let i=0;i<3;i++)if(a[i]!==row.rgb[i]||a[i]!==z[i])bad++;exact++;}
  return{foregroundChanged,trailChanged,backgroundChanged,exact,bad,rows:r.samples.rows.length};
 });
 assert.equal(proof.foregroundChanged,0);assert.equal(proof.backgroundChanged,0);assert.ok(proof.trailChanged>30000);assert.equal(proof.bad,0);assert.ok(proof.exact>80);assert.ok(proof.rows<900);results.push('Frozen-frame comparison: unchanged horse, background excluded, original RGB in parallel trails');
 const png=await p.locator('.horse-stage canvas').evaluate(c=>c.toDataURL().split(',')[1]);await writeFile(`${out}/hit.png`,Buffer.from(png,'base64'));
 await p.getByRole('button',{name:'영상 재생',exact:true}).click();let prior=await snap();await p.waitForTimeout(700);s=await snap();assert.ok(s.frameCount>prior.frameCount);assert.equal(s.count,6);
 await p.getByRole('button',{name:/TEST IDLE/}).click();const length=(await snap()).length,frame=(await snap()).frameCount;await p.waitForTimeout(900);s=await snap();assert.ok(s.length<length&&s.length>0);assert.ok(s.frameCount>frame);await p.waitForFunction(()=>__HORSE__.snapshot().state==='IDLE');assert.equal((await snap()).videoPaused,false);results.push('Video continues during HIT accumulation and IDLE contraction');
 prior=await snap();await p.waitForTimeout(6500);s=await snap();assert.ok(s.loopCount>prior.loopCount);assert.ok(s.frameCount-prior.frameCount>90);results.push('Full video loop continues without replacing the last decoded frame with black');
 await p.getByRole('button',{name:'스트레칭',exact:true}).click();await p.getByRole('spinbutton',{name:'Stretch Length 값',exact:true}).fill('460');await p.reload();await p.waitForFunction(()=>window.__HORSE__?.snapshot().ready);assert.equal(await p.getByRole('spinbutton',{name:'Stretch Length 값',exact:true}).inputValue(),'460');
 await p.getByRole('button',{name:'영상·샘플',exact:true}).click();await p.getByLabel('말 영상 교체 ↑').setInputFiles({name:'invalid.mp4',mimeType:'video/mp4',buffer:Buffer.from('not a video')});await p.waitForTimeout(250);assert.equal((await snap()).ready,true);assert.equal((await snap()).videoPaused,false);
 await p.getByLabel('말 영상 교체 ↑').setInputFiles('public/horse/stretch-source.mp4');await p.getByRole('status').filter({hasText:'미디어와 설정'}).waitFor();await p.reload();await p.waitForFunction(()=>window.__HORSE__?.snapshot().ready);assert.ok(await p.evaluate(()=>__HORSE__.renderer.video.src.startsWith('blob:')));await p.getByRole('button',{name:'영상·샘플',exact:true}).click();await p.getByRole('button',{name:'제공 영상·기본 설정 복원',exact:true}).click();await p.waitForFunction(()=>__HORSE__.renderer.video.src.endsWith('/horse/stretch-source.mp4'));results.push('Controls saved; video upload persists; bad upload preserves current playback; source restore works');
 await p.getByRole('button',{name:'영상 일시정지',exact:true}).click();await p.waitForTimeout(100);await p.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();await p.waitForFunction(()=>!__HORSE__.snapshot().videoPaused);assert.equal(await p.locator('.admin-bar').count(),0);await p.keyboard.press('h');assert.equal((await snap()).count,0);await p.keyboard.press('Digit6');assert.equal((await snap()).count,1);await p.keyboard.press('Digit7');assert.equal((await snap()).state,'RELEASE');results.push('Exhibition resumes paused preview and retains hardware HIT/IDLE with UI hidden');
 await p.screenshot({path:`${out}/exhibition.png`});await p.keyboard.press('Escape');await p.getByRole('link',{name:'1-1 ASCII SWIPE',exact:true}).click();await p.waitForFunction(()=>window.__ASCII__?.snapshot()?.ready);assert.equal(await p.evaluate(()=>!!window.__HORSE__),false);results.push('Shared navigation remains intact and video renderer is disposed on exit');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await writeFile(`${out}/results.json`,JSON.stringify({passed:true,results,proof,lastPlayback:s,errors,external},null,2));console.log(results);
}finally{await b.close();}
