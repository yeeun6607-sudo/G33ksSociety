import {isolateHorse} from './stretch.js';
const surface=(w,h,read=false)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d',read?{willReadFrequently:true}:undefined)];};
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export class TemporalEcho {
  constructor(onError){
    this.onError=onError;this.frames=[];this.pool=[];this.count=0;this.current=null;this.generation=0;
    [this.live,this.ctx]=surface(1920,1080);[this.mask,this.maskCtx]=surface(480,270,true);
  }
  async load(url){
    const generation=++this.generation,v=document.createElement('video');
    Object.assign(v,{muted:true,playsInline:true,preload:'auto'});
    this.pending?.abort();
    try{await new Promise((resolve,reject)=>{
      const cleanup=()=>{clearTimeout(timer);v.onloadeddata=null;v.onerror=null;};
      const abort=()=>{cleanup();reject(new Error('각성 영상을 읽지 못했습니다. MP4를 다시 선택하세요.'));};
      const timer=setTimeout(abort,20000);this.pending={v,abort};v.onloadeddata=()=>{cleanup();resolve();};v.onerror=abort;v.src=url;v.load();
    });if(v.videoWidth*v.videoHeight>9000000)throw new Error('각성 영상은 4K 이하로 선택하세요.');}
    catch(e){v.removeAttribute('src');v.load();if(this.closed||generation!==this.generation)return;throw e;}
    if(this.closed||generation!==this.generation){v.removeAttribute('src');v.load();return;}
    this.pending=null;this.clear();if(this.video){this.video.onerror=null;this.video.removeAttribute('src');this.video.load();}
    this.video=v;this.ready=true;this.lastMedia=-1;
    v.onerror=()=>{this.onError('각성 영상 재생 오류: 대기 영상으로 복귀합니다.');this.clear();};
    this.process(0);
  }
  process(now){
    const v=this.video;if(!v||v.readyState<2||v.seeking||v.currentTime===this.lastMedia)return;
    this.maskCtx.drawImage(v,0,0,480,270);const d=this.maskCtx.getImageData(0,0,480,270);
    isolateHorse(d,9);this.maskCtx.putImageData(d,0,0);
    this.ctx.globalCompositeOperation='copy';this.ctx.drawImage(v,0,0,1920,1080);
    this.ctx.globalCompositeOperation='destination-in';this.ctx.drawImage(this.mask,0,0,1920,1080);
    this.ctx.globalCompositeOperation='source-over';this.lastMedia=v.currentTime;
    if(this.current)this.current.mediaTime=v.currentTime;
  }
  hit(source,rect,now){
    if(!this.ready)return false;
    const first=!this.current;
    if(first){
      this.clearFrames();this.count=0;this.started=now;this.startRect={...rect};
      [this.departure,this.departureCtx]=surface(960,540);this.departureCtx.drawImage(source,0,0,960,540);
      this.current={image:this.live,rect:{...rect},mediaTime:this.video.currentTime};
      this.lastSample=now;this.process(now);
    }
    this.release=null;this.count=Math.min(9999,this.count+1);this.lastHit=now;this.boostUntil=now+900;
    // Repeated HIT never seeks. At the end, hold the final exposure until IDLE.
    if(!this.video.ended)this.video.play().catch(e=>{this.onError(e.message);this.clear();});
    return first;
  }
  idle(now,duration){if(this.current&&!this.release)this.release={at:now,duration};}
  clearFrames(){for(const f of this.frames)this.pool.push(f.image);this.frames=[];while(this.pool.length>16)this.pool.pop().width=0;}
  clear(){
    this.clearFrames();this.current=null;this.release=null;this.count=0;this.lastHit=null;
    if(this.departure){this.departure.width=0;this.departure=null;}
    if(this.video){this.video.pause();this.video.currentTime=0;}this.lastMedia=-1;
  }
  advance(now,watchdog,duration,config){
    this.process(now);if(!this.current)return;
    if(watchdog&&now-this.lastHit>=12000)this.idle(this.lastHit+12000,duration);
    if(this.release&&now-this.release.at>=this.release.duration){this.clear();return;}
    // One shared camera transform keeps the video's own zoom and gait intact.
    const t=smooth((now-this.started)/1100),r=this.startRect;
    this.current.rect={x:r.x*(1-t),y:r.y*(1-t),w:r.w+(1920-r.w)*t,h:r.h+(1080-r.h)*t};
    const boosted=now<this.boostUntil;
    const interval=config.interval*1000*(boosted?.55:1);
    if(!this.release&&now-this.lastSample>=interval&&this.current.mediaTime!==this.frames.at(-1)?.mediaTime){
      const image=this.pool.pop()||surface(960,540)[0], capture=image.getContext('2d');
      capture.clearRect(0,0,960,540);capture.drawImage(this.live,0,0,960,540);
      this.frames.push({image,rect:{...this.current.rect},mediaTime:this.current.mediaTime,at:now});this.lastSample=now;
    }
    const max=Math.min(16,config.max+(boosted?3:0));
    while(this.frames.length&&(this.frames.length>max||now-this.frames[0].at>config.duration*1000))this.pool.push(this.frames.shift().image);
    if(this.departure&&now-this.started>650){this.departure.width=0;this.departure=null;}
  }
  draw(ctx,now,config,background){
    if(!this.current)return;
    const enter=smooth((now-this.started)/300);
    const release=this.release?smooth((now-this.release.at)/this.release.duration):0;
    const alpha=1-release;
    ctx.save();ctx.globalAlpha=enter*alpha;ctx.drawImage(background,0,0);
    const paint=(image,r,a,dx=0)=>{ctx.globalAlpha=a;ctx.drawImage(image,r.x+dx,r.y,r.w,r.h);};
    if(this.departure){const t=Math.min(1,(now-this.started)/600);for(let i=3;i>=1;i--)paint(this.departure,this.startRect,(1-t)*.22*alpha,-i*(12+70*t));}
    for(const f of this.frames){
      const age=now-f.at;if(age<config.interval*450)continue;
      const fade=(1-Math.min(1,age/(config.duration*1000)))**1.4;
      paint(f.image,f.rect,config.opacity*fade*alpha*enter*(now<this.boostUntil?1.2:1));
    }
    paint(this.live,this.current.rect,enter*alpha);
    ctx.restore();
  }
  destroy(){this.closed=true;this.generation++;this.pending?.abort();this.clear();if(this.video){this.video.onerror=null;this.video.removeAttribute('src');this.video.load();}for(const c of [this.live,this.mask,...this.pool])c.width=0;this.pool=[];}
}
