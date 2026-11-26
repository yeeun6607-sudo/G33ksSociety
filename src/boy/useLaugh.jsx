import {publicAsset} from '../paths.js';
import {preloadAudio} from '../audio/activation.js';
import React,{useRef,useEffect,useState} from 'react';
import {Slider,Toggle} from '../components/Controls.jsx';
import {storedImage,saveImage} from './storage.js';
import {LaughPlayer} from './laugh.js';

const assetKey='audio:laugh',settingsKey='g33ks-boy-laugh-settings';
const clamp=(v,min,max,fallback)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
function readSettings(){
 let s;try{s=JSON.parse(localStorage.getItem(settingsKey));}catch{}
 return {sync:s?.sync!==false,volume:clamp(s?.volume,0,1,.7),offset:clamp(s?.offset,0,3600,0),fade:clamp(s?.fade,.3,.5,.4)};
}
export function useLaugh(renderer){
 const player=useRef(),held=useRef(false),frame=useRef(),testTimer=useRef();
 const [settings,setSettings]=useState(readSettings),[name,setName]=useState(''),[duration,setDuration]=useState(0),[status,setStatus]=useState(''),[busy,setBusy]=useState(true);
 useEffect(()=>{
  const p=new LaughPlayer(message=>{if(player.current===p)setStatus(message);});player.current=p;p.configure(settings);
  p.prepareAudio=preloadAudio(async()=>{
   let blob;try{blob=await storedImage(assetKey);}catch{}
   if(!blob){
    const manifest=new URL(publicAsset('boy/audio/manifest.json'),document.baseURI);
    const response=await fetch(manifest,{cache:'no-store'});
    const asset=await response.json();
    if(asset&&['laugh.wav','laugh.mp3'].includes(asset.file)){
     const r=await fetch(new URL(asset.file,manifest),{cache:'no-store'});
     if(!r.ok)throw Error('저장된 웃음 파일을 열 수 없습니다.');
     blob=new File([await r.blob()],asset.file);
    }
   }
   if(player.current!==p)return;
   if(!blob)throw Error('웃음소리 MP3/WAV 파일을 등록하세요.');
   const buffer=await p.decode(blob);
   if(player.current!==p)return;
   p.install(buffer);p.prepare();setName(blob.name);setDuration(buffer.duration);
  });
  p.prepareAudio().catch(e=>{if(player.current===p)setStatus(e.message);}).finally(()=>{if(player.current===p)setBusy(false);});
  return ()=>{player.current=null;held.current=false;cancelAnimationFrame(frame.current);clearTimeout(testTimer.current);p.destroy();};
 },[]);
 useEffect(()=>{
  const p=player.current;p?.configure(settings);if(p?.original)p.prepare();
  try{localStorage.setItem(settingsKey,JSON.stringify(settings));}catch{setStatus('오디오 설정을 저장할 수 없습니다.');}
 },[settings]);
 const unlock=async()=>{try{await player.current.unlock();setStatus('오디오 활성화됨');return true;}catch(e){setStatus('오디오 활성화 실패 · '+e.message);return false;}};
 function tick(){
  if(!held.current)return;
  const model=renderer.current?.model;
  if(model?.state==='IDLE'||model?.state==='RELEASE'){action('END');return;}
  // The portrait shader starts revealing the laugh texture at .30 - .14 at the mouth.
  if(!player.current?.settings.sync||model?.smile>.16)player.current?.play();
  frame.current=requestAnimationFrame(tick);
 }
 function action(event){
  if(event==='START'){
   if(held.current)return;
   held.current=true;
   clearTimeout(testTimer.current);
   tick();
  }else{
   held.current=false;clearTimeout(testTimer.current);cancelAnimationFrame(frame.current);player.current?.release();
  }
 }
 async function upload(e){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  if(!/\.(wav|mp3)$/i.test(file.name)||file.size>32*1024*1024){setStatus('32MB 이하의 MP3 또는 WAV 파일을 선택하세요.');return;}
  setBusy(true);
  const p=player.current;
  try{
   const buffer=await p.decode(file);
   if(player.current!==p)return;
   if(import.meta.env.DEV){
    const response=await fetch('/__boy/laugh',{method:'POST',headers:{'Content-Type':/\.wav$/i.test(file.name)?'audio/wav':'audio/mpeg'},body:file});
    if(!response.ok)throw Error('프로젝트에 음원을 저장하지 못했습니다.');
   }
   await saveImage(assetKey,file);
   if(player.current!==p)return;
   p.install(buffer);setSettings(s=>({...s,offset:Math.min(s.offset,Math.max(0,buffer.duration-.01))}));
   setDuration(buffer.duration);setName(file.name);
   setStatus(import.meta.env.DEV?'프로젝트에 저장됨 · 다음 Windows ZIP에 포함됩니다.':'이 브라우저에 저장되었습니다.');
  }catch(e){setStatus('음원 교체 실패 · '+e.message);}finally{if(player.current===p)setBusy(false);}
 }
 async function test(){
  if(!await unlock()||!player.current?.play())return;
  clearTimeout(testTimer.current);
  if(!held.current){testTimer.current=setTimeout(()=>{if(!held.current)player.current?.release();},2000);}
 }
 const control=(key,label,min,max,step)=><Slider label={label} value={settings[key]} min={min} max={max} step={step} onChange={v=>setSettings(s=>({...s,[key]:clamp(v,min,max,s[key])}))}/>;
 const panel=<><p className="boy-note">{name||'사용할 웃음 녹음을 선택하세요.'}</p>
  <label className="boy-select">웃음소리 업로드 · MP3 / WAV<input type="file" accept=".mp3,.wav" disabled={busy} onChange={upload}/></label>
  <Toggle label="웃는 이미지 등장에 맞춰 재생" checked={settings.sync} onChange={sync=>setSettings(s=>({...s,sync}))}/><p className="boy-note">끄면 터치 시작과 동시에 재생합니다.</p>
  {control('volume','웃음 볼륨',0,1,.01)}{control('offset','Audio Start Offset (초)',0,Math.max(settings.offset,Math.floor(duration*100)/100-.01,0),.01)}{control('fade','페이드아웃 (초)',.3,.5,.01)}
  <button className="boy-wide" disabled={busy||!name} onClick={test}>TEST LAUGH</button>
  <button className="boy-wide" onClick={unlock}>오디오 활성화</button><p className="boy-note" role="status">{status}</p></>;
 return {panel,unlock,action};
}
