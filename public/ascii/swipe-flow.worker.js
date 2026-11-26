// Local, frame-to-frame block flow. All coordinates here are unmirrored camera pixels.
const HISTORY_MS = 280;
const MAX_ANCHOR_AGE = 1000;
const MAX_PAIR_GAP = 130;
const matchCosts=new Float32Array(77*13);
const pattern = [-4, -2, 0, 2, 4];
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

function matchBlock(a, b, x, y, range, vertical) {
  const {width:w, height:h} = a;
  if (x < 5 || x >= w-5 || y < 5 || y >= h-5) return null;
  // Compare local contrast; a uniform exposure shift cancels out.
  const patch = [], origin = a.gray[y*w+x];
  for (const j of pattern) for (const i of pattern) patch.push(a.gray[(y+j)*w+x+i]-origin);
  if (Math.max(...patch)-Math.min(...patch)<16) return null;
  let count=0;
  let best = Infinity, bx = 0, by = 0;
  for (let dy=-vertical;dy<=vertical;dy+=2) {
    if(y+dy<4 || y+dy>=h-4) continue;
    for(let dx=-range;dx<=range;dx++) {
      if(x+dx<4 || x+dx>=w-4) continue;
      const center = (y+dy)*w+x+dx, base=b.gray[center];
      let k=0, sum=0;
      for(const j of pattern) for(const i of pattern) sum+=Math.abs(patch[k++]-(b.gray[center+j*w+i]-base));
      const cost=sum/patch.length;
      matchCosts[count++]=cost;
      if(cost<best){best=cost;bx=dx;by=dy;}
    }
  }
  if(best>22) return null;
  let k=0;
  for(let dy=-vertical;dy<=vertical;dy+=2){
    if(y+dy<4||y+dy>=h-4)continue;
    for(let dx=Math.max(-range,4-x);dx<=Math.min(range,w-5-x);dx++){
      const other=matchCosts[k++];
      if(Math.abs(dx-bx)+Math.abs(dy-by)>4 && other<best*1.18+1.5)return null;
    }
  }
  return {dx:bx,dy:by};
}

function backgroundFollows(a,b,p,dx,dy) {
  // Compare background gradients, away from both palm locations, under the same translation.
  let support=0, voters=0, minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  const {width:w,height:h}=a;
  for(let y=7;y<h-7;y+=8) for(let x=7;x<w-7;x+=8) {
    const u=x+dx,v=y+dy;
    if(u<2||u>=w-2||v<2||v>=h-2) continue;
    if(Math.abs(y-p.y)<3*p.radius && Math.abs(x-p.x)<3*p.radius+Math.abs(dx)) continue;
    const i=y*w+x,k=v*w+u;
    const grad=(frame,j)=>frame.gray[j+1]-frame.gray[j-1];
    const old=grad(a,i),fixed=Math.abs(old-grad(b,i));
    if(fixed<8) continue;
    voters++;
    if(Math.abs(old-grad(b,k))+4<fixed){
      support++; minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
    }
  }
  return support>=6 && support>voters*.65 && maxX-minX>w*.52 && maxY-minY>h*.42;
}

function localTranslation(old,frame,p,dt,continuous){
    const range=Math.min(38,Math.ceil(dt*.65)+3), offsets=[[0,0],[-1,0],[1,0],[0,-1],[0,1],[-.7,-.7],[.7,.7]];
    const votes=[];
    for(const [i,j] of offsets){
      // A wrist often travels diagonally during a fast horizontal sweep.
      const vertical=continuous?Math.min(12,2*Math.ceil(dt*.12)):6;
      const vote=matchBlock(old,frame,Math.round(p.x+i*p.radius),Math.round(p.y+j*p.radius),range,vertical);
      if(vote)votes.push(vote);
    }
    if(votes.length<3)return null;
    const dx=median(votes.map(v=>v.dx)),dy=median(votes.map(v=>v.dy));
    const agree=votes.filter(v=>Math.abs(v.dx-dx)<=2 && Math.abs(v.dy-dy)<=2).length;
    if(agree<3 || agree<votes.length*.65)return null;
    return {dx,dy};
}

// Match the newly detected palm backwards, then check the correspondence forwards.
function previousEdgePair(current,previous,p,continuous){
  if(!previous || previous.width!==current.width || previous.height!==current.height)return null;
  const dt=current.time-previous.time;
  if(dt<=0 || dt>110)return null;
  const back=localTranslation(current,previous,p,dt,continuous);
  if(!back || Math.abs(back.dx)<2 || Math.abs(back.dx)<1.7*Math.abs(back.dy))return null;
  const before={...p,x:p.x+back.dx,y:p.y+back.dy};
  if(before.x<0 || before.x>=current.width || before.y<0 || before.y>=current.height)return null;
  if(backgroundFollows(current,previous,p,back.dx,back.dy))return null;
  const forward=localTranslation(previous,current,before,dt,continuous);
  if(!forward || Math.abs(back.dx+forward.dx)>1 || Math.abs(back.dy+forward.dy)>2)return null;
  return {from:{x:before.x/current.width,y:before.y/current.height,time:previous.time},
   x:p.x/current.width,y:p.y/current.height};
}

class SwipeFlow {
  constructor(){this.history=[];this.track=null;}
  anchor(points,time,edgeTrack) {
    if(points.length!==1){if(points.length>1){this.track=null;this.pending=null;}return;}
    const idx=this.history.findIndex(f=>f.time===time);
    if(idx<0){
      if(!this.history.length || this.history.at(-1).time<time)this.pending={points,time,edgeTrack};
      return;
    }
    const f=this.history[idx],hand=points[0];
    const indices=[0,5,9,13,17];
    const x=indices.reduce((s,i)=>s+hand[i].x,0)*f.width/5;
    const y=indices.reduce((s,i)=>s+hand[i].y,0)*f.height/5;
    const width=Math.hypot((hand[5].x-hand[17].x)*f.width,(hand[5].y-hand[17].y)*f.height);
    this.track={x,y,radius:Math.max(4,Math.min(14,Math.round(width*.42))),time,frame:f};
    if(edgeTrack!=null){
      const pair=previousEdgePair(f,this.history[idx-1],this.track,this.continuous);
      self.postMessage({type:'edgeEvidence',time,id:edgeTrack,pair});
    }
    // Late landmarks label their own frame, never the hand's current location.
    for(const next of this.history.slice(idx+1)) this.advance(next);
  }
  advance(frame) {
    const p=this.track;
    if(!p)return null;
    const old=p.frame,dt=frame.time-old.time;
    if(dt<=0)return null;
    if(frame.time-p.time>MAX_ANCHOR_AGE || dt>MAX_PAIR_GAP || frame.width!==old.width || frame.height!==old.height){this.track=null;return null;}
    const shift=localTranslation(old,frame,p,dt,this.continuous);
    if(!shift)return null;
    const {dx,dy}=shift;
    if(Math.abs(dx)<=1 && Math.abs(dy)<=1){
      // Briefly retain the reference so slow sub-block travel can accumulate.
      if(!this.continuous || dt>=65)p.frame=frame;
      return null;
    }
    if(Math.abs(dx)<2 || Math.abs(dx)<Math.abs(dy)*1.5 || backgroundFollows(old,frame,p,dx,dy))return null;
    const from={x:p.x/frame.width,y:p.y/frame.height,time:old.time};
    p.x+=dx;p.y+=dy;p.frame=frame;
    return {x:p.x/frame.width,y:p.y/frame.height,from};
  }
  push(frame){
    this.history.push(frame);
    while(this.history.length>18 || frame.time-this.history[0].time>HISTORY_MS)this.history.shift();
    const observation=this.advance(frame);
    if(this.pending && frame.time>=this.pending.time){
      const {points,time,edgeTrack}=this.pending;this.pending=null;this.anchor(points,time,edgeTrack);
    }
    return observation;
  }
}

const flow=new SwipeFlow();
let surface,context;
self.onmessage=({data})=>{
  if(data.type==='anchor'){flow.anchor(data.landmarks,data.time,data.edgeTrack);return;}
  const {bitmap,time}=data;
  try{
    const start=performance.now(),{width,height}=bitmap;
    if(!surface || surface.width!==width || surface.height!==height){
      surface=new OffscreenCanvas(width,height);context=surface.getContext('2d',{willReadFrequently:true});
    }
    context.drawImage(bitmap,0,0);
    const rgba=context.getImageData(0,0,width,height).data,gray=new Uint8Array(width*height);
    for(let i=0;i<gray.length;i++)gray[i]=(77*rgba[i*4]+150*rgba[i*4+1]+29*rgba[i*4+2])>>8;
    flow.continuous=data.continuous;
    const observation=flow.push({time,width,height,gray});
    self.postMessage({time,observation,anchored:!!flow.track,ms:performance.now()-start});
  }finally{bitmap.close();}
};
