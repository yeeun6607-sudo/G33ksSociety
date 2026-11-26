import {cloneBoy,normalizeBoy} from '../config.js';
export const COMPARE_KEY='g33ks.boy.compare.settings.v1';
export function cloneCompare(){
 const c=cloneBoy();c.variant='compare';c.expression='morph';
 c.compare={styleRevision:5,markers:true,markerOpacity:.9,smileSeconds:9,datamosh:1.25,moshBlock:32,moshSpill:140,rearWarp:.65,transitionStart:.28,transitionEnd:.94,bodyDelay:6,bodyBuild:4,bodyStrength:1};
 c.portraits.laugh.points[5]=[.51,.66];
 c.portraits.neutral.body={x:.39,y:.86,rx:.18,ry:.34};
 c.portraits.laugh.body={x:.40,y:.79,rx:.18,ry:.39};
 c.portraits.neutral.bodyPoints=[[.30,.77],[.46,.79],[.40,.96]];
 c.portraits.laugh.bodyPoints=[[.36,.62],[.47,.75],[.40,.96]];
 c.portraits.neutral.rear={x:.32,y:.29,rx:.115,ry:.28};
 c.portraits.laugh.rear={x:.38,y:.28,rx:.105,ry:.27};
 return c;
}
export function normalizeCompare(raw){
 const c=normalizeBoy(raw),d=cloneCompare();c.variant='compare';c.expression='morph';c.compare={...d.compare};
 const bounded=(v,min,max,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
 for(const [key,a,b] of [['markerOpacity',.1,1],['smileSeconds',3,20],['datamosh',0,2],['moshBlock',12,64],['moshSpill',0,240],['rearWarp',0,1.5],['transitionStart',.05,.65],['transitionEnd',.7,1],['bodyDelay',1,15],['bodyBuild',1,10],['bodyStrength',0,2]])c.compare[key]=bounded(raw.compare?.[key],a,b,d.compare[key]);
 // Upgrade the previous default once; preserve intentional timing edits.
 if((raw.compare?.styleRevision??0)<2&&raw.compare?.smileSeconds===7)c.compare.smileSeconds=9;
 if((raw.compare?.styleRevision??0)<3&&raw.compare?.datamosh===.7)c.compare.datamosh=1.25;
 if(typeof raw.compare?.markers==='boolean')c.compare.markers=raw.compare.markers;
 for(const name of ['neutral','laugh']){
  c.portraits[name].body={};for(const k of ['x','y','rx','ry'])c.portraits[name].body[k]=bounded(raw.portraits?.[name]?.body?.[k],k.length===1?0:.05,1,d.portraits[name].body[k]);
  c.portraits[name].bodyPoints=d.portraits[name].bodyPoints.map((p,i)=>p.map((v,j)=>bounded(raw.portraits?.[name]?.bodyPoints?.[i]?.[j],0,1,v)));
  c.portraits[name].rear={};for(const k of ['x','y','rx','ry'])c.portraits[name].rear[k]=bounded(raw.portraits?.[name]?.rear?.[k],k.length===1?0:.025,k.length===1?1:.45,d.portraits[name].rear[k]);
 }
 return c;
}
