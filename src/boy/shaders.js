export const vertex=`
precision highp float;
attribute vec2 a_uv;
uniform vec4 u_mask;
uniform vec2 u_maskStyle;
uniform vec2 u_points[6];
uniform vec2 u_offsets[6];
uniform vec3 u_pulses[8];
uniform vec4 u_motion;
uniform vec4 u_view;
uniform float u_rotation;
uniform float u_aspect;
varying vec2 v_uv;
varying float v_mask;
vec2 rot(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
void main(){
 v_uv=a_uv;
 vec2 mp=rot((a_uv-u_mask.xy)*vec2(u_aspect,1.),u_maskStyle.x);
 float r=length(mp/(u_mask.zw*vec2(u_aspect,1.)));
 float mask=1.-smoothstep(1.-u_maskStyle.y,1.,r);v_mask=mask;
 vec2 delta=vec2(0.);float weights=0.;
 for(int i=0;i<6;i++){
  vec2 d=(a_uv-u_points[i])*vec2(u_aspect,1.);
  float g=exp(-dot(d,d)/(u_motion.y*u_motion.y));
  delta+=u_offsets[i]*g;
  weights+=g;
 }
 delta/=1.+weights*.25;
 for(int i=0;i<8;i++){
  float age=u_pulses[i].z;
  vec2 d=(a_uv-u_pulses[i].xy)*vec2(u_aspect,1.);
  float dist=length(d);float radius=age*.19*u_motion.w;
  float ring=exp(-pow((dist-radius)/.055,2.))*exp(-age*2.1);
  float wave=sin((dist-radius)*72.)*ring*.014*u_motion.z;
  delta+=d/max(dist,.001)*wave;
 }
 vec2 displaced=a_uv+delta/vec2(u_aspect,1.)*mask*u_motion.x;
 vec2 p=rot((displaced-.5)*vec2(u_aspect,1.),u_rotation);
 p*=u_view.z;p+=u_view.xy*vec2(1.7777778,1.);
 gl_Position=vec4(p.x/1.7777778*2.,-p.y*2.,0.,1.);
}`;
export const fragment=`
precision highp float;
uniform sampler2D u_image;
uniform float u_dark;
uniform float u_guides;
uniform vec2 u_points[6];
uniform float u_aspect;
varying vec2 v_uv;
varying float v_mask;
void main(){
 vec4 color=texture2D(u_image,v_uv);
 float hi=max(color.r,max(color.g,color.b));float lo=min(color.r,min(color.g,color.b));
 // Desaturate-key the supplied gray studio backdrop; preserve warm skin/hair.
 float subject=smoothstep(.028,.12,hi-lo);
 float edge=smoothstep(0.,.05,min(min(v_uv.x,1.-v_uv.x),min(v_uv.y,1.-v_uv.y)));
 vec3 bg=vec3(.025,.027,.029);
 color.rgb=mix(color.rgb,mix(bg,color.rgb,subject),u_dark);
 color.rgb=mix(bg,color.rgb,edge);
 if(u_guides>.5){
  color.rgb=mix(color.rgb,vec3(.73,.86,.42),v_mask*.15);
  float boundary=1.-smoothstep(.015,.05,abs(v_mask-.5));
  color.rgb=mix(color.rgb,vec3(.8,.94,.48),boundary*.65);
  for(int i=0;i<6;i++){float d=length((v_uv-u_points[i])*vec2(u_aspect,1.));float ring=1.-smoothstep(.0015,.003,abs(d-.009));color.rgb=mix(color.rgb,vec3(.94,.95,.7),ring);}
 }
 gl_FragColor=vec4(color.rgb,1.);
}`;
