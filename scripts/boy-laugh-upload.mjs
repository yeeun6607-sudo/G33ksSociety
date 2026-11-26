import {mkdir, writeFile, rename, readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const directory=fileURLToPath(new URL('../public/boy/audio/',import.meta.url));
async function replace(name,data){
 const tmp=join(directory,randomUUID()+'.tmp');
 await writeFile(tmp,data);
 await rename(tmp,join(directory,name));
}
export function boyLaughUpload(){
 return {name:'boy-laugh-upload',configureServer(server){
  // Uploaded files may appear after Vite indexes public/. Read this small,
  // fixed set directly so a new recording works without reloading exhibits.
  const media=new Map([['/laugh.mp3','audio/mpeg'],['/laugh.wav','audio/wav'],['/manifest.json','application/json']]);
  server.middlewares.use('/boy/audio',async(req,res,next)=>{
   const path=req.url.split('?')[0], type=media.get(path);
   if(!type||!['GET','HEAD'].includes(req.method))return next();
   try{
    const bytes=await readFile(join(directory,path.slice(1)));
    res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'});
    res.end(req.method==='HEAD'?undefined:bytes);
   }catch(error){res.writeHead(error.code==='ENOENT'?404:500).end();}
  });
  server.middlewares.use('/__boy/laugh',async(req,res)=>{
   try{
    const origin=new URL(req.headers.origin||'about:blank');
    if(req.method!=='POST'||!['localhost','127.0.0.1'].includes(origin.hostname)||origin.host!==req.headers.host){res.writeHead(403).end();return;}
    const type=req.headers['content-type'];
    if(!['audio/wav','audio/mpeg'].includes(type)){res.writeHead(415).end();return;}
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>32*1024*1024){res.writeHead(413).end();return;}chunks.push(chunk);}
    const file=type==='audio/wav'?'laugh.wav':'laugh.mp3';
    await mkdir(directory,{recursive:true});
    await replace(file,Buffer.concat(chunks));
    await replace('manifest.json',JSON.stringify({file}));
    res.writeHead(204).end();
   }catch{res.writeHead(500).end();}
  });
 }};
}
