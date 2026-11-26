import {activateAudio,observeAudioContext} from '../audio/activation.js';
// Blend the end of the recording into its beginning on a private playback buffer.
// The first pass includes the full attack. Later loops skip the overlapped attack.
export class LaughPlayer {
 constructor(onWarning){this.onWarning=onWarning;this.settings={volume:.7,offset:0,fade:.4};}
 context(){if(!this.ctx){this.ctx=new AudioContext({latencyHint:'interactive'});this.unobserve=observeAudioContext(this.ctx,this.onWarning);}return this.ctx;}
 async unlock(){await activateAudio(this.context(),this.prepareAudio,()=>{if(!this.original)throw Error('웃음소리 파일이 준비되지 않았습니다.');this.prepare();});}
 async decode(blob){return this.context().decodeAudioData(await blob.arrayBuffer());}
 configure(settings){
  this.settings=settings;
  if(this.voice&&!this.releasing)this.level(settings.volume,.02);
 }
 install(buffer){
  this.stop();
  this.original=buffer;
  this.prepared=null;
 }
 prepare(){
  const b=this.original;
  const start=Math.min(b.length-1,Math.round(this.settings.offset*b.sampleRate));
  if(this.prepared?.start===start)return this.prepared;
  const length=b.length-start, overlap=Math.min(Math.floor(length/4),Math.round(.05*b.sampleRate));
  const loop=this.ctx.createBuffer(b.numberOfChannels,length,b.sampleRate);
  for(let ch=0;ch<b.numberOfChannels;ch++){
   const data=loop.getChannelData(ch);
   data.set(b.getChannelData(ch).subarray(start));
   for(let i=0;i<overlap;i++){
    const weight=(i+1)/(overlap+1),tail=length-overlap+i;
    data[tail]+=weight*(data[i]-data[tail]);
   }
  }
  return this.prepared={start,loop,loopStart:overlap/b.sampleRate};
 }
 level(value,time){
  const param=this.voice.gain.gain,now=this.ctx.currentTime;
  param.cancelAndHoldAtTime(now);
  param.linearRampToValueAtTime(value,now+time);
 }
 play(){
  if(!this.original||this.ctx.state!=='running')return false;
  if(this.voice&&!this.releasing)return true;
  clearTimeout(this.timer);
  this.releasing=false;
  if(!this.voice){
   const {loop,loopStart}=this.prepare();
   const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
   source.buffer=loop;source.loop=true;source.loopStart=loopStart;source.loopEnd=loop.duration;
   source.connect(gain);gain.connect(this.ctx.destination);
   gain.gain.value=0;this.voice={source,gain};source.start();
  }
  this.level(this.settings.volume,.012);
  return true;
 }
 release(){
  if(!this.voice||this.releasing)return;
  this.releasing=true;
  this.level(0,this.settings.fade);
  this.timer=setTimeout(()=>this.stop(),this.settings.fade*1000+15);
 }
 stop(){
  clearTimeout(this.timer);
  if(this.voice){this.voice.source.stop();this.voice.source.disconnect();this.voice.gain.disconnect();}
  this.voice=null;this.releasing=false;
 }
 destroy(){this.unobserve?.();this.stop();this.ctx?.close();}
}
