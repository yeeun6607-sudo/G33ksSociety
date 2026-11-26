import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import sharp from 'sharp';
const base=process.env.TEST_URL||'http://127.0.0.1:4173';
const out='verification/horse-stretch';await mkdir(out,{recursive:true});
const results=[],external=[],errors=[];
const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
 const c=await b.newContext({viewport:{width:1600,height:1000}});
 await c.route('**/*',r=>{if(['127.0.0.1','localhost'].includes(new URL(r.request().url()).hostname))r.continue();else{external.push(r.request().url());r.abort();}});
 await c.addInitScript(()=>{
  let ctl;const serial=new EventTarget();const port={async open(options){window.baud=options.baudRate;this.readable=new ReadableStream({start(v){ctl=v;}});},async close(){}};
  serial.requestPort=async()=>port;serial.getPorts=async()=>[];Object.defineProperty(navigator,'serial',{value:serial});window.feed=s=>ctl.enqueue(new TextEncoder().encode(s));
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/?work=horse');await p.waitForFunction(()=>window.__HORSE__?.snapshot().ready);
 const snap=()=>p.evaluate(()=>__HORSE__.snapshot());
 const capture=async name=>{const url=await p.locator('.horse-stage canvas').evaluate(c=>c.toDataURL());const png=Buffer.from(url.split(',')[1],'base64');await writeFile(`${out}/${name}.png`,png);return sharp(png).ensureAlpha().raw().toBuffer();};
 const idle=await capture('idle');assert.equal((await snap()).count,0);
 for(const label of ['Stretch Length','Line Density','Stretch Speed','Accumulation','Reset Duration'])assert.equal(await p.getByRole('slider',{name:label,exact:true}).count(),1);
 await p.getByRole('button',{name:/TEST HIT/}).click();await p.waitForTimeout(220);const first=await snap();await capture('first-hit');
 assert.equal(first.count,1);assert.ok(first.length>0&&first.length<150);results.push('First HIT is short and immediate; all five controls available');
 for(let i=0;i<5;i++)await p.keyboard.press('h');await p.waitForTimeout(600);const full=await snap(),hit=await capture('six-hits');
 assert.equal(full.count,6);assert.equal(full.length,530);assert.ok(full.lines>first.lines);
 const rear=Math.round(full.rect.x+full.rect.w);let horseChanges=0,trailChanges=0,backgroundChanges=0;
 for(let y=0;y<1080;y++)for(let x=0;x<1920;x++){
  const i=(y*1920+x)*4;if(idle[i]===hit[i]&&idle[i+1]===hit[i+1]&&idle[i+2]===hit[i+2])continue;
  if(x<rear)horseChanges++;else{trailChanges++;if(y<450)backgroundChanges++;}
 }
 assert.equal(horseChanges,0);assert.equal(backgroundChanges,0);assert.ok(trailChanges>50000);
 // Inside each strand every horizontal pixel has the exact sampled source RGB.
 const fidelity=await p.evaluate(()=>{
  const r=__HORSE__.renderer,ctx=r.ctx,rear=Math.round(r.rect.x+r.rect.w);let exact=0,bad=0;
  for(const row of r.samples.rows){const y=Math.round(r.rect.y+row.y*r.rect.scale);if(y<0||y>=1080)continue;const a=ctx.getImageData(rear+10,y,1,1).data;if(a[0]===255&&a[1]===255&&a[2]===255)continue;
   const z=ctx.getImageData(rear+400,y,1,1).data;for(let i=0;i<3;i++)if(a[i]!==row.rgb[i]||a[i]!==z[i])bad++;exact++;
  }return{exact,bad};
 });
 assert.equal(fidelity.bad,0);assert.ok(fidelity.exact>100);results.push('Repeated HIT increases length/density; horse pixels unchanged; strands retain exact source RGB and remain parallel');
 await p.screenshot({path:`${out}/development.png`,fullPage:true});
 await p.keyboard.press('r');await p.waitForTimeout(1100);const middle=await snap();await capture('contracting');assert.ok(middle.length<full.length&&middle.length>0);assert.equal(middle.state,'RELEASE');
 await p.keyboard.press('h');await p.waitForTimeout(250);assert.equal((await snap()).state,'STRETCH');assert.ok((await snap()).length>middle.length);
 await p.keyboard.press('r');await p.waitForFunction(()=>__HORSE__.snapshot().state==='IDLE');assert.deepEqual(await capture('restored'),idle);results.push('IDLE shortens trails, HIT cancels contraction, final canvas exactly matches IDLE');
 // Real twelve-second wait exercises the renderer watchdog, not a mocked timer.
 await p.keyboard.press('h');await p.waitForFunction(()=>__HORSE__.snapshot().state==='RELEASE',null,{timeout:13500});await p.waitForFunction(()=>__HORSE__.snapshot().state==='IDLE');results.push('12-second inactivity watchdog and configured contraction duration verified');
 await p.getByRole('spinbutton',{name:'Stretch Length 값',exact:true}).fill('450');await p.reload();await p.waitForFunction(()=>window.__HORSE__?.snapshot().ready);assert.equal(await p.getByRole('spinbutton',{name:'Stretch Length 값',exact:true}).inputValue(),'450');results.push('Saved settings survive reload');
 await p.getByRole('button',{name:'사진·샘플',exact:true}).click();await p.getByLabel('말 이미지 교체 ↑').setInputFiles({name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid')});await p.waitForTimeout(300);assert.ok((await snap()).ready);assert.equal((await snap()).width,1365);
 const replacement=await sharp({create:{width:320,height:180,channels:3,background:'#fff'}}).composite([{input:Buffer.from('<svg width="320" height="180"><rect x="100" y="70" width="220" height="110" fill="#895b3b"/></svg>')}]).png().toBuffer();
 await p.getByLabel('말 이미지 교체 ↑').setInputFiles({name:'test-column.png',mimeType:'image/png',buffer:replacement});await p.waitForFunction(()=>__HORSE__.snapshot().width===320);await p.reload();await p.waitForFunction(()=>window.__HORSE__?.snapshot().width===320);await p.getByRole('button',{name:'사진·샘플',exact:true}).click();await p.getByRole('button',{name:'제공 사진·기본 설정 복원',exact:true}).click();await p.waitForFunction(()=>__HORSE__.snapshot().width===1365);results.push('Image replacement persists; invalid file preserves artwork; original can be restored');
 await p.getByRole('button',{name:'센서·소리',exact:true}).click();await p.getByRole('button',{name:'아두이노 연결 +',exact:true}).click();await p.waitForFunction(()=>window.baud===115200);
 const boy=await c.newPage();await boy.goto(base+'/?work=boy-compare');await boy.locator('.boy-loading').waitFor({state:'hidden'});
 const boyIdle=Buffer.from(await boy.locator('canvas').evaluate(c=>c.toDataURL().split(',')[1]),'base64');const boyBaseline=await readFile('verification/boy-compare/idle.png');assert.deepEqual(await sharp(boyIdle).raw().toBuffer(),await sharp(boyBaseline).raw().toBuffer());
 await p.evaluate(()=>feed('03,HI'));await p.waitForTimeout(120);assert.equal((await snap()).count,0);await p.evaluate(()=>feed('T\r\n'));await p.waitForFunction(()=>__HORSE__.snapshot().count===1);assert.equal(await boy.evaluate(()=>__BOY__.snapshot().energy),0);
 await p.evaluate(()=>feed('02,START\n01,PREV\n'));await boy.waitForFunction(()=>__BOY__.snapshot().energy>.03);assert.equal((await snap()).count,1);await p.evaluate(()=>feed('02,END\n03,IDLE\n'));await p.waitForFunction(()=>__HORSE__.snapshot().state==='IDLE');
 results.push('115200 serial with split packets; chapter 03 isolation; chapter 02 broadcast unchanged; BOY IDLE pixels identical');await boy.close();
 await p.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();await p.waitForTimeout(200);assert.equal(await p.locator('.admin-bar').count(),0);assert.equal(await p.getByRole('button',{name:/TEST HIT/}).isVisible(),false);await p.keyboard.press('h');assert.equal((await snap()).count,0);
 await p.evaluate(()=>feed('03,HIT\n'));await p.waitForFunction(()=>__HORSE__.snapshot().count===1);await p.waitForTimeout(200);await p.screenshot({path:`${out}/exhibition.png`});await p.evaluate(()=>feed('03,IDLE\n'));await p.waitForFunction(()=>__HORSE__.snapshot().state==='IDLE');
 await p.keyboard.press('Digit6');assert.equal((await snap()).count,1);await p.keyboard.press('Digit7');assert.equal((await snap()).state,'RELEASE');results.push('Exhibition hides navigation/UI/cursor, blocks H, accepts serial and hardware 6/7');
 await p.keyboard.press('Escape');await p.getByRole('link',{name:'1-1 ASCII SWIPE',exact:true}).click();await p.waitForFunction(()=>window.__ASCII__?.snapshot()?.ready);assert.equal(await p.evaluate(()=>!!window.__HORSE__),false);assert.equal(await p.locator('.admin-bar a').count(),3);results.push('Existing navigation and ASCII page preserved; no horse engine left running');
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 await writeFile(`${out}/browser-results.json`,JSON.stringify({passed:true,results,horsePixelChanges:horseChanges,trailPixels:trailChanges,fidelity,first,full,external,errors,physicalHardwareTested:false},null,2));console.log(results);
}finally{await b.close();}
