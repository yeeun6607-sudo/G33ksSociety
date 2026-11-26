export const KEY='g33ks.ascii-swipe.settings.v1';
export const defaults={version:1,work:'ascii-swipe',
 video:{scale:1,x:0,y:0,loop:true},
 ascii:{mode:'texture',cellWidth:12.36,cellHeight:24.73,offsetX:7.2,offsetY:5.4,columnSpacing:0,rowSpacing:0,density:1,characters:' .:ATYICk3ESG0',backgroundCutoff:.075},
 physics:{sensitivity:1,radius:125,push:1.15,velocity:1,damping:4.8,spring:34,recovery:1,rotation:.42,maxDisplacement:340},
 camera:{deviceId:'',mirrorX:true,mirrorY:false,threshold:.5,smoothing:.35,rate:24,autoConnect:true,minDistance:12,minSpeed:55,swipeWindow:220,cooldown:120,captureFps:60,inferenceWidth:640,palmAssist:true,method:'hybrid',presence:.5,overlap:.35,regionY:.4,regionWidth:.8,regionHeight:.48},
 audio:{enabled:true,bgmVolume:.35,swipeVolume:.65,startOffset:0,bgm2Volume:.15,duckAmount:.2,duckAttack:.3,duckRelease:1,muted:false},
 performance:{quality:1,autoQuality:false},
};
const limits={audio:{bgm2Volume:[0,1],duckAmount:[0,1],duckAttack:[.01,3],duckRelease:[.05,5],bgmVolume:[0,1],swipeVolume:[0,1],startOffset:[0,3600]},video:{scale:[.3,2],x:[-960,960],y:[-540,540]},ascii:{cellWidth:[6,80],cellHeight:[8,100],offsetX:[-80,80],offsetY:[-100,100],columnSpacing:[0,30],rowSpacing:[0,40],density:[.35,1.5],backgroundCutoff:[0,.3]},physics:{sensitivity:[.1,3],radius:[20,450],push:[.1,4],velocity:[.1,3],damping:[.5,15],spring:[1,100],recovery:[.2,3],rotation:[0,2],maxDisplacement:[20,650]},camera:{regionY:[.1,.9],regionHeight:[.2,.8],regionWidth:[.35,.96],presence:[.1,.95],overlap:[.1,.95],threshold:[.1,.95],smoothing:[0,.9],rate:[8,30],minDistance:[4,100],minSpeed:[20,600],swipeWindow:[80,240],cooldown:[60,500],captureFps:[30,60],inferenceWidth:[480,640]},performance:{quality:[.5,1]}};
export function normalize(raw){const c=structuredClone(defaults);for(const group of Object.keys(limits))for(const key of Object.keys(c[group])){const v=raw?.[group]?.[key],b=limits[group][key];if(b&&typeof v==='number'&&Number.isFinite(v))c[group][key]=Math.max(b[0],Math.min(b[1],v));else if(typeof c[group][key]==='boolean'&&typeof v==='boolean')c[group][key]=v;}
 if(['texture','reconstructed'].includes(raw?.ascii?.mode))c.ascii.mode=raw.ascii.mode;
 if(typeof raw?.ascii?.characters==='string'&&raw.ascii.characters.trim())c.ascii.characters=Array.from(raw.ascii.characters).slice(0,64).join('');
 if(typeof raw?.camera?.deviceId==='string')c.camera.deviceId=raw.camera.deviceId.slice(0,256);
 if(['baseline','improved','hybrid','video','continuous'].includes(raw?.camera?.method))c.camera.method=raw.camera.method;
 else if(raw?.camera?.palmAssist===false)c.camera.method='baseline';
 return c;}
export function videoRect(config,w=1920,h=1080){const s=Math.min(1920/w,1080/h)*config.scale;return {x:(1920-w*s)/2+config.x,y:(1080-h*s)/2+config.y,w:w*s,h:h*s};}
