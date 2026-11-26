export function boundaries(length,pitch,offset){const result=[0];let v=((offset%pitch)+pitch)%pitch;for(;v<length;v+=pitch){const n=Math.round(v);if(n>result.at(-1)&&n<length)result.push(n);}result.push(length);return result;}
export function createGrid(c,w=1920,h=1080){const x=boundaries(w,(c.cellWidth+c.columnSpacing)/c.density,c.offsetX),y=boundaries(h,(c.cellHeight+c.rowSpacing)/c.density,c.offsetY),count=(x.length-1)*(y.length-1);if(count>40000)throw new Error('격자가 너무 촘촘합니다. 문자 크기나 간격을 늘려 주세요.');const rects=new Float32Array(count*4);let p=0;for(let j=0;j<y.length-1;j++)for(let i=0;i<x.length-1;i++){rects[p++]=x[i];rects[p++]=y[j];rects[p++]=x[i+1]-x[i];rects[p++]=y[j+1]-y[j];}return {rects,count,columns:x.length-1,rows:y.length-1,width:w,height:h};}
export class CharacterPhysics{
 constructor(grid,config){this.config=config;this.setGrid(grid);}
 setGrid(grid){this.grid=grid;const n=grid.count;this.offsets=new Float32Array(n*3);this.vx=new Float32Array(n);this.vy=new Float32Array(n);this.spin=new Float32Array(n);this.mass=new Float32Array(n);this.active=new Uint8Array(n);for(let i=0;i<n;i++)this.mass[i]=.8+(((i*16807+31)%997)/997)*.4;this.count=0;this.timeSinceSwipe=Infinity;}
 reset(){this.offsets.fill(0);this.vx.fill(0);this.vy.fill(0);this.spin.fill(0);this.active.fill(0);this.count=0;this.timeSinceSwipe=Infinity;}
 // A segment, not a point radius, prevents holes when the hand crosses quickly.
 swipe(x0,y0,x1,y1,dt,rect,contactOnly=false){const dx=x1-x0,dy=y1-y0,d=Math.hypot(dx,dy);if(d<1.5||dt<=0||dt>.25)return 0;const c=this.config,radius=c.radius,speed=Math.min(4200,d/Math.max(dt,1/120)),strength=c.push*c.velocity*c.sensitivity*Math.min(1,d/70),r2=radius*radius,len2=d*d;let affected=0;
  for(let i=0;i<this.grid.count;i++){const b=i*4,o=i*3,x=rect.x+(this.grid.rects[b]+this.grid.rects[b+2]/2)/this.grid.width*rect.w+this.offsets[o],y=rect.y+(this.grid.rects[b+1]+this.grid.rects[b+3]/2)/this.grid.height*rect.h+this.offsets[o+1];const t=Math.max(0,Math.min(1,((x-x0)*dx+(y-y0)*dy)/len2)),ex=x-x0-t*dx,ey=y-y0-t*dy,dist=ex*ex+ey*ey;if(dist>=r2)continue;if(contactOnly)return 1;const f=(1-dist/r2)**2*strength/this.mass[i],impulse=Math.min(1700,speed*.7)*f;this.vx[i]+=dx/d*impulse;this.vy[i]+=dy/d*impulse;const side=(ex*dy-ey*dx)/(radius*d);this.spin[i]+=(side*.7+((i%7)-3)*.09)*impulse/150*c.rotation;this.active[i]=1;affected++;}
  if(affected)this.timeSinceSwipe=0;return affected;
 }
 step(dt){dt=Math.max(0,Math.min(.05,dt));this.timeSinceSwipe+=dt;const steps=Math.max(1,Math.ceil(dt/(1/120))),h=dt/steps,c=this.config;let active=0;
  for(let i=0;i<this.grid.count;i++){if(!this.active[i])continue;const j=i*3,m=this.mass[i];let x=this.offsets[j],y=this.offsets[j+1],rot=this.offsets[j+2],vx=this.vx[i],vy=this.vy[i],spin=this.spin[i];for(let s=0;s<steps;s++){const k=c.spring*c.recovery/m,damp=Math.exp(-c.damping*h);vx=(vx-x*k*h)*damp;vy=(vy-y*k*h)*damp;x+=vx*h;y+=vy*h;spin=(spin-rot*k*.85*h)*damp;rot+=spin*h;const dist=Math.hypot(x,y);if(dist>c.maxDisplacement){x*=c.maxDisplacement/dist;y*=c.maxDisplacement/dist;vx*=.5;vy*=.5;}rot=Math.max(-1.4,Math.min(1.4,rot));}
    if(Math.hypot(x,y)<.12&&Math.hypot(vx,vy)<.55&&Math.abs(rot)<.003&&Math.abs(spin)<.012){x=y=rot=vx=vy=spin=0;this.active[i]=0;}else active++;
    this.offsets[j]=x;this.offsets[j+1]=y;this.offsets[j+2]=rot;this.vx[i]=vx;this.vy[i]=vy;this.spin[i]=spin;
  }this.count=active;
 }
 snapshot(){let max=0;for(let i=0;i<this.grid.count;i++)max=Math.max(max,Math.hypot(this.offsets[i*3],this.offsets[i*3+1]));return {particles:this.grid.count,active:this.count,maxDisplacement:max,state:!this.count?'IDLE':this.timeSinceSwipe<.16?'SWIPE':this.timeSinceSwipe<.6?'DRIFT':'RECOVER'};}
}
