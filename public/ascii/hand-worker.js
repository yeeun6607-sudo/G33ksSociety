/* MediaPipe inference lives here so its synchronous WASM work never blocks rendering. */
importScripts(new URL('./mediapipe/vision_bundle.js',self.location.href).href);
importScripts(new URL('./palm-motion.js',self.location.href).href);
let detector, surface, context;
const palm=new self.PalmMotion();
function sample(bitmap){
 const width=144,height=Math.max(16,Math.round(width*bitmap.height/bitmap.width));
 if(!surface||surface.height!==height){surface=new OffscreenCanvas(width,height);context=surface.getContext('2d',{willReadFrequently:true});}
 context.drawImage(bitmap,0,0,width,height);
 const rgba=context.getImageData(0,0,width,height).data,gray=new Uint8Array(width*height);
 for(let i=0;i<gray.length;i++)gray[i]=(rgba[4*i]*77+rgba[4*i+1]*150+rgba[4*i+2]*29)>>8;
 return gray;
}
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){
   const files=await Vision.FilesetResolver.forVisionTasks(new URL('./mediapipe/wasm',self.location.href).href);
   detector=await Vision.HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('./mediapipe/hand_landmarker.task',self.location.href).href,delegate:'CPU'},canvas:new OffscreenCanvas(640,480),runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:data.threshold,minHandPresenceConfidence:data.presence??data.threshold,minTrackingConfidence:data.overlap??data.threshold});
   self.postMessage({type:'ready'});
  }else if(data.type==='config'&&detector){await detector.setOptions({minHandDetectionConfidence:data.threshold,minHandPresenceConfidence:data.presence??data.threshold,minTrackingConfidence:data.overlap??data.threshold});self.postMessage({type:'configured'});
  }else if(data.type==='frame'){
   const begin=performance.now();try{if(!detector)throw new Error('손 추적 모델이 아직 준비되지 않았습니다.');const infer=!data.patchOnly;
    const result=infer?detector.detectForVideo(data.bitmap,data.time):{landmarks:[],handedness:[]};
    const inferenceMs=performance.now()-begin;
    let observation=null;
    if(data.assist){const gray=sample(data.bitmap);
     if(result.landmarks.length)palm.observe(gray,surface.width,surface.height,result.landmarks,data.time);
     else observation=palm.match(gray,surface.width,surface.height,data.time);
    }else palm.anchor=null;
    self.postMessage({type:'result',epoch:data.epoch,landmarks:result.landmarks,handedness:result.handedness,time:data.time,inferenceMs,infer,observation,canAssist:!!palm.anchor&&data.time-palm.anchor.time<360,assistMs:performance.now()-begin-inferenceMs});}finally{data.bitmap.close();}
  }else if(data.type==='close'){detector?.close();self.close();}
 }catch(e){self.postMessage({type:'error',message:String(e.message||e)});}
};
