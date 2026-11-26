export function parseBoy(line){const match=typeof line==='string'&&/^02,(START|END)$/.exec(line.trim());return match?match[1]:null;}
export class BoyInput{
 constructor(onAction,onStatus,onLine,config){
  this.onAction=onAction;this.onStatus=onStatus;this.onLine=onLine;this.id=crypto.randomUUID();this.ports=new Map();this.opening=new Set();this.closed=false;this.status={};this.last={};this.configure(config);
  this.key=e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;const k=e.code?.match(/^(?:Digit|Numpad)([45])$/)?.[1]||e.key;if(k==='4'||k==='5'){e.preventDefault();this.dispatch(k==='4'?'START':'END','keyboard');}};
  this.unplug=e=>{const state=this.ports.get(e.port||e.target);if(state){this.onAction('END','disconnect');this.closePort(state);}};
  this.plug=()=>{if(this.config.autoReconnect)this.reconnect();};
  window.addEventListener('keydown',this.key);navigator.serial?.addEventListener('disconnect',this.unplug);navigator.serial?.addEventListener('connect',this.plug);this.report();
 }
 configure(config){this.config=config;if(!this.channel&&typeof BroadcastChannel!=='undefined'){this.channel=new BroadcastChannel('sensors');this.channel.onmessage=e=>{if(!this.config.broadcast||e.data?.sender===this.id)return;const line=typeof e.data==='string'?e.data:e.data?.message;if(typeof line==='string')this.receive(line,'broadcast',false);};}}
 report(extra={}){this.status={...this.status,supported:'serial' in navigator,connected:this.ports.size,connecting:false,...extra};if(!this.closed)this.onStatus(this.status);}
 dispatch(action,source='simulation',relay=true){
  const now=performance.now();if(this.last.action===action&&this.last.source!==source&&now-this.last.time<350)return false;
  this.last={action,source,time:now};if(this.closed)return false;this.onAction(action,source);if(action!=='RESET')this.onLine(`02,${action}`,source);
  if(relay&&this.config.broadcast&&['START','END'].includes(action))this.channel?.postMessage({sender:this.id,message:`02,${action}`});return true;
 }
 receive(line,source,relay){const action=parseBoy(line);if(action)this.dispatch(action,source,false);else this.onLine(line,source);if(relay&&this.config.broadcast&&/^0[123],/.test(line))this.channel?.postMessage({sender:this.id,message:line});}
 async connect(){if(!navigator.serial){this.report({error:'Web Serial을 사용할 수 없습니다. Windows Chrome의 localhost에서 연결하거나 USB 키보드 4·5를 사용하세요.'});return;}this.report({connecting:true});try{await this.open(await navigator.serial.requestPort());}catch(e){this.report({error:e.name==='NotFoundError'?'장치 선택을 취소했습니다.':e.message});}}
 async reconnect(){if(!navigator.serial||this.closed)return;try{for(const port of await navigator.serial.getPorts()){try{await this.open(port);}catch(e){this.report({error:e.message});}}}catch(e){this.report({error:e.message});}}
 async open(port){if(this.closed||this.ports.has(port)||this.opening.has(port))return;this.opening.add(port);try{await port.open({baudRate:115200});if(this.closed){await port.close();return;}const state={port,reader:port.readable.getReader(),closing:false};this.ports.set(port,state);this.report({error:''});state.task=this.read(state);}finally{this.opening.delete(port);}}
 async read(state){const decoder=new TextDecoder();let buf='';try{while(!state.closing){const {value,done}=await state.reader.read();if(done)break;buf+=decoder.decode(value,{stream:true});let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(line)this.receive(line,'serial',true);}if(buf.length>4096)buf='';}}catch(e){if(!state.closing)this.report({error:`연결이 끊겼습니다: ${e.message}`});}finally{state.reader.releaseLock();try{await state.port.close();}catch{}this.ports.delete(state.port);if(!this.closed)this.onAction('END','disconnect');this.report();}}
 async closePort(s){if(s.closing)return;s.closing=true;try{await s.reader.cancel();}catch{}await s.task;}
 async disconnect(){await Promise.all([...this.ports.values()].map(s=>this.closePort(s)));}
 destroy(){this.closed=true;window.removeEventListener('keydown',this.key);navigator.serial?.removeEventListener('disconnect',this.unplug);navigator.serial?.removeEventListener('connect',this.plug);this.channel?.close();return this.disconnect();}
}
