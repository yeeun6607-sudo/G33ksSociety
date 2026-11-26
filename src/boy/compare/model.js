import {BoyModel,noise} from '../model.js';
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
export function transitionMoshEnvelope(smile,state){
 if(state!=='TICKLE'&&state!=="CAN'T HOLD IT"&&state!=='RELEASE')return 0;
 return smooth(smile/.14)*(1-smooth((smile-.86)/.14));
}
export class CompareModel extends BoyModel{
 reset(){super.reset();this.smile=0;this.smileCharge=0;this.bodyCharge=0;this.bodyEnvelope=0;this.bodyNodes=Array.from({length:3},()=>({x:0,y:0,vx:0,vy:0}));this.rearNodes=Array.from({length:2},()=>({x:0,y:0,vx:0,vy:0}));}
 update(dt){
  const active=this.held||(this.config.input.mode==='events'&&this.time-this.lastInput<.8&&this.state!=='IDLE');
  super.update(dt);dt=Math.min(.05,Math.max(0,dt));const c=this.config.compare,m=this.config.motion;
  // A separate duration keeps expression slower without delaying the tactile response.
  const duration=c.smileSeconds;
  this.smileCharge=active?Math.min(duration,this.smileCharge+dt):Math.max(0,this.smileCharge-dt*m.recovery*2);
  this.smile=Math.min(smooth((this.envelope-c.transitionStart)/(c.transitionEnd-c.transitionStart)),smooth(this.smileCharge/duration));
  if(active)this.bodyCharge=Math.min(c.bodyDelay+c.bodyBuild,this.bodyCharge+dt);else this.bodyCharge=Math.max(0,this.bodyCharge-dt*m.recovery*3);
  const target=active?smooth((this.bodyCharge-c.bodyDelay)/c.bodyBuild):0;
  this.bodyEnvelope+=(target-this.bodyEnvelope)*Math.min(1,dt*2.5);
  const k=38*m.recovery,damping=(1-.6*m.elasticity)*2*Math.sqrt(k);
  for(let i=0;i<3;i++){
   const n=this.bodyNodes[i],t=this.time*m.speed*.65;
   const tx=this.bodyEnvelope*([-.07,.065,-.04][i]+noise(t+i*.5,64)*.06);
   const ty=this.bodyEnvelope*([-.06,.04,.03][i]+noise(t+i*.4,93)*.045);
   for(let j=0;j<3;j++){const h=dt/3;n.vx+=((tx-n.x)*k-damping*n.vx)*h;n.vy+=((ty-n.y)*k-damping*n.vy)*h;n.x+=n.vx*h;n.y+=n.vy*h;}
  }
  // Two local skull loads alter the silhouette, independently of texture damage.
  for(let i=0;i<2;i++){
   const n=this.rearNodes[i],t=this.time*m.speed*.75,gain=active?this.envelope:0;
   const tx=gain*((i===0?-.055:-.025)+noise(t+i*.65,156)*.032);
   const ty=gain*((i===0?-.028:.025)+noise(t+i*.45,193)*.025);
   for(let j=0;j<3;j++){const h=dt/3;n.vx+=((tx-n.x)*k-damping*n.vx)*h;n.vy+=((ty-n.y)*k-damping*n.vy)*h;n.x+=n.vx*h;n.y+=n.vy*h;}
  }
 }
 snapshot(){return {...super.snapshot(),smile:this.smile,bodyCharge:this.bodyCharge,bodyEnvelope:this.bodyEnvelope,bodyNodes:this.bodyNodes.map(n=>({...n})),rearNodes:this.rearNodes.map(n=>({...n})),variant:'compare'};}
}
