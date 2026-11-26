// Bounded state: no per-hit image allocations, random slices or displaced horse.
export class PixelStretch {
  constructor(config) { this.config = config; this.clear(); }
  clear() { this.length = 0; this.energy = 0; this.target = 0; this.count = 0; this.lastHit = null; this.reset = null; this.lastTime = null; }
  configure(config) { this.config = config; this.target = config.length * this.energy; this.length = Math.min(this.length, config.length); }
  hit(now) {
    this.advance(now);
    const first = this.count === 0;
    // Resume from the visible, contracted trail when interrupting IDLE.
    if (this.reset) this.energy = this.length / this.config.length;
    this.reset = null;
    this.energy = Math.min(1, this.energy + this.config.accumulation);
    this.target = this.config.length * this.energy;
    this.length = Math.min(this.target, this.length + Math.min(12, this.target));
    this.count = Math.min(9999, this.count + 1);
    this.lastHit = now; this.lastTime = now;
    return first;
  }
  idle(now) { if (this.count && !this.reset) this.reset = { at: now, length: this.length, duration: this.config.resetDuration * 1000 }; }
  advance(now, watchdog = false) {
    const dt = this.lastTime === null ? 0 : Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (watchdog && this.lastHit !== null && now - this.lastHit >= 12000) this.idle(this.lastHit + 12000);
    if (this.reset) {
      const t = Math.max(0, Math.min(1, (now - this.reset.at) / this.reset.duration));
      this.length = this.reset.length * (1 - t * t * (3 - 2 * t));
      if (t === 1) this.clear();
    } else this.length = Math.min(this.target, this.length + this.config.speed * dt);
  }
  snapshot() {
    return { state: this.reset ? 'RELEASE' : this.count ? 'STRETCH' : 'IDLE', count: this.count,
      length: this.length, target: this.target, density: this.count ? this.config.density * (.28 + .72 * this.energy) : 0 };
  }
}

// Only neutral, bright background connected to an edge is removed. Preserve
// enclosed highlights and every RGB value of the supplied photograph.
export function isolateHorse(image, threshold = 9, protectedAlpha = null) {
  const { width: w, height: h, data } = image, n = w * h;
  const score = new Float32Array(n), seen = new Uint8Array(n), queue = new Int32Array(n);
  for (let p = 0; p < n; p++) {
    const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    const luminance = .2126 * r + .7152 * g + .0722 * b;
    score[p] = Math.max((Math.abs(r - g) - 2) / threshold, (Math.abs(g - b) - 9) / (threshold * 1.4), (185 - luminance) / 35);
  }
  let read = 0, write = 0;
  const push = p => { if (!seen[p] && score[p] < 1) { seen[p] = 1; queue[write++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (read < write) {
    const p = queue[read++], x = p % w;
    if (x) push(p - 1); if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w); if (p < n - w) push(p + w);
  }
  let removed = 0;
  for (let p = 0; p < n; p++) if (seen[p]) {
    const a = Math.max(0, Math.min(1, (score[p] - .12) / .88));
    data[p * 4 + 3] = Math.max(protectedAlpha?.[p * 4 + 3] || 0, Math.round(data[p * 4 + 3] * a * a * (3 - 2 * a)));
    if (!data[p * 4 + 3]) removed++;
  }
  // Keep the connected subject, discarding isolated background grain. A small
  // halo around it retains antialiased hair edges, without texture in the sky.
  seen.fill(0); let largest = [];
  for (let p = 0; p < n; p++) {
    if (seen[p] || data[p * 4 + 3] < 128) continue;
    read = 0; write = 1; queue[0] = p; seen[p] = 1;
    const visit = q => { if (!seen[q] && data[q * 4 + 3] >= 128) { seen[q] = 1; queue[write++] = q; } };
    while (read < write) {
      const q = queue[read++], x = q % w;
      if (x) visit(q - 1); if (x < w - 1) visit(q + 1);
      if (q >= w) visit(q - w); if (q < n - w) visit(q + w);
    }
    if (write > largest.length) largest = queue.slice(0, write);
  }
  seen.fill(0);
  for (const p of largest) {
    const x = p % w, y = Math.floor(p / w);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) seen[p + dy * w + dx] = 1;
    }
  }
  removed = 0;
  for (let p = 0; p < n; p++) { if (!seen[p]) data[p * 4 + 3] = 0; if (!data[p * 4 + 3]) removed++; }
  return { removed, total: n };
}

// One vertical texel column, no horizontally rescaled source rectangle.
export function sampleColumn(image, normalizedX) {
  const { width, height, data } = image;
  const x = Math.max(0, Math.min(width - 1, Math.round(normalizedX * (width - 1))));
  const rows = [];
  for (let y = 0; y < height; y++) {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 250) continue;
    rows.push({ y, color: `rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`, rgb: [data[i], data[i + 1], data[i + 2]] });
  }
  return { x, rows };
}
