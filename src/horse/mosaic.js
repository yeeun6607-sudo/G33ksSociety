// The grid is an opaque artwork layer, not a transparency preview.
export class VideoMosaic {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.width = 1920; this.canvas.height = 1080;
    this.ctx = this.canvas.getContext('2d');
    this.sample = document.createElement('canvas'); this.sample.width = 240; this.sample.height = 135;
    this.read = this.sample.getContext('2d', {willReadFrequently:true});
  }
  draw(video, rect, config) {
    const size = Math.round(config.size), ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < 1080; y += size) for (let x = 0; x < 1920; x += size) {
      ctx.fillStyle = (Math.floor(x / size) + Math.floor(y / size)) % 2 ? '#bfc5b6' : '#f4f5f1';
      ctx.fillRect(x, y, size, size);
    }
    if (video?.readyState >= 2) {
      this.read.drawImage(video, 0, 0, 240, 135);
      this.pixels = this.read.getImageData(0, 0, 240, 135).data;
    }
  }
  reveal(ctx, rect, config) {
    if (!this.pixels) return;
    const size = Math.round(config.size), step = config.spacing;
    for (let y = 0; y < 1080; y += size) for (let x = 0; x < 1920; x += size) {
      const u = (x + size / 2 - rect.x) / rect.w, v = (y + size / 2 - rect.y) / rect.h;
      // Preserve the face and legs; reveal a few bright mane/shoulder cells.
      if (u < .42 || u > .96 || v < .08 || v > .7) continue;
      const sx = Math.max(0, Math.min(239, Math.round(Math.round(u * rect.w / step) * step / rect.w * 239)));
      const sy = Math.max(0, Math.min(134, Math.round(v * 134)));
      const i = (sy * 240 + sx) * 4, p = this.pixels;
      const brightness = p[i] * .2126 + p[i+1] * .7152 + p[i+2] * .0722;
      const rank = ((Math.floor(x / size) * 37 + Math.floor(y / size) * 67) % 101) / 101;
      if (brightness < 174 || rank >= config.density) continue;
      // Copy real grid pixels at full opacity, rather than punching alpha holes.
      ctx.drawImage(this.canvas, x, y, size, size, x, y, size, size);
    }
  }
  destroy() { this.canvas.width = 0; this.sample.width = 0; this.pixels = null; }
}
