import {publicAsset} from '../paths.js';
import React,{useEffect,useRef,useState} from 'react';
import {HandCamera} from '../ascii/tracking.js';
import {defaults} from '../ascii/config.js';
import {BoyInput} from '../boy/input.js';
import './admin.css';
// Track each port's chapter so unplugging one board cannot reset another work.
class HubSerial extends BoyInput {
 async read(state){const decoder=new TextDecoder();let buffer='';try{while(!state.closing){const {value,done}=await state.reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);if(/^0[23],/.test(line)){state.chapter=line.slice(0,2);this.onLine(line,'serial');}}if(buffer.length>4096)buffer='';}}catch(e){if(!state.closing)this.report({error:e.message});}finally{state.reader.releaseLock();try{await state.port.close();}catch{}this.ports.delete(state.port);if(!this.closed&&state.chapter)this.onLine(state.chapter==='02'?'02,END':'03,IDLE','disconnect');this.report();}}
}
const works=[['archive','1-1 SWIPE'],['boy-compare','1-2 TICKLE'],['horse','1-3 SLAP']];
export default function Admin(){
 const video=useRef(),camera=useRef(),serial=useRef(),bus=useRef(),sensors=useRef(),sound=useRef(),lock=useRef(),last=useRef({}),cfg=useRef({distance:120,sensitivity:1});
 const [owner,setOwner]=useState(false),[cam,setCam]=useState({state:'OFF'}),[ports,setPorts]=useState({connected:0}),[states,setStates]=useState({}),[logs,setLogs]=useState([]),[settings,setSettings]=useState(()=>{try{return JSON.parse(localStorage.getItem('g33ks.operations'))||{distance:120,sensitivity:1};}catch{return{distance:120,sensitivity:1};}}),[devices,setDevices]=useState([]),[device,setDevice]=useState(''),[volume,setVolume]=useState(.65),[audio,setAudio]=useState('관리자에서 활성화 필요');
 cfg.current=settings;
 const log=(line)=>setLogs(v=>[{line,time:new Date().toLocaleTimeString()},...v].slice(0,100));
 const emit=(line)=>{sensors.current?.postMessage({message:line});log(line);if(line==='03,HIT'&&Date.now()-(last.current.hit||0)>12000&&sound.current){sound.current.currentTime=0;sound.current.play().catch(()=>setAudio('소리 활성화 버튼을 누르세요.'));}if(line==='03,HIT')last.current.hit=Date.now();};
 useEffect(()=>{let release,active=true;const request=navigator.locks.request('g33ks-exhibition-owner',{ifAvailable:true},async token=>{if(!token){log('다른 관리자 창이 장치를 관리 중입니다.');return;}if(!active)return;setOwner(true);await new Promise(r=>release=r);});lock.current=()=>release?.();
  bus.current=new BroadcastChannel('g33ks-operations');sensors.current=new BroadcastChannel('sensors');bus.current.onmessage=({data:d})=>{if(d.type==='status')setStates(v=>({...v,[d.work]:d}));};
  const t=setInterval(()=>setStates(v=>({...v})),2000);
  return()=>{active=false;release?.();clearInterval(t);camera.current?.destroy();serial.current?.destroy();bus.current.close();sensors.current.close();sound.current?.pause();};
 },[]);
 useEffect(()=>{if(!owner)return;
  const s=new HubSerial(()=>{},setPorts,line=>{if(/^0[23],/.test(line))emit(line);},{broadcast:false,autoReconnect:false});s.key&&window.removeEventListener('keydown',s.key);serial.current=s;
  const c=new HandCamera(video.current,{...defaults.camera,deviceId:device},(...args)=>{
   bus.current.postMessage({type:'swipe',work:'archive',args:[...args.slice(0,4),args[4]/cfg.current.sensitivity]});
   const now=Date.now(),dx=args[2]-args[0],old=last.current; if(now-(old.motion||0)>250||Math.sign(dx)!==Math.sign(old.dx||dx))old.travel=0;old.motion=now;old.dx=dx;old.travel=(old.travel||0)+dx;
   if(Math.abs(old.travel)>=cfg.current.distance&&now-(old.event||0)>800){log(old.travel<0?'01,NEXT':'01,PREV');old.event=now;old.travel=0;}
  },setCam,()=>{});camera.current=c;
  return()=>{c.destroy();s.destroy();};
 },[owner]);
 useEffect(()=>{localStorage.setItem('g33ks.operations',JSON.stringify(settings));},[settings]);
 const connectCamera=async()=>{camera.current.configure({...defaults.camera,deviceId:device});await camera.current.connect();setDevices((await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'));};
 const reset=work=>{bus.current.postMessage({type:'reset',work});if(work==='boy-compare')emit('02,END');if(work==='horse')emit('03,IDLE');log(work+' RESET');};
 const unlock=async()=>{try{if(!sound.current)sound.current=new Audio(publicAsset('horse/neigh.ogg'));sound.current.volume=volume;await sound.current.play();setAudio('소리 준비됨 · 테스트 재생');}catch(e){setAudio(e.message);}};
 return <main className="operations"><h1>G33ks Society® · Chapter 1 운영</h1><p>관리자 창을 열어 두세요. 장치 소유권: {owner?'이 창':'다른 관리자 창 사용 중'}</p><section className="op-grid">{works.map(([work,title])=><article key={work}><h2>{title}</h2><button onClick={()=>window.open(`${publicAsset('')}?work=${work}&mode=exhibit&managed=1`,'g33ks-'+work,'popup,width=1920,height=1080')}>전시 창 열기</button><p>{states[work]&&Date.now()-states[work].time<5000?`${states[work].loading?'로딩 중':'화면 연결됨'} · ${states[work].state?.state||''}`:'화면 연결 대기 / 응답 없음'}</p><pre>{JSON.stringify({fps:states[work]?.state?.fps,heapMB:Math.round((states[work]?.memory||0)/1048576)},null,2)}</pre>{work==='archive'?<>{['NEXT','PREV'].map((name,i)=><button key={name} onClick={()=>{bus.current.postMessage({type:'swipe',work,args:i?[350,540,1450,540,.18]:[1450,540,350,540,.18]});log('01,'+name);}}>{name} 테스트</button>)}</>:work==='boy-compare'?<><button onClick={()=>emit('02,START')}>START</button><button onClick={()=>emit('02,END')}>END</button></>:<><button onClick={()=>emit('03,HIT')}>HIT</button><button onClick={()=>emit('03,IDLE')}>IDLE</button></>}<button onClick={()=>reset(work)}>RESET</button></article>)}</section>
 <section><h2>웹캠 · 관리자 전용</h2><video ref={video} muted playsInline width="320"/><p>{cam.state} {cam.error}</p><select value={device} onChange={e=>setDevice(e.target.value)}><option value="">기본 카메라</option>{devices.map(d=><option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select><button disabled={!owner} onClick={connectCamera}>카메라 연결 / 재연결</button><button onClick={()=>camera.current?.disconnect()}>카메라 해제</button>{[['distance','인식 거리',40,600],['sensitivity','스와이프 감도',.2,3]].map(([k,l,min,max])=><label key={k}>{l}<input type="number" min={min} max={max} step="0.1" value={settings[k]} onChange={e=>setSettings(v=>({...v,[k]:Math.max(min,Math.min(max,+e.target.value||min))}))}/></label>)}<p>NEXT/PREV는 방향 로그입니다. 기존 1-1에는 페이지 전환이 없어 기존 문자 파티클에 손 경로를 전달합니다.</p></section>
 <section><h2>아두이노 2대 · 115200</h2><p>{ports.connected||0}개 연결 · {ports.error}</p><button disabled={!owner} onClick={()=>serial.current.connect()}>센서 포트 추가 (각 장치 1회)</button><button disabled={!owner} onClick={()=>serial.current.reconnect()}>허용한 포트 재연결</button><button onClick={()=>serial.current?.disconnect()}>모두 연결 해제</button></section>
 <section><h2>운영</h2><button onClick={unlock}>오디오 활성화 / 테스트</button><label>볼륨<input type="range" min="0" max="1" step=".01" value={volume} onChange={e=>{setVolume(+e.target.value);if(sound.current)sound.current.volume=+e.target.value;}}/></label><p>{audio}</p><button onClick={()=>works.forEach(([w])=>reset(w))}>전체 초기화 (설정 유지)</button><p>각 전시 창을 해당 모니터로 이동한 다음 F11을 누르세요. 권한 요청은 관리자에서 직접 진행합니다.</p></section><section><h2>최근 이벤트 (최대 100개)</h2>{logs.map((l,i)=><div key={i}>{l.time} — {l.line}</div>)}</section></main>;
}
