export const vertex=`
precision highp float;
attribute vec2 a_uv;
attribute vec2 a_laugh;
uniform vec4 u_maskN,u_maskL,u_bodyN,u_bodyL;
uniform vec4 u_rearN,u_rearL;
uniform vec2 u_rearOffsets[2];
uniform float u_rearStrength;
uniform vec2 u_styleN,u_styleL;
uniform vec2 u_pointsN[6],u_pointsL[6],u_offsets[6];
uniform vec2 u_bodyPointsN[3],u_bodyPointsL[3],u_bodyOffsets[3];
uniform vec3 u_pulses[8];
uniform vec4 u_motion,u_viewN,u_viewL;
uniform vec2 u_aspects;
uniform float u_smile,u_bodyStrength;
varying vec2 v_uvN,v_uvL,v_flow;
vec2 rot(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
vec2 deform(vec2 uv,vec2 points[6],vec4 mask,vec2 style,float aspect,vec2 bodyPoints[3],vec4 body,vec4 rear){
 vec2 metric=vec2(aspect,1.);
 float r=length(rot((uv-mask.xy)*metric,style.x)/(mask.zw*metric));
 float face=1.-smoothstep(1.-style.y,1.,r);
 vec2 delta=vec2(0.);float weights=0.;
 for(int i=0;i<6;i++){vec2 d=(uv-points[i])*metric;float g=exp(-dot(d,d)/(u_motion.y*u_motion.y));delta+=u_offsets[i]*g;weights+=g;}
 delta/=1.+weights*.25;
 for(int i=0;i<8;i++){
  float age=u_pulses[i].z;vec2 origin=points[0];
  if(u_pulses[i].x>.5)origin=points[1];if(u_pulses[i].x>3.5)origin=points[4];
  vec2 d=(uv-origin)*metric;float dist=length(d);float radius=age*.19*u_motion.w;
  float wave=sin((dist-radius)*72.)*exp(-pow((dist-radius)/.055,2.))*exp(-age*2.1)*.014*u_motion.z;
  delta+=d/max(dist,.001)*wave;
 }
 delta*=face*u_motion.x;
 vec2 bd=vec2(0.);for(int i=0;i<3;i++){vec2 d=(uv-bodyPoints[i])*metric;bd+=u_bodyOffsets[i]*exp(-dot(d,d)/.07);}
 float bodyMask=1.-smoothstep(.45,1.,length((uv-body.xy)/body.zw));
 delta+=bd*bodyMask*u_bodyStrength;
 float skull=1.-smoothstep(.38,1.,length((uv-rear.xy)/rear.zw));
 skull*=1.-smoothstep(.20,.80,(uv.x-rear.x)/rear.z);
 vec2 rd=vec2(0.);
 for(int i=0;i<2;i++){
  vec2 center=rear.xy+vec2(0.,(float(i)-.5)*rear.w*.75);
  vec2 q=(uv-center)*metric;rd+=u_rearOffsets[i]*exp(-dot(q,q)/.055);
 }
 delta+=rd*skull*u_rearStrength;
 return uv+delta/metric;
}
vec2 position(vec2 uv,vec4 view,float aspect){return rot((uv-.5)*vec2(aspect,1.),view.w)*view.z+view.xy*vec2(1.7777778,1.);}
void main(){
 v_uvN=a_uv;v_uvL=a_laugh;
 vec2 n=deform(a_uv,u_pointsN,u_maskN,u_styleN,u_aspects.x,u_bodyPointsN,u_bodyN,u_rearN);
 vec2 l=deform(a_laugh,u_pointsL,u_maskL,u_styleL,u_aspects.y,u_bodyPointsL,u_bodyL,u_rearL);
 vec2 pn=position(n,u_viewN,u_aspects.x),pl=position(l,u_viewL,u_aspects.y);
 v_flow=(pl-pn)*vec2(1080.,-1080.);
 vec2 p=mix(pn,pl,u_smile);
 gl_Position=vec4(p.x/1.7777778*2.,-p.y*2.,0.,1.);
}`;
export const fragment=`
precision highp float;
uniform sampler2D u_imageN,u_imageL,u_history;
uniform float u_mosh,u_clock,u_overlay,u_flowStep;
uniform float u_moshBlock,u_moshSpill;
uniform vec4 u_rearN,u_rearL;
uniform vec4 u_viewN,u_viewL;
uniform float u_dark,u_markers,u_guides,u_smile;
uniform vec4 u_maskN,u_maskL;
uniform vec2 u_styleN,u_styleL,u_aspects;
uniform vec2 u_pointsN[6],u_pointsL[6];
uniform vec2 u_bodyPointsN[3],u_bodyPointsL[3];
uniform vec4 u_bodyN,u_bodyL;
varying vec2 v_uvN,v_uvL,v_flow;
vec2 rot(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
uniform vec2 u_nativeAlpha;
vec4 photograph(sampler2D tex,vec2 uv,float nativeAlpha){
 if(nativeAlpha>.5){
  vec4 p=texture2D(tex,uv);
  float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  return vec4(p.rgb/max(p.a,.00001),p.a*inside);
 }
 vec3 c=texture2D(tex,uv).rgb;float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
 float edge=smoothstep(0.,.05,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 // Separate the gray studio backdrop from the subject before any morphing.
 return vec4(c,smoothstep(.035,.12,hi-lo)*edge);
}
// A continuous, motion-weighted packet field replaces the anatomical cutout.
// Fine grains and larger retained fragments share the same field on the head,
// neck and shoulders; all color comes from the photographs or prior frame.
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float field(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
}
vec4 portrait(vec2 nUV,vec2 lUV,float mixValue){
 vec4 n=photograph(u_imageN,nUV,u_nativeAlpha.x),l=photograph(u_imageL,lUV,u_nativeAlpha.y);
 float a=mix(n.a,l.a,mixValue);
 vec3 c=(n.rgb*n.a*(1.-mixValue)+l.rgb*l.a*mixValue)/max(a,.0001);
 return vec4(c,mix(smoothstep(.35,.65,a),a,max(u_nativeAlpha.x,u_nativeAlpha.y)));
}
vec2 sourceShift(vec2 pixelShift,vec4 view,float aspect){
 return rot(pixelShift,-view.w)/(1080.*view.z*vec2(aspect,1.));
}
void main(){
 float reach=length((v_uvN-u_pointsN[4])*vec2(u_aspects.x,1.));
 float phase=.30+min(reach,.65)*.52;
 float softMix=smoothstep(phase-.14,phase+.14,u_smile);
 vec4 base=portrait(v_uvN,v_uvL,softMix);
 float subject=base.a;
 vec3 color=base.rgb*subject;
 float gain=clamp(u_mosh,0.,1.);
 if(u_overlay<.5&&gain>.001){
  vec2 pixel=gl_FragCoord.xy;
  // A nested packet grid: mostly fine chips, a few medium fragments. No wide
  // horizontal copy bands and no mask boundary at the rear skull.
  float unit=max(3.,u_moshBlock*.1875);
  vec2 parent=floor(pixel/(unit*4.));
  float tier=hash(parent+7.);
  float grain=unit*(tier<.55?1.:(tier<.88?2.:4.));
  vec2 packetSize=vec2(grain*(1.+tier),grain);
  vec2 cell=floor(pixel/packetSize),center=(cell+.5)*packetSize;
  float seed=hash(cell+grain*3.7),seed2=hash(cell.yx+29.3);
  vec2 flowPosition=pixel/95.+vec2(u_clock*.08,-u_clock*.045);
  float plume=field(flowPosition);
  float variation=field(flowPosition*.63+vec2(19.,-7.));
  float moving=smoothstep(4.,95.,length(v_flow));
  // Preserve readable eyes and mouth without a hard face/neck split.
  float features=exp(-pow(reach/.20,2.));
  float activity=(.38+.62*moving)*(1.-features*.65);
  float damage=gain*activity*smoothstep(.25,.82,plume*.7+seed*.45);
  float patchPhase=.18+hash(floor(v_uvN*vec2(1920.,1080.)/(unit*2.)))*.64;
  float packetMix=smoothstep(patchPhase-.018,patchPhase+.018,u_smile);
  float morph=mix(softMix,packetMix,damage*.8);
  vec2 motion=clamp(v_flow*u_flowStep*28.,vec2(-18.),vec2(18.));
  vec2 current=vec2((plume-.5)*28.,(variation-.5)*18.);
  vec2 shift=(motion+current+vec2(seed-.5,seed2-.5)*grain)*damage;
  vec2 quantized=(center-pixel)*smoothstep(.1,.5,damage);
  vec2 sampleShift=vec2(shift.x+quantized.x,-shift.y-quantized.y);
  vec4 displaced=portrait(v_uvN+sourceShift(sampleShift,u_viewN,u_aspects.x),v_uvL+sourceShift(sampleShift,u_viewL,u_aspects.y),morph);
  vec3 memory=texture2D(u_history,(pixel+shift+quantized)/vec2(1920.,1080.)).rgb;
  float valid=smoothstep(.035,.12,max(memory.r,max(memory.g,memory.b)));
  float retention=(.58+.38*seed2)*valid;
  vec3 packet=mix(displaced.rgb,memory,retention);
  // Fragment the actual matte at the edge, rather than peppering skin with
  // artificial dark squares. Interior fragments retain photographed color.
  float filled=mix(subject,displaced.a,damage);
  if(subject>.01)color=mix(color,packet*filled,damage);
  // Sparse, variable-size fragments peel away from ALL changing silhouette
  // regions, using the same packet field. Each has a source-photo anchor, so
  // there is no detached copy of a whole head and no recursive background fog.
  if(subject<.99&&u_moshSpill>0.){
   float distance=u_moshSpill*pow(seed,2.3)*gain;
   vec2 drift=vec2(distance,(seed2-.5)*distance*.9)+vec2(current.x,-current.y);
   vec2 anchorShift=drift+vec2(center.x-pixel.x,pixel.y-center.y);
   vec4 anchor=portrait(v_uvN+sourceShift(anchorShift,u_viewN,u_aspects.x),v_uvL+sourceShift(anchorShift,u_viewL,u_aspects.y),morph);
   float packetPresence=step(.42+.32*distance/max(u_moshSpill,1.),hash(cell+103.));
   float density=smoothstep(.16,.7,plume)*packetPresence;
   float opacity=gain*anchor.a*(1.-subject)*density*(.85-.35*distance/max(u_moshSpill,1.));
   vec3 held=texture2D(u_history,(pixel+vec2(anchorShift.x,-anchorShift.y))/vec2(1920.,1080.)).rgb;
   float stored=smoothstep(.04,.12,max(held.r,max(held.g,held.b)));
   color=mix(color,mix(anchor.rgb,held,stored*.55),opacity);
  }
 }
 float overlayAlpha=0.;
 if(u_overlay>.5)color=vec3(0.);
 float marker=u_overlay>.5?max(u_markers,u_guides):0.;
 if(marker>0.){
  float rn=length(rot((v_uvN-u_maskN.xy)*vec2(u_aspects.x,1.),u_styleN.x)/(u_maskN.zw*vec2(u_aspects.x,1.)));
  float rl=length(rot((v_uvL-u_maskL.xy)*vec2(u_aspects.y,1.),u_styleL.x)/(u_maskL.zw*vec2(u_aspects.y,1.)));
  float r=mix(rn,rl,u_smile);
  float fill=(1.-smoothstep(.88,.92,r))*.09*marker*subject;
  color=mix(color,vec3(.64,.78,.35),fill);overlayAlpha=fill;
  float line=1.-smoothstep(.007,.015,abs(r-.90));
  color=mix(color,vec3(.73,.86,.43),line*marker);overlayAlpha=mix(overlayAlpha,1.,line*marker);
  for(int i=0;i<6;i++){
   float dn=length((v_uvN-u_pointsN[i])*vec2(u_aspects.x,1.));
   float dl=length((v_uvL-u_pointsL[i])*vec2(u_aspects.y,1.));
   float d=mix(dn,dl,u_smile);float ring=1.-smoothstep(.0015,.003,abs(d-.009));
   color=mix(color,vec3(.94,.96,.69),ring*marker);overlayAlpha=mix(overlayAlpha,1.,ring*marker);
  }
 }
 if(u_overlay>.5&&u_guides>.5){
  float rr=mix(length((v_uvN-u_rearN.xy)/u_rearN.zw),length((v_uvL-u_rearL.xy)/u_rearL.zw),u_smile);
  float rearGuide=(1.-smoothstep(.008,.02,abs(rr-.9)))*.85;
  color=mix(color,vec3(.87,.58,.92),rearGuide);overlayAlpha=mix(overlayAlpha,1.,rearGuide);
  float r=mix(length((v_uvN-u_bodyN.xy)/u_bodyN.zw),length((v_uvL-u_bodyL.xy)/u_bodyL.zw),u_smile);
  float bodyGuide=(1.-smoothstep(.006,.013,abs(r-.9)))*.7;
  color=mix(color,vec3(.53,.74,.8),bodyGuide);overlayAlpha=mix(overlayAlpha,1.,bodyGuide);
  for(int i=0;i<3;i++){
   float d=mix(length((v_uvN-u_bodyPointsN[i])*vec2(u_aspects.x,1.)),length((v_uvL-u_bodyPointsL[i])*vec2(u_aspects.y,1.)),u_smile);
   float pointGuide=1.-smoothstep(.0015,.003,abs(d-.012));
   color=mix(color,vec3(.65,.85,.9),pointGuide);overlayAlpha=mix(overlayAlpha,1.,pointGuide);
  }
 }
 gl_FragColor=vec4(color,u_overlay>.5?overlayAlpha:1.);
}`;
