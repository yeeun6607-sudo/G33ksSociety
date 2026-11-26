import {publicAsset} from '../paths.js';
import {preloadAudio,startAudioExhibition} from '../audio/activation.js';
import React,{useEffect,useRef,useState} from 'react';
import AdminBar from '../components/AdminBar.jsx';
import {Slider,Section,Toggle} from '../components/Controls.jsx';
import {DEFAULTS,SETTINGS_KEY,normalize} from './config.js';
import {FragmentHorse as HorseRenderer} from './fragments.js';
import {DirectHorseInput as HorseInput} from '../devices/DirectSerial.js';
import {HorseInputRouter} from './inputRouter.js';
import {HorseAudio} from './audio.js';
import {readAsset,writeAsset} from './storage.js';
import './horse.css';
const initial=()=>{let raw;try{raw=JSON.parse(localStorage.getItem(SETTINGS_KEY));}catch{}const config=normalize(raw);if(typeof raw?.input?.keyboardTests!=='boolean')config.input.keyboardTests=/Mac/i.test(navigator.platform);return config;};
const defaults={fragmentIdleVideo:publicAsset('horse/stretch-source.mp4'),actionVideo:publicAsset('horse/awakening-source.mp4'),stretchVideo:publicAsset('horse/stretch-source.mp4'),neigh:publicAsset('horse/neigh.ogg'),hit:null};
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export default function HorseApp(){
  const [config,setConfig]=useState(initial),[exhibit,setExhibit]=useState(new URLSearchParams(location.search).get('mode')==='exhibit');
  const [stats,setStats]=useState({state:'IDLE',count:0,length:0,lines:0,drawMs:0}),[serial,setSerial]=useState({connected:0});
  const [tab,setTab]=useState('motion'),[notice,setNotice]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[audioStatus,setAudioStatus]=useState('사운드 활성화 필요'),[events,setEvents]=useState([]);
  const [names,setNames]=useState({actionVideo:'awakening-source.mp4',stretchVideo:'kling_20261108_VIDEO__5862_0.mp4',neigh:'Wiehern · 실제 말 울음',hit:'선택한 파일 없음'});
  const canvas=useRef(),preview=useRef(),renderer=useRef(),input=useRef(),audio=useRef(),cfg=useRef(config),mode=useRef(exhibit),urls=useRef({}),mounted=useRef(true);
  cfg.current=config;mode.current=exhibit;
  useEffect(()=>{
    mounted.current=true;let active=true;const safeNotice=s=>{if(active)setNotice(s);};
    const a=new HorseAudio(cfg.current.audio,s=>{if(active)setAudioStatus(s);},safeNotice);audio.current=a;
    const r=new HorseRenderer(canvas.current,cfg.current,s=>{if(active)setStats(s);},s=>{if(active)setError(s);},()=>a.play());renderer.current=r;r.onIdle=()=>a.fadeOut();
    const router=new HorseInputRouter(action=>action==='HIT'?r.hit():r.idle());
    const controller=new HorseInput((action,source)=>router.receive(action,source),s=>{if(active)setSerial(s);},(line,source)=>{if(active)setEvents(v=>[{line,source,time:new Date().toLocaleTimeString('ko-KR',{hour12:false})},...v].slice(0,14));},cfg.current.input);input.current=controller;
    window.__HORSE__={snapshot:()=>r.snapshot(),getConfig:()=>structuredClone(cfg.current),renderer:r,audio:a,input:controller,router};
    (async()=>{
      for(const key of ['fragmentIdleVideo']){
        let saved;try{saved=await readAsset(key);}catch{safeNotice('저장한 미디어를 읽지 못했습니다. 기본 파일을 사용합니다.');}
        if(!active)return;const url=saved?URL.createObjectURL(saved.blob):defaults[key];if(saved){urls.current[key]=url;setNames(n=>({...n,[key]:saved.name}));}
        try{if(key==='fragmentIdleVideo'){await r.load(url);if(active)setLoading(false);}else if(key==='actionVideo')await r.loadAction(url);else await a.load(key,url);}catch(e){
          if(active&&key==='fragmentIdleVideo'){
            if(saved){try{await r.load(defaults.fragmentIdleVideo);safeNotice('저장한 영상을 읽지 못해 제공 영상으로 복원했습니다.');}catch(failure){if(active)setError(failure.message);}}
            else setError(e.message);
            if(active)setLoading(false);
          }else if(active)safeNotice(e.message);
        }
      }
    })();
    a.prepareAudio=preloadAudio(async()=>{
      for(const key of ['neigh','hit']){
        if(a.buffers[key])continue;
        let saved;try{saved=await readAsset(key);}catch{safeNotice('저장한 오디오를 읽지 못했습니다. 기본 파일을 사용합니다.');}
        if(!active)return;const url=saved?URL.createObjectURL(saved.blob):defaults[key];
        try{await a.load(key,url);if(saved&&active)setNames(n=>({...n,[key]:saved.name}));}finally{if(saved)URL.revokeObjectURL(url);}
      }
    });
    a.prepareAudio().catch(e=>{if(active)setAudioStatus(e.message);});
    if(cfg.current.input.autoReconnect)controller.reconnect();
    return()=>{active=false;mounted.current=false;controller.destroy();r.destroy();a.destroy();for(const u of Object.values(urls.current))URL.revokeObjectURL(u);delete window.__HORSE__;};
  },[]);
  useEffect(()=>{renderer.current?.setConfig(config);audio.current?.configure(config.audio);input.current?.configure(config.input);try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(config));}catch{setNotice('자동 저장에 실패했습니다. 설정 JSON을 저장하세요.');}},[config]);
  useEffect(()=>{if(renderer.current){renderer.current.preview=preview.current;renderer.current.updatePreview();}},[tab,exhibit]);
  useEffect(()=>{if(exhibit)renderer.current?.resumePlayback();},[exhibit]);
  useEffect(()=>{document.title='1-3 — AWAKEN THE HORSE';const url=new URL(location.href);if(exhibit)url.searchParams.set('mode','exhibit');else url.searchParams.delete('mode');history.replaceState(null,'',url);},[exhibit]);
  const unlock=()=>audio.current?.unlock().catch(e=>setNotice(e.message));
  const fullscreen=()=>document.documentElement.requestFullscreen?.().catch(()=>setNotice('Chrome F11로 전체 화면을 열 수 있습니다.'));
  const startShow=()=>startAudioExhibition(()=>audio.current.unlock(),fullscreen,()=>setExhibit(true),setNotice);
  useEffect(()=>{const key=e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;if(e.code==='Escape'){setExhibit(false);}else if(e.code==='KeyE'){unlock();setExhibit(v=>!v);}else if(e.code==='KeyF'){fullscreen();}else if(cfg.current.input.keyboardTests&&e.code==='KeyH'){e.preventDefault();unlock()?.then(()=>input.current?.dispatch('HIT','keyboard'));}else if(cfg.current.input.keyboardTests&&e.code==='KeyR'){e.preventDefault();input.current.dispatch('IDLE','keyboard');}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  const change=(group,key,value)=>setConfig(c=>normalize({...c,[group]:{...c[group],[key]:value}}));
  const slider=(group,key,label,min,max,step=.01,unit='')=><Slider key={key} label={label} value={config[group][key]} min={min} max={max} step={step} unit={unit} onChange={v=>change(group,key,v)}/>;
  const upload=async(key,e)=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    if(file.size>(key.endsWith('Video')?300:30)*1024*1024){setNotice(key==='fragmentIdleVideo'?'영상은 300MB 이하로 선택하세요.':'이미지·오디오는 30MB 이하로 선택하세요.');return;}
    const url=URL.createObjectURL(file);if(key==='fragmentIdleVideo')setLoading(true);
    try{
      if(key==='fragmentIdleVideo'){await renderer.current.load(url);}else if(key==='actionVideo'){await renderer.current.loadAction(url);setError('');}else await audio.current.load(key,url);
      if(urls.current[key])URL.revokeObjectURL(urls.current[key]);urls.current[key]=url;setNames(n=>({...n,[key]:file.name}));
      try{await writeAsset(key,{blob:file,name:file.name});setNotice('미디어와 설정을 이 브라우저에 저장했습니다.');}catch{setNotice('현재 파일은 적용됐지만 영구 저장에 실패했습니다. 디스크 여유 공간을 확인하세요.');}
    }catch(e){URL.revokeObjectURL(url);setNotice(e.message);}finally{if(key==='fragmentIdleVideo')setLoading(false);}
  };
  const resetMedia=async()=>{setLoading(true);try{setConfig(normalize(DEFAULTS));renderer.current.setConfig(normalize(DEFAULTS));await renderer.current.load(defaults.fragmentIdleVideo);await writeAsset('fragmentIdleVideo',null);if(urls.current.fragmentIdleVideo)URL.revokeObjectURL(urls.current.fragmentIdleVideo);delete urls.current.fragmentIdleVideo;setNames(n=>({...n,fragmentIdleVideo:'stretch-source.mp4'}));setNotice('대기 영상과 기본 설정을 복원했습니다.');}catch(e){setNotice(e.message);}finally{setLoading(false);}};
  const importSettings=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const raw=JSON.parse(await file.text());if(raw.work!=='horse'||raw.version!==1||raw.effect!=='directional-stretch')throw new Error('AWAKEN THE HORSE 설정 파일을 선택하세요.');setConfig(normalize(raw));setNotice('설정을 불러왔습니다.');}catch(e){setNotice(e.message);}};
  return <div className={`horse-app ${exhibit?'horse-exhibition':''}`}>
    {!exhibit&&<AdminBar active="horse"/>}
    <header className="horse-header studio-ui"><div className="horse-brand"><span>03</span><div>G33KS SOCIETY®<small>FRAGMENT / RECOMPOSITION</small></div></div><div className="horse-header-right"><span>CHAPTER 1 — AWAKENING</span><button onClick={startShow}>전시 시작 ↗</button></div></header>
    <main className="horse-layout"><section className="horse-workspace">
      <div className="horse-heading studio-ui"><div><p>1-3 / FRAGMENT / RECOMPOSITION</p><h1>AWAKEN THE HORSE</h1></div><span className="horse-edition">MOTION, HELD.<br/>POSES, CAPTURED.</span></div>
      <div className="horse-stage"><canvas ref={canvas} aria-label="AWAKEN THE HORSE 자세 전환과 프레임 잔상"/>{(loading||error)&&!exhibit&&<div className="horse-loading" role="status">{error||'원본 영상을 불러오는 중…'}</div>}</div>
      <div className="horse-transport studio-ui"><button className="horse-hit" disabled={loading||!stats.ready||!stats.actionReady} onClick={()=>{unlock()?.then(()=>input.current?.dispatch('HIT','button'));}}><span>＋</span><div>TEST HIT<small>자세 전환 · 잔상 포착 · H</small></div></button><button onClick={()=>input.current.dispatch('IDLE','button')}>TEST IDLE<small>기본 말로 복귀 · R</small></button><button onClick={()=>renderer.current.clear()} aria-label="잔상 즉시 비우기">CLEAR<small>잔상 비우기</small></button><div className="horse-counter"><strong>{String(stats.count).padStart(2,'0')}<small> HITS</small></strong><span>ACCUMULATED IMPULSES</span></div></div>
      <div className="horse-caption studio-ui"><span>현재 영상에서 포착한 말의 전체 조각이 12가지 구조로 순환합니다.</span><span>{stats.state} <i/> {stats.echoes||0} fragments</span></div>
      <div className="horse-timeline studio-ui"><div><span>FRAGMENTS</span><strong>{stats.echoes||0}</strong></div><div><span>POSE</span><strong>{stats.pose||'IDLE VIDEO'}</strong></div><div><span>RESOURCES</span><strong>{stats.actionReady?'IMAGE READY':'LOADING'}</strong></div></div>
      <footer className="horse-footer studio-ui"><div><span>SOURCE / PIXELS</span><strong>{stats.width||1920} × {stats.height||1080}</strong></div><div><span>CANVAS / RENDER</span><strong>{(stats.processMs||0).toFixed(1)} ms</strong></div><div><span>SENSOR</span><strong>{serial.connected?'SERIAL CONNECTED':'SERIAL DISCONNECTED'}</strong></div></footer>
    </section>
    <aside className="horse-inspector studio-ui"><div className="horse-inspector-heading"><p>DEVELOPMENT MODE</p><h2>동작의 잔상 <small>자동 저장</small></h2></div><nav className="horse-tabs" aria-label="말 작품 편집 도구">{[['motion','동작·잔상'],['mask','영상·샘플'],['input','센서·소리']].map(([key,label])=><button key={key} className={tab===key?'active':''} onClick={()=>setTab(key)}>{label}</button>)}</nav><div className="horse-controls">
    {tab==='motion'&&<Section number="01" title="Fragment / Recomposition" open>{slider('fragment','count','분할 수 (투명 조각 제외 전)',24,600,1)}<Slider label="조각 기준 크기" value={Math.round(1920/Math.sqrt(config.fragment.count*16/9))} min={60} max={294} step={2} unit="px" onChange={v=>change('fragment','count',Math.round((1920/v)**2/(16/9)))}/><label className="horse-select">분할 방식<select value={config.fragment.split} onChange={e=>change('fragment','split',+e.target.value)}><option value="0">사각 타일</option><option value="1">가로 스트립</option></select></label>{slider('fragment','distance','재배열 이동 거리',.2,1.3,.05)}{slider('fragment','rotation','회전 강도',0,90,1,'°')}{slider('fragment','duration','전환 시간',.2,.45,.01,'s')}<label className="horse-select">형태 순서<select value={config.fragment.order} onChange={e=>change('fragment','order',+e.target.value)}><option value="0">기존 4종 → 새 구조 8종</option><option value="1">12종 역순</option><option value="2">12종 교차 순서</option></select></label>{slider('fragment','scale','원본 크기',.8,1.15,.01)}{slider('fragment','y','세로 위치',-120,120,1,'px')}{slider('stretch','resetDuration','IDLE 복원 시간',1.5,2.5,.1,'s')}<p className="horse-note">첫 HIT에서 대기 영상의 현재 프레임을 한 번 포착합니다. 동일한 전체 말 조각이 12가지 구조로 순환하며 엉덩이도 함께 움직입니다. 오른쪽 경계 정렬은 대기 상태에만 적용합니다. 설정 변경 시 대기 영상으로 돌아갑니다.</p></Section>}
    {tab==='mask'&&<Section number="02" title="대기 영상 · 프레임 캡처" open><label className="horse-upload">대기 MP4 교체 ↑<input type="file" accept="video/mp4,video/webm" onChange={e=>upload('fragmentIdleVideo',e)}/></label><div className="horse-matte"><canvas ref={preview} width="640" height="360"/></div><p className="horse-note">6초 대기 영상을 반복합니다. 타격 중에도 영상 재생은 유지되며, 후속 HIT은 캡처 프레임과 조각을 재사용합니다.</p><button onClick={resetMedia}>대기 영상·기본 설정 복원</button></Section>}
    {tab==='input'&&<><Section number="05" title="03 / IMPACT SENSOR" open><Toggle label="H/R 키보드 테스트 (전체 화면 포함)" checked={config.input.keyboardTests} onChange={v=>change('input','keyboardTests',v)}/><p className="horse-note">Mac의 첫 실행은 켜짐, Windows의 첫 실행은 꺼짐입니다. 설정은 이 브라우저에 저장됩니다. E 또는 Esc로 관리자 화면에 돌아올 수 있습니다.</p><strong className="horse-sensor-state">{serial.connected?`${serial.connected}개 장치 연결됨`:'시리얼 연결 대기'}</strong><p className="horse-note">115200 BAUD · MPU6050<br/>03,HIT → 자세 교차·프레임 잔상<br/>03,IDLE → 기본 말로 복귀</p><button id="connect" className="horse-button" disabled={serial.connecting} onClick={()=>{unlock();input.current.connect();}}>장치 연결</button><div className="horse-inline-buttons"><button onClick={()=>input.current.reconnect()}>재연결</button><button onClick={()=>input.current.disconnect()}>연결 해제</button></div>{serial.error&&<p className="horse-note" role="alert">{serial.error}</p>}<Toggle label="허용한 장치 자동 재연결" checked={config.input.autoReconnect} onChange={v=>{change('input','autoReconnect',v);if(v)input.current.reconnect();}}/><Toggle label="IDLE 누락 시 12초 자동 복귀" checked={config.input.watchdog} onChange={v=>change('input','watchdog',v)}/><p className="horse-note">이 Edge 페이지에서 말 보드의 COM 포트를 직접 연결하세요. 숫자 6·7과 다른 창의 센서 공유는 사용하지 않습니다. E 또는 Esc로 관리자 화면에 진입해 재연결할 수 있습니다.</p></Section><Section number="06" title="매 타격의 말 울음소리" open><Toggle label="사운드 사용" checked={config.audio.enabled} onChange={v=>change('audio','enabled',v)}/><button className="horse-button" onClick={()=>{unlock();}}>사운드 활성화</button><button className="horse-button" onClick={async()=>{await unlock();audio.current?.play(true);}}>TEST SOUND</button><p className="horse-note">{audioStatus}<br/>{names.neigh}</p><label className="horse-upload">말 울음소리 교체 ↑<input type="file" accept="audio/*" onChange={e=>upload('neigh',e)}/></label>{slider('audio','volume','볼륨',0,1,.01)}<p className="horse-note">HIT마다 울음소리를 처음부터 재생합니다. 0.2초 안의 중복 사운드만 방지하며 조각 재배열은 그대로 반응합니다. IDLE은 0.6초 동안 소리를 줄입니다. 전시 시작 또는 장치 연결 시 오디오를 활성화하세요.</p></Section><div className="horse-event-log"><p>RECENT SIGNAL</p>{events.map((e,i)=><div key={i}><time>{e.time}</time><code>{e.line}</code><small>{e.source}</small></div>)}</div></>}
    </div><div className="horse-save"><button onClick={()=>download(new Blob([JSON.stringify(config,null,2)],{type:'application/json'}),'awaken-the-horse.settings.json')}>설정 JSON 저장 ↓</button><label>불러오기 ↑<input type="file" accept="application/json,.json" onChange={importSettings}/></label></div></aside></main>
    {notice&&!exhibit&&<div className="horse-notice" role="status">{notice}<button onClick={()=>setNotice('')}>닫기</button></div>}
  </div>;
}
