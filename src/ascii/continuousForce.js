import {videoRegion} from './videoMotion.js';

// Inputs are measured palm positions in the same mirrored 1920 × 1080 coordinates
// as the particle canvas. The small deadband accumulates slow, coherent motion.
export function measuredForce(previous, point, time, patch, config) {
  const current = {x:point.x, y:point.y, time};
  let origin = previous.forceAnchor ?? {x:previous.rawX, y:previous.rawY, time:previous.time};
  if (patch?.from) {
    const from = patch.from;
    // A model result inside this pair has already consumed part of its path.
    if (from.time < previous.time) return {anchor:current};
    origin = {x:(config.mirrorX?1-from.x:from.x)*1920, y:(config.mirrorY?1-from.y:from.y)*1080, time:from.time};
  } else if (previous.missed || previous.fromPatch) {
    // A reacquired landmark establishes position. A correction from a flow
    // track to an absolute model position is not evidence of hand movement.
    return {anchor:current};
  }
  if (!patch && time-origin.time>150) {
    // A long stationary dwell must not discard the first moving pair.
    origin={x:previous.rawX,y:previous.rawY,time:previous.time};
  }
  const dt = (time-origin.time)/1000;
  if (dt<=0 || dt>0.15) return {anchor:current};
  const dx=current.x-origin.x, dy=current.y-origin.y;
  const distance=Math.hypot(dx,dy);
  const deadband=Math.max(2.5,Math.min(5,(point.scale||previous.scale||0)*0.025));
  if (distance<deadband) return {anchor:origin};
  // Clip to the configured interaction rectangle, retaining the measured
  // velocity at its edges. An entirely outside segment cannot apply a force.
  const roi=videoRegion(config);
  let enter=0, leave=1;
  for (const [start,delta,low,high] of [
    [origin.x,dx,roi.left*1920,(roi.left+roi.width)*1920],
    [origin.y,dy,roi.top*1080,(roi.top+roi.height)*1080]
  ]) {
    if (delta===0) {
      if (start<low || start>high) return {anchor:current};
      continue;
    }
    const a=(low-start)/delta,b=(high-start)/delta;
    enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));
  }
  if ((leave-enter)*distance<1.5) return {anchor:current};
  return {anchor:current, segment:[origin.x+dx*enter,origin.y+dy*enter,
    origin.x+dx*leave,origin.y+dy*leave,dt*(leave-enter)]};
}
