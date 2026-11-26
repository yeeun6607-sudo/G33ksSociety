// All distances here are in the artwork's existing mirrored 1920 × 1080 input space.
const edgeWidth = 0.08 * 1920;
export const atCameraEdge = x => x <= edgeWidth || x >= 1920-edgeWidth;

export function shortHorizontal(from, to, priorDirection, config) {
  const dx=to.x-from.x, dy=to.y-from.y, dt=to.time-from.time;
  const distance=Math.abs(dx), speed=dt>0?distance*1000/dt:0;
  const direction=dx>0?'RIGHT':dx<0?'LEFT':null;
  const opposite=(priorDirection==='RIGHT' && direction==='LEFT') || (priorDirection==='LEFT' && direction==='RIGHT');
  const events=[];
  if ((from.x<=edgeWidth && dx>0) || (from.x>=1920-edgeWidth && dx<0)) events.push('EDGE ENTER');
  if ((to.x<=edgeWidth && dx<0) || (to.x>=1920-edgeWidth && dx>0)) events.push('EDGE EXIT');
  const edge=events.length>0;
  if(opposite)events.push('DIRECTION CHANGE');
  if(speed>=450)events.push('FAST SWIPE');
  const minimum=config.minDistance??12;
  const required=edge?Math.max(6,minimum*.55):opposite?Math.max(12,minimum*.85):minimum;
  let reason;
  if(dt<=0 || dt>Math.min(110,config.swipeWindow??220))reason='FRAME GAP';
  else if(!direction || distance<1.7*Math.abs(dy))reason='NOT HORIZONTAL';
  else if(distance<required)reason='INSUFFICIENT DISTANCE';
  else if(speed<Math.max(config.minSpeed??55,edge?330:450))reason='INSUFFICIENT SPEED';
  return {events,edge,opposite,direction,reason,valid:events.length>0&&!reason};
}

// Used only to preserve a decision when a clipped palm receives a fresh track ID.
export function continuesEdge(prior,id,point,direction,time){
  return prior && prior.id!==id && prior.direction===direction && time>=prior.time && time-prior.time<=185 &&
    Math.abs(prior.y-point.y)<75 && Math.abs(prior.x-point.x)<230 &&
    (point.x-prior.x)*(direction==='RIGHT'?1:-1)>=-8;
}
