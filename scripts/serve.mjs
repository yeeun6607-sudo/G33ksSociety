// Offline exhibition server. No npm packages or network access required at runtime.
import http from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url)).replace(/[\\/]$/, ''),port=Number(process.env.PORT)||4173;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.wasm':'application/wasm','.task':'application/octet-stream','.mp4':'video/mp4','.webm':'video/webm','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4','.txt':'text/plain; charset=utf-8'};
try{await stat(resolve(root,'index.html'));}catch{console.error('dist/index.html이 없습니다. 먼저 npm run build를 실행하세요.');process.exit(1);}
http.createServer(async(req,res)=>{
 try{
  if(req.url==='/health.json'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({app:'g33ks-chapter1',instance:process.env.G33KS_INSTANCE||'legacy',pid:process.pid}));return;}
  let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  // Serve the Pages build locally too, without changing legacy exhibition URLs.
  if(pathname.startsWith('/G33ksSociety/'))pathname=pathname.slice('/G33ksSociety'.length);
  const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  const info=await stat(file);if(!info.isFile()){res.writeHead(404).end();return;}
  const headers={'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
  let start=0,end=info.size-1,status=200;
  if(req.headers.range){
   const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
   if(match&&(match[1]||match[2])){
    if(!match[1])start=Math.max(0,info.size-Number(match[2]));
    else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
   }
   if(!match||(!match[1]&&!match[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=info.size){res.writeHead(416,{...headers,'Content-Range':`bytes */${info.size}`}).end();return;}
   status=206;headers['Content-Range']=`bytes ${start}-${end}/${info.size}`;
  }
  headers['Content-Length']=Math.max(0,end-start+1);res.writeHead(status,headers);
  if(req.method==='HEAD'||!info.size){res.end();return;}
  const stream=createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
 }catch{if(!res.headersSent)res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}).end('File not found');else res.destroy();}
}).on('error',e=>{console.error(e.code==='EADDRINUSE'?`포트 ${port}을 사용 중입니다. 기존 전시 서버를 확인하거나 PORT를 변경하세요.`:e.message);process.exitCode=1;}).listen(port,'127.0.0.1',()=>console.log(`\n01 ASCII SWIPE\nStudio:      http://localhost:${port}/\nExhibition:  http://localhost:${port}/?mode=exhibit\nBoy studio: http://localhost:${port}/?work=boy-compare\nBoy show:   http://localhost:${port}/?work=boy-compare&mode=exhibit\nHorse studio: http://localhost:${port}/?work=horse\nHorse show:   http://localhost:${port}/?work=horse&mode=exhibit\nStop: Ctrl+C\n`));
