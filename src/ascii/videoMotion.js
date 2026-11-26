// Sparse block matching between consecutive grayscale frames. Coordinates are
// camera pixels until the final segment is normalized for the artwork.
const median = values => values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
const stride = 5;
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));

export function videoRegion({regionY=.4,regionHeight=.48,regionWidth=.8}, flipY=false){
 const top=clamp(regionY-regionHeight/2,0,1-regionHeight);
 return {left:(1-regionWidth)/2,top:flipY?1-top-regionHeight:top,width:regionWidth,height:regionHeight};
}

function movementSites(a,b,w,h,roi){
 // Median exposure change rejects light switches without a background-learning period.
 const offsets=[];
 for(let y=3;y<h;y+=8)for(let x=3;x<w;x+=8)offsets.push(b[y*w+x]-a[y*w+x]);
 const light=median(offsets);
 const cols=Math.ceil(w/stride),rows=Math.ceil(h/stride);
 const cells=new Uint8Array(cols*rows),sites=[];
 let active=0,inside=0;
 const margin=Math.ceil(w*.18),edge=w*.08;
 for(let y=3;y<h-3;y+=stride)for(let x=3;x<w-3;x+=stride){
  const i=y*w+x;
  let diff=0,contrast=0;
  for(const j of [-2,0,2])for(const k of [-2,0,2]){
   const p=i+j*w+k;
   diff+=Math.abs(b[p]-a[p]-light);
   contrast=Math.max(contrast,Math.abs(a[p+1]-a[p-1]));
  }
  if(diff<9*10)continue;
  active++;
  const cell=Math.floor(y/stride)*cols+Math.floor(x/stride);
  cells[cell]=1;
  if(((x>=roi.x0&&x<=roi.x1)||x<=edge||x>=w-edge)&&y>=roi.y0&&y<=roi.y1)inside++;
  // Allow visible correspondences at either lateral camera edge. Both
  // patches remain in the configured height band and in real camera pixels.
  if(contrast>=11&&((x>=roi.x0-margin&&x<=roi.x1+margin)||x<=edge+margin||x>=w-edge-margin)&&y>=roi.y0&&y<=roi.y1)
   sites.push({x,y,contrast,cell});
 }
 if(!inside)return active?{reason:'감지 영역 밖의 변화',code:'OUTSIDE ROI'}:{reason:'프레임 변화 대기',code:'NO CHANGE'};
 if(active>cols*rows*.32)return {reason:'화면 전체 움직임',code:'GLOBAL MOTION'};
 // Follow each changed region outside the interaction box as well. This catches
 // shoulders/torso entering the box while a separate compact part can still qualify.
 for(let start=0;start<cells.length;start++){
  if(cells[start]!==1)continue;
  const group=[start];cells[start]=2;
  let x0=cols,x1=0,y0=rows,y1=0;
  for(let k=0;k<group.length;k++){
   const idx=group[k],gx=idx%cols,gy=Math.floor(idx/cols);
   x0=Math.min(x0,gx);x1=Math.max(x1,gx);y0=Math.min(y0,gy);y1=Math.max(y1,gy);
   for(let yy=Math.max(0,gy-1);yy<=Math.min(rows-1,gy+1);yy++)for(let xx=Math.max(0,gx-1);xx<=Math.min(cols-1,gx+1);xx++){
    const next=yy*cols+xx;if(cells[next]===1){cells[next]=2;group.push(next);}
   }
  }
  const height=(y1-y0)*stride, width=(x1-x0)*stride;
  const area=group.length/(cols*rows);
  // A quick hand can occupy both its old and new position in a difference
  // image. Horizontal spread alone also grows with speed. Look for a tall
  // connected region or broad motion reaching well outside the interaction band.
  const crossesBand=y0*stride<roi.y0-.12*h || y1*stride>roi.y1+.12*h;
  if(height>h*.55 || (crossesBand && (area>.15 || width>w*.58)) || area>.26)
   for(const idx of group)cells[idx]=3;
 }
 const local=sites.filter(p=>cells[p.cell]===2);
 if(!local.length){
  if(sites.length)return {reason:'몸통 크기의 넓은 움직임 제외',code:'BROAD MOTION'};
  return {reason:'대응되는 이전 윤곽 없음',code:'NO MATCHABLE EDGE'};
 }
 return {light,sites:local.sort((p,q)=>q.contrast-p.contrast).slice(0,32)};
}

function translation(a,b,w,site,light,roi,reach,rejected){
 const reject=code=>{rejected[code]=(rejected[code]||0)+1;return null;};
 const {x,y}=site,center=y*w+x;
 // Search short vertical offsets too, so slightly diagonal swipes retain their sign.
 // Keep both texture patches inside the real image, including on exit.
 const low=Math.max(-reach,(x<=w*.08+reach?4:roi.x0)-x);
 const high=Math.min(reach,(x>=w*.92-reach?w-5:roi.x1)-x);
 if(low>high)return reject('OUTSIDE SEARCH');
 const costs=new Float32Array(high-low+1),bestY=new Int8Array(costs.length);
 costs.fill(Infinity);
 for(let dy=-8;dy<=8;dy+=2){
  if(y+dy<roi.y0||y+dy>roi.y1)continue;
  for(let dx=low;dx<=high;dx++){
   let cost=0;
   for(let j=-2;j<=2;j+=2)for(let k=-3;k<=3;k+=2){
    const i=center+j*w+k;
    cost+=Math.min(48,Math.abs(a[i]+light-b[i+dy*w+dx]));
   }
   if(cost<costs[dx-low]||(cost===costs[dx-low]&&Math.abs(dy)<Math.abs(bestY[dx-low]))){costs[dx-low]=cost;bestY[dx-low]=dy;}
  }
 }
 let best=0;
 for(let i=1;i<costs.length;i++)if(costs[i]<costs[best])best=i;
 const dx=best+low,dy=bestY[best];
 let fixed=costs[-low];
 if(!Number.isFinite(fixed)){
  fixed=0;
  for(let j=-2;j<=2;j+=2)for(let k=-3;k<=3;k+=2){const i=center+j*w+k;fixed+=Math.min(48,Math.abs(a[i]+light-b[i]));}
 }
 if((x+dx<roi.x0||x+dx>roi.x1) && Math.min(x,x+dx,w-x,w-x-dx)>w*.08)return reject('OUTSIDE ROI');
 if(costs[best]>12*19)return reject('LOW CONFIDENCE');
 if(Math.abs(dx)<2)return reject('INSUFFICIENT DISTANCE');
 if(Math.abs(dx)<1.45*Math.abs(dy))return reject('NO DIRECTION');
 if(fixed-costs[best]<12*4)return reject('NO MATCH IMPROVEMENT');
 for(let i=0;i<costs.length;i++)
  if(Math.abs(i-best)>3&&costs[i]<costs[best]*1.2+16)return reject('AMBIGUOUS MATCH');
 return {x,y,dx,dy};
}

export class VideoMotion {
 reset(){this.previous=null;this.last=null;this.pending=null;}
 push(gray,w,h,time,region){
  const old=this.previous;
  this.previous={gray,w,h,time};
  if(!old||w!==old.w||h!==old.h||time<=old.time||time-old.time>170){
   this.last=null;this.pending=null;return {reason:'다음 프레임 대기',code:old?'FRAME GAP':'NOT INITIALIZED'};
  }
  const dt=time-old.time;
  const roi={x0:Math.max(4,Math.ceil(region.left*w)),x1:Math.min(w-5,Math.floor((region.left+region.width)*w)),
   y0:Math.max(4,Math.ceil(region.top*h)),y1:Math.min(h-5,Math.floor((region.top+region.height)*h))};
  const evidence=movementSites(old.gray,gray,w,h,roi);
  if(evidence.reason){
   if(evidence.code==='NO CHANGE'&&this.pending&&time-this.pending.fromTime<=120)this.pending.adjacent=time;
   else this.pending=null;
   return evidence;
  }
  const {sites,light}=evidence;
  function match(reach){
   const votes=[],rejected={};
   for(const site of sites){
    const v=translation(old.gray,gray,w,site,light,roi,reach,rejected);if(v)votes.push(v);
   }
   let group=[];
   for(const seed of votes){
    const near=votes.filter(v=>Math.abs(seed.dx-v.dx)<=3 && Math.sign(seed.dx)===Math.sign(v.dx)
     && Math.abs(seed.x-v.x)<w*.30&&Math.abs(seed.y-v.y)<h*.33);
    if(near.length>group.length)group=near;
   }
   return {group,votes,rejected,reach,valid:group.length>=3&&group.length>=votes.length*.6};
  }
  const maximum=Math.ceil(w*.4),reach=sites.length<=16?maximum:Math.min(maximum,Math.ceil(dt*1.05)+4);
  let matches=match(reach);
  if(!matches.valid && reach<maximum)matches=match(maximum);
  const {group,votes}=matches;
  const trace={sites:sites.length,votes:votes.length,agree:group.length,dt,reach:matches.reach,rejected:matches.rejected};
  if(!matches.valid){
   this.pending=null;
   return {reason:'일치하는 수평 이동 부족',code:votes.length?'LOW CONSENSUS':Object.keys(matches.rejected).sort((a,b)=>matches.rejected[b]-matches.rejected[a])[0]||'NO DIRECTION',trace};
  }
  const dx=median(group.map(v=>v.dx)),dy=median(group.map(v=>v.dy)),sign=Math.sign(dx);
  const x=median(group.map(v=>v.x)),y=median(group.map(v=>v.y));
  const continuing=this.last&&time-this.last.time<=140&&sign===this.last.sign
   && Math.abs(x-this.last.x)<w*.3&&Math.abs(y-this.last.y)<h*.25;
  const start={x:x/w,y:y/h,time:old.time};
  Object.assign(trace,{x:x/w,y:y/h,toX:(x+dx)/w,toY:(y+dy)/h,fromTime:old.time,
   previousSign:this.last && time-this.last.time<=140?this.last.sign:0});
  let from=start;
  const clearQuickStep=Math.abs(dx)>=3 && Math.abs(dx)/dt>=.08 && group.length>=6 && group.length>=votes.length*.8;
  if(!continuing && Math.abs(dx)<5 && !clearQuickStep){
   const p=this.pending;
   if(!p||p.sign!==sign||old.time!==p.adjacent||time-p.fromTime>120||Math.abs(p.x-x)>w*.2||Math.abs(p.y-y)>h*.2){
    this.pending={sign,adjacent:time,x:x+dx,y:y+dy,dx,dy,fromTime:old.time};return {reason:'짧은 이동 확인 중',code:'INSUFFICIENT DISTANCE',trace:{...trace,dx,dy,sign}};
   }
   from={x:clamp(x-p.dx,4,w-5)/w,y:clamp(y-p.dy,roi.y0,roi.y1)/h,time:p.fromTime};
  }
  this.pending=null;this.last={time,sign,x:x+dx,y:y+dy};
  return {reason:'수평 이동 감지',code:continuing?'CONTINUING':'ACCEPTED',trace:{...trace,dx,dy,sign},segment:{from,x:(x+dx)/w,y:(y+dy)/h,onset:!continuing,sign}};
 }
}
