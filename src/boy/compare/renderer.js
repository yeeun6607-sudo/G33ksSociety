import {BoyRenderer} from '../renderer.js';
import {CompareModel,transitionMoshEnvelope} from './model.js';
import {vertex,fragment} from './shaders.js';
import {makeCorrespondence} from './mesh.js';
export class CompareRenderer extends BoyRenderer{
 upload(name,img){
  // Determine whether an uploaded image carries usable transparency. JPEG and
  // opaque images retain the existing studio-background keying path.
  const probe=document.createElement('canvas');probe.width=64;probe.height=64;
  const ctx=probe.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,64,64);
  const data=ctx.getImageData(0,0,64,64).data;let transparent=false;
  for(let i=3;i<data.length;i+=4)if(data[i]<255){transparent=true;break;}
  this.nativeAlpha??={};this.nativeAlpha[name]=transparent;
  // Filter premultiplied texels so hidden RGB cannot create black hair fringes.
  this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,transparent);
  try{super.upload(name,img);}finally{this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);}
  probe.width=0;
 }
 createModel(config){return new CompareModel(config);}
 shaderSources(){return {vertex,fragment};}
 uniformNames(){return ['nativeAlpha','maskN','maskL','bodyN','bodyL','rearN','rearL','styleN','styleL','pointsN','pointsL','bodyPointsN','bodyPointsL','offsets','bodyOffsets','rearOffsets','rearStrength','moshBlock','moshSpill','pulses','motion','viewN','viewL','aspects','smile','bodyStrength','imageN','imageL','history','mosh','clock','overlay','flowStep','dark','markers','guides'];}
 init(){
  super.init();const gl=this.gl;gl.clearColor(0,0,0,1);this.correspondenceKey='';this.prepareCorrespondence();
  this.history=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.history);
  // The canvas has alpha:false; match its RGB framebuffer for portable copies.
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1920,1080,0,gl.RGB,gl.UNSIGNED_BYTE,null);
  for(const name of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,name,gl.LINEAR);
  for(const name of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,name,gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);this.historyReady=false;
 }
 prepareCorrespondence(){
  const key=JSON.stringify(Object.values(this.config.portraits).map(p=>[p.points,p.bodyPoints]));if(key===this.correspondenceKey)return;
  const data=makeCorrespondence(this.config);this.correspondenceKey=key;this.foldCount=data.folds;
  const gl=this.gl;if(!this.pairBuffer||!this.buffers.includes(this.pairBuffer)){this.pairBuffer=gl.createBuffer();this.buffers.push(this.pairBuffer);}
  gl.bindBuffer(gl.ARRAY_BUFFER,this.pairBuffer);gl.bufferData(gl.ARRAY_BUFFER,data.uv,gl.STATIC_DRAW);const loc=gl.getAttribLocation(this.program,'a_laugh');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 }
 setConfig(config){super.setConfig(config);if(!this.contextLost)this.prepareCorrespondence();}
 draw(){
  if(this.closed||this.contextLost)return;const gl=this.gl,u=this.uniforms,m=this.model,c=this.config;
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.history);
  gl.clear(gl.COLOR_BUFFER_BIT);if(!this.textures.neutral||!this.textures.laugh)return;
  gl.useProgram(this.program);
  for(const [i,key]of ['neutral','laugh'].entries()){
   const suffix=i?'L':'N',p=c.portraits[key],mask=p.mask,body=p.body;
   gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[key]);gl.uniform1i(u['image'+suffix],i);
   gl.uniform4f(u['mask'+suffix],mask.x,mask.y,mask.rx,mask.ry);gl.uniform2f(u['style'+suffix],mask.rotation*Math.PI/180,mask.feather);
   gl.uniform4f(u['body'+suffix],body.x,body.y,body.rx,body.ry);
   gl.uniform4f(u['rear'+suffix],p.rear.x,p.rear.y,p.rear.rx,p.rear.ry);
   gl.uniform2fv(u['points'+suffix],new Float32Array(p.points.flat()));gl.uniform2fv(u['bodyPoints'+suffix],new Float32Array(p.bodyPoints.flat()));
   gl.uniform4f(u['view'+suffix],p.x,p.y,p.scale,p.rotation*Math.PI/180);
  }
  gl.uniform2fv(u.offsets,new Float32Array(m.nodes.flatMap(n=>[n.x,n.y])));gl.uniform2fv(u.bodyOffsets,new Float32Array(m.bodyNodes.flatMap(n=>[n.x,n.y])));
  gl.uniform2fv(u.rearOffsets,new Float32Array(m.rearNodes.flatMap(n=>[n.x,n.y])));gl.uniform1f(u.rearStrength,c.compare.rearWarp);
  gl.uniform1f(u.moshBlock,c.compare.moshBlock);gl.uniform1f(u.moshSpill,c.compare.moshSpill);
  gl.uniform3fv(u.pulses,new Float32Array(Array.from({length:8},(_,i)=>{const p=m.pulses[i];return [p?.node||0,0,p?m.time-p.at:100];}).flat()));
  gl.uniform4f(u.motion,c.motion.strength,c.motion.radius,c.motion.wave*m.envelope,c.motion.speed);
  gl.uniform2f(u.aspects,this.images.neutral.width/this.images.neutral.height,this.images.laugh.width/this.images.laugh.height);
  gl.uniform1f(u.smile,this.preview?(this.preview==='laugh'?1:0):m.smile);gl.uniform1f(u.bodyStrength,c.compare.bodyStrength);
  this.moshGain=this.preview||!this.historyReady?0:transitionMoshEnvelope(m.smile,m.state)*c.compare.datamosh;
  gl.uniform1i(u.history,2);gl.uniform1f(u.mosh,this.moshGain);gl.uniform1f(u.clock,m.time);gl.uniform1f(u.flowStep,Math.max(-.05,Math.min(.05,m.smile-(this.lastSmile??m.smile))));this.lastSmile=m.smile;
  gl.uniform2f(u.nativeAlpha,this.nativeAlpha?.neutral?1:0,this.nativeAlpha?.laugh?1:0);
  gl.uniform1f(u.dark,c.appearance.background);gl.uniform1f(u.guides,this.guides?1:0);gl.uniform1f(u.markers,c.compare.markers?c.compare.markerOpacity:0);
  // Capture only the artwork, then composite the public sensor graphics. This
  // prevents old circles/points from being dragged through face and torso.
  gl.uniform1f(u.overlay,0);gl.disable(gl.BLEND);
  gl.drawElements(gl.TRIANGLES,this.indexCount,gl.UNSIGNED_SHORT,0);
  this.historyReady=!this.preview&&c.compare.datamosh>0&&transitionMoshEnvelope(m.smile,m.state)>0;
  if(this.historyReady){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.history);gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,1920,1080);}
  if(this.guides||c.compare.markers){
   gl.uniform1f(u.overlay,1);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawElements(gl.TRIANGLES,this.indexCount,gl.UNSIGNED_SHORT,0);gl.disable(gl.BLEND);
  }
  gl.activeTexture(gl.TEXTURE0);
 }
 destroy(){this.gl.deleteTexture(this.history);super.destroy();}
}
