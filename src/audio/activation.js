// Only audio readiness and diagnostics. Never changes routing, gain or playback.
export function preloadAudio(task) {
 let pending;
 return () => pending ||= Promise.resolve().then(task).catch(error => { pending=null; throw error; });
}
export async function activateAudio(context, prepare=()=>{}, verify=()=>{}) {
 // resume must be invoked in the click handler, before any fetch/await/fullscreen.
 const resumed=context.resume();
 let timer;
 try {
  await Promise.race([
   Promise.all([resumed,prepare()]),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('오디오 준비 시간이 초과됐습니다. 관리자 화면에서 오디오 활성화를 다시 눌러 주세요.')),12000);}),
  ]);
  if(context.state!=='running')throw Error('오디오가 중단되었습니다. 오디오 활성화를 다시 눌러 주세요.');
  verify();
 } finally { clearTimeout(timer); }
}
export function observeAudioContext(context,onWarning=()=>{}) {
 let disposed=false,wasRunning=context.state==='running',outputs;
 const state=()=>{
  if(disposed)return;
  if(context.state==='running'){wasRunning=true;return;}
  if(wasRunning)onWarning(`오디오 상태: ${context.state}. Esc로 관리자 화면에 돌아와 오디오 활성화를 눌러 주세요.`);
 };
 const scan=async(notify=false)=>{
  try {
   const devices=await globalThis.navigator?.mediaDevices?.enumerateDevices();
   if(disposed||!devices)return;
   const next=devices.filter(d=>d.kind==='audiooutput').map(d=>`${d.deviceId}:${d.groupId}:${d.label}`).sort().join('|');
   if(notify&&(outputs===undefined||outputs!==next))onWarning('오디오 출력 장치 목록이 변경되었습니다. Windows 볼륨 믹서의 작품별 스피커와 TEST SOUND를 확인하세요.');
   outputs=next;
  } catch { if(!disposed&&notify)onWarning('오디오 출력 장치를 확인할 수 없습니다. 시스템 출력 설정과 TEST SOUND를 확인하세요.'); }
 };
 const device=()=>scan(true),sink=()=>onWarning('오디오 출력 경로가 변경되었습니다. 지정된 스피커에서 TEST SOUND를 확인하세요.');
 context.addEventListener('statechange',state);context.addEventListener('sinkchange',sink);
 globalThis.navigator?.mediaDevices?.addEventListener('devicechange',device);scan();
 return ()=>{disposed=true;context.removeEventListener('statechange',state);context.removeEventListener('sinkchange',sink);globalThis.navigator?.mediaDevices?.removeEventListener('devicechange',device);};
}
// Request both gesture-gated APIs during the same click. Hide the UI only after
// audio preparation succeeds; on failure the existing retry controls stay visible.
export async function startAudioExhibition(activate,fullscreen,enter,onError) {
 try {
  const audio=activate();
  await Promise.all([audio,fullscreen()]);
  enter();
 } catch(error) { onError(error.message); }
}
