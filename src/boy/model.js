// Bounded local spring dynamics. No whole-photo translation, zoom or shake.
const smooth=x=>x*x*(3-2*x);
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return (x-Math.floor(x))*2-1;};
export function noise(t,seed){const i=Math.floor(t);return hash(i+seed)+(hash(i+1+seed)-hash(i+seed))*smooth(t-i);}
export class BoyModel{
 constructor(config){this.config=config;this.time=0;this.count=0;this.reset();}
 reset(){this.held=false;this.energy=0;this.envelope=0;this.state='IDLE';this.elapsed=0;this.lastPulse=-10;this.pulses=[];this.nodes=Array.from({length:6},()=>({x:0,y:0,vx:0,vy:0}));this.peak=false;this.switched=false;this.source='neutral';this.lastInput=this.time;}
 handle(action){
  if(action==='RESET'){this.reset();return;}
  if(action==='START'){
   if(this.config.input.mode==='session'&&this.held)return;
   this.held=this.config.input.mode==='session';this.lastInput=this.time;this.count++;this.state='TICKLE';this.energy=Math.min(1,this.energy+.19);this.emit();
  }
  if(action==='END'){this.held=false;if(this.state!=='IDLE')this.state='RELEASE';}
 }
 emit(){this.pulses.push({at:this.time,node:this.count%3===0?4:this.count%2});this.pulses=this.pulses.slice(-8);this.lastPulse=this.time;}
 update(dt){
  dt=Math.max(0,Math.min(.05,dt));this.time+=dt;
  if(this.held&&this.time-this.lastInput>this.config.input.timeout)this.handle('END');
  const m=this.config.motion,active=this.held||(this.config.input.mode==='events'&&this.time-this.lastInput<.8&&this.state!=='IDLE');
  if(active){this.energy=Math.min(1,this.energy+dt/m.build);this.state=this.energy>.72?"CAN'T HOLD IT":'TICKLE';}
  else {this.energy=Math.max(0,this.energy-dt*m.recovery*.45);if(this.state!=='IDLE')this.state='RELEASE';}
  this.envelope+=(this.energy-this.envelope)*Math.min(1,dt*6);
  if(active&&this.time-this.lastPulse>(.8-.5*this.energy)/m.speed){this.count++;this.emit();}
  this.pulses=this.pulses.filter(p=>this.time-p.at<2.5);
  // A damped spring solves each local control point. Correlated noise changes the load.
  const stiffness=65*m.recovery,damping=(1.05-.65*m.elasticity)*2*Math.sqrt(stiffness);
  for(let i=0;i<6;i++){
   const n=this.nodes[i],t=this.time*m.speed;
   const bias=[[-.055,-.018],[.06,-.03],[.012,.018],[-.018,-.018],[.045,.04],[-.035,.04]][i];
   const target=active?this.envelope:0;
   const tx=target*(bias[0]+noise(t*1.1+i*.23,18)*.042+noise(t*2.4,i*29)*.012);
   const ty=target*(bias[1]+noise(t*.9+i*.3,42)*.035+noise(t*2.1,i*13)*.014);
   for(let j=0;j<3;j++){const h=dt/3;n.vx+=((tx-n.x)*stiffness-damping*n.vx)*h;n.vy+=((ty-n.y)*stiffness-damping*n.vy)*h;n.x+=n.vx*h;n.y+=n.vy*h;}
  }
  // Optional single-source peak cut: never alpha-crossfade different poses.
  if(this.config.expression!=='peak')this.source='neutral';
  if(this.config.expression==='peak'&&this.energy>.9&&!this.switched){this.source='laugh';this.switched=true;}
  if(this.source==='laugh'&&this.energy<.4)this.source='neutral';
  if(!active&&this.energy===0&&this.envelope<.001&&this.nodes.every(n=>Math.hypot(n.x,n.y,n.vx,n.vy)<.001))this.reset();
 }
 snapshot(){return {state:this.state,energy:this.energy,envelope:this.envelope,held:this.held,source:this.source,count:this.count,nodes:this.nodes.map(n=>({...n})),time:this.time};}
}
