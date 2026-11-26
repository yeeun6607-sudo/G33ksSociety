import {VideoMotion} from './videoMotion.js';

const detector=new VideoMotion();
let canvas,context,lastEpoch;
self.onmessage=({data})=>{
 if(data.type==='init'){self.postMessage({type:'ready'});return;}
 const {bitmap,time,epoch,region}=data;
 try{
  if(epoch!==lastEpoch){detector.reset();lastEpoch=epoch;}
  const start=performance.now(),{width,height}=bitmap;
  if(!canvas||canvas.width!==width||canvas.height!==height){
   canvas=new OffscreenCanvas(width,height);
   context=canvas.getContext('2d',{willReadFrequently:true});
  }
  context.drawImage(bitmap,0,0);
  const rgba=context.getImageData(0,0,width,height).data,gray=new Uint8Array(width*height);
  for(let i=0;i<gray.length;i++)gray[i]=(77*rgba[4*i]+150*rgba[4*i+1]+29*rgba[4*i+2])>>8;
  const result=detector.push(gray,width,height,time,region);
  self.postMessage({type:'motion',time,epoch,...result,ms:performance.now()-start});
 }catch(error){self.postMessage({type:'error',message:String(error.message||error)});}
 finally{bitmap.close();}
};
