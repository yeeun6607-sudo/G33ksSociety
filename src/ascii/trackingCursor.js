// Presentation coordinates only. Gesture decisions consume camera observations in HandMotion.
const lifetime = 150;

// Allow normal inference latency before the next observation is due, but never
// show an arbitrarily old result received from a stalled worker.
export const cursorExpiry = (time, received) => Math.min(time + 240, received + lifetime);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class TrackingCursor {
  constructor() {
    this.tracks = new Map();
    this.clear();
  }

  clear() {
    this.tracks.clear();
    this.points = [];
    this.lastDraw = undefined;
    this.fps = 0;
    this.frameCount = 0;
  }

  observe(hands, time, received=time) {
    if (!Number.isFinite(time)) { this.clear(); return; }
    for (const [id,track] of this.tracks) {
      if (received >= track.expires) this.tracks.delete(id);
    }
    for (const hand of hands) {
      if (!hand.measured) continue;
      const {id, rawX: x, rawY: y, source} = hand;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const expires=cursorExpiry(time,received);
      if (expires <= received) continue;
      const old = this.tracks.get(id);
      if (old && time <= old.time) continue;
      const dt = old ? time - old.time : Infinity;
      if (!old || dt >= 240 || Math.hypot(x-old.rawX, y-old.rawY) > 600) {
        this.tracks.set(id, {id, x, y, rawX:x, rawY:y, time, expires, source, vx:0, vy:0, lead:0, missing:false});
        continue;
      }
      const vx = (x-old.rawX)/dt, vy = (y-old.rawY)/dt;
      // Allow at most 22 ms of lead after two consistent measured segments.
      const speed = Math.hypot(vx,vy), priorSpeed = Math.hypot(old.vx,old.vy);
      const aligned = vx*old.vx + vy*old.vy > 0.8*speed*priorSpeed;
      const lead = aligned && speed > 0.45 && dt < 95 && !old.missing ? Math.min(22, 24/speed) : 0;
      Object.assign(old, {rawX:x, rawY:y, vx, vy, lead, time, expires, source, missing:false});
    }
    for (const track of this.tracks.values()) {
      if (time > track.time) track.missing = true;
    }
  }

  draw(now) {
    const elapsed = this.lastDraw === undefined ? 16 : clamp(now-this.lastDraw, 0, 100);
    this.lastDraw = now;
    if (!this.frameCount) this.rateStart = now;
    this.frameCount++;
    if (now-this.rateStart >= 700) {
      this.fps = Math.round((this.frameCount-1)*1000/(now-this.rateStart));
      this.frameCount = 0;
    }
    this.points.length = 0;
    for (const [id, p] of this.tracks) {
      const age = Math.max(0, now-p.time);
      if (now >= p.expires) { this.tracks.delete(id); continue; }
      const horizon = Math.min(age, p.lead);
      // On a reported miss hold the last rendered position until reacquisition or expiry.
      if (!p.missing) {
        const speed = Math.hypot(p.vx,p.vy);
        const tau = 7 + 43/(1+(speed/0.24)**2);
        const gain = -Math.expm1(-elapsed/tau);
        p.x += (clamp(p.rawX+p.vx*horizon,0,1920)-p.x)*gain;
        p.y += (clamp(p.rawY+p.vy*horizon,0,1080)-p.y)*gain;
      }
      p.opacity = clamp((p.expires-now)/55,0,1);
      this.points.push(p);
    }
    return this.points;
  }
}
