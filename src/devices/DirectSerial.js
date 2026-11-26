// Based on the developer's supplied listen(port) / onDeviceEvent(ev) contract.
// Chapter filtering happens before existing artwork callbacks are invoked.
export class DirectSerial {
 constructor(workId,onDeviceEvent,onStatus,onLine,config={}) {
  Object.assign(this,{workId,onDeviceEvent,onStatus,onLine,config});
  this.ports=new Map();this.opening=new Set();this.confirmedPort=null;this.closed=false;this.status={};
  this.plug=()=>{if(this.config.autoReconnect)this.reconnect();};
  this.unplug=e=>{const state=this.ports.get(e.port||e.target);if(state)this.closePort(state);};
  navigator.serial?.addEventListener('connect',this.plug);
  navigator.serial?.addEventListener('disconnect',this.unplug);
  this.report();
 }
 configure(config){this.config=config;}
 report(extra={}){this.status={...this.status,supported:!!navigator.serial,connected:this.ports.size,connecting:this.opening.size>0,...extra};if(!this.closed)this.onStatus(this.status);}
 dispatch(ev,source='simulation'){
  if(this.closed||!(this.workId==='02'?['START','END','RESET']:['HIT','IDLE']).includes(ev))return false;
  this.onDeviceEvent(ev,source);this.onLine(`${this.workId},${ev}`,source);return true;
 }
 receive(line,source='serial'){
  const parts=typeof line==='string'?line.trim().split(','):[];
  if(parts.length!==2||parts[0]!==this.workId)return false;
  if(!(this.workId==='02'?['START','END']:['HIT','IDLE']).includes(parts[1]))return false;
  return this.dispatch(parts[1],source);
 }
 async connect(){
  if(!navigator.serial){this.report({error:'이 브라우저에서 Web Serial을 지원하지 않습니다. 최신 Whale(1-2) 또는 Edge(1-3)에서 localhost로 열고 지원 여부를 확인하세요.'});return;}
  this.report({connecting:true,error:''});
  try{const port=await navigator.serial.requestPort();await this.open(port);}catch(e){this.report({error:e.name==='NotFoundError'?'장치 선택을 취소했습니다. 장치 연결을 다시 누르세요.':e.name==='SecurityError'?'시리얼 권한이 차단되었습니다. 사이트 권한과 브라우저 정책을 확인하세요.':e.message});}
  finally{this.report();}
 }
 async reconnect(){
  if(!navigator.serial||this.closed||this.ports.size||this.opening.size)return;
  try{
   // USB vendor/product identify a model, not a physical board. Only reuse
   // the exact permission object that sent a valid event for this artwork.
   const port=this.confirmedPort;
   if(port && (await navigator.serial.getPorts()).includes(port)){
    await this.open(port);
   }else{
    this.report({error:'장치 연결에서 이 작품의 COM 포트를 직접 선택하세요.'});
   }
  }catch(e){this.report({error:'재연결 실패: '+e.message});}
 }
 async open(port){
  if(this.closed||this.ports.size||this.opening.size)return;
  this.opening.add(port);this.report();
  try{await port.open({baudRate:115200});if(this.closed){await port.close();return;}
   const state={port,reader:port.readable.getReader(),closing:false};this.ports.set(port,state);
   state.task=this.listen(state);this.report({error:''});
  }finally{this.opening.delete(port);this.report();}
 }
 async listen(state){
  const decoder=new TextDecoder();let buf='';
  try{while(!state.closing){const {value,done}=await state.reader.read();if(done)break;
   buf+=decoder.decode(value,{stream:true});let i;
   while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(this.receive(line))this.confirmedPort=state.port;}
   if(buf.length>4096){buf='';this.report({error:'수신 줄이 너무 깁니다. 115200 baud와 장치 코드를 확인하세요.'});}
  }}catch(e){if(!state.closing)this.report({error:`연결이 끊겼습니다: ${e.message}`});}
  finally{state.reader.releaseLock();try{await state.port.close();}catch{}
   this.ports.delete(state.port);
   if(!this.closed){this.dispatch(this.workId==='02'?'END':'IDLE','disconnect');this.report(state.closing?{}:{error:'장치 연결이 끊겼습니다. USB 연결 후 재연결을 누르세요.'});}
  }
 }
 async closePort(state){if(state.closing)return state.task;state.closing=true;try{await state.reader.cancel();}catch{}await state.task;}
 async disconnect(){await Promise.all([...this.ports.values()].map(s=>this.closePort(s)));}
 destroy(){this.closed=true;navigator.serial?.removeEventListener('connect',this.plug);navigator.serial?.removeEventListener('disconnect',this.unplug);return this.disconnect();}
}
export class DirectBoyInput extends DirectSerial {constructor(...args){super('02',...args);}}
export class DirectHorseInput extends DirectSerial {constructor(...args){super('03',...args);}}
