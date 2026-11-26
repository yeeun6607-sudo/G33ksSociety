import {vertex,fragment} from './shaders.js';
import {BoyModel} from './model.js';
export class BoyRenderer{
 constructor(canvas,config,onStats,onError){
  this.canvas=canvas;this.config=config;this.onStats=onStats;this.onError=onError;this.model=this.createModel(config);this.images={};this.textures={};this.guides=false;this.preview=null;this.closed=false;this.frames=0;this.lastReport=0;
  this.lost=e=>{e.preventDefault();this.contextLost=true;this.model.reset();onError('그래픽 연결 복구 중…');};
  this.restored=()=>{try{this.contextLost=false;this.init();for(const [key,img]of Object.entries(this.images))this.upload(key,img);onError('');}catch(e){onError(e.message);}};
  canvas.addEventListener('webglcontextlost',this.lost);canvas.addEventListener('webglcontextrestored',this.restored);
  this.init();this.loop=this.loop.bind(this);this.raf=requestAnimationFrame(this.loop);
 }
 createModel(config){return new BoyModel(config);}
 shaderSources(){return {vertex,fragment};}
 uniformNames(){return ['mask','maskStyle','points','offsets','pulses','motion','view','rotation','aspect','image','dark','guides'];}
 init(){
  const gl=this.canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:true});if(!gl)throw new Error('WebGL을 사용할 수 없습니다. Chrome의 그래픽 가속을 켜 주세요.');this.gl=gl;this.canvas.width=1920;this.canvas.height=1080;
  const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(msg);}return s;};
  const shaders=this.shaderSources(),vs=compile(gl.VERTEX_SHADER,shaders.vertex),fs=compile(gl.FRAGMENT_SHADER,shaders.fragment);this.program=gl.createProgram();gl.attachShader(this.program,vs);gl.attachShader(this.program,fs);gl.linkProgram(this.program);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(this.program));
  gl.useProgram(this.program);const points=[],indices=[],cols=240,rows=136;
  for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++)points.push(x/cols,y/rows);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=y*(cols+1)+x;indices.push(i,i+1,i+cols+1,i+1,i+cols+2,i+cols+1);}
  this.buffers=[gl.createBuffer(),gl.createBuffer()];gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);const a=gl.getAttribLocation(this.program,'a_uv');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[1]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);this.indexCount=indices.length;this.vertices=points.length/2;this.textures={};this.uniforms={};
  for(const name of this.uniformNames())this.uniforms[name]=gl.getUniformLocation(this.program,'u_'+name);
  gl.clearColor(.025,.027,.029,1);gl.viewport(0,0,1920,1080);
 }
 upload(name,img){const gl=this.gl;if(this.textures[name])gl.deleteTexture(this.textures[name]);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);for(const pname of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,pname,gl.LINEAR);for(const pname of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,pname,gl.CLAMP_TO_EDGE);this.textures[name]=t;}
 async load(name,url){const img=new Image();img.src=url;await img.decode();if(this.closed)return;this.images[name]=img;if(!this.contextLost)this.upload(name,img);}
 setConfig(config){this.config=config;this.model.config=config;}
 draw(){
  if(this.closed||this.contextLost)return;
  const gl=this.gl,u=this.uniforms,m=this.model,c=this.config,name=this.preview||m.source,p=c.portraits[name],img=this.images[name];gl.clear(gl.COLOR_BUFFER_BIT);if(!this.textures[name]||!img)return;
  gl.useProgram(this.program);gl.bindTexture(gl.TEXTURE_2D,this.textures[name]);gl.uniform1i(u.image,0);
  gl.uniform4f(u.mask,p.mask.x,p.mask.y,p.mask.rx,p.mask.ry);gl.uniform2f(u.maskStyle,p.mask.rotation*Math.PI/180,p.mask.feather);
  gl.uniform2fv(u.points,new Float32Array(p.points.flat()));gl.uniform2fv(u.offsets,new Float32Array(m.nodes.flatMap(n=>[n.x,n.y])));
  const pulses=Array.from({length:8},(_,i)=>{const pulse=m.pulses[i],point=p.points[pulse?.node||0];return [point[0],point[1],pulse?m.time-pulse.at:100];});
  gl.uniform3fv(u.pulses,new Float32Array(pulses.flat()));gl.uniform4f(u.motion,c.motion.strength,c.motion.radius,c.motion.wave*m.envelope,c.motion.speed);
  gl.uniform4f(u.view,p.x,p.y,p.scale,0);gl.uniform1f(u.rotation,p.rotation*Math.PI/180);gl.uniform1f(u.aspect,img.width/img.height);gl.uniform1f(u.dark,c.appearance.background);gl.uniform1f(u.guides,this.guides?1:0);
  gl.drawElements(gl.TRIANGLES,this.indexCount,gl.UNSIGNED_SHORT,0);
 }
 loop(now){if(this.closed)return;let dt=this.last?(now-this.last)/1000:0;this.last=now;if(dt>2){this.model.reset();dt=0;}while(dt>0){const step=Math.min(dt,.05);this.model.update(step);dt-=step;}this.draw();this.frames++;if(now-this.lastReport>250){this.fps=Math.round(this.frames*1000/(now-this.lastReport));this.onStats({...this.model.snapshot(),fps:this.fps,vertices:this.vertices});this.frames=0;this.lastReport=now;}this.raf=requestAnimationFrame(this.loop);}
 destroy(){this.closed=true;cancelAnimationFrame(this.raf);this.canvas.removeEventListener('webglcontextlost',this.lost);this.canvas.removeEventListener('webglcontextrestored',this.restored);const gl=this.gl;for(const t of Object.values(this.textures))gl.deleteTexture(t);for(const b of this.buffers)gl.deleteBuffer(b);gl.deleteProgram(this.program);}
}
