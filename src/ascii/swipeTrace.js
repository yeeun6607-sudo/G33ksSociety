// Development telemetry. Frame times use the page's monotonic clock; no pixels are stored.
export class SwipeTrace {
 constructor(){this.reset();}
 reset(){
  this.started=performance.now();this.frames=0;this.waiting=0;this.busy=0;this.throttled=0;
  this.presentationGaps=0;this.presented=null;this.submitted={model:0,flow:0,video:0};this.readyAt=null;this.firstFrame=null;this.lastFrame=null;
  this.hand=null;this.flow=null;this.latest=null;this.lastDecision=null;this.firstEvidence=null;this.firstAccepted=null;
  this.edgeHistory=[];this.history=[];this.accepted=0;this.applied=0;this.reasons={};this.mark=null;
 }
 restart(method){
  const mark=this.mark,previous=this.method;
  this.reset();this.method=method;
  if(mark&&!mark.end&&(!previous||previous===method)){mark.startFrames=0;this.mark=mark;}
 }
 frame(time,ready,presented){
  if(presented!=null){
   if(this.presented!=null)this.presentationGaps+=Math.max(0,presented-this.presented-1);
   this.presented=presented;
  }
  this.frames++;this.firstFrame??=time;this.lastFrame=time;
  if(!ready){this.waiting++;this.result({source:'camera',time,code:'NOT INITIALIZED',decision:'WAITING'});}
 }
 result(entry){
  const row={...entry,at:performance.now()};
  this.latest=row;
  if(row.events?.length){
   const last=this.edgeHistory.at(-1);
   const labels=row.events.join(' / ');
   const reason=row.evidenceReason && row.evidenceReason!==row.code && row.decision!=='ACCEPTED'?row.code+' · '+row.evidenceReason:row.code;
   if(last && last.labels===labels && last.decision===row.decision && last.reason===reason &&
      last.track===row.track && last.direction===row.direction && last.source===row.source && row.decision!=='ACCEPTED'){
    last.until=row.time;last.frames++;
   }else{
    this.edgeHistory.push({labels,time:row.time,track:row.track,source:row.source,direction:row.direction,
     decision:row.decision,reason,frames:1});
    if(this.edgeHistory.length>80)this.edgeHistory.shift();
   }
  }
  if(row.source==='model'&&row.hand!==undefined)this.hand={time:row.time,count:row.hand};
  if(row.source==='flow'||row.source==='video')this.flow={time:row.time,code:row.code};
  if(row.decision==='ACCEPTED'){this.accepted++;this.firstAccepted??=row;}
  if(row.affected>0)this.applied++;
  this.reasons[row.code]=(this.reasons[row.code]||0)+1;
  if(row.evidence){this.firstEvidence??=row;if(row.decision!=='CONTINUING')this.lastDecision=row;}
  if(this.mark&&!this.mark.end&&row.time>=this.mark.start){
   const m=this.mark;
   m.reasons[row.code]=(m.reasons[row.code]||0)+1;
   if(row.evidence)m.firstEvidence??=row;
   if(row.decision==='ACCEPTED')m.accepted++;
   if(row.affected>0)m.trigger??=row;
  }
  // Keep distinct decisions and every onset. Coalesce consecutive equivalent
  // frames, retaining the run length and its final timestamp.
  const prev=this.history.at(-1);
  if(prev&&row.decision!=='ACCEPTED'&&prev.code===row.code&&prev.source===row.source
    &&prev.direction===row.direction&&prev.effect===row.effect&&prev.horizontal===row.horizontal
    &&prev.candidate===row.candidate&&prev.hand===row.hand){
   prev.frames++;prev.until=row.at;
  }else{
   this.history.push({...row,frames:1,until:row.at});
   if(this.history.length>240)this.history.shift();
  }
 }
 startMark(){this.mark={start:performance.now(),startFrames:this.frames,accepted:0,reasons:{}};}
 endMark(){if(this.mark&&!this.mark.end){this.mark.end=performance.now();this.mark.frames=this.frames-this.mark.startFrames;}}
 export(method){
  return {method,connectAt:this.connectAt,streamAt:this.streamAt,presentationGaps:this.presentationGaps,timeOrigin:performance.timeOrigin,started:this.started,frames:this.frames,waiting:this.waiting,
   busy:this.busy,throttled:this.throttled,submitted:this.submitted,readyAt:this.readyAt,firstFrame:this.firstFrame,
   lastFrame:this.lastFrame,accepted:this.accepted,effectSegments:this.applied,reasons:this.reasons,hand:this.hand,flow:this.flow,
   firstEvidence:this.firstEvidence,firstAccepted:this.firstAccepted,markedAttempt:this.mark,recentDecisions:this.history,edgeDecisions:this.edgeHistory};
 }
}

export function effectResult(affected,renderer){
 if(affected===undefined)return 'NOT DISPATCHED';
 if(renderer?.ready===false)return 'RENDERER NOT READY';
 if(renderer?.contextLost)return 'WEBGL CONTEXT LOST';
 if(!affected)return 'NO PARTICLES AFFECTED';
 if(renderer?.preview==='source')return 'SOURCE PREVIEW';
 return 'APPLIED';
}
