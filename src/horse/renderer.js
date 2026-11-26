import { VideoMosaic } from './mosaic.js';
import { TemporalEcho } from './temporal.js';
import { PixelStretch, isolateHorse } from './stretch.js';
const surface = (w, h, read = false) => {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  return [canvas, canvas.getContext('2d', read ? {willReadFrequently: true} : undefined)];
};
const disposeVideo = video => {
  if (!video) return;
  video.pause(); video.removeAttribute('src'); video.load();
};
export class HorseRenderer {
  constructor(canvas, config, onStats, onError, onCapture) {
    this.canvas = canvas; canvas.width = 1920; canvas.height = 1080;
    this.ctx = canvas.getContext('2d', {alpha: false});
    Object.assign(this, {config, onStats, onError, onCapture});
    this.model = new PixelStretch(config.stretch);
    this.mosaic = new VideoMosaic();
    this.echo = new TemporalEcho(onError); this.poses = {}; this.poseGeneration = {};
    [this.foreground, this.foregroundCtx] = surface(1, 1);
    [this.base, this.baseCtx] = surface(1920, 1080);
    [this.maskCanvas, this.maskCtx] = surface(1, 1, true);
    [this.column, this.columnCtx] = surface(1, 1, true);
    this.ready = false; this.closed = false; this.generation = 0; this.lastReport = 0;
    this.drawMs = 0; this.processMs = 0; this.frameCount = 0; this.loopCount = 0; this.mediaTime = 0;
    this.tick = this.tick.bind(this); this.raf = requestAnimationFrame(this.tick);
    this.visibility = () => { if (!document.hidden && this.video && !this.userPaused) this.video.play().catch(e => this.onError(e.message)); };
    document.addEventListener('visibilitychange', this.visibility);
  }
  async loadAction(url) { return this.echo.load(url); }
  async load(url) {
    const generation = ++this.generation;
    // Validate a candidate first; a corrupt replacement cannot erase the artwork.
    const video = document.createElement('video');
    Object.assign(video, {muted: true, playsInline: true, loop: true, preload: 'auto'});
    this.pending?.abort();
    try {
      await new Promise((resolve, reject) => {
        const cleanup = () => { clearTimeout(timer); video.onloadeddata = null; video.onerror = null; };
        const fail = () => { cleanup(); reject(new Error('재생 가능한 MP4 또는 WebM 영상을 선택하세요.')); };
        const timer = setTimeout(fail, 20000);
        this.pending = {video, abort: fail};
        video.onloadeddata = () => { cleanup(); resolve(); }; video.onerror = fail;
        video.src = url; video.load();
      });
      if (this.closed || generation !== this.generation) { disposeVideo(video); return; }
      if (video.videoWidth * video.videoHeight > 9000000) throw new Error('영상은 4K 이하로 선택하세요.');
      await video.play();
    } catch (e) { disposeVideo(video); if (this.closed || generation !== this.generation) return; throw e; }
    if (this.closed || generation !== this.generation) { disposeVideo(video); return; }
    this.pending = null;
    if (this.vfc) this.video?.cancelVideoFrameCallback(this.vfc);
    disposeVideo(this.video); this.video = video; this.userPaused = false;
    this.width = video.videoWidth; this.height = video.videoHeight;
    this.foreground.width = this.width; this.foreground.height = this.height;
    // Low-resolution alpha analysis; the displayed RGB always comes from the
    // original full-resolution video, never this analysis surface.
    this.maskCanvas.width = Math.min(480, this.width);
    this.maskCanvas.height = Math.max(1, Math.round(this.height * this.maskCanvas.width / this.width));
    this.column.width = 1; this.column.height = this.height;
    this.model.clear(); this.echo.clear(); this.frameCount = 0; this.loopCount = 0; this.mediaTime = 0;
    this.ready = true; this.onError('');
    video.onerror = () => this.onError('영상 재생 오류가 발생했습니다. 영상·샘플에서 원본을 복원하세요.');
    this.present(video.currentTime);
    if (video.requestVideoFrameCallback) this.scheduleFrame();
    return {width: this.width, height: this.height, duration: video.duration};
  }
  scheduleFrame() {
    const video = this.video;
    this.vfc = video.requestVideoFrameCallback((now, meta) => {
      if (this.closed || video !== this.video) return;
      this.present(meta.mediaTime); this.scheduleFrame();
    });
  }
  present(time) {
    if (!this.video || this.video.readyState < 2) return;
    const start = performance.now(), video = this.video;
    if (time < this.mediaTime - .5) this.loopCount++;
    this.mediaTime = time; this.frameCount++;
    const mw = this.maskCanvas.width, mh = this.maskCanvas.height;
    this.maskCtx.globalCompositeOperation = 'source-over';
    this.maskCtx.drawImage(video, 0, 0, mw, mh);
    const data = this.maskCtx.getImageData(0, 0, mw, mh);
    this.matte = isolateHorse(data, this.config.image.threshold);
    this.maskCtx.putImageData(data, 0, 0);
    const ctx = this.foregroundCtx;
    ctx.globalCompositeOperation = 'copy'; ctx.drawImage(video, 0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'destination-in'; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.maskCanvas, 0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'source-over';
    const x = Math.min(this.width - 1, Math.round(this.config.image.sampleX * (this.width - 1)));
    this.columnCtx.drawImage(video, x, 0, 1, this.height, 0, 0, 1, this.height);
    const colors = this.columnCtx.getImageData(0, 0, 1, this.height).data;
    const mx = Math.min(mw - 1, Math.floor(x * mw / this.width)), rows = [];
    for (let y = 0; y < this.height; y++) {
      const my = Math.min(mh - 1, Math.floor(y * mh / this.height));
      if (data.data[(my * mw + mx) * 4 + 3] < 250) continue;
      const i = y * 4, rgb = [colors[i], colors[i + 1], colors[i + 2]];
      rows.push({y, rgb, color: `rgb(${rgb.join(' ')})`});
    }
    this.samples = {x, rows};
    this.layout(); this.draw(); this.updatePreview();
    this.processMs = performance.now() - start;
  }
  layout() {
    if (!this.width) return;
    const w = this.config.image.width, h = w * this.height / this.width;
    this.rect = {x: this.config.image.x, y: 1080 - h, w, h, scale: w / this.width};
    const ctx = this.baseCtx;
    this.mosaic.draw(this.video, this.rect, this.config.mosaic);
    ctx.drawImage(this.mosaic.canvas, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.foreground, this.rect.x, this.rect.y, w, h);
    this.mosaic.reveal(ctx, this.rect, this.config.mosaic);
    this.dirty = true;
  }
  setConfig(config) {
    const old = this.config; this.config = config; this.model.configure(config.stretch);
    if (old.image.threshold !== config.image.threshold || old.image.sampleX !== config.image.sampleX) this.present(this.video?.currentTime || 0);
    else if (old.image.width !== config.image.width || old.image.x !== config.image.x || JSON.stringify(old.mosaic) !== JSON.stringify(config.mosaic)) this.layout();
    this.updatePreview(); this.dirty = true;
  }
  togglePlayback() {
    if (!this.video) return;
    this.userPaused = !this.userPaused;
    if (this.userPaused) this.video.pause(); else this.video.play().catch(e => this.onError(e.message));
  }
  resumePlayback() {
    this.userPaused = false;
    this.video?.play().catch(e => this.onError(e.message));
  }
  hit(now = performance.now()) {
    if (!this.ready) return false;
    if (!this.echo.ready) { this.onError('각성 영상을 불러오는 중입니다.'); return false; }
    this.onError('');
    const first = this.echo.hit(this.foreground, this.rect, now);
    this.onCapture?.(first); this.draw(); return true;
  }
  idle() { this.echo.idle(performance.now(), this.config.stretch.resetDuration * 1000); this.dirty = true; }
  clear() { this.echo.clear(); this.model.clear(); this.dirty = true; }
  updatePreview() {
    const c = this.preview; if (!c || !this.ready) return;
    const ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height);
    const scale = Math.min(c.width / 1920, c.height / 1080);
    ctx.drawImage(this.base, 0, 0, 1920 * scale, 1080 * scale);
    ctx.strokeStyle = '#799e48'; ctx.lineWidth = 1;
    const x = (this.rect.x + this.samples.x * this.rect.scale) * scale; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.height * scale); ctx.stroke();
  }
  draw() {
    const start = performance.now(), ctx = this.ctx;
    ctx.drawImage(this.base, 0, 0); this.lineCount = 0;
    if (!this.ready || !this.samples) return;
    this.echo.draw(ctx, performance.now(), this.config.temporal, this.mosaic.canvas);
    this.drawMs = performance.now() - start;
  }
  tick(now) {
    if (this.closed) return;
    this.echo.advance(now, this.config.input.watchdog, this.config.stretch.resetDuration * 1000, this.config.temporal);
    if (this.ready && !this.video.requestVideoFrameCallback && !this.video.seeking && this.video.currentTime !== this.mediaTime) this.present(this.video.currentTime);
    if (this.dirty || this.echo.current || this.echoWasActive) { this.draw(); this.dirty = false; }
    this.echoWasActive = !!this.echo.current;
    if (now - this.lastReport >= 250) {
      this.fps = (this.frameCount - (this.reportFrames || 0)) * 1000 / (now - this.lastReport);
      this.reportFrames = this.frameCount; this.lastReport = now; this.onStats(this.snapshot());
    }
    this.raf = requestAnimationFrame(this.tick);
  }
  snapshot() {
    return {...this.model.snapshot(), state: this.echo.release ? 'RELEASE' : this.echo.current ? 'AWAKEN' : 'IDLE', count: this.echo.count, echoes: this.echo.frames.length, posesReady: this.echo.ready, actionReady: this.echo.ready, actionTime: this.echo.video?.currentTime || 0, actionDuration: this.echo.video?.duration || 0, captureTimes: this.echo.frames.map(f=>f.mediaTime), pose: this.echo.current ? 'VIDEO MOTION' : null, ready: this.ready, lines: this.lineCount || 0, drawMs: this.drawMs,
      sampleX: this.samples?.x, sampledRows: this.samples?.rows.length || 0, rect: this.rect,
      matte: this.matte, width: this.width, height: this.height, mediaTime: this.mediaTime,
      duration: this.video?.duration || 0, videoPaused: this.video?.paused ?? true,
      frameCount: this.frameCount, loopCount: this.loopCount, fps: this.fps || 0, processMs: this.processMs};
  }
  destroy() {
    this.mosaic.destroy(); this.closed = true; this.generation++; cancelAnimationFrame(this.raf);
    if (this.vfc) this.video?.cancelVideoFrameCallback(this.vfc);
    this.pending?.abort(); disposeVideo(this.pending?.video); this.pending = null;
    disposeVideo(this.video); this.video = null;
    document.removeEventListener('visibilitychange', this.visibility); this.model.clear(); this.echo.destroy();
    for (const c of Object.values(this.poses)) c.width = 0; this.poses = {};
    for (const c of [this.foreground, this.base, this.maskCanvas, this.column]) c.width = 0;
  }
}
