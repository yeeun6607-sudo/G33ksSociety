export const managed = new URLSearchParams(location.search).get('managed') === '1';
if (managed) {
 const work=new URLSearchParams(location.search).get('work')||'archive',bus=new BroadcastChannel('g33ks-operations');
 bus.onmessage=({data:d})=>{if(d.work!==work||work==='boy-compare'||work==='horse')return;
  const a=window.__ASCII__,h=window.__HORSE__,b=window.__BOY__;
  if(d.type==='swipe'&&a&&Array.isArray(d.args)&&d.args.length===5&&d.args.every(Number.isFinite))a.renderer?.swipe(...d.args);
  if(d.type==='reset'){a?.renderer?.reset();h?.renderer.clear();b?.reset?.();}
 };
 const timer=setInterval(()=>{const a=window.__ASCII__,h=window.__HORSE__,b=window.__BOY__;const s=a?.snapshot()||h?.snapshot()||b?.snapshot();bus.postMessage({type:'status',work,time:Date.now(),state:s,loading:!!document.querySelector('.boy-loading,.ascii-loading,.horse-loading'),memory:performance.memory?.usedJSHeapSize});},1000);
 window.addEventListener('pagehide',()=>{clearInterval(timer);bus.close();},{once:true});
}
