import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const b=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=document-user-activation-required']});
const base=process.env.TEST_URL||'http://127.0.0.1:5173',results=[];
try{
 for(const [work,path,root] of [['archive','/ascii/audio/exhibition-audio.json','ascii'],['boy-compare','/boy/audio/laugh.mp3','boy'],['horse','/horse/neigh.ogg','horse']]){
  const c=await b.newContext();let fail=true,requests=0;
  await c.route('**'+path,async route=>{requests++;if(fail)await route.fulfill({status:503,body:'temporarily unavailable'});else await route.continue();});
  const p=await c.newPage();await p.goto(base+'/?work='+work);await p.waitForTimeout(400);
  await p.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();
  await p.locator('.'+root+'-notice').waitFor();assert.equal(await p.locator('.'+root+'-exhibition').count(),0);
  fail=false;await p.getByRole('button',{name:'전시 시작 ↗',exact:true}).click();await p.locator('.'+root+'-exhibition').waitFor();
  assert.ok(requests>=2);results.push({work,failedStartKeepsAdmin:true,nextClickRecovers:true,requests});await c.close();
 }
 await writeFile('verification/exhibition-stability/audio-recovery.json',JSON.stringify({passed:true,results},null,2));console.log(results);
}finally{await b.close();}
