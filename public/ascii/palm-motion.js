// Palm appearance is refreshed only by a real, unambiguous landmark detection.
// Match that patch in the current image; never propagate an invented position.
class PalmMotion {
 constructor(){this.anchor=null;this.costs=new Float32Array(85*23);}
 observe(gray,w,h,landmarks,time){
  this.anchor=null;
  if(landmarks.length!==1)return;
  const hand=landmarks[0],palm=[0,5,9,13,17].map(i=>hand[i]);
  const x=Math.round(palm.reduce((s,p)=>s+p.x,0)*w/5),y=Math.round(palm.reduce((s,p)=>s+p.y,0)*h/5);
  const radius=Math.min(11,Math.max(6,Math.round(Math.hypot((hand[5].x-hand[17].x)*w,(hand[5].y-hand[17].y)*h)*.65)));
  if(x<radius||x>=w-radius||y<radius||y>=h-radius)return;
  let min=255,max=0;
  for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){const v=gray[(y+j)*w+x+i];min=Math.min(min,v);max=Math.max(max,v);}
  if(max-min<18)return;
  this.anchor={gray,w,h,x,y,radius,time,lastX:x,lastY:y,lastTime:time};
 }
 match(frame,w,h,time){
  const a=this.anchor;
  if(!a||a.w!==w||a.h!==h||time-a.time>360||time<=a.lastTime)return null;
  const {x,y,radius:r}=a,dt=time-a.lastTime;
  const rx=Math.min(42,Math.ceil(4+dt*.46)),ry=Math.min(11,Math.ceil(3+dt*.10));
  let best=Infinity,bx=0,by=0,still=Infinity;
  const left=Math.max(r,a.lastX-rx),right=Math.min(w-r-1,a.lastX+rx);
  const top=Math.max(r,a.lastY-ry),bottom=Math.min(h-r-1,a.lastY+ry);
  let index=0;
  for(let cy=top;cy<=bottom;cy++){
   for(let cx=left;cx<=right;cx++){
    let err=0,n=0;
    for(let j=-r;j<=r;j+=2)for(let i=-r;i<=r;i+=2){err+=Math.abs(a.gray[(y+j)*w+x+i]-frame[(cy+j)*w+cx+i]);n++;}
    err/=n;this.costs[index++]=err;if(cx===a.lastX&&cy===a.lastY)still=err;
    if(err<best){best=err;bx=cx;by=cy;}
   }
  }
  if(best>22)return null;
  index=0;
  for(let cy=top;cy<=bottom;cy++)for(let cx=left;cx<=right;cx++){
   const cost=this.costs[index++];
   if(Math.abs(cx-bx)+Math.abs(cy-by)>4&&cost<best*1.20+2)return null;
  }
  const dx=bx-a.lastX,dy=by-a.lastY;
  if(Math.abs(dx)<2||Math.abs(dx)<Math.abs(dy)*1.35||still-best<4)return null;
  // Reject camera pans: require background patches to disagree with the palm translation.
  let backgroundVotes=0,panVotes=0,regions=0;
  for(let j=6;j<h-6;j+=10)for(let i=6;i<w-6;i+=10){
   if(Math.abs(i-x)<3*r&&Math.abs(j-y)<3*r)continue;
   const u=i+bx-x,v=j+by-y;if(u<0||u>=w||v<0||v>=h)continue;
   const orig=a.gray[j*w+i],fixed=Math.abs(orig-frame[j*w+i]);if(fixed<10)continue;
   backgroundVotes++;if(Math.abs(orig-frame[v*w+u])+5<fixed){panVotes++;regions|=1<<((i>=w/2?1:0)+(j>=h/2?2:0));}
  }
  if(regions===15&&backgroundVotes>=8&&panVotes/backgroundVotes>.6)return null;
  a.lastX=bx;a.lastY=by;a.lastTime=time;
  return {x:bx/w,y:by/h};
 }
}
self.PalmMotion=PalmMotion;
