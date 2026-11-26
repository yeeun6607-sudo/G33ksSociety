import {activateAudio,observeAudioContext} from '../audio/activation.js';
// Audio observes accepted particle swipes; it never changes tracking or physics.
export class SwipeSoundGate {
 constructor(play,activity){this.play=play;this.activity=activity;this.last=-Infinity;this.direction=0;}
 observe(x0,y0,x1,y1,dt,affected,now=performance.now()){
  if(!affected)return;
  const dx=x1-x0,dy=y1-y0;if(Math.hypot(dx,dy)<2||dt<=0)return;
  const direction=Math.abs(dx)>=Math.abs(dy)?Math.sign(dx):Math.sign(dy)*2;
  const onset=now-this.last>180||(direction!==this.direction&&Math.hypot(dx,dy)>=25);
  this.last=now;this.direction=direction;if(onset)this.play();else this.activity?.();
 }
}
export class AsciiAudio {
 constructor(config,onStatus,onWarning=onStatus){Object.assign(this,{config,onStatus,onWarning});this.buffers={};this.loads={};this.closed=false;this.wanted=false;this.bgmStarts=0;this.bgm2Starts=0;this.swipeStarts=0;this.ducked=false;}
 context(){if(!this.ctx){this.ctx=new AudioContext({latencyHint:'interactive'});this.unobserve=observeAudioContext(this.ctx,this.onWarning);this.master=this.ctx.createGain();this.master.gain.value=this.config.muted?0:1;this.master.connect(this.ctx.destination);this.bgmGain=this.ctx.createGain();this.bgm2Gain=this.ctx.createGain();this.swipeGain=this.ctx.createGain();this.envelope=this.ctx.createGain();this.envelope.connect(this.swipeGain);for(const gain of [this.bgmGain,this.bgm2Gain,this.swipeGain])gain.connect(this.master);this.bgmGain.gain.value=this.config.bgmVolume;this.bgm2Gain.gain.value=this.config.bgm2Volume;this.swipeGain.gain.value=this.config.swipeVolume;}return this.ctx;}
 loopBuffer(buffer){
  const ctx=this.context(),n=buffer.length,cross=Math.min(Math.round(buffer.sampleRate*.06),Math.floor(n/4));
  const out=ctx.createBuffer(buffer.numberOfChannels,n-cross,buffer.sampleRate);
  for(let c=0;c<buffer.numberOfChannels;c++){const src=buffer.getChannelData(c),dst=out.getChannelData(c);dst.set(src.subarray(0,n-cross));for(let i=0;i<cross;i++){const t=i/cross;dst[i]=src[n-cross+i]*(1-t)+src[i]*t;}}
  return out;
 }
 async load(key,url){const generation=(this.loads[key]||0)+1;this.loads[key]=generation;
  const response=await fetch(url);if(!response.ok)throw new Error('오디오 파일을 읽지 못했습니다.');
  if(this.closed)return;
  const buffer=await this.context().decodeAudioData(await response.arrayBuffer());if(this.closed||this.loads[key]!==generation)return;
  if(key==='bgm'||key==='bgm2'){const next=this.loopBuffer(buffer);this.stopBgm(key);this.buffers[key]=next;if(key==='bgm')this.originalDuration=buffer.duration;if(this.wanted&&this.ctx.state==='running')this.startBgm(key);}
  else{this.stopSwipe();this.buffers.swipe=buffer;}this.onStatus?.('음원 준비됨');
 }
 async start(){this.wanted=true;if(this.closed)return;await activateAudio(this.context(),this.prepareAudio,()=>{if(this.config.enabled&&!this.buffers.bgm)throw Error('BGM 1 파일이 준비되지 않았습니다.');});if(this.closed)return;this.startBgm();this.startBgm('bgm2');this.onStatus?.(this.ctx.state==='running'?'BGM 재생 중':'오디오 활성화가 필요합니다.');}
 startBgm(key='bgm'){if(this.closed||!this.config.enabled||this[key]||!this.buffers[key]||this.ctx?.state!=='running')return;
  const s=this.ctx.createBufferSource();s.buffer=this.buffers[key];s.loop=true;s.connect(key==='bgm'?this.bgmGain:this.bgm2Gain);s.start();this[key]=s;this[key+'StartedAt']=this.ctx.currentTime;this[key+'Starts']++;
 }
 rampGain(g,target,duration){if(!this.ctx)return;const t=this.ctx.currentTime;if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);else{g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);}g.linearRampToValueAtTime(target,t+duration);}
 updateDucking(){if(!this.ctx)return;const factor=this.ducked?1-this.config.duckAmount:1,duration=this.ducked?this.config.duckAttack:this.config.duckRelease;this.rampGain(this.bgmGain.gain,this.config.bgmVolume*factor,duration);this.rampGain(this.bgm2Gain.gain,this.config.bgm2Volume*factor,duration);}
 holdEnvelope(){const g=this.envelope.gain,t=this.ctx.currentTime;if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);else{const v=g.value;g.cancelScheduledValues(t);g.setValueAtTime(v,t);}return g;}
 touchSwipe(){
  if(!this.swipe)return false;
  const now=this.ctx.currentTime;
  if(now>=this.fadeEnd){this.stopSwipe();return false;}
  const g=this.holdEnvelope(),fading=now>=this.fadeAt;
  if(fading)g.linearRampToValueAtTime(1,now+.05);else g.setValueAtTime(1,now);
  this.lastSwipeAt=now;this.fadeAt=now+3;this.fadeEnd=this.fadeAt+.8;
  g.setValueAtTime(1,this.fadeAt);g.linearRampToValueAtTime(0,this.fadeEnd);
  clearTimeout(this.swipeTimer);const source=this.swipe;
  const finish=()=>{if(this.closed||this.swipe!==source)return;const remaining=this.fadeEnd-this.ctx.currentTime;if(remaining>0){this.swipeTimer=setTimeout(finish,Math.max(25,remaining*1000));return;}this.stopSwipe();};
  this.swipeTimer=setTimeout(finish,3805);return true;
 }
 playSwipe(){if(this.closed||!this.config.enabled)return false;if(this.ctx?.state!=='running'){this.onStatus?.('전시 시작 또는 오디오 활성화를 눌러 주세요.');return false;}if(!this.buffers.swipe)return false;
  if(this.touchSwipe())return true;
  const s=this.ctx.createBufferSource();s.buffer=this.buffers.swipe;s.loop=false;s.connect(this.envelope);this.swipe=s;this.ducked=true;this.updateDucking();
  s.onended=()=>{s.disconnect();if(this.swipe!==s)return;clearTimeout(this.swipeTimer);this.swipe=null;this.ducked=false;this.updateDucking();};
  const requested=Number.isFinite(this.config.startOffset)?this.config.startOffset:0;this.lastOffset=Math.max(0,Math.min(requested,Math.max(0,s.buffer.duration-.01)));s.start(0,this.lastOffset);this.swipeStartedAt=this.ctx.currentTime;this.swipeStarts++;this.fadeAt=Infinity;this.fadeEnd=Infinity;this.touchSwipe();return true;
 }
 stopSwipe(restore=true){clearTimeout(this.swipeTimer);if(this.swipe){const s=this.swipe;this.swipe=null;s.onended=null;s.stop();s.disconnect();}if(this.envelope){const g=this.holdEnvelope();g.setValueAtTime(1,this.ctx.currentTime);}if(restore){this.ducked=false;this.updateDucking();}}
 stopBgm(key='bgm'){if(this[key]){this[key].stop();this[key].disconnect();this[key]=null;}}
 async testBgm(key){if(this.closed)return false;await this.context().resume();if(!this.buffers[key]){this.onStatus?.('먼저 해당 BGM 파일을 등록하세요.');return false;}this.wanted=true;this.startBgm(key);this.onStatus?.(key==='bgm'?'BGM 1 재생 중':'BGM 2 재생 중');return true;}
 configure(config){this.config=config;if(this.ctx){this.swipeGain.gain.setTargetAtTime(config.swipeVolume,this.ctx.currentTime,.03);this.master.gain.setTargetAtTime(config.muted?0:1,this.ctx.currentTime,.03);this.updateDucking();}if(!config.enabled){this.stopBgm();this.stopBgm('bgm2');this.stopSwipe();}else if(this.wanted&&this.ctx?.state==='running'){this.startBgm();this.startBgm('bgm2');}}
 snapshot(){return {bgm2Playing:!!this.bgm2,bgm2Starts:this.bgm2Starts,bgm2Gain:this.bgm2Gain?.gain.value,muted:!!this.config.muted,musicState:!this.swipe?'STOPPED':this.ctx.currentTime>=this.fadeAt?'FADING':'PLAYING',lastSwipeAt:this.lastSwipeAt??null,swipePosition:this.swipe?Math.min(this.buffers.swipe.duration,this.lastOffset+this.ctx.currentTime-this.swipeStartedAt):0,envelopeGain:this.envelope?.gain.value,fadeAt:this.fadeAt,fadeEnd:this.fadeEnd,startOffset:this.lastOffset??0,swipeDuration:this.buffers.swipe?.duration||0,state:this.ctx?.state||'uninitialized',bgmStarts:this.bgmStarts,swipeStarts:this.swipeStarts,bgmPlaying:!!this.bgm,swipePlaying:!!this.swipe,ducked:this.ducked,bgmGain:this.bgmGain?.gain.value,bgmTime:this.bgm&&this.ctx?(this.ctx.currentTime-this.bgmStartedAt)%this.buffers.bgm.duration:0,loopDuration:this.buffers.bgm?.duration,sourceDuration:this.originalDuration};}
 destroy(){this.closed=true;this.unobserve?.();this.stopSwipe(false);this.stopBgm();this.stopBgm('bgm2');this.ctx?.close();this.buffers={};}
}
