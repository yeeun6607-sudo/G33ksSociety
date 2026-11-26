import React,{useEffect,useState} from 'react';

function stamp(t){
 if(!Number.isFinite(t))return '—';
 const d=new Date(performance.timeOrigin+t);
 return d.toTimeString().slice(0,8)+'.'+String(d.getMilliseconds()).padStart(3,'0');
}
const ms=n=>Number.isFinite(n)?Math.round(n)+' ms':'—';
const name={video:'영상 단독',flow:'영상 보조',model:'MediaPipe',camera:'카메라'};

function describe(row){
 if(!row)return '기록 대기';
 return [stamp(row.time),name[row.source],row.direction,row.decision,row.code,row.effect&&row.effect!=='APPLIED'&&row.effect!=='NOT DISPATCHED'?row.effect:null,
  row.affected!==undefined?row.affected+'자':null,row.latency!=null?ms(row.latency):null].filter(Boolean).join(' · ');
}

export default function SwipeDiagnostics({tracker,overlay=false}){
 const [,refresh]=useState(0);
 useEffect(()=>{const id=setInterval(()=>refresh(n=>n+1),180);return()=>clearInterval(id);},[]);
 const cam=tracker.current,t=cam?.trace;if(!t)return null;
 const method=cam.config.method,last=t.latest;
 if(overlay){
  const row=t.lastDecision&&performance.now()-t.lastDecision.at<850?t.lastDecision:last;
  const rows=[
   ['CAMERA FRAME RECEIVED',t.frames?stamp(t.lastFrame)+' · '+t.frames+'프레임':'대기'],
   ['HAND DETECTED',method==='video'?'영상 단독 · 해당 없음':t.hand?t.hand.count+'개 · '+stamp(t.hand.time):'대기'],
   ['HORIZONTAL MOTION DETECTED',row?.horizontal?'YES · '+(row.direction||'—'):'—'],
   ['SWIPE CANDIDATE',row?.candidate?'YES':'—'],
   ['SWIPE ACCEPTED / REJECTED',row?row.decision+' · '+row.code:cam.workerReady?'대기':'NOT INITIALIZED'],
   ['INTERACTION TRIGGERED',row?.affected>0?row.affected+'자 · '+row.effect+' · '+ms(row.latency):(row?.effect||'대기')]
  ];
  return <div className="ascii-swipe-overlay" aria-label="스와이프 실시간 진단">
   {rows.map(([k,v])=><div key={k}><b>{k}</b><span>{v}</span></div>)}
   <small>판정 프레임 {stamp(row?.time)} · {name[row?.source]||'—'}
    {row?.measured&&' · 이동 일치 '+row.measured.agree+'/'+row.measured.sites+'곳'}
    {Number.isFinite(row?.speed)&&' · '+Math.round(row.speed)+' px/s'}
    {row?.cooldownLeft>0&&' · 쿨다운 '+ms(row.cooldownLeft)}</small>
  </div>;
 }
 const mark=t.mark;
 const save=()=>{
  const report={...t.export(method),cameraSettings:{...cam.config,deviceId:undefined},resolution:[cam.status.captureWidth,cam.status.captureHeight]};
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='ascii-swipe-diagnosis-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <section className="ascii-swipe-log">
  <h3>입력 경로 진단</h3>
  <p>카메라 첫 프레임 {stamp(t.firstFrame)} · 분석기 준비 {ms(t.readyAt!=null?t.readyAt-t.started:null)}<br/>
   카메라 연결 요청 → 스트림 {ms(t.streamAt!=null&&t.connectAt!=null?t.streamAt-t.connectAt:null)} · 표시 콜백 사이 건너뛴 프레임 {t.presentationGaps}<br/>
   준비 중 프레임 {t.waiting} · 분석 중 건너뜀 {t.busy} · 빈도 제한 {t.throttled}<br/>
   전달 프레임 · 모델 {t.submitted.model} / 보조 {t.submitted.flow} / 영상 단독 {t.submitted.video}<br/>
   손 모델 {method==='video'?'사용 안 함':t.hand?t.hand.count+'개 · '+stamp(t.hand.time):'대기'}<br/>
   영상 분석 {method==='baseline'||method==='improved'?'사용 안 함':t.flow?t.flow.code+' · '+stamp(t.flow.time):'대기'}</p>
  <h3>화면 경계와 방향 전환</h3>
  <p>EDGE ENTER · 가장자리에서 안쪽으로 / EDGE EXIT · 바깥쪽으로<br/>FAST SWIPE · 빠른 수평 이동 / DIRECTION CHANGE · 반대 방향 이동</p>
  {t.edgeHistory.length?<ol aria-label="경계 스와이프 기록">{t.edgeHistory.slice(-8).reverse().map((r,i)=><li key={i}>{stamp(r.time)} · {r.labels} · {name[r.source]} {r.direction} · {r.decision} · {r.reason}</li>)}</ol>:<p>측정 대기 · 웹캠의 좌우 가장자리에서 손을 움직여 주세요.</p>}
  <p>첫 움직임 증거 · {describe(t.firstEvidence)}<br/>첫 승인 · {describe(t.firstAccepted)}</p>
  <button type="button" onClick={()=>{if(mark&&!mark.end)t.endMark();else t.startMark();refresh(n=>n+1);}}>
   {mark&&!mark.end?'첫 손짓 완료':'첫 손짓 기록 시작'}</button>
  <p>시작을 누르고 한 번 휘두른 뒤 완료를 누르세요. 카메라 연결 전에도 기록을 시작할 수 있습니다.</p>
  {mark&&<p>손짓 구간 {stamp(mark.start)} – {stamp(mark.end)}<br/>
   {mark.trigger?'문자 물리 반영 · '+describe(mark.trigger):mark.end?'문자 반응 미확인':'측정 중'} · 승인 {mark.accepted}회<br/>
   판정 기록 · {Object.entries(mark.reasons).map(([k,v])=>k+' ×'+v).join(' / ')||'판정 결과 없음'}</p>}
  <p>최근 판정 · 감지 프레임 시각 / 방향 / 결과 / 영향을 받은 문자 / 물리 함수 반환까지의 지연</p>
  <ol>{t.history.slice(-10).reverse().map((row,i)=><li key={i}>{describe(row)}{row.frames>1?' ×'+row.frames:''}</li>)}</ol>
  <button type="button" onClick={save}>진단 기록 JSON 저장</button>
 </section>;
}
