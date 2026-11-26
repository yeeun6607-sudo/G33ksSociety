// All times in milliseconds except the source video's mediaTime (seconds).
export class HorseArchive {
  constructor(limit = 10) { this.frames = []; this.limit = limit; this.sequence = 0; this.fadeAt = null; this.lastHit = null; }
  add(frame, now) {
    this.advance(now); // An already completed reset starts a fresh sound/session.
    const first = this.frames.length === 0;
    this.fadeAt = null;
    this.lastHit = now;
    this.frames.push({ ...frame, id: ++this.sequence, capturedAt: now });
    this.trim();
    return first;
  }
  trim() { while (this.frames.length > this.limit) this.frames.shift().dispose?.(); }
  setLimit(limit) { this.limit = limit; this.trim(); }
  idle(now) { if (this.frames.length && this.fadeAt === null) this.fadeAt = now; }
  alpha(now) { if (this.fadeAt === null) return 1; const t = Math.min(1, Math.max(0, (now - this.fadeAt) / 2000)); return 1 - t * t * (3 - 2 * t); }
  advance(now, watchdog = false) {
    if (watchdog && this.lastHit !== null && now - this.lastHit >= 12000) this.idle(this.lastHit + 12000);
    if (this.fadeAt !== null && now - this.fadeAt >= 2000) this.clear();
  }
  clear() { for (const f of this.frames) f.dispose?.(); this.frames = []; this.fadeAt = null; this.lastHit = null; }
  snapshot(now) { return { state: this.fadeAt !== null ? 'RELEASE' : this.frames.length ? 'CAPTURING' : 'IDLE', count: this.frames.length, alpha: this.alpha(now), frames: this.frames.map(({id, mediaTime, capturedAt}) => ({id, mediaTime, capturedAt})) }; }
}
