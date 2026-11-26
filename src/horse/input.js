import { BoyInput } from '../boy/input.js';
export function parseHorse(line) { const m=typeof line==='string'&&/^03,(HIT|IDLE)$/.exec(line.trim());return m?m[1]:null; }
// Reuse the existing serial lifecycle, line buffering, reconnect and shared
// BroadcastChannel. Only Chapter 03's parser and HID mapping are replaced.
export class HorseInput extends BoyInput {
  constructor(onAction,onStatus,onLine,config){
    super((action,source)=>{if(action==='HIT'||action==='IDLE')onAction(action,source);},onStatus,onLine,config);
    window.removeEventListener('keydown',this.key);
    this.key=e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;const k=e.code?.match(/^(?:Digit|Numpad)([67])$/)?.[1]||e.key;if(k==='6'||k==='7'){e.preventDefault();this.dispatch(k==='6'?'HIT':'IDLE','keyboard');}};
    window.addEventListener('keydown',this.key);
  }
  dispatch(action,source='simulation',relay=true){
    if(this.closed||!['HIT','IDLE'].includes(action))return false;
    const now=performance.now();
    // Firmware allows hits every 200 ms. Coalesce only paired transports,
    // with a shorter window so separate physical hits are never rate limited.
    if(this.last.action===action&&this.last.source!==source&&now-this.last.time<90)return false;
    this.last={action,source,time:now};this.onAction(action,source);this.onLine(`03,${action}`,source);
    if(relay&&this.config.broadcast)this.channel?.postMessage({sender:this.id,message:`03,${action}`});
    return true;
  }
  receive(line,source,relay){const action=parseHorse(line);if(action)this.dispatch(action,source,false);else this.onLine(line,source);if(relay&&this.config.broadcast&&/^0[123],/.test(line))this.channel?.postMessage({sender:this.id,message:line});}
  async connect(){if(!navigator.serial){this.report({error:'Windows Chrome의 localhost에서 연결하세요. 제공 보드의 USB 키보드 6·7도 지원합니다.'});return;}return super.connect();}
}
