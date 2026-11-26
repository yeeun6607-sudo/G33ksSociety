// Production Pages smoke test. Requests are served through Playwright routing;
// no development server or listening socket is started.
import {chromium} from 'playwright';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist'),base='/G33ksSociety/',origin='https://pages.test';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp4':'video/mp4','.png':'image/png','.wav':'audio/wav','.ogg':'audio/ogg','.mp3':'audio/mpeg','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2'};
try{
 const context=await browser.newContext({viewport:{width:1280,height:900}}),bad=[],errors=[];
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.protocol==='blob:'||u.protocol==='data:')return route.continue();
  if(u.origin!==origin)return route.abort();
  if(!u.pathname.startsWith(base)){bad.push(u.pathname);return route.fulfill({status:404,body:'outside base'});}
  const path=resolve(root,decodeURIComponent(u.pathname.slice(base.length))||'index.html');
  if(!path.startsWith(root+'/'))return route.fulfill({status:403,body:''});
  try{const info=await stat(path),range=route.request().headers().range;let bytes=await readFile(path);const headers={'content-type':types[extname(path)]||'application/octet-stream','accept-ranges':'bytes'};
   if(range){const m=/bytes=(\d+)-(\d*)/.exec(range);if(m){const start=Number(m[1]),end=m[2]?Math.min(Number(m[2]),info.size-1):info.size-1;headers['content-range']=`bytes ${start}-${end}/${info.size}`;bytes=bytes.subarray(start,end+1);return route.fulfill({status:206,headers,body:bytes});}}
   return route.fulfill({status:200,headers,body:bytes});
  }catch{bad.push(u.pathname);return route.fulfill({status:404,body:'missing'});}
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 for(const [work,global,title]of [['archive','__ASCII__','1-1'],['boy-compare','__BOY__','1-2'],['horse','__HORSE__','1-3']]){
  await page.goto(`${origin}${base}?work=${work}`);
  await page.waitForFunction(key=>Boolean(window[key]),global,{timeout:45000});
  await page.waitForFunction(()=>!document.querySelector('.ascii-loading,.boy-loading,.horse-loading'),null,{timeout:45000});
  assert.ok((await page.locator('.admin-bar a[aria-current="page"]').innerText()).includes(title));
  assert.ok(await page.locator('canvas').count()>0);
  assert.equal(await page.locator('.ascii-error,.horse-error').count(),0);
  console.log('PASS Pages chapter',title,'media initialization and selected navigation');
 }
 assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);console.log('PASS no missing or root-relative requests, no uncaught errors; no server started');
}finally{await browser.close();}
