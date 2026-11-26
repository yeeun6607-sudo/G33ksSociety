import {activateAudio,observeAudioContext} from '../audio/activation.js';
export class HorseAudio {
  constructor(config,onStatus,onWarning=onStatus){this.onWarning=onWarning;this.config=config;this.onStatus=onStatus;this.buffers={};this.sources=new Map();this.loads={};this.ready=false;this.closed=false;this.lastHit=-Infinity;this.starts=0;this.suppressed=0;}
  context(){if(!this.ctx){this.ctx=new AudioContext({latencyHint:'interactive'});this.unobserve=observeAudioContext(this.ctx,this.onWarning);this.gain=this.ctx.createGain();this.gain.connect(this.ctx.destination);this.gain.gain.value=this.config.volume;}return this.ctx;}
  async load(key,url){const generation=(this.loads[key]||0)+1;this.loads[key]=generation;if(!url){this.stop(key);delete this.buffers[key];return;}const ctx=this.context(),res=await fetch(url);if(!res.ok)throw new Error('오디오 파일을 읽지 못했습니다.');const buffer=await ctx.decodeAudioData(await res.arrayBuffer());if(this.closed||this.loads[key]!==generation)return;this.stop(key);this.buffers[key]=buffer;}
  async unlock(){if(this.closed)return;const ctx=this.context();await activateAudio(ctx,this.prepareAudio,()=>{if(this.config.enabled&&!this.buffers.neigh)throw Error('말 울음소리 파일이 준비되지 않았습니다.');});if(this.closed)return;this.ready=ctx.state==='running';this.onStatus?.(this.ready?'사운드 준비됨':'사운드 활성화 필요');}
  configure(config){this.config=config;if(this.gain)this.gain.gain.setTargetAtTime(config.volume,this.ctx.currentTime,.03);if(!config.enabled)for(const key of this.sources.keys())this.stop(key);}
  play(test=false){
    if(this.closed||!this.config.enabled)return false;
    if(this.ctx?.state!=='running'){this.onStatus?.('전시 시작 전에 사운드 활성화를 눌러 주세요.');return false;}
    if(!this.buffers.neigh){this.onStatus?.('말 울음소리 MP3/WAV 파일을 등록하세요.');return false;}
    const now=this.ctx.currentTime;
    if(!test&&now-this.lastHit<.2-1e-6){this.suppressed++;return false;}
    this.lastHit=now;this.stop('neigh');this.stop('hit');
    const source=this.ctx.createBufferSource(),level=this.ctx.createGain();source.buffer=this.buffers.neigh;
    source.connect(level);level.connect(this.gain);const voice={source,level};this.sources.set('neigh',voice);
    source.onended=()=>{source.disconnect();level.disconnect();if(this.sources.get('neigh')===voice)this.sources.delete('neigh');};
    source.start(now,0);this.starts++;this.startedAt=now;this.onStatus?.('말 울음소리 재생 중');return true;
  }
  fadeOut(duration=.6){
    const voice=this.sources.get('neigh');if(!voice||!this.ctx)return;
    const now=this.ctx.currentTime,g=voice.level.gain;
    if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(now);else{g.cancelScheduledValues(now);g.setValueAtTime(g.value,now);}
    g.linearRampToValueAtTime(0,now+duration);voice.source.stop(now+duration+.01);this.lastHit=-Infinity;
  }
  stop(key){const voice=this.sources.get(key);if(voice){voice.source.stop();voice.source.disconnect();voice.level.disconnect();this.sources.delete(key);}}
  destroy(){this.closed=true;this.unobserve?.();for(const key of this.sources.keys())this.stop(key);this.ctx?.close();this.buffers={};}
}
