import {publicAsset} from '../paths.js';
import {atCameraEdge,continuesEdge,shortHorizontal} from './edgeSwipe.js';
import {measuredForce} from './continuousForce.js';
import {effectResult} from './swipeTrace.js';
import {videoRegion} from './videoMotion.js';
function palmCenters(result,c){
 return result.landmarks.map((points,index)=>{
  let x=0,y=0;
  for(const joint of [0,5,9,13,17]){x+=points[joint].x/5;y+=points[joint].y/5;}
  return {x:(c.mirrorX?1-x:x)*1920,y:(c.mirrorY?1-y:y)*1080,
   scale:Math.hypot((points[9].x-points[0].x)*1920,(points[9].y-points[0].y)*1080),
   category:result.handedness[index]?.[0]};
 });
}
export class HandMotion{
 constructor(config,onSwipe){this.config=config;this.onSwipe=onSwipe;this.previous=new Map();this.edgeStrokes=new Map();this.paths=[];this.distance=0;this.nextId=0;this.accepted=0;this.diagnostic={reason:'손 감지 대기'};}
 reset(){this.edgeStrokes.clear();this.previous.clear();this.paths=[];this.displayHands=[];this.diagnostic={reason:'손 감지 대기',accepted:this.accepted};}
 update(result){
  const now=result.time,c=this.config,minDistance=c.minDistance??12,minSpeed=c.minSpeed??55,windowMs=c.swipeWindow??220,cooldown=c.cooldown??120;
  const detections=result.palms||palmCenters(result,c);
  // Only one observation source is admitted per frame. Both share track IDs,
  // the gesture latch and the continuous renderer path across handoffs.
  const patch=!detections.length&&result.observation;
  if(patch)detections.push({x:(c.mirrorX?1-patch.x:patch.x)*1920,y:(c.mirrorY?1-patch.y:patch.y)*1080,scale:0});
  // Preserve a short missing detection, but never connect a distant/new hand.
  // Handedness is a classification, not an identity (two Right labels are valid).
  const edges=[];
  for(let i=0;i<detections.length;i++)for(const [id,p]of this.previous){
   const dt=now-p.time,d=detections[i],distance=Math.hypot(d.x-p.rawX,d.y-p.rawY);
   const predicted=Math.hypot(d.x-(p.rawX+p.vx*dt/1000),d.y-(p.rawY+p.vy*dt/1000));
   const shapeOK=!p.scale||!d.scale||Math.abs(Math.log(d.scale/p.scale))<.65;
   const moving=Math.hypot(p.vx,p.vy)>400;
   // A recovered fast hand must agree with its recent measured velocity and
   // palm scale. Distance alone cannot reconnect a distant/new hand.
   const recovered=p.missed&&dt<=150&&p.misses<=3&&shapeOK&&(distance<180||(moving&&distance<600&&predicted<120));
   const continuous=!p.missed&&shapeOK&&(distance<600||(moving&&distance<900&&predicted<120));
   if(dt>0&&dt<220&&(recovered||continuous||(patch&&this.previous.size===1&&distance<650)))edges.push({i,id,d:Math.min(distance,predicted+60)});
  }
  edges.sort((a,b)=>a.d-b.d);const matches=new Map(),used=new Set();for(const e of edges)if(!matches.has(e.i)&&!used.has(e.id)){matches.set(e.i,e.id);used.add(e.id);}
  const next=new Map(),hands=[];
  for(let i=0;i<detections.length;i++){
   const d=detections[i],id=matches.has(i)?matches.get(i):++this.nextId,prev=this.previous.get(id);let x=d.x,y=d.y,speed=0,dx=0,dy=0;
   let stroke=prev?.stroke||{active:false,lastOnset:-Infinity,lastMotion:now,origin:{x,y,time:now},emitted:{x,y,time:now},history:[]};
   let reason='추적 시작 · 이동 대기',travel=0,direction=stroke.direction||'',cooldownLeft=0,onset=false;
   let rawVx=0,rawVy=0,averageSpeed=0,considered=false,affected,appliedAt,interval=0;
   let horizontal=false,forceAnchor,short;
   let joined=false;
   const continuous=c.method==='continuous';
   let code=prev?'CONTINUING':this.previous.size?'UNMATCHED TRACK':'FIRST COORDINATE';
   if(prev){
    const seconds=(now-prev.time)/1000;
    rawVx=(d.x-prev.rawX)/seconds;rawVy=(d.y-prev.rawY)/seconds;
    const rawSpeed=Math.hypot(rawVx,rawVy);
    // The saved smoothing remains the stationary limit. At speed, reduce its
    // lag; frame-time normalization makes 8/24/30 Hz behave consistently.
    const smoothing=Math.pow(c.smoothing,seconds*24)/(1+Math.pow(rawSpeed/900,2));
    x=prev.x*smoothing+x*(1-smoothing);y=prev.y*smoothing+y*(1-smoothing);dx=x-prev.x;dy=y-prev.y;
    const step=Math.hypot(dx,dy),dt=(now-prev.time)/1000;speed=step/dt;
    if(speed>=minSpeed*.5)stroke.lastMotion=now;
    if(now-stroke.lastMotion>120)stroke.active=false;
    stroke.history.push({x:prev.x,y:prev.y,time:prev.time});
    stroke.history=stroke.history.filter(p=>now-p.time<=windowMs).slice(-32);
    // Track an extremum: a deliberate reversal can begin immediately without
    // waiting for the whole previous gesture's travel to cancel out.
    if(stroke.active){
     const positive=stroke.direction==='RIGHT'||stroke.direction==='DOWN',axis=['RIGHT','LEFT'].includes(stroke.direction)?'x':'y';
     if((positive?1:-1)*({x,y}[axis]-stroke.origin[axis])>=0)stroke.origin={x,y,time:now};
    }else{
     const first=stroke.history[0]||{x:prev.x,y:prev.y,time:prev.time};
     stroke.origin=first;
     // Measure from departure, excluding dwell at the same position.
     for(const point of stroke.history){
      if(Math.hypot(point.x-first.x,point.y-first.y)>1.5)break;
      stroke.origin=point;
     }
    }
    if(now-stroke.origin.time>windowMs)stroke.origin=stroke.history[0]||{x:prev.x,y:prev.y,time:prev.time};
    // Read this measured segment independently of the longer gesture window.
    // Never infer a reversal from a model/flow position correction or a missing frame.
    const pairStart=patch?.from;
    let from;
    if(pairStart && pairStart.time>=prev.time){
     from={x:(c.mirrorX?1-pairStart.x:pairStart.x)*1920,y:(c.mirrorY?1-pairStart.y:pairStart.y)*1080,time:pairStart.time};
    }else if(!prev.missed && !!patch===!!prev.fromPatch){
     from={x:prev.rawX,y:prev.rawY,time:prev.time};
    }
    if(!patch && prev.fromPatch){
     // Absolute landmark correction after relative flow is not a measured
     // reversal. Keep the active direction but start its next segment here.
     stroke.origin={x,y,time:now};stroke.emitted=stroke.origin;stroke.history=[];
    }
    if(from)short=shortHorizontal(from,{x:d.x,y:d.y,time:now},stroke.active?stroke.direction:null,c);
    const useShort=short?.valid && (!stroke.active || short.opposite);
    const origin=useShort?from:stroke.origin;
    const vx=(useShort?d.x:x)-origin.x,vy=(useShort?d.y:y)-origin.y;
    travel=Math.hypot(vx,vy);const elapsed=now-origin.time,average=elapsed>0?travel/(elapsed/1000):0;
    direction=useShort?short.direction:Math.abs(vx)>=Math.abs(vy)?(vx>=0?'RIGHT':'LEFT'):(vy>=0?'DOWN':'UP');
    averageSpeed=average;interval=elapsed;
    horizontal=(Math.abs(vx)>=1.5&&Math.abs(vx)>=Math.abs(vy))||(Math.abs(dx)>=1.5&&Math.abs(dx)>=Math.abs(dy));
    cooldownLeft=Math.max(0,cooldown-(now-stroke.lastOnset));
    const reversal=stroke.active&&direction!==stroke.direction&&(travel>=minDistance||useShort);
    const opposite=stroke.active&&((stroke.direction==='LEFT'&&direction==='RIGHT')||(stroke.direction==='RIGHT'&&direction==='LEFT')||(stroke.direction==='UP'&&direction==='DOWN')||(stroke.direction==='DOWN'&&direction==='UP'));
    // A clear fast return stroke is new input, not a repeated onset. Weak
    // direction jitter must still satisfy the configured cooldown.
    if(opposite&&travel>=Math.max(36,minDistance*2)&&average>=600&&dx*vx+dy*vy>0)cooldownLeft=0;
    if(useShort && short.opposite && (short.edge || Math.abs(rawVx)>=800 || prev.vx*rawVx>0))cooldownLeft=0;
    // A brief occlusion can assign a fresh cursor ID. Carry only a matching
    // same-direction decision across it, never a position for the renderer.
    const side=d.x<960?'left':'right';
    const prior=this.edgeStrokes.get(side);
    if(short?.valid && short.edge && !stroke.active && detections.length===1 && continuesEdge(prior,id,d,direction,now)){
     Object.assign(stroke,{active:true,direction,lastOnset:prior.lastOnset,emitted:from,origin:{x,y,time:now}});
     joined=true;code='CONTINUING';
    }
    const requiredTravel=useShort?0:minDistance;
    const candidate=!stroke.active||reversal;
    const pairOverlap=pairStart && pairStart.time<prev.time;
    const disagreesWithFlow=patch && short?.direction && direction!==short.direction;
    if(candidate && (pairOverlap || disagreesWithFlow)){
     considered=true;code=pairOverlap?'OVERLAPPING FLOW PAIR':'INCONSISTENT FLOW DIRECTION';reason=code;
    }else if(candidate){
     considered=travel>=1.5;
     code=elapsed>windowMs?'WINDOW EXPIRED':travel<requiredTravel?'INSUFFICIENT DISTANCE':average<minSpeed?'INSUFFICIENT SPEED':cooldownLeft>0?'COOLDOWN':'ACCEPTED';
     reason=elapsed>windowMs?'판정 시간 초과':travel<requiredTravel?'최소 이동 거리 미달':average<minSpeed?'최소 속도 미달':cooldownLeft>0?'쿨다운 중':'스와이프 인식';
     if(reason==='스와이프 인식'){
      if(patch)this.patchStarts=(this.patchStarts||0)+1;
      // Time the visible direction change from its first sampled movement.
      const axis=['RIGHT','LEFT'].includes(direction)?'x':'y',sign=['RIGHT','DOWN'].includes(direction)?1:-1;
      let edge={x,y,time:now};
      for(let j=stroke.history.length-1;j>=0;j--){const before=stroke.history[j];if((edge[axis]-before[axis])*sign<1.5)break;edge=before;}
      this.onsetTime=useShort?from.time:edge.time;
      stroke.active=true;stroke.direction=direction;stroke.lastOnset=now;stroke.emitted=origin;stroke.origin={x,y,time:now};this.accepted++;onset=true;
     }
    }else reason='인식한 스와이프 추적 중';
    // Retain the legacy stroke path for sound in continuous mode.
    if(stroke.active&&(!reversal||onset)){
     const from=stroke.emitted,delta=Math.hypot(x-from.x,y-from.y),seconds=(now-from.time)/1000;
     if(delta>=1.5&&seconds>0&&seconds<=.25){if(continuous)this.onSoundStroke?.(from.x,from.y,x,y,seconds);
      else {affected=this.onSwipe(from.x,from.y,x,y,seconds);appliedAt=performance.now();}this.distance+=delta;stroke.emitted={x,y,time:now};}
     else if(seconds>.25)stroke.emitted={x,y,time:now};
    }
    if(short?.edge && stroke.active && stroke.direction===short.direction && detections.length===1){
     this.edgeStrokes.set(side,{id,x:d.x,y:d.y,time:now,direction:stroke.direction,lastOnset:stroke.lastOnset});
    }
    if(continuous){
     const edgeSegment=short?.valid && short.edge;
     const force=measuredForce(prev,d,now,patch,edgeSegment?{...c,regionWidth:1}:c);
     forceAnchor=force.anchor;
     if(force.segment){affected=this.onSwipe(...force.segment);appliedAt=performance.now();}
    }
   }
   this.onDecision?.({source:patch?'flow':'model',time:now,track:id,hand:patch?undefined:result.landmarks.length,
    horizontal,candidate:considered,decision:onset?'ACCEPTED':code==='CONTINUING'?'CONTINUING':code==='FIRST COORDINATE'?'WAITING':'REJECTED',
    events:short?.events?.length?short.events:!prev&&atCameraEdge(x)?['EDGE SAMPLE']:undefined,
    evidenceReason:joined?'SAME STROKE AFTER GAP':short?.reason,
    code,direction:prev&&(travel>=1.5||stroke.active)?(stroke.active&&!onset&&!considered?stroke.direction:direction):null,
    evidence:!!prev&&Math.hypot(dx,dy)>=1.5,dx,dy,travel,speed,averageSpeed,interval,cooldownLeft,
    affected,appliedAt,detectedAt:onset?this.onsetTime:prev?.time});
   next.set(id,{x,y,firstTime:prev?.firstTime??now,forceAnchor,fromPatch:!!patch,rawX:d.x,rawY:d.y,vx:rawVx,vy:rawVy,scale:d.scale||prev?.scale,time:now,stroke,missed:false,misses:0});hands.push({source:patch?'patch':'landmark',measured:true,rawX:d.x,rawY:d.y,x,y,speed,dx,dy,distance:this.distance,score:d.category?.score||0,side:d.category?.categoryName||'',id});this.paths.push({x,y,time:now,id});
   if(i===0)this.diagnostic={reason,direction:stroke.active?stroke.direction:direction,travel,speed,cooldownLeft,onset,accepted:this.accepted,recovered:!!prev?.missed};
  }
  for(const [id,p] of this.previous)if(!used.has(id)){
   if(!p.missed && !p.stroke.active && !p.stroke.history.length && atCameraEdge(p.rawX)){
    this.onDecision?.({source:p.fromPatch?'flow':'model',time:now,track:id,events:['EDGE SAMPLE'],
     decision:'REJECTED',code:'ONLY ONE VISIBLE POSITION'});
   }
   if(now-p.time<=150&&(p.misses||0)<3)next.set(id,{...p,missed:true,misses:(p.misses||0)+1});
  }
  this.displayHands=[...hands];
  for(const [id,p]of next)if(p.missed){const dt=Math.min(60,now-p.time)/1000,v=Math.hypot(p.vx,p.vy),factor=v?Math.min(1,60/(v*dt||1)):0;this.displayHands.push({id,measured:false,x:Math.max(0,Math.min(1920,p.x+p.vx*dt*factor)),y:Math.max(0,Math.min(1080,p.y+p.vy*dt*factor)),speed:0});}
  if(!hands.length)this.diagnostic={reason:next.size?'일시 추적 누락 · 150ms 복구 대기':'손 감지 안 됨',accepted:this.accepted,cooldownLeft:0,travel:0,speed:0};
  this.previous=next;this.paths=this.paths.filter(p=>now-p.time<1000).slice(-60);return hands;
 }
}
export class HandCamera{
 constructor(video,config,onSwipe,onStatus,onHands){this.video=video;this.config=config;this.onStatus=onStatus;this.onHands=onHands;this.motion=new HandMotion(config,onSwipe);this.busy=false;this.connected=false;this.generation=0;this.workerReady=false;this.closed=false;this.status={state:'OFF',connected:false};this.samples=[];this.cameraFrames=[];this.lastUI=0;}
 report(extra){const prior=this.status.state;this.status={...this.status,...extra};const now=performance.now();if(!this.closed&&(((prior!==this.status.state)&&!(['TRACKING','SEARCHING'].includes(prior)&&['TRACKING','SEARCHING'].includes(this.status.state)))||extra.error||now-this.lastUI>=150)){this.lastUI=now;this.onStatus(this.status);}}
 modelOptions(){
  const {threshold,method,presence,overlap}=this.config;
  return {threshold,presence:method==='baseline'?threshold:presence,overlap:method==='baseline'?threshold:overlap};
 }
 configure(c){
  const old=this.config;this.config=c;this.motion.config=c;
  const videoChanged=(old.method==='video')!==(c.method==='video');
  const newRegion=c.method==='video' && ['regionY','regionHeight','regionWidth','mirrorX','mirrorY'].some(k=>old[k]!==c[k]);
  if(videoChanged){
   if(this.connected)this.startDetector();
   return;
  }
  if(newRegion){
   this.epoch=(this.epoch||0)+1;this.motion.reset();this.onHands([],[]);this.rawMotion=null;
   return;
  }
  if(c.method==='video')return;
  if(old.method!==c.method||old.mirrorX!==c.mirrorX||old.mirrorY!==c.mirrorY){
   this.epoch++;this.motion.reset();this.onHands([],[]);this.lastForce=null;this.rawModel=null;this.rawMotion=null;this.unseenFrames=0;this.lastDelivered=-Infinity;this.samples=[];this.hadLandmark=false;this.lossStart=null;this.recoveryMs=null;
   if(this.workerReady){this.trace?.restart(c.method);if(this.trace)this.trace.readyAt=performance.now();this.startFlow();}
  }
  if(old.method!==c.method||old.threshold!==c.threshold||old.presence!==c.presence||old.overlap!==c.overlap){
   this.pendingOptions=true;if(this.workerReady&&!this.busy)this.sendConfig();
  }
 }
 sendConfig(){
  if(!this.pendingOptions||!this.workerReady||this.busy)return;
  this.pendingOptions=false;this.busy=true;this.worker.postMessage({type:'config',...this.modelOptions()});
 }
 startFlow(){
  this.flowWorker?.terminate();this.flowWorker=null;this.flowBusy=false;this.flowTimes=[];this.flowMs=0;this.flowError='';
  if(this.config.method!=='hybrid' && this.config.method!=='continuous')return;
  const worker=new Worker(publicAsset('ascii/swipe-flow.worker.js'));this.flowWorker=worker;
  worker.onmessage=({data})=>{
   if(this.flowWorker!==worker)return;
   if(data.type==='edgeEvidence'){this.edgeEvidence(data);return;}
   this.flowBusy=false;this.flowMs=data.ms;this.flowTimes.push(data.time);
   if(this.flowTimes.length>60)this.flowTimes.shift();
   if(this.trial)this.trial.flowFrames++;
   if(data.observation)this.deliver({time:data.time,observation:data.observation,landmarks:[],handedness:[]});
   else this.trace?.result({source:'flow',time:data.time,code:data.anchored?'NO VERIFIED FLOW':'NO HAND ANCHOR',decision:'WAITING'});
  };
  worker.onerror=()=>{if(this.flowWorker!==worker)return;worker.terminate();this.flowWorker=null;this.flowBusy=false;this.flowError='영상 보조 오류 · MediaPipe로 계속 추적 중';this.report({flowError:this.flowError});};
 }
 edgeEvidence({id,time,pair}){
  const c=this.config,p=this.motion.previous.get(id);
  // The response describes a historical pair. A newer sample or an existing
  // onset wins. This path never calls onHands or changes display coordinates.
  if(!p || p.time!==time || p.stroke.active || time<this.lastDelivered || performance.now()-time>240)return;
  const sx=x=>(c.mirrorX?1-x:x)*1920,sy=y=>(c.mirrorY?1-y:y)*1080;
  const from=pair&&{x:sx(pair.from.x),y:sy(pair.from.y),time:pair.from.time};
  const to={x:p.rawX,y:p.rawY,time};
  const short=from&&shortHorizontal(from,to,null,c);
  if(!short?.edge || !short.valid){
   if(atCameraEdge(p.rawX)||short?.edge)this.trace?.result({source:'flow',time,events:short?.edge?short.events:['EDGE SAMPLE'],
    decision:'REJECTED',code:short?.reason||'NO VERIFIED EDGE PAIR'});
   return;
  }
  const side=to.x<960?'left':'right',prior=this.motion.edgeStrokes.get(side);
  const joined=continuesEdge(prior,id,to,short.direction,time);
  const stroke=p.stroke,dt=(time-from.time)/1000;
  const args=[from.x,from.y,to.x,to.y,dt];
  let affected;
  if(c.method==='continuous'){
   this.motion.onSoundStroke?.(...args);
   const force=measuredForce({rawX:from.x,rawY:from.y,time:from.time},to,time,pair,{...c,regionWidth:1});
   if(force.segment)affected=this.motion.onSwipe(...force.segment);
  }else affected=this.motion.onSwipe(...args);
  Object.assign(stroke,{active:true,direction:short.direction,lastOnset:joined?prior.lastOnset:time,lastMotion:time,origin:to,emitted:to});
  this.motion.edgeStrokes.set(side,{...to,id,direction:short.direction,lastOnset:stroke.lastOnset});
  if(joined){
   this.recordDecision({source:'flow',time,track:id,events:short.events,direction:short.direction,code:'SAME STROKE AFTER GAP',
    decision:'CONTINUING',horizontal:true,evidence:true,affected,appliedAt:performance.now(),detectedAt:from.time});
   return;
  }
  this.motion.accepted++;this.motion.patchStarts=(this.motion.patchStarts||0)+1;this.motion.onsetTime=from.time;
  this.reactionMs=performance.now()-from.time;
  if(this.trial){this.trial.flow++;this.trial[short.direction]++;this.trial.delaySum+=this.reactionMs;}
  this.motion.diagnostic={...this.motion.diagnostic,onset:true,reason:'경계 영상 이동 확인',direction:short.direction,accepted:this.motion.accepted};
  this.recordDecision({source:'flow',time,track:id,events:short.events,direction:short.direction,code:'VERIFIED EDGE PAIR',
   candidate:true,horizontal:true,evidence:true,decision:'ACCEPTED',affected,appliedAt:performance.now(),detectedAt:from.time});
 }
 deliver(data){
  // A late inference may correct the flow anchor in its own historical frame.
  // It must never run the gesture clock backwards or generate a second onset.
  if(data.time<=this.lastDelivered){
   this.trace?.result({source:data.observation?'flow':'model',time:data.time,hand:data.observation?undefined:data.landmarks.length,code:'STALE RESULT',decision:'SKIPPED'});
   return;
  }
  const previous=this.motion.accepted,from=data.observation?.from;
  const receivedAt=this.trace?performance.now():null;
  this.motion.onDecision=(this.trace||this.trial)?row=>this.recordDecision({...row,receivedAt}):null;
  if(from && from.time>=this.lastDelivered && (!this.motion.previous.size || data.time-this.lastDelivered>150)){
   this.motion.reset();this.motion.update({time:from.time,landmarks:[],handedness:[],observation:from});
  }
  const hands=this.motion.update(data);
  if(hands.length)this.lastDelivered=data.time;
  else this.trace?.result({source:'model',time:data.time,hand:0,code:this.hadLandmark||this.motion.previous.size?'TRACKING LOST':'NO HAND',decision:'WAITING'});
  this.onHands(this.motion.displayHands,this.motion.paths,data.time);this.lastHand=hands[0];this.handCount=hands.length;
  const starts=this.motion.accepted-previous;
  if(starts){
   this.reactionMs=Math.max(0,performance.now()-this.motion.onsetTime);
   if(this.trial){
    this.trial[data.observation?'flow':'model']+=starts;
    this.trial.delaySum+=this.reactionMs*starts;
    const direction=this.motion.diagnostic.direction;if(direction==='LEFT'||direction==='RIGHT')this.trial[direction]+=starts;
   }
  }
 }
 recordDecision(row){
  if(row.affected>0){
   const latency=Math.max(0,row.appliedAt-row.time);
   this.lastForce={time:row.time,latency,affected:row.affected,source:row.source};
   if(this.trial&&this.trial.lastForceTime!==row.time){
    this.trial.lastForceTime=row.time;this.trial.forceFrames++;this.trial.forceDelay+=latency;
   }
  }
  if(!this.trace)return;
  const renderer=this.renderState?.();
  this.trace.result({...row,effect:effectResult(row.affected,renderer),
   resultToPhysicsMs:row.affected>0&&Number.isFinite(row.receivedAt)?row.appliedAt-row.receivedAt:null,
   latency:row.affected>0&&Number.isFinite(row.detectedAt)?Math.max(0,row.appliedAt-row.detectedAt):null});
 }
 beginTrial(){this.trial={method:this.config.method,time:performance.now(),model:0,flow:0,LEFT:0,RIGHT:0,inferences:0,detections:0,flowFrames:0,delaySum:0,forceFrames:0,forceDelay:0,cursorDraws:0,visibleDraws:0};}
 trialResult(){
  const t=this.trial;if(!t)return null;
  const seconds=Math.max(.001,(performance.now()-t.time)/1000),total=t.flow+t.model;
  return {...t,total,cursorFps:t.cursorDraws/seconds,cursorCoverage:t.cursorDraws?100*t.visibleDraws/t.cursorDraws:null,forceFps:t.forceFrames/seconds,forceLatency:t.forceFrames?t.forceDelay/t.forceFrames:null,latency:total?t.delaySum/total:null,modelFps:t.inferences/seconds,flowFps:t.flowFrames/seconds,detectPct:t.inferences?100*t.detections/t.inferences:null};
 }
 async connect(){this.disconnect();if(this.trace){this.trace.connectAt=performance.now();this.trace.streamAt=null;}const generation=this.generation;this.report({state:'CONNECTING',error:'',connected:false});
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('Chrome의 localhost에서 카메라를 연결하세요.');
   const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:this.config.captureFps??60,max:60},...(this.config.deviceId?{deviceId:{exact:this.config.deviceId}}:{})}});
   if(this.closed||generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return;}
   this.stream=stream;this.video.srcObject=stream;this.video.muted=true;this.video.playsInline=true;await this.video.play();
   if(this.closed||generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return;}
   this.connected=true;if(this.trace)this.trace.streamAt=performance.now();
   const settings=stream.getVideoTracks()[0].getSettings();this.report({captureWidth:settings.width,captureHeight:settings.height,requestedFps:settings.frameRate});
   const frame=(time,metadata)=>{if(!this.connected||generation!==this.generation)return;this.cameraFrames.push({time,frame:metadata.presentedFrames});this.cameraFrames=this.cameraFrames.filter(f=>time-f.time<2000);this.captureTime=time;this.sourceTime=Number.isFinite(metadata.captureTime)&&metadata.captureTime>0&&metadata.captureTime<=time?metadata.captureTime:time;
    if(!this.latestFrame || this.sourceTime>this.latestFrame.time){
     this.latestFrame={time:this.sourceTime,media:metadata.mediaTime};
     this.scheduleFrame();
    }
    this.trace?.frame(this.sourceTime,this.workerReady,metadata.presentedFrames);this.frameCallback=this.video.requestVideoFrameCallback(frame);};
   if(this.video.requestVideoFrameCallback)this.frameCallback=this.video.requestVideoFrameCallback(frame);
   this.report({state:'MODEL_LOADING',connected:true,label:stream.getVideoTracks()[0].label});stream.getVideoTracks()[0].onended=()=>{if(generation===this.generation){this.disconnect();this.report({state:'ERROR',error:'카메라 연결이 끊겼습니다. 원본 영상은 계속 재생합니다.'});}};
   this.startDetector();
  }catch(e){if(generation!==this.generation||this.closed)return;this.disconnect();const message=e.name==='NotAllowedError'?'카메라 권한이 거부되었습니다. 주소창의 카메라 권한을 허용하고 다시 연결하세요.':e.name==='NotFoundError'?'USB 웹캠을 찾지 못했습니다. 영상은 계속 재생됩니다.':e.name==='OverconstrainedError'?'저장된 카메라가 없습니다. 카메라 목록에서 기본 장치를 선택하세요.':e.message;this.report({state:'ERROR',error:message});}
 }
 startDetector(){
  clearTimeout(this.timer);clearTimeout(this.frameTimeout);clearTimeout(this.timeout);
  this.worker?.terminate();this.flowWorker?.terminate();this.flowWorker=null;this.flowBusy=false;
  this.workerReady=false;this.busy=false;this.pendingOptions=false;this.epoch++;
  this.motion.reset();this.onHands([],[]);this.lastForce=null;this.rawModel=null;this.rawMotion=null;this.unseenFrames=0;this.latestFrame=null;this.lastFlowTime=-Infinity;this.samples=[];this.lastDelivered=-Infinity;
  this.lastModelTime=-Infinity;this.nextModelTime=-Infinity;this.hadLandmark=false;this.losses=0;this.recoveryMs=null;this.lossStart=null;this.missingFrames=0;
  this.report({state:'MODEL_LOADING',connected:true,gesture:null,flowError:''});
   const video=this.config.method==='video';
   this.trace?.restart(this.config.method);
   const worker=video?new Worker(new URL('./videoMotion.worker.js',import.meta.url),{type:'module'}):new Worker(publicAsset('ascii/hand-worker.js'));
   this.worker=worker;
   worker.onmessage=({data})=>{if(worker!==this.worker)return;
    if(data.type==='ready'){clearTimeout(this.timeout);this.workerReady=true;if(this.trace)this.trace.readyAt=performance.now();this.startFlow();this.sendConfig();this.report({state:'SEARCHING',connected:true});this.pump();}
    else if(data.type==='motion'){clearTimeout(this.frameTimeout);this.busy=false;if(data.epoch===this.epoch)this.videoResult(data);}
    else if(data.type==='result'){clearTimeout(this.frameTimeout);this.busy=false;if(data.epoch!==this.epoch){this.sendConfig();return;}
     data.palms=palmCenters(data,this.config);
     if(data.infer){
      // Record the model sample even when newer verified flow already drove the interaction.
      this.rawModel={time:data.time,received:performance.now(),points:data.palms.slice(),lastSeen:data.palms.length?data.time:this.rawModel?.lastSeen};
      if(!data.palms.length)this.unseenFrames++;
     }
     this.deliver(data);
     if(data.landmarks.length && this.flowWorker){
      const h=this.lastHand,p=h&&this.motion.previous.get(h.id);
      const fresh=data.landmarks.length===1 && p?.firstTime===data.time &&
       (p.rawX<1920*.25 || p.rawX>1920*.75);
      this.flowWorker.postMessage({type:'anchor',landmarks:data.landmarks,time:data.time,edgeTrack:fresh?h.id:null});
     }
     const now=performance.now(),detected=data.landmarks.length>0;
     if(data.infer){
      if(this.hadLandmark&&!detected){this.losses++;this.lossStart=data.time;}
      if(detected && this.lossStart!=null){this.recoveryMs=data.time-this.lossStart;this.lossStart=null;}
      if(this.trial){this.trial.inferences++;if(detected)this.trial.detections++;}
      this.samples.push({time:now,ms:data.inferenceMs,detected,retained:this.hadLandmark&&detected,previouslyDetected:!!this.hadLandmark});this.samples=this.samples.slice(-60);
      this.hadLandmark=detected;this.missingFrames=detected?0:(this.missingFrames||0)+1;
     }
     const first=this.samples[0],last=this.samples.at(-1),cf=this.cameraFrames,span=cf.length>1?cf.at(-1).time-cf[0].time:0;
     const fps=first&&last.time>first.time?Math.round((this.samples.length-1)*1000/(last.time-first.time)):0;
     const eligible=this.samples.filter(s=>s.previouslyDetected).length;
     this.report({cameraFps:span&&now-this.captureTime<250?Math.round((cf.at(-1).frame-cf[0].frame)*1000/span):null,inferenceFps:fps,trackingFps:fps,detectionRate:Math.round(100*this.samples.filter(s=>s.detected).length/(this.samples.length||1)),retention:eligible?Math.round(100*this.samples.filter(s=>s.retained).length/eligible):null,losses:this.losses||0,patchStarts:this.motion.patchStarts||0,landmarkStarts:this.motion.accepted-(this.motion.patchStarts||0),missingFrames:this.missingFrames,averageInferenceMs:this.samples.reduce((v,s)=>v+s.ms,0)/(this.samples.length||1),assistMs:this.flowMs,flowError:this.flowError,recoveryMs:this.recoveryMs,reactionMs:this.reactionMs,trial:this.trialResult(),flowFps:this.flowTimes?.length>1?1000*(this.flowTimes.length-1)/(this.flowTimes.at(-1)-this.flowTimes[0]):0,resultAgeMs:now-data.time,state:this.handCount?'TRACKING':'SEARCHING',connected:true,hands:this.handCount,inferenceMs:last?.ms,score:this.lastHand?.score||0,speed:this.lastHand?.speed||0,x:this.lastHand?.x,y:this.lastHand?.y,dx:this.lastHand?.dx||0,dy:this.lastHand?.dy||0,distance:this.motion.distance,gesture:this.motion.diagnostic});this.sendConfig();}
    else if(data.type==='configured'){clearTimeout(this.frameTimeout);this.busy=false;this.sendConfig();}
    else if(data.type==='error')this.fail(data.message);
   };worker.onerror=e=>{if(worker===this.worker)this.fail(e.message||'카메라 움직임 분석을 시작하지 못했습니다.');};this.worker.postMessage({type:'init',...this.modelOptions()});this.timeout=setTimeout(()=>this.fail(video?'영상 분석을 시작하지 못했습니다. 카메라를 다시 연결하세요.':'손 추적 모델 준비 시간이 초과됐습니다. 로컬 모델 파일을 확인하세요.'),25000);
 }
 videoResult(data){
  const {segment,time}=data,now=performance.now(),c=this.config;
  this.flowTimes.push(time);if(this.flowTimes.length>60)this.flowTimes.shift();
  if(this.trial)this.trial.flowFrames++;
  const showX=x=>(c.mirrorX?1-x:x)*1920,showY=y=>(c.mirrorY?1-y:y)*1080;
  let hand,dx=0,dy=0,speed=0,direction='',affected,appliedAt;
  if(segment){
   const x0=showX(segment.from.x),y0=showY(segment.from.y),x=showX(segment.x),y=showY(segment.y);
   const dt=(time-segment.from.time)/1000;dx=x-x0;dy=y-y0;speed=Math.hypot(dx,dy)/dt;
   direction=segment.sign*(c.mirrorX?-1:1)>0?'RIGHT':'LEFT';
   if(segment.onset){
    this.motion.accepted++;this.reactionMs=now-segment.from.time;
    if(this.trial){this.trial.flow++;this.trial.delaySum+=this.reactionMs;this.trial[direction]++;}
   }
   affected=this.motion.onSwipe(x0,y0,x,y,dt);appliedAt=performance.now();
   this.motion.distance+=Math.hypot(dx,dy);
   hand={x,y,rawX:x,rawY:y,source:'video',measured:true,id:1};this.motion.paths.push({x,y,time,id:1});
  }
  if(this.trace){
   const measured=data.trace,sign=measured?.sign;
   const horizontal=!!segment||!!sign;
   const previousDirection=measured?.previousSign?(measured.previousSign*(c.mirrorX?-1:1)>0?'RIGHT':'LEFT'):null;
   const short=Number.isFinite(measured?.x)?shortHorizontal(
    {x:showX(measured.x),y:showY(measured.y),time:measured.fromTime},
    {x:showX(measured.toX),y:showY(measured.toY),time},previousDirection,c):null;
   this.recordDecision({source:'video',time,receivedAt:now,events:short?.events,code:data.code||data.reason,details:data.reason,
    horizontal,candidate:!!segment?.onset||(!segment&&horizontal),decision:segment?(segment.onset?'ACCEPTED':'CONTINUING'):
     ['NO CHANGE','NOT INITIALIZED'].includes(data.code)?'WAITING':'REJECTED',
    direction:direction||(sign?(sign*(c.mirrorX?-1:1)>0?'RIGHT':'LEFT'):null),evidence:!!segment||!['NO CHANGE','NOT INITIALIZED','FRAME GAP','OUTSIDE ROI'].includes(data.code),
    measured,speed,affected,appliedAt,detectedAt:segment?.from.time});
  }
  this.motion.paths=this.motion.paths.filter(p=>time-p.time<1000).slice(-60);
  this.rawMotion={time,received:now,points:hand?[hand]:[],lastSeen:hand?time:this.rawMotion?.lastSeen};
  this.onHands(hand?[hand]:[],this.motion.paths,time);
  const times=this.flowTimes,flowFps=times.length>1?(times.length-1)*1000/(time-times[0]):0;
  const cf=this.cameraFrames,first=cf[0],last=cf.at(-1);
  this.report({state:segment?'TRACKING':'SEARCHING',connected:true,flowFps,assistMs:data.ms,
   cameraFps:first&&last.time>first.time&&now-last.time<250?Math.round((last.frame-first.frame)*1000/(last.time-first.time)):null,
   inferenceFps:0,trackingFps:flowFps,hands:hand?1:0,dx,dy,x:hand?.x,y:hand?.y,speed,distance:this.motion.distance,
   gesture:{reason:data.reason,direction,accepted:this.motion.accepted},trial:this.trialResult()});
 }
 fail(message){this.disconnect();this.report({state:'ERROR',error:message+' 원본 영상은 계속 재생합니다.'});}
 dispatch(worker,width,time,isFlow){
  const epoch=this.epoch;
  if(isFlow)this.flowBusy=true;else this.busy=true;
  const height=Math.max(1,Math.round(width*this.video.videoHeight/this.video.videoWidth));
  createImageBitmap(this.video,{resizeWidth:width,resizeHeight:height}).then(bitmap=>{
   if(worker!==(isFlow?this.flowWorker:this.worker)){bitmap.close();return;}
   if(epoch!==this.epoch){bitmap.close();if(isFlow)this.flowBusy=false;else{this.busy=false;this.sendConfig();}return;}
   if(!isFlow)this.frameTimeout=setTimeout(()=>this.fail('손 추적 응답이 지연됐습니다. 재연결해 주세요.'),5000);
   if(this.trace)this.trace.submitted[isFlow?'flow':this.config.method==='video'?'video':'model']++;
   worker.postMessage({type:'frame',bitmap,time,epoch,continuous:this.config.method==='continuous',region:this.config.method==='video'?videoRegion(this.config,this.config.mirrorY):undefined},[bitmap]);
  }).catch(error=>{
   if(worker!==(isFlow?this.flowWorker:this.worker))return;
   if(isFlow)worker.onerror();else this.fail(error.message);
  });
 }
 // Each free worker may take the latest presented image once. Never queue old frames.
 scheduleFrame(){
  if(!this.workerReady || this.video.readyState<2 || !this.latestFrame)return;
  const frame=this.latestFrame,time=frame.time;
  const video=this.config.method==='video',interval=1000/(video?60:this.config.rate);
  const modelDue=!this.busy && time>this.lastModelTime &&
   (this.config.method==='baseline'?time-this.lastModelTime>=interval-1:time>=this.nextModelTime-1);
  const flowDue=this.flowWorker&&!this.flowBusy&&time>this.lastFlowTime&&(modelDue||time-this.lastFlowTime>=1000/60-1);
  if(!modelDue && time!==this.lastCheckedFrame && this.trace){
   if(this.busy)this.trace.busy++;else this.trace.throttled++;
   if(!flowDue)this.trace.result({source:'camera',time,code:this.busy?'WORKER BUSY':'RATE LIMIT',decision:'SKIPPED'});
  }
  this.lastCheckedFrame=time;
   if(flowDue){
    this.lastFlowTime=time;this.dispatch(this.flowWorker,144,time,true);
   }
   if(modelDue){
    // Keep a 24 Hz target on e.g. a 30 Hz camera without rounding every interval to two frames.
    const previous=this.nextModelTime;
    this.nextModelTime=Number.isFinite(previous)&&time-previous<interval?previous+interval:time+interval;
    this.lastModelTime=time;this.dispatch(this.worker,video?160:(this.config.inferenceWidth??640),time,false);
   }
 }
 pump(){
  if(!this.connected||this.closed)return;
  const now=performance.now();
  // Hidden previews sometimes stop receiving presentation callbacks. In that
  // case only admit fresh media times, paced by the negotiated camera rate.
  if(this.video.readyState>=2 && !(now-this.captureTime<120)){
   const media=this.video.currentTime, rate=this.status.requestedFps||30;
   if(!this.latestFrame || media-this.latestFrame.media>=0.95/rate){
    this.latestFrame={time:now,media};this.trace?.frame(now,this.workerReady);
   }
  }
  this.scheduleFrame();
  this.timer=setTimeout(()=>this.pump(),8);
 }
 disconnect(){this.generation++;this.epoch=(this.epoch||0)+1;this.trial=null;this.lastDelivered=-Infinity;this.lastFlowTime=-Infinity;this.lossStart=null;this.recoveryMs=null;this.reactionMs=null;this.flowWorker?.terminate();this.flowWorker=null;this.flowBusy=false;this.pendingOptions=false;if(this.frameCallback!==undefined)this.video.cancelVideoFrameCallback?.(this.frameCallback);this.frameCallback=undefined;this.captureTime=undefined;this.latestFrame=null;this.lastForce=null;this.rawModel=null;this.rawMotion=null;this.unseenFrames=0;this.cameraFrames=[];this.samples=[];this.missingFrames=0;this.lastResultTime=0;this.lastModelTime=-Infinity;this.nextModelTime=-Infinity;this.canAssist=false;this.losses=0;this.hadLandmark=false;this.lastHand=null;this.handCount=0;clearTimeout(this.timer);clearTimeout(this.timeout);clearTimeout(this.frameTimeout);this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop();});this.stream=null;this.video.pause();this.video.srcObject=null;this.worker?.terminate();this.worker=null;this.workerReady=false;this.connected=false;this.busy=false;this.motion.reset();this.onHands([],[]);this.report({state:'OFF',connected:false,hands:0});}
 destroy(){this.closed=true;this.disconnect();}
}
