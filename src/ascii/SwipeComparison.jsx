import React,{useState} from 'react';

const methods={video:'영상 단독 · 수평 움직임',baseline:'A · 기존 MediaPipe',improved:'개선 MediaPipe',hybrid:'B · 하이브리드 / Optical Flow 보조',continuous:'C · 연속 힘 / 손바닥 + Optical Flow'};
const blank=()=>({performed:0,duplicate:0,falseTrigger:0,wrongDirection:0});
const numeric=(n,suffix='')=>Number.isFinite(n)?n.toFixed(1)+suffix:'—';

export default function SwipeComparison({tracker,camera,config,change,renderFps}){
 const [running,setRunning]=useState(false),[manual,setManual]=useState(blank),[results,setResults]=useState({});
 const active=running&&!!tracker.current?.trial;
 const finish=()=>{
  const result=tracker.current?.trialResult();
  if(result)setResults(rows=>({...rows,[result.method]:{...result,...manual}}));
  if(tracker.current)tracker.current.trial=null;
  setRunning(false);
 };
 const adjust=(row,key,value)=>({...row,[key]:Math.max(0,Math.floor(Number(value)||0))});
 const summary=row=>{
  const correct=Math.max(0,row.total-row.duplicate-row.falseTrigger-row.wrongDirection);
  return <>실제 손짓 {row.performed}회 / 인식 {row.total}회 · 누락 {Math.max(0,row.performed-correct)}회 · 관찰 중복 {row.duplicate}회 · 반대 방향 {row.wrongDirection}회 · 오작동 {row.falseTrigger}회<br/>
   왼쪽 {row.LEFT}회 / 오른쪽 {row.RIGHT}회 · MediaPipe {row.model}회 / {row.method==='video'?'영상 단독':'영상 보조'} {row.flow}회 · 평균 반응 {numeric(row.latency,' ms')}<br/>
   커서 갱신 {numeric(row.cursorFps,' fps')} · 커서가 보인 프레임 {numeric(row.cursorCoverage,'%')}<br/>
   문자에 힘이 적용된 프레임 {row.forceFrames}회 · {numeric(row.forceFps,'회/초')} · 영상 프레임 → 물리 입력 {numeric(row.forceLatency,' ms')}<br/>
   {row.method==='video'?<>영상 처리 {numeric(row.flowFps,' fps')}</>:<>손 검출 {numeric(row.detectPct,'%')} · 추론 {numeric(row.modelFps,' fps')} · 영상 보조 {numeric(row.flowFps,' fps')}</>}</>;
 };
 return <>
  <label className="ascii-select">스와이프 감지 방식<select aria-label="스와이프 감지 방식" value={config.method} onChange={e=>{finish();change('camera','method',e.target.value);}}>{Object.entries(methods).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  {config.method==='continuous'&&<p className="ascii-note">초록 영역 안에서 손을 움직이세요. 손바닥이나 손 주변 영상에서 이동이 측정될 때마다 문자에 힘을 보냅니다. 스와이프 횟수는 별도로 집계합니다.</p>}
  {config.method!=='video'&&<p className="ascii-note">손 검출 기준 {config.threshold.toFixed(2)} · 손 존재 {Number(config.method==='baseline'?config.threshold:config.presence).toFixed(2)} · 추적 겹침 {Number(config.method==='baseline'?config.threshold:config.overlap).toFixed(2)}<br/>
   랜드마크 유지율 {camera.retention??'—'}% · 끊김 {camera.losses||0}회 · 최근 미검출→재검출 {numeric(camera.recoveryMs,' ms')}<br/>
   영상 보조 {numeric(camera.flowFps,' fps')} · 처리 {numeric(camera.assistMs,' ms')} · ASCII {renderFps} fps</p>}
  {camera.flowError&&<p role="alert">{camera.flowError}</p>}
  <p className="ascii-note">한 방향으로 휘두를 때마다 1회로 셉니다. 측정이 끝나면 실제 손짓 수와 관찰한 오류를 입력하세요. 반응 시간은 영상에서 처음 측정된 이동부터 판정까지입니다.</p>
  <button disabled={!camera.connected||!tracker.current?.workerReady} onClick={()=>{if(active)finish();else{tracker.current.beginTrial();setManual(blank());setRunning(true);}}}>{active?'측정 종료':'비교 측정 시작'}</button>
  {active&&<p className="ascii-note">목표 20회 · 현재 인식 {tracker.current.trialResult()?.total??0}회 · 왼쪽 {tracker.current.trial?.LEFT??0} / 오른쪽 {tracker.current.trial?.RIGHT??0}</p>}
  {!active&&results[config.method]&&<button onClick={()=>setResults(rows=>({...rows,[config.method]:{...rows[config.method],performed:20}}))}>실제로 20회 수행했음</button>}
  {(active||results[config.method])&&[['performed','실제 손짓 수'],['duplicate','관찰 중복 수'],['wrongDirection','반대 방향 인식 수'],['falseTrigger','손짓 없는 오작동 수']].map(([key,label])=><label key={key} className="ascii-select">{label}<input type="number" min="0" step="1" value={(active?manual:results[config.method])[key]} onChange={e=>{
   const value=e.target.value;
   if(active)setManual(row=>adjust(row,key,value));
   else setResults(rows=>({...rows,[config.method]:adjust(rows[config.method],key,value)}));
  }}/></label>)}
  {Object.entries(results).map(([key,row])=><p key={key} className="ascii-note"><strong>{methods[key]}</strong><br/>{summary(row)}</p>)}
 </>;
}
