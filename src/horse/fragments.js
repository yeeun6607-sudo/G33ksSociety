import {isolateHorse} from './stretch.js';
const names=['ORIGINAL','TERRACES','FAN','COLUMNS','DIAGONAL WEAVE','HORIZONTAL STACK','VERTICAL PRESS','RADIAL','SPIRAL','ORBIT','CONSTELLATION','GRID','ARCH'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class FragmentHorse {
  constructor(canvas,config,onStats,onError,onCapture){
    Object.assign(this,{canvas,config,onStats,onError,onCapture});canvas.width=1920;canvas.height=1080;this.ctx=canvas.getContext('2d',{alpha:false});
    this.live=document.createElement('canvas');this.mask=document.createElement('canvas');this.mask.width=480;this.mask.height=270;this.maskCtx=this.mask.getContext('2d',{willReadFrequently:true});this.loopCount=0;this.captureCount=0;this.lastMedia=-1;
    this.texture=document.createElement('canvas');this.ready=false;this.state=0;this.count=0;this.tiles=[];this.lastReport=0;this.generation=0;
    this.tick=this.tick.bind(this);this.raf=requestAnimationFrame(this.tick);
  }
  async load(url){
    const generation=++this.generation,video=document.createElement('video');
    Object.assign(video,{muted:true,playsInline:true,loop:true,preload:'auto'});this.pending?.abort();
    try{await new Promise((resolve,reject)=>{
      const cleanup=()=>{clearTimeout(timer);video.onloadeddata=null;video.onerror=null;};
      const abort=()=>{cleanup();reject(new Error('대기 MP4를 불러오지 못했습니다.'));};
      const timer=setTimeout(abort,20000);this.pending={video,abort};video.onloadeddata=()=>{cleanup();resolve();};video.onerror=abort;video.src=url;video.load();
    });if(video.videoWidth*video.videoHeight>9000000)throw new Error('4K 이하 영상을 선택하세요.');await video.play();}
    catch(e){video.removeAttribute('src');video.load();if(this.closed||generation!==this.generation)return;throw e;}
    if(this.closed||generation!==this.generation){video.pause();video.removeAttribute('src');video.load();return;}
    this.pending=null;if(this.video){this.video.pause();this.video.removeAttribute('src');this.video.load();}
    this.video=video;this.live.width=video.videoWidth;this.live.height=video.videoHeight;
    this.texture.width=video.videoWidth;this.texture.height=video.videoHeight;
    this.ready=true;this.clear();this.lastMedia=-1;this.processVideo();this.onError('');
    video.onerror=()=>this.onError('대기 영상 재생 오류: 영상 탭에서 다시 불러오세요.');
  }
  processVideo(){
    const v=this.video;if(!v||v.readyState<2||v.seeking||v.currentTime===this.lastMedia)return;
    if(v.currentTime<this.lastMedia-.5)this.loopCount++;this.lastMedia=v.currentTime;
    const m=this.maskCtx;m.drawImage(v,0,0,480,270);const d=m.getImageData(0,0,480,270);
    this.background=`rgb(${d.data[0]} ${d.data[1]} ${d.data[2]})`;
    isolateHorse(d,9);m.putImageData(d,0,0);
    const c=this.live.getContext('2d');c.globalCompositeOperation='copy';c.drawImage(v,0,0,this.live.width,this.live.height);
    c.globalCompositeOperation='destination-in';c.drawImage(this.mask,0,0,this.live.width,this.live.height);c.globalCompositeOperation='source-over';
    this.updateRect();
  }
  updateRect(){const w=1920*this.config.fragment.scale,h=w*this.live.height/this.live.width;this.rect={x:1920-w,y:1080-h+this.config.fragment.y,w,h};}
  capture(){
    const c=this.texture.getContext('2d',{willReadFrequently:true});c.globalCompositeOperation='copy';c.drawImage(this.live,0,0);c.globalCompositeOperation='source-over';
    this.pixels=c.getImageData(0,0,this.texture.width,this.texture.height).data;this.captureTime=this.lastMedia;this.captureCount++;this.rebuild();
  }
  rebuild(){
    const f=this.config.fragment,aspect=this.texture.width/this.texture.height;
    const ratio=f.split===1?3:1,cols=Math.max(4,Math.round(Math.sqrt(f.count*aspect/ratio))),rows=Math.max(3,Math.round(f.count/cols));
    const w=1920*f.scale,h=w/aspect,x=1920-w,y=1080-h+f.y;
    this.rect={x,y,w,h};this.tiles=[];
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const sx=Math.round(col*this.texture.width/cols),sy=Math.round(row*this.texture.height/rows),sw=Math.round((col+1)*this.texture.width/cols)-sx,sh=Math.round((row+1)*this.texture.height/rows)-sy;
      let visible=false;for(let yy=sy;yy<sy+sh&&!visible;yy+=3)for(let xx=sx;xx<sx+sw;xx+=3)if(this.pixels[(yy*this.texture.width+xx)*4+3]>64){visible=true;break;}
      if(!visible)continue;
      const tw=sw/this.texture.width*w,th=sh/this.texture.height*h;
      const home={x:x+(sx+sw/2)/this.texture.width*w,y:y+(sy+sh/2)/this.texture.height*h,a:0};
      this.tiles.push({sx,sy,sw,sh,w:tw,h:th,col,row,cols,rows,home,current:{...home},from:{...home},to:{...home},rear:col===cols-1});
    }
    this.tiles.forEach((t,i)=>{t.index=i;t.total=this.tiles.length;});
    this.state=0;this.count=0;this.transition=null;this.lastHit=null;this.draw();
  }
  target(t,state){
    const f=this.config.fragment,h=t.home;if(!state)return {...h};
    const u=t.col/(t.cols-1),v=t.row/(t.rows-1);let x,y,a=0;
    if(state===1){x=260+u*1300+Math.floor(v*4)*85;y=180+Math.floor(v*4)*205+(t.row%2)*28;a=(Math.floor(v*4)%2?1:-1)*.10;}
    if(state===2){const angle=-1.15+v*2.3,radius=300+u*580;x=1770-Math.cos(angle)*radius;y=540+Math.sin(angle)*radius*.53;a=-angle*.6;}
    if(state===3){const band=t.col%3;x=470+band*440+Math.floor(t.col/3)*16;y=155+v*740+(band===1?-75:0);a=(band-1)*.22;}
    if(state===4){x=300+u*1350+(t.row%2?90:-90);y=180+v*650+(u-.5)*260;a=t.row%2?.25:-.25;}
    const q=t.index/Math.max(1,t.total-1);
    if(state===5){const band=t.row%5;x=260+u*1390;y=235+band*145+Math.floor(t.row/5)*15;a=(band%2?-.04:.04);}
    if(state===6){x=880+(u-.5)*420+(t.row%2?42:-42);y=100+v*880;a=(u-.5)*.35;}
    if(state===7){const spoke=t.col%8,theta=spoke*Math.PI/4,r=110+v*365;x=960+Math.cos(theta)*r*1.5;y=540+Math.sin(theta)*r;a=theta;}
    if(state===8){const theta=q*Math.PI*5,r=70+q*380;x=960+Math.cos(theta)*r*1.6;y=540+Math.sin(theta)*r;a=theta+.4;}
    if(state===9){const theta=u*Math.PI*2,r=180+v*240;x=960+Math.cos(theta)*r*1.4;y=540+Math.sin(theta)*r;a=theta*.4;}
    if(state===10){const cluster=t.index%5,cx=[400,850,1370,650,1480][cluster],cy=[290,230,360,790,800][cluster];const local=Math.floor(t.index/5);x=cx+((local%4)-1.5)*65;y=cy+(Math.floor(local/4)-2)*52;a=(cluster-2)*.14;}
    if(state===11){const columns=Math.ceil(Math.sqrt(t.total*1.8)),row=Math.floor(t.index/columns),col=t.index%columns;x=230+col*(1460/columns);y=150+row*(780/Math.ceil(t.total/columns));a=(row+col)%2?.06:-.06;}
    if(state===12){const theta=Math.PI+u*Math.PI,r=210+v*240;x=960+Math.cos(theta)*r*1.8;y=900+Math.sin(theta)*r*1.65;a=(u-.5)*.7;}
    const mix=f.distance; a*=f.rotation/30;
    // All regions, including the rear column, participate in the same transform.
    const extentX=Math.abs(Math.cos(a))*t.w/2+Math.abs(Math.sin(a))*t.h/2;
    const extentY=Math.abs(Math.sin(a))*t.w/2+Math.abs(Math.cos(a))*t.h/2;
    return {x:clamp(h.x+(x-h.x)*mix,extentX,1920-extentX),y:clamp(h.y+(y-h.y)*mix,extentY,1080-extentY),a};
  }
  move(state,now,duration){
    this.advance(now);this.state=state;
    for(const t of this.tiles){t.from={...t.current};t.to=this.target(t,state);}
    this.transition={at:now,duration};
  }
  hit(now=performance.now()){
    if(!this.ready)return false;const first=!this.count;if(first)this.capture();this.release=null;this.count++;this.lastHit=now;
    const sets=[[1,2,3,4,5,6,7,8,9,10,11,12],[12,11,10,9,8,7,6,5,4,3,2,1],[1,3,2,4,7,5,9,6,11,8,12,10]];const order=sets[this.config.fragment.order];
    this.move(order[(this.count-1)%12],now,this.config.fragment.duration*1000);this.onCapture?.(first);this.draw();return true;
  }
  idle(){this.onIdle?.();if(this.state&&!this.release){this.release={at:performance.now(),duration:clamp(this.config.stretch.resetDuration,1.5,2.5)*1000};this.lastHit=null;}}
  clear(){this.state=0;this.count=0;this.transition=null;this.release=null;this.lastHit=null;this.tiles=[];if(this.ready)this.updateRect();}
  advance(now){
    if(!this.transition)return;
    const p=clamp((now-this.transition.at)/this.transition.duration,0,1),ease=p<.5?2*p*p:1-(-2*p+2)**2/2;
    for(const t of this.tiles){
      const arc=Math.sin(Math.PI*p)*Math.min(26,this.config.fragment.distance*22);
      t.current={x:t.from.x+(t.to.x-t.from.x)*ease,y:t.from.y+(t.to.y-t.from.y)*ease-arc,a:t.from.a+(t.to.a-t.from.a)*ease};
    }
    if(p===1)this.transition=null;
  }
  draw(){
    if(!this.ready)return;const start=performance.now(),ctx=this.ctx;ctx.fillStyle=this.background;ctx.fillRect(0,0,1920,1080);
    const fade=this.release?clamp((performance.now()-this.release.at)/this.release.duration,0,1):0;
    const blend=fade*fade*(3-2*fade);
    if(!this.state||this.release){ctx.globalAlpha=this.state?blend:1;ctx.drawImage(this.live,this.rect.x,this.rect.y,this.rect.w,this.rect.h);ctx.globalAlpha=1;}
    if(this.state){ctx.globalAlpha=1-blend;for(const t of this.tiles){ctx.save();ctx.translate(t.current.x,t.current.y);ctx.rotate(t.current.a);ctx.drawImage(this.texture,t.sx,t.sy,t.sw,t.sh,-t.w/2,-t.h/2,t.w,t.h);ctx.restore();}ctx.globalAlpha=1;}
    this.drawMs=performance.now()-start;this.updatePreview();
  }
  setConfig(config){const previous=this.config;this.config=config;if(this.ready&&JSON.stringify(previous.fragment)!==JSON.stringify(config.fragment))this.clear();}
  updatePreview(){if(this.preview&&this.ready)this.preview.getContext('2d').drawImage(this.canvas,0,0,this.preview.width,this.preview.height);}
  resumePlayback(){this.video?.play().catch(e=>this.onError(e.message));} togglePlayback(){if(this.video?.paused)this.resumePlayback();else this.video?.pause();}
  tick(now){if(this.closed)return;this.processVideo();if(this.config.input.watchdog&&this.lastHit!==null&&now-this.lastHit>=12000)this.idle();if(this.transition)this.advance(now);if(this.release&&now-this.release.at>=this.release.duration)this.clear();if(this.ready)this.draw();if(now-this.lastReport>200){this.onStats(this.snapshot());this.lastReport=now;}this.raf=requestAnimationFrame(this.tick);}
  snapshot(){return {ready:this.ready,actionReady:this.ready,state:this.release?'RELEASE':names[this.state],pose:names[this.state],count:this.count,echoes:this.tiles.length,fragments:this.tiles.length,width:this.texture.width,height:this.texture.height,drawMs:this.drawMs||0,processMs:this.drawMs||0,rect:this.rect,transition:!!this.transition,rightEdge:1920,mediaTime:this.lastMedia,duration:this.video?.duration,loopCount:this.loopCount,captureTime:this.captureTime,captureCount:this.captureCount,videoPaused:this.video?.paused};}
  destroy(){this.closed=true;this.generation++;cancelAnimationFrame(this.raf);this.pending?.abort();if(this.video){this.video.onerror=null;this.video.pause();this.video.removeAttribute('src');this.video.load();}this.texture.width=0;this.live.width=0;this.mask.width=0;this.tiles=[];}
}
