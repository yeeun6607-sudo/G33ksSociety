export const BOY_KEY='g33ks.boy.settings.v1';
const portrait=(laugh=false)=>({
  scale:1.04,x:.055,y:0,rotation:0,
  mask:{x:laugh?.52:.51,y:laugh?.49:.535,rx:laugh?.13:.105,ry:laugh?.23:.18,rotation:0,feather:.45},
  points:laugh?[[.51,.48],[.55,.53],[.55,.41],[.58,.43],[.54,.58],[.55,.65]]:[[.475,.54],[.525,.555],[.522,.44],[.551,.446],[.54,.59],[.50,.655]],
});
export const DEFAULT_BOY={version:1,portraits:{neutral:portrait(),laugh:portrait(true)},motion:{strength:1,radius:.115,wave:.6,speed:1.1,elasticity:.65,recovery:1.4,build:4.5},appearance:{background:.94},expression:'deform',input:{mode:'session',autoReconnect:false,broadcast:true,channel:'sensors',timeout:35}};
export const cloneBoy=()=>structuredClone(DEFAULT_BOY);
const clamp=(x,a,b,d)=>typeof x==='number'&&Number.isFinite(x)?Math.max(a,Math.min(b,x)):d;
export function normalizeBoy(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('BOY 설정 객체가 필요합니다.');
  const out=cloneBoy();
  for(const name of ['neutral','laugh']){
    const p=out.portraits[name],s=raw.portraits?.[name]||{};
    for(const [k,a,b] of [['scale',.5,2.5],['x',-.7,.7],['y',-.7,.7],['rotation',-30,30]])p[k]=clamp(s[k],a,b,p[k]);
    for(const [k,a,b] of [['x',0,1],['y',0,1],['rx',.025,.4],['ry',.025,.5],['rotation',-90,90],['feather',.05,.8]])p.mask[k]=clamp(s.mask?.[k],a,b,p.mask[k]);
    p.points=p.points.map((v,i)=>v.map((n,j)=>clamp(s.points?.[i]?.[j],0,1,n)));
  }
  for(const [k,a,b] of [['strength',0,2],['radius',.04,.24],['wave',0,1.5],['speed',.2,3],['elasticity',0,1],['recovery',.4,4],['build',1,12]])out.motion[k]=clamp(raw.motion?.[k],a,b,out.motion[k]);
  out.appearance.background=clamp(raw.appearance?.background,0,1,out.appearance.background);
  out.expression=raw.expression==='peak'?'peak':'deform';
  out.input.mode=raw.input?.mode==='events'?'events':'session';
  for(const k of ['autoReconnect','broadcast'])if(typeof raw.input?.[k]==='boolean')out.input[k]=raw.input[k];
  out.input.timeout=clamp(raw.input?.timeout,10,120,35);
  return out;
}
