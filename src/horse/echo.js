// Still poses remain rigid. Only whole-frame translation and uniform scale change.
export class MotionEcho {
  constructor() { this.clear(); }
  clear() { this.frames = []; this.current = null; this.count = 0; this.release = null; this.lastHit = null; }
  hit(pose, capture, rect, now, max = 10) {
    const first = !this.current;
    if (first) this.frames.push({image: capture, rect: {...rect}, captured: true});
    else this.frames.push(this.current);
    this.frames = this.frames.slice(-max);
    this.current = {image: pose, rect: {x: 0, y: 0, w: 1920, h: 1080}};
    this.count++; this.lastHit = now; this.release = null;
    return first;
  }
  idle(now, duration) { if (this.current && !this.release) this.release = {at: now, duration}; }
  opacity(now) {
    if (!this.release) return 1;
    const t = Math.min(1, Math.max(0, (now - this.release.at) / this.release.duration));
    return 1 - t * t * (3 - 2 * t);
  }
  advance(now, watchdog, duration) {
    if (watchdog && this.current && now - this.lastHit >= 12000) this.idle(this.lastHit + 12000, duration);
    if (this.release && this.opacity(now) === 0) this.clear();
  }
  draw(ctx, now, config, background) {
    if (!this.current) return;
    const alpha = this.opacity(now), t = Math.min(1, Math.max(0, (now - this.lastHit) / 220));
    const kick = (1 - t) ** 3;
    ctx.save(); ctx.globalAlpha = alpha;
    if (background) ctx.drawImage(background, 0, 0);
    else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1920, 1080); }
    const paint = (frame, x, y, scale, opacity) => {
      ctx.save(); ctx.globalAlpha = alpha * opacity;
      ctx.translate(960 + x, 1040 + y); ctx.scale(scale, scale); ctx.translate(-960, -1040);
      const r = frame.rect; ctx.drawImage(frame.image, r.x, r.y, r.w, r.h); ctx.restore();
    };
    this.frames.forEach((f, i) => {
      const age = this.frames.length - i;
      const opacity = config.oldest + (config.opacity - config.oldest) * (i + 1) / (this.frames.length + 1);
      paint(f, -age * Math.abs(config.offsetX) - kick * 65, age * config.offsetY, 1, opacity);
    });
    // Two brief displaced exposures make the impact read as a captured burst.
    if (kick > .01) for (let i = 2; i >= 1; i--) paint(this.current, -i * 44 * kick, i * 7 * kick, 1 + .035 * kick, .16 * kick);
    paint(this.current, 48 * kick, -12 * kick, 1 + .055 * kick, 1);
    ctx.restore();
  }
}
