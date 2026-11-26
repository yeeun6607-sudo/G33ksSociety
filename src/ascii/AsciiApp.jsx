import {publicAsset} from '../paths.js';
import {preloadAudio,startAudioExhibition} from '../audio/activation.js';
import {managed} from '../exhibition/bridge.js';
import React,{useEffect,useRef,useState} from 'react';
import AdminBar from '../components/AdminBar.jsx';
import {Slider,Section,Toggle} from '../components/Controls.jsx';
import {KEY,defaults,normalize,videoRect} from './config.js';
import {AsciiRenderer} from './renderer.js';
import {videoRegion} from './videoMotion.js';
import {HandCamera} from './tracking.js';
import {SwipeTrace} from './swipeTrace.js';
import {TrackingCursor, cursorExpiry} from './trackingCursor.js';
import CursorReadings from './CursorReadings.jsx';
import SwipeDiagnostics from './SwipeDiagnostics.jsx';
import SwipeComparison from './SwipeComparison.jsx';
import {createGrid} from './physics.js';
import {AsciiAudio,SwipeSoundGate} from './audio.js';
import {audioStorageKey,defaultAudio,readPackagedAudio,parseAudioBundle,blobData} from './audioBundle.js';
import {readAudio,saveAudio} from './storage.js';
import {readVideo,saveVideo} from './storage.js';
import './ascii.css';
const load=()=>{try{return normalize(JSON.parse(localStorage.getItem(KEY)));}catch{return normalize();}};
const download=(value,name)=>{const u=URL.createObjectURL(new Blob([value],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
export default function AsciiApp(){
 const [config,setConfig]=useState(load),[exhibit,setExhibit]=useState(new URLSearchParams(location.search).get('mode')==='exhibit'),[tab,setTab]=useState('interaction'),[compare,setCompare]=useState('particles'),[grid,setGrid]=useState(false),[guides,setGuides]=useState(true),[stats,setStats]=useState({state:'IDLE',particles:7020,active:0,fps:0,cpuMs:0,gpuMs:null,mediaTime:0,duration:70.06}),[camera,setCamera]=useState({state:'OFF',connected:false}),[devices,setDevices]=useState([]),[notice,setNotice]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[name,setName]=useState('1_1_G33ks.mp4'),[logs,setLogs]=useState([]);
 const [compareCursors,setCompareCursors]=useState(false);
 const cursor=useRef(null),cursorOptions=useRef(null);
 cursorOptions.current={compare:compareCursors,preview:tab==='webcam'};
 const [swipeDuration,setSwipeDuration]=useState(0);
 const [soundStatus,setSoundStatus]=useState('전시 시작 시 오디오 활성화'),[soundNames,setSoundNames]=useState({bgm:'VALUE DIALOGUES — AURA B_23s',bgm2:'파일을 등록하세요',swipe:'ZACH YAM — CHIMES'});
 const audio=useRef(),soundUrls=useRef({});
 const canvas=useRef(),source=useRef(),camVideo=useRef(),overlay=useRef(),preview=useRef(),camOverlay=useRef(),renderer=useRef(),tracker=useRef(),cfg=useRef(config),mode=useRef(exhibit),drag=useRef(),mediaURL=useRef(),paths=useRef([]),gridRef=useRef(grid),guideRef=useRef(guides),alive=useRef(true);cfg.current=config;mode.current=exhibit;gridRef.current=grid;guideRef.current=guides;
 const addLog=message=>setLogs(v=>[{message,time:new Date().toLocaleTimeString('ko-KR',{hour12:false})},...v].slice(0,10));
 const listDevices=async()=>{try{const list=await navigator.mediaDevices?.enumerateDevices();if(alive.current)setDevices((list||[]).filter(d=>d.kind==='videoinput'));}catch(e){if(alive.current)addLog(e.message);}};
 useEffect(()=>{
  alive.current=true;let active=true,r,particleSwipe;const a=new AsciiAudio(cfg.current.audio,message=>{if(active)setSoundStatus(message);},message=>{if(active)setNotice(message);});audio.current=a;const soundGate=new SwipeSoundGate(()=>a.playSwipe(),()=>a.touchSwipe());
  try{r=new AsciiRenderer(canvas.current,source.current,cfg.current,s=>{if(active)setStats(s);},message=>{if(active){setError(message);if(message)addLog(message);}});renderer.current=r;particleSwipe=r.swipe.bind(r);r.swipe=(...args)=>{const affected=particleSwipe(...args);soundGate.observe(...args,affected);return affected;};}catch(e){setError(e.message);addLog(e.message);}
  cursor.current=new TrackingCursor();
  const t=new HandCamera(camVideo.current,cfg.current.camera,(...args)=>t.config.method==='continuous'?particleSwipe?.(...args):r?.swipe(...args),s=>{if(!active)return;setCamera(s);if(s.error)addLog(s.error);if(s.state==='MODEL_LOADING')listDevices();},(h,p,time)=>{if(!mode.current)cursor.current.observe(h,time,performance.now());paths.current=p;});tracker.current=t;
  t.motion.onSoundStroke=(...args)=>soundGate.observe(...args,particleSwipe?.(...args,true));
  t.renderState=()=>r;if(!mode.current)t.trace=new SwipeTrace();if(managed)t.connect=async()=>setNotice('통합 관리자에서 카메라를 연결하세요.');
  window.__ASCII__={renderer:r,camera:t,snapshot:()=>r?.snapshot(),getConfig:()=>structuredClone(cfg.current),audio:a};
  const usePackagedSettings=!localStorage.getItem(KEY);
  a.prepareAudio=preloadAudio(async()=>{const packaged=await readPackagedAudio();if(!active)return;if(!packaged)throw Error('전시 오디오 패키지를 읽지 못했습니다. 파일을 확인한 뒤 오디오 활성화를 다시 눌러 주세요.');if(packaged&&usePackagedSettings){setConfig(c=>normalize({...c,audio:packaged.settings}));}for(const key of ['bgm','bgm2','swipe']){if(a.buffers[key])continue;let saved;try{saved=await readAudio(audioStorageKey(key));}catch{}if(!active)return;const asset=packaged?.files[key],url=saved?URL.createObjectURL(saved.blob):asset?.data||defaultAudio[key];if(!url)continue;if(saved){soundUrls.current[key]=url;setSoundNames(n=>({...n,[key]:saved.name}));}else if(asset)setSoundNames(n=>({...n,[key]:asset.name}));if(!a.buffers[key])await a.load(key,url);if(active&&key==='swipe')setSwipeDuration(a.buffers.swipe.duration);}});
  a.prepareAudio().catch(e=>{if(active)setSoundStatus(e.message);});
  (async()=>{let stored;try{stored=await readVideo();}catch{if(active)setNotice('저장한 영상을 읽지 못해 제공 영상을 사용합니다.');}if(!active)return;const url=stored?URL.createObjectURL(stored.blob):publicAsset('ascii/source.mp4');if(stored){mediaURL.current=url;setName(stored.name);}try{if(r)await r.load(url);else{source.current.src=url;source.current.loop=true;await source.current.play();}}catch(e){if(active)setError(e.message);}finally{if(active)setLoading(false);}})();
  listDevices();const refresh=()=>listDevices();navigator.mediaDevices?.addEventListener('devicechange',refresh);
  if(mode.current&&!managed&&cfg.current.camera.autoConnect)t.connect();
  return()=>{active=false;alive.current=false;a.destroy();for(const u of Object.values(soundUrls.current))URL.revokeObjectURL(u);t.destroy();r?.destroy();navigator.mediaDevices?.removeEventListener('devicechange',refresh);if(mediaURL.current)URL.revokeObjectURL(mediaURL.current);delete window.__ASCII__;};
 },[]);
 useEffect(()=>{try{renderer.current?.setConfig(config);audio.current?.configure(config.audio);tracker.current?.configure(config.camera);localStorage.setItem(KEY,JSON.stringify(config));}catch(e){setNotice(e.message);}},[config]);
 useEffect(()=>{const t=tracker.current;if(t){if(exhibit){t.trace=null;cursor.current?.clear();}else t.trace??=new SwipeTrace();}},[exhibit]);
 useEffect(()=>{if(renderer.current)renderer.current.preview=exhibit?'particles':compare;document.title='1-1 — ASCII SWIPE';const u=new URL(location.href);if(exhibit)u.searchParams.set('mode','exhibit');else u.searchParams.delete('mode');history.replaceState(null,'',u);if(exhibit){source.current.loop=true;source.current.play().catch(e=>setError(e.message));if(!managed&&cfg.current.camera.autoConnect&&!tracker.current?.connected&&tracker.current?.status.state!=='CONNECTING')tracker.current?.connect();}else source.current.loop=cfg.current.video.loop;},[exhibit,compare]);
 useEffect(()=>{const key=e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;if(e.code==='KeyE'){if(!mode.current)activateAudio();setExhibit(v=>!v);}if(e.code==='Escape')setExhibit(false);if(e.code==='KeyF')fullscreen();if(!mode.current&&e.code==='KeyR')renderer.current?.reset();if(!mode.current&&e.code==='Space'){e.preventDefault();togglePlay();}};const cancel=()=>{drag.current=null;};window.addEventListener('keydown',key);window.addEventListener('blur',cancel);return()=>{window.removeEventListener('keydown',key);window.removeEventListener('blur',cancel);};},[]);
 useEffect(()=>{
  let raf,lastPreview=0;
  function circle(ctx,x,y,radius,color,alpha=1){
   ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);ctx.stroke();ctx.globalAlpha=1;
  }
  const draw=now=>{
   raf=requestAnimationFrame(draw);
   if(mode.current)return;
   const camera=tracker.current,options=cursorOptions.current;
   const points=cursor.current.draw(now);
   if(camera?.trial){
    camera.trial.cursorDraws++;
    if(points.length)camera.trial.visibleDraws++;
   }
   const raw=camera?.config.method==='video'?camera.rawMotion:camera?.rawModel;
   const compare=options.compare && raw && now<cursorExpiry(raw.time,raw.received);
   const ctx=overlay.current?.getContext('2d');
   if(ctx){
    ctx.clearRect(0,0,1920,1080);
    if(gridRef.current&&renderer.current){
     const r=renderer.current,view=videoRect(cfg.current.video,r.width,r.height),g=r.physics.grid;
     ctx.strokeStyle='#d3e9b454';ctx.lineWidth=1;ctx.beginPath();
     for(let i=0;i<g.count;i++){
      const j=i*4;ctx.rect(view.x+g.rects[j]/r.width*view.w,view.y+g.rects[j+1]/r.height*view.h,g.rects[j+2]/r.width*view.w,g.rects[j+3]/r.height*view.h);
     }
     ctx.stroke();
    }
    if(guideRef.current){
     ctx.lineWidth=2;
     for(const h of points){
      circle(ctx,h.x,h.y,cfg.current.physics.radius,'#d3e9b4',h.opacity);
      ctx.globalAlpha=h.opacity;ctx.beginPath();ctx.moveTo(h.x-8,h.y);ctx.lineTo(h.x+8,h.y);ctx.moveTo(h.x,h.y-8);ctx.lineTo(h.x,h.y+8);ctx.stroke();ctx.globalAlpha=1;
     }
     if(compare)for(const p of raw.points)circle(ctx,p.x,p.y,12,'#ff77a8');
     ctx.strokeStyle='#d3e9b48a';ctx.beginPath();const prior=new Map();
     for(const p of paths.current){const old=prior.get(p.id);if(old){ctx.moveTo(old.x,old.y);ctx.lineTo(p.x,p.y);}prior.set(p.id,p);}
     ctx.stroke();
    }
   }
   if(options.preview && camOverlay.current){
    const ctx=camOverlay.current.getContext('2d');ctx.clearRect(0,0,640,480);ctx.lineWidth=2;
    if(['video','continuous'].includes(cfg.current.camera.method)){
     const r=videoRegion(cfg.current.camera);ctx.strokeStyle='#d3e9b4';ctx.strokeRect(r.left*640,r.top*480,r.width*640,r.height*480);
    }
    for(const p of points)circle(ctx,p.x/3,p.y*480/1080,10,'#d3e9b4',p.opacity);
    if(compare)for(const p of raw.points)circle(ctx,p.x/3,p.y*480/1080,5,'#ff77a8');
   }
   if(now-lastPreview>160 && preview.current && source.current.readyState>=2){
    lastPreview=now;const ctx=preview.current.getContext('2d');ctx.clearRect(0,0,480,270);
    const s=Math.min(480/source.current.videoWidth,270/source.current.videoHeight),w=source.current.videoWidth*s,h=source.current.videoHeight*s;
    ctx.drawImage(source.current,(480-w)/2,(270-h)/2,w,h);
   }
  };
  raf=requestAnimationFrame(draw);return()=>cancelAnimationFrame(raf);
 },[]);
 const activateAudio=()=>audio.current?.start().catch(e=>setSoundStatus(e.message));
 const startExhibition=()=>startAudioExhibition(()=>audio.current.start(),fullscreen,()=>setExhibit(true),setNotice);
 const testSwipe=async reverse=>{await activateAudio();renderer.current?.swipe(reverse?1450:350,540,reverse?350:1450,540,.18);};
 const uploadSound=async(key,e)=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(file.size>100*1024*1024){setSoundStatus('100MB 이하 오디오를 선택하세요.');return;}const url=URL.createObjectURL(file);try{await audio.current.load(key,url);if(key==='swipe')setSwipeDuration(audio.current.buffers.swipe.duration);if(soundUrls.current[key])URL.revokeObjectURL(soundUrls.current[key]);soundUrls.current[key]=url;setSoundNames(n=>({...n,[key]:file.name}));try{await saveAudio(audioStorageKey(key),{blob:file,name:file.name});setSoundStatus('음원을 이 브라우저에 저장했습니다.');}catch{setSoundStatus('현재 음원은 적용됐지만 저장하지 못했습니다.');}}catch(e){URL.revokeObjectURL(url);setSoundStatus(e.message);}};
 const exportAudio=async()=>{try{const files={},packaged=await readPackagedAudio();for(const key of ['bgm','bgm2','swipe']){const saved=await readAudio(audioStorageKey(key));const url=packaged?.files[key]?.data||defaultAudio[key];if(!saved&&!url)continue;const blob=saved?.blob||await (await fetch(url)).blob();files[key]={name:saved?.name||soundNames[key],data:await blobData(blob)};}download(JSON.stringify({kind:'ascii-audio',version:1,settings:cfg.current.audio,files}),'exhibition-audio.json');setSoundStatus('exhibition-audio.json을 public/ascii/audio에 넣고 Windows ZIP을 다시 생성하세요.');}catch(e){setSoundStatus(e.message);}};
 const importAudio=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const bundle=parseAudioBundle(JSON.parse(await file.text()));const assets=[];for(const [key,asset] of Object.entries(bundle.files)){const blob=await (await fetch(asset.data)).blob();await audio.current.context().decodeAudioData(await blob.arrayBuffer());assets.push({key,blob,name:asset.name});}for(const {key,blob,name} of assets){const url=URL.createObjectURL(blob);try{await audio.current.load(key,url);}finally{URL.revokeObjectURL(url);}await saveAudio(audioStorageKey(key),{blob,name});setSoundNames(n=>({...n,[key]:name}));}setSwipeDuration(audio.current.buffers.swipe?.duration||0);setConfig(c=>normalize({...c,audio:bundle.settings}));setSoundStatus('오디오 패키지와 설정을 저장했습니다.');}catch(e){setSoundStatus(e.message);}};
 const fullscreen=()=>document.documentElement.requestFullscreen?.().catch(()=>setNotice('Chrome F11로 전체 화면을 열 수 있습니다.'));
 const togglePlay=()=>{if(source.current.paused)source.current.play().catch(e=>setError(e.message));else source.current.pause();};
 const change=(group,key,v)=>{const next=normalize({...cfg.current,[group]:{...cfg.current[group],[key]:v}});try{if(group==='ascii')createGrid(next.ascii,renderer.current?.width||1920,renderer.current?.height||1080);setConfig(next);}catch(e){setNotice(e.message);}};
 const slider=(group,key,label,min,max,step=.01,unit='')=><Slider key={key} label={label} value={config[group][key]} min={min} max={max} step={step} unit={unit} onChange={v=>change(group,key,v)}/>;
 const point=e=>{const r=canvas.current.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*1920,y:(e.clientY-r.top)/r.height*1080,time:performance.now()};};
 const down=e=>{if(mode.current||e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);drag.current=point(e);};
 const move=e=>{if(mode.current||!drag.current)return;const p=point(e),old=drag.current;renderer.current?.swipe(old.x,old.y,p.x,p.y,(p.time-old.time)/1000);drag.current=p;};
 const upload=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(file.size>1024*1024*1024){setNotice('영상은 1GB 이하로 선택하세요.');return;}const url=URL.createObjectURL(file);setLoading(true);try{await renderer.current.load(url);if(mediaURL.current)URL.revokeObjectURL(mediaURL.current);mediaURL.current=url;setName(file.name);try{await saveVideo({blob:file,name:file.name});setNotice('새 영상을 이 브라우저에 저장했습니다. 격자를 확인하세요.');}catch{setNotice('영상은 적용됐지만 저장 공간이 부족해 영구 저장하지 못했습니다.');}}catch(e){URL.revokeObjectURL(url);setError(e.message);}finally{setLoading(false);}};
 const restore=async()=>{setLoading(true);try{await renderer.current.load(publicAsset('ascii/source.mp4'));await saveVideo(null);if(mediaURL.current)URL.revokeObjectURL(mediaURL.current);mediaURL.current=null;setName('1_1_G33ks.mp4');setConfig(normalize());setError('');setNotice('원본 영상과 분석한 기본 격자로 복원했습니다.');}catch(e){setNotice(e.message);}finally{setLoading(false);}};
 const importSettings=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const v=JSON.parse(await file.text());if(v.work!=='ascii-swipe'||v.version!==1)throw new Error('ASCII SWIPE 설정 JSON을 선택하세요.');const next=normalize(v);createGrid(next.ascii,renderer.current?.width||1920,renderer.current?.height||1080);setConfig(next);setNotice('설정을 불러왔습니다.');}catch(e){setNotice(e.message);}};
 return <div className={`ascii-app ${exhibit?'ascii-exhibition':''}`}>
  <AdminBar active="archive"/>
  <header className="ascii-header studio-ui"><div className="ascii-brand"><span>01</span><div>G33KS SOCIETY®<small>INTERACTIVE CHARACTER SYSTEM</small></div></div><div className="ascii-header-right"><span>CHAPTER 1 — AWAKENING</span><button onClick={startExhibition}>전시 시작 ↗</button></div></header>
  <main className="ascii-layout"><section className="ascii-workspace"><div className="ascii-heading studio-ui"><div><p>1-1 / INTERACTIVE CHARACTER PARTICLES</p><h1>ASCII SWIPE</h1></div><span>TOUCH THE IMAGE.<br/>MOVE ITS CHARACTERS.</span></div>
   <div className="ascii-stage" onPointerDown={down} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null} onLostPointerCapture={()=>drag.current=null}>
    <video ref={source} className={`ascii-source ${error?'ascii-fallback':''}`} muted playsInline aria-hidden="true" style={{transform:`translate(${config.video.x/19.2}%,${config.video.y/10.8}%) scale(${config.video.scale})`}}/>
    <canvas ref={canvas} className={error?'ascii-render ascii-unavailable':'ascii-render'} aria-label="ASCII SWIPE 개별 문자 파티클"/>
    <canvas ref={overlay} className="ascii-overlay" width="1920" height="1080" aria-hidden="true"/>
    {!exhibit&&tab==='webcam'&&<SwipeDiagnostics tracker={tracker} overlay/>}
    {loading&&!exhibit&&<div className="ascii-loading" role="status">원본 ASCII 영상을 불러오는 중…</div>}
    {compare==='split'&&!exhibit&&<div className="ascii-split-label"><span>ORIGINAL</span><span>PARTICLES</span></div>}
   </div>
   <div className="ascii-transport studio-ui"><div className="ascii-gesture"><span>↔</span><div>DRAG TO SWIPE<small>화면 위를 드래그해 문자를 쓸어보세요.</small></div></div><button onClick={togglePlay}>{stats.paused?'재생 ▷':'일시정지 Ⅱ'}<small>SPACE</small></button><button onClick={()=>renderer.current?.reset()}>문자 복원 ↺<small>R</small></button><strong>{stats.state}<small>{stats.active} IN MOTION</small></strong></div>
   <div className="ascii-comparison studio-ui"><span>VIEW</span>{[['particles','작품'],['source','원본'],['split','원본 ↔ 결과']].map(([k,l])=><button key={k} className={compare===k?'active':''} onClick={()=>setCompare(k)}>{l}</button>)}<label><input type="checkbox" checked={grid} onChange={e=>setGrid(e.target.checked)}/>격자 표시</label><time>{stats.mediaTime.toFixed(2)} / {stats.duration.toFixed(2)} s</time></div>
   <footer className="ascii-footer studio-ui"><div><span>CHARACTER PARTICLES</span><strong>{stats.particles.toLocaleString()}<small> / {config.ascii.mode==='texture'?'ORIGINAL TEXTURE':'RECONSTRUCTED'}</small></strong></div><div><span>RENDER / MAIN CPU / GPU</span><strong>{stats.fps} fps<small> / {stats.cpuMs.toFixed(1)} ms / {stats.gpuMs===null?'—':stats.gpuMs.toFixed(1)+' ms'}</small></strong></div><div><span>HAND TRACKING</span><strong>{camera.state}<small>{camera.inferenceMs?` / ${camera.inferenceMs.toFixed(0)} ms`:''}</small></strong></div></footer>
   {error&&!exhibit&&<p className="ascii-error" role="alert">{error}</p>}
  </section>
  <aside className="ascii-inspector studio-ui"><div className="ascii-inspector-heading"><p>DEVELOPMENT MODE</p><h2>문자의 물성 <small>자동 저장</small></h2></div><nav className="ascii-tabs" aria-label="ASCII 개발 도구">{[['video','영상'],['ascii','문자'],['interaction','반응'],['webcam','웹캠'],['audio','소리']].map(([k,l])=><button key={k} className={tab===k?'active':''} onClick={()=>setTab(k)}>{l}</button>)}</nav><div className="ascii-controls">
   {tab==='video'&&<><canvas className="ascii-original-preview" ref={preview} width="480" height="270" aria-label="원본 영상 미리보기"/><p className="ascii-note">{name}<br/>{stats.width||1920} × {stats.height||1080} · {stats.duration.toFixed(2)} s</p><label className="ascii-upload">MP4 영상 교체 ↑<input type="file" accept="video/mp4,video/webm" disabled={loading} onChange={upload}/></label><Section number="01" title="영상 배치" open>{slider('video','scale','영상 크기',.3,2,.01)}{slider('video','x','영상 가로 위치',-960,960,5,'px')}{slider('video','y','영상 세로 위치',-540,540,5,'px')}<Toggle label="반복 재생" checked={config.video.loop} onChange={v=>change('video','loop',v)}/></Section><button className="ascii-button" disabled={loading} onClick={restore}>제공 영상·기본 설정 복원</button><p className="ascii-note">전시 모드는 항상 자동 재생·반복합니다. 웹캠이 없어도 원본 영상은 계속 흐릅니다.</p></>}
   {tab==='ascii'&&<><Section number="02" title="원본 문자 영역 / 재구성" open><label className="ascii-select">렌더링 방식<select aria-label="렌더링 방식" value={config.ascii.mode} onChange={e=>change('ascii','mode',e.target.value)}><option value="texture">A · 원본 문자 텍스처</option><option value="reconstructed">B · 밝기 기반 ASCII 재구성</option></select></label><p className="ascii-note">A는 원본 문자 조각의 형태와 색을 그대로 사용합니다. B는 밝기에 따라 새 글자를 배치하는 비교 모드입니다.</p>{config.ascii.mode==='reconstructed'&&<label className="ascii-text">ASCII 문자 집합 · 어두움 → 밝음<input value={config.ascii.characters} onChange={e=>change('ascii','characters',e.target.value)} maxLength="64"/></label>}</Section><Section number="03" title="문자 격자 보정" open>{slider('ascii','cellWidth','Character Cell Width',6,80,.01,'px')}{slider('ascii','cellHeight','Character Cell Height',8,100,.01,'px')}{slider('ascii','offsetX','Grid Offset X',-80,80,.1,'px')}{slider('ascii','offsetY','Grid Offset Y',-100,100,.1,'px')}{slider('ascii','columnSpacing','Column Spacing',0,30,.1,'px')}{slider('ascii','rowSpacing','Row Spacing',0,40,.1,'px')}{slider('ascii','density','ASCII Density',.35,1.5,.01)}<p className="ascii-note">A 모드의 간격·밀도는 분할 격자를 조절합니다. 정지 상태에서는 격자를 빈틈없이 이어 원본을 보존합니다.</p></Section><Section number="04" title="움직이는 문자의 배경" open>{slider('ascii','backgroundCutoff','어두운 셀 배경 분리',0,.3,.005)}<p className="ascii-note">이동하는 셀의 어두운 여백만 투명하게 합니다. 복원된 셀은 원본 픽셀을 그대로 표시합니다.</p></Section></>}
   {tab==='interaction'&&<><p className="ascii-intro">손이 지나간 자리에서,<br/>글자들이 각자의 관성으로 움직입니다.</p><Section number="05" title="스와이프와 밀어내는 힘" open>{slider('physics','sensitivity','Swipe Sensitivity',.1,3,.05)}{slider('physics','radius','Interaction Radius',20,450,5,'px')}{slider('physics','push','Push Strength',.1,4,.05)}{slider('physics','velocity','Velocity Multiplier',.1,3,.05)}</Section><Section number="06" title="관성 · 복원 · 회전" open>{slider('physics','damping','Particle Damping',.5,15,.1)}{slider('physics','spring','Spring Strength',1,100,1)}{slider('physics','recovery','Recovery Speed',.2,3,.05)}{slider('physics','rotation','Rotation Amount',0,2,.02)}{slider('physics','maxDisplacement','Maximum Displacement',20,650,5,'px')}</Section><Section number="07" title="성능 조절"><label className="ascii-select">렌더 해상도<select aria-label="렌더 해상도" value={config.performance.quality} onChange={e=>change('performance','quality',Number(e.target.value))}><option value="1">1920 × 1080 · 원본</option><option value="0.75">1440 × 810</option><option value="0.5">960 × 540</option></select></label><p className="ascii-note">프레임 저하가 있다면 렌더 해상도 또는 웹캠 추적 빈도를 낮추세요. 표시되는 CPU 값은 메인 스레드의 물리·그리기 제출 시간입니다. 전체 CPU/GPU 사용률은 작업 관리자에서 확인하세요.</p></Section></>}
   {tab==='audio'&&<Section number="09" title="BGM / SWIPE SOUND" open><Toggle label="사운드 사용" checked={config.audio.enabled} onChange={v=>change('audio','enabled',v)}/><button className="ascii-button" onClick={activateAudio}>오디오 활성화 / BGM 시작</button><p className="ascii-note">{soundStatus}</p>{slider('audio','bgmVolume','BGM 1 볼륨',0,1,.01)}{slider('audio','bgm2Volume','BGM 2 볼륨',0,1,.01)}<Toggle label="전체 음소거 (재생 위치 유지)" checked={config.audio.muted} onChange={v=>change('audio','muted',v)}/>{slider('audio','swipeVolume','인터랙션 볼륨',0,1,.01)}{slider('audio','startOffset','Audio Start Offset',0,Math.max(0,swipeDuration-.01),.01,'s')}<p className="ascii-note">효과음 길이 {swipeDuration.toFixed(2)}초 · 시작 지점을 저장해 전시에도 적용합니다. 음원 교체 후 설정이 길이를 넘으면 끝나기 0.01초 전으로 제한됩니다. 기본값은 0초입니다.</p>{['bgm','bgm2','swipe'].map(key=><label className="ascii-upload" key={key}>{key==='bgm'?'BGM 1':key==='bgm2'?'BGM 2':'스와이프 음원'} 교체 ↑<small>{soundNames[key]}</small><input type="file" accept="audio/wav,audio/x-wav,audio/mpeg,.wav,.mp3" onChange={e=>uploadSound(key,e)}/></label>)}{slider('audio','duckAmount','BGM Ducking 강도',0,1,.01)}{slider('audio','duckAttack','Ducking 적용 시간',.01,3,.01,'s')}{slider('audio','duckRelease','Ducking 복귀 시간',.05,5,.05,'s')}<div className="ascii-inline">{['bgm','bgm2'].map((key,i)=><button key={key} onClick={()=>audio.current?.testBgm(key).catch(e=>setSoundStatus(e.message))}>TEST BGM {i+1}</button>)}</div><button className="ascii-button" onClick={async()=>{await activateAudio();audio.current?.playSwipe();}}>TEST SOUND</button><div className="ascii-inline"><button onClick={()=>testSwipe(false)}>TEST SWIPE →</button><button onClick={()=>testSwipe(true)}>TEST SWIPE ←</button></div><p className="ascii-note">BGM은 계속 반복됩니다. 스와이프 중 BGM을 낮추고, 연속 스와이프에서는 음악을 이어 재생합니다. 마지막 입력 후 3초가 지나면 0.8초 동안 페이드아웃하고, 음악 종료 후 두 BGM이 설정한 시간 동안 원래 볼륨으로 복귀합니다. 기본 Ducking은 각 볼륨의 20% 감소입니다. 전시 화면을 직접 열었다면 E 또는 Esc로 돌아와 오디오를 활성화하세요. 교체한 파일은 이 브라우저에 저장됩니다. BGM 2는 업로드 전까지 비어 있습니다. Windows ZIP에 교체 음원을 포함하려면 오디오 패키지를 내보내 public/ascii/audio/exhibition-audio.json으로 저장한 후 ZIP을 다시 생성하세요.</p><button className="ascii-button" onClick={exportAudio}>전시 오디오 패키지 내보내기 ↓</button><label className="ascii-upload">오디오 패키지 불러오기 ↑<input type="file" accept="application/json,.json" onChange={importAudio}/></label></Section>}
   <div className={tab==='webcam'?'ascii-camera-panel':'ascii-camera-panel ascii-tab-hidden'}>
    <div className="ascii-camera-preview"><video ref={camVideo} muted playsInline style={{transform:`scale(${config.camera.mirrorX?-1:1},${config.camera.mirrorY?-1:1})`}}/><canvas ref={camOverlay} width="640" height="480" aria-hidden="true"/>{!camera.connected&&<span>USB WEBCAM / NOT CONNECTED</span>}</div>
    {!exhibit&&tab==='webcam'&&<><Toggle label="Raw / Smooth 커서 비교" checked={compareCursors} onChange={setCompareCursors}/><CursorReadings tracker={tracker} cursor={cursor}/></>}
    <Section number="08" title="웹캠과 손 추적" open><label className="ascii-select">카메라<select aria-label="카메라" value={config.camera.deviceId} onChange={e=>{change('camera','deviceId',e.target.value);}}><option value="">기본 USB 카메라</option>{devices.map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||`카메라 ${i+1}`}</option>)}</select></label><button className="ascii-button" disabled={camera.state==='CONNECTING'||camera.state==='MODEL_LOADING'} onClick={()=>{tracker.current.connect();}}>웹캠 연결 / 재연결</button><div className="ascii-inline"><button onClick={()=>tracker.current.disconnect()}>연결 해제</button><button onClick={listDevices}>장치 새로고침</button></div><p className="ascii-camera-status">{camera.state}<span>{camera.label}</span></p>{camera.error&&<p className="ascii-error" role="alert">{camera.error}</p>}<Toggle label="Mirror X · 좌우 미러" checked={config.camera.mirrorX} onChange={v=>change('camera','mirrorX',v)}/><Toggle label="Mirror Y · 상하 미러" checked={config.camera.mirrorY} onChange={v=>change('camera','mirrorY',v)}/><Toggle label="손 좌표·이동 경로 표시" checked={guides} onChange={setGuides}/><Toggle label="전시 시작 시 웹캠 자동 연결" checked={config.camera.autoConnect} onChange={v=>change('camera','autoConnect',v)}/>{!exhibit&&tab==='webcam'&&<SwipeDiagnostics tracker={tracker}/>}<SwipeComparison tracker={tracker} camera={camera} config={config.camera} change={change} renderFps={stats.fps}/>
    {['continuous','video'].includes(config.camera.method)&&<>
     <p className="ascii-note">미리보기의 초록 사각형에 손을 넣고 가슴과 어깨는 사각형 아래로 오도록 맞춰 주세요.</p>
     {slider('camera','regionY','감지 영역 세로 중심',.1,.9,.02)}
     {slider('camera','regionWidth','감지 영역 너비',.35,.96,.01)}
     {slider('camera','regionHeight','감지 영역 높이',.2,.8,.02)}
    </>}
    {config.camera.method==='video'?<>
     <p className="ascii-note">카메라 {camera.cameraFps??'—'} fps · 영상 분석 {Math.round(camera.flowFps||0)} fps · 프레임 처리 {(camera.assistMs||0).toFixed(1)} ms<br/>{camera.gesture?.reason||'움직임 대기'} {camera.gesture?.direction}</p>
    </>:<>    {slider('camera','threshold',config.camera.method==='baseline'?'검출 · 존재 · 추적 공통 기준':'손 검출 신뢰도',.1,.95,.05)}{config.camera.method!=='baseline'&&<>{slider('camera','presence','손 존재 신뢰도',.1,.95,.05)}{slider('camera','overlap','추적 영역 겹침 기준',.1,.95,.05)}</>}{slider('camera','smoothing','좌표 안정화',0,.9,.05)}{slider('camera','rate','초당 손 추적 횟수',8,30,1)}{slider('camera','captureFps','카메라 요청 FPS · 재연결 후 적용',30,60,30)}{slider('camera','inferenceWidth','추론 입력 너비',480,640,160)}<p className="ascii-note">카메라 {camera.cameraFps??'—'} fps · 추론 {camera.inferenceFps||0} fps<br/>카메라 {camera.captureWidth||'—'} × {camera.captureHeight||'—'} · 협상 FPS {camera.requestedFps||'—'}<br/>최근 60회 검출률 {camera.detectionRate??0}% · 연속 누락 {camera.missingFrames||0}회<br/>평균 추론 {(camera.averageInferenceMs||0).toFixed(1)} ms · 결과 지연 {(camera.resultAgeMs||0).toFixed(1)} ms<br/>빈 원: 실제 검출 / 작은 원: 누락 중 표시용 예상 좌표<br/>표시용 예상 좌표는 스와이프·오디오 입력을 만들지 않습니다. 검출률은 손이 없을 때도 낮아집니다.</p>{slider('camera','minDistance','최소 이동 거리',4,100,1,'px')}{slider('camera','minSpeed','최소 스와이프 속도',20,600,5,'px/s')}{slider('camera','swipeWindow','이동 판정 시간',80,240,10,'ms')}{slider('camera','cooldown','새 스와이프 쿨다운',60,500,10,'ms')}<p className="ascii-note" role="status">{camera.gesture?.reason||'손 감지 대기'}<br/>방향 {camera.gesture?.direction||'—'} · 이동 {Math.round(camera.gesture?.travel||0)} px<br/>인식 {camera.gesture?.accepted||0}회 · 쿨다운 {Math.round(camera.gesture?.cooldownLeft||0)} ms<br/>실제 추적 {camera.trackingFps||0} fps{camera.gesture?.recovered?' · 짧은 추적 누락 복구':''}<br/>쿨다운은 새 동작 판정에만 적용하며 진행 중인 문자 반응은 유지합니다.</p><p className="ascii-note">{camera.hands||0} HANDS · {Math.round(camera.speed||0)} px/s<br/>X {Math.round(camera.x||0)} · Y {Math.round(camera.y||0)}<br/>이동 Δ {Math.round(camera.dx||0)}, {Math.round(camera.dy||0)} · 누적 {Math.round(camera.distance||0)} px<br/>좌·우 손 분류 신뢰도 {Math.round((camera.score||0)*100)}%<br/>이 점수는 손의 좌우 분류 점수이며, 감지·추적 통과 기준은 위 Threshold로 조절합니다.</p></>}</Section>
    <div className="ascii-log"><span>CAMERA / SYSTEM LOG</span>{logs.length?logs.map((l,i)=><div key={i}><time>{l.time}</time><span>{l.message}</span></div>):<p>카메라 연결을 기다립니다.</p>}</div>
   </div>
  </div><div className="ascii-save"><button onClick={()=>download(JSON.stringify(config,null,2),'ascii-swipe.settings.json')}>설정 JSON 저장 ↓</button><label>불러오기 ↑<input type="file" accept="application/json,.json" onChange={importSettings}/></label></div></aside></main>
  {notice&&!exhibit&&<div className="ascii-notice" role="status">{notice}<button onClick={()=>setNotice('')}>닫기</button></div>}
 </div>;
}
