import {cursorExpiry} from './trackingCursor.js';
import React, {useEffect, useState} from 'react';

const positions = points => points?.length
  ? points.map(({x,y}) => '('+Math.round(x)+', '+Math.round(y)+')').join(' / ')
  : '—';

export default function CursorReadings({tracker, cursor}) {
  const [,refresh]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>refresh(n=>n+1),200);
    return ()=>clearInterval(timer);
  },[]);
  const camera=tracker.current, view=cursor.current;
  if (!camera || !view) return null;
  const video=camera.config.method==='video';
  const sample=video?camera.rawMotion:camera.rawModel;
  const age=sample?.lastSeen==null?null:Math.max(0,performance.now()-sample.lastSeen);
  const fps=value=>value==null?'—':Math.round(value)+' fps';
  const sources={landmark:'손바닥',patch:'영상 보조',video:'영상 움직임'};
  return <div className="ascii-note" data-cursor-readings>
    <div>카메라 {fps(camera.connected?camera.status.cameraFps:null)} · MediaPipe {fps(camera.connected&&!video?camera.status.inferenceFps:null)} · 커서 {fps(view.fps)}</div>
    <div>Raw · 분홍 · {video?'영상 움직임':'MediaPipe 손바닥'} {sample && performance.now()<cursorExpiry(sample.time,sample.received)?positions(sample.points):'—'}</div>
    <div>Smooth · 연두 · {positions(view.points)} {view.points.map(p=>p.missing?'유지':sources[p.source]).join(' / ')}</div>
    <div>커서와 최근 입력 간 거리 {view.points.length?Math.round(Math.hypot(view.points[0].x-view.points[0].rawX,view.points[0].y-view.points[0].rawY))+' px':'—'} · 최근 문자 반응 {camera.lastForce?camera.lastForce.affected+'자 / '+Math.round(camera.lastForce.latency)+' ms':'—'}</div>
    <div>마지막 실측 경과 {age==null?'—':Math.round(age)+' ms'} · 손 미검출 {video?'해당 없음':(camera.unseenFrames||0)+' 프레임'}</div>
  </div>;
}
