export const vertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aRect;
layout(location=2) in vec3 aMotion;
uniform vec2 uSourceSize;
uniform vec4 uView;
uniform sampler2D uVideo;
uniform int uMode;
uniform float uCharCount;
out vec2 vUV;
out vec2 vLocal;
flat out float vMoving;
flat out vec3 vColor;
flat out float vGlyph;
void main(){
 vec2 center=aRect.xy+aRect.zw*.5;
 vec2 local=(aCorner-.5)*aRect.zw/uSourceSize*uView.zw;
 float c=cos(aMotion.z),s=sin(aMotion.z);
 vec2 p=uView.xy+center/uSourceSize*uView.zw+mat2(c,s,-s,c)*local+aMotion.xy;
 gl_Position=vec4(p.x/960.-1.,1.-p.y/540.,0.,1.);
 vUV=(aRect.xy+aCorner*aRect.zw)/uSourceSize;vLocal=aCorner;
 vMoving=smoothstep(.1,2.,length(aMotion.xy)+abs(aMotion.z)*10.);
 vColor=vec3(1);vGlyph=0.;
 if(uMode==1){vec3 bright=vec3(0);float lum=0.;for(int y=0;y<3;y++)for(int x=0;x<3;x++){vec3 pcol=texture(uVideo,(aRect.xy+(vec2(float(x),float(y))+.5)/3.*aRect.zw)/uSourceSize).rgb;float l=dot(pcol,vec3(.2126,.7152,.0722));lum+=l;if(max(pcol.r,max(pcol.g,pcol.b))>max(bright.r,max(bright.g,bright.b)))bright=pcol;}
 vColor=bright;vGlyph=floor(clamp(lum/9.*2.4,0.,.999)*uCharCount);}
}`;
export const fragment=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uVideo;
uniform sampler2D uAtlas;
uniform int uMode;
uniform float uCharCount;
uniform float uCutoff;
in vec2 vUV;
in vec2 vLocal;
flat in float vMoving;
flat in vec3 vColor;
flat in float vGlyph;
out vec4 outColor;
void main(){
 if(uMode==1){float a=texture(uAtlas,vec2((vGlyph+vLocal.x)/uCharCount,vLocal.y)).a;outColor=vec4(vColor,a);}
 else{vec3 col=texture(uVideo,vUV).rgb;float peak=max(col.r,max(col.g,col.b));float a=mix(1.,smoothstep(uCutoff*.45,uCutoff,peak),vMoving);outColor=vec4(col,a);}
}`;
export const screenVertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec2 aCorner;
uniform vec4 uView;
out vec2 vUV;
void main(){vec2 p=uView.xy+aCorner*uView.zw;gl_Position=vec4(p.x/960.-1.,1.-p.y/540.,0.,1.);vUV=aCorner;}`;
export const screenFragment=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uVideo;
in vec2 vUV;out vec4 outColor;
void main(){outColor=texture(uVideo,vUV);}`;
