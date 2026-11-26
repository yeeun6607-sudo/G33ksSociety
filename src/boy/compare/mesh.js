// Piecewise-affine correspondence mesh. Both photos share one geometric surface;
// lip/eye/outline landmarks move before their aligned textures blend.
export function triangulate(points){
 const p=[...points,[-10,-10],[10,-10],[0,10]],n=points.length;let triangles=[[n,n+1,n+2]];
 function inside(t,q){const [a,b,c]=t.map(i=>p[i]);const ax=a[0]-q[0],ay=a[1]-q[1],bx=b[0]-q[0],by=b[1]-q[1],cx=c[0]-q[0],cy=c[1]-q[1];const det=(ax*ax+ay*ay)*(bx*cy-cx*by)-(bx*bx+by*by)*(ax*cy-cx*ay)+(cx*cx+cy*cy)*(ax*by-bx*ay);const orient=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);return det*orient>1e-12;}
 for(let i=0;i<n;i++){
  const bad=triangles.filter(t=>inside(t,p[i])),edges=new Map();
  for(const t of bad)for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],key=[a,b].sort((a,b)=>a-b).join(',');if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);}
  triangles=triangles.filter(t=>!bad.includes(t));for(const edge of edges.values())triangles.push([...edge,i]);
 }
 return triangles.filter(t=>t.every(i=>i<n));
}
const rim=[[0,0],[.5,0],[1,0],[1,.5],[1,1],[.5,1],[0,1],[0,.5]];
// Profile contours: crown, rear hair, temple, ear, nose, upper/lower lip,
// rear neck and shoulder silhouette. The six editable face points add detail.
const neutralOutline=[
 [.43,.045],[.34,.087],[.285,.146],[.254,.231],[.248,.343],[.283,.48],[.31,.548],
 [.533,.084],[.592,.181],[.61,.304],[.562,.418],
 [.39,.425],[.405,.515],[.568,.523],[.543,.582],[.539,.612],
 [.35,.66],[.288,.72],[.242,.82],[.218,.98],[.54,.98],[.535,.87],[.50,.75]
];
const laughOutline=[
 [.464,.039],[.40,.066],[.342,.145],[.312,.253],[.307,.362],[.328,.434],[.346,.475],
 [.567,.07],[.618,.165],[.641,.26],[.601,.389],
 [.414,.37],[.43,.456],[.59,.51],[.552,.55],[.54,.624],
 [.38,.50],[.333,.555],[.279,.768],[.247,.98],[.508,.98],[.505,.87],[.482,.715]
];
export function pairedLandmarks(config){return {a:[...rim,...neutralOutline,...config.portraits.neutral.points,...config.portraits.neutral.bodyPoints],b:[...rim,...laughOutline,...config.portraits.laugh.points,...config.portraits.laugh.bodyPoints]};}
export function barycentric(q,a,b,c){const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(det)<1e-10)return null;const u=((b[1]-c[1])*(q[0]-c[0])+(c[0]-b[0])*(q[1]-c[1]))/det,v=((c[1]-a[1])*(q[0]-c[0])+(a[0]-c[0])*(q[1]-c[1]))/det;return [u,v,1-u-v];}
export function makeCorrespondence(config,cols=240,rows=136){
 const {a,b}=pairedLandmarks(config),triangles=triangulate(a),uv=[];let folds=0;
 const area=(p,t)=>{const [x,y,z]=t.map(i=>p[i]);return (y[0]-x[0])*(z[1]-x[1])-(y[1]-x[1])*(z[0]-x[0]);};
 for(const t of triangles)if(area(a,t)*area(b,t)<=0)folds++;
 for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
  const q=[x/cols,y/rows];let mapped=q;
  for(const t of triangles){const w=barycentric(q,...t.map(i=>a[i]));if(w&&w.every(v=>v>=-1e-7)){mapped=[0,1].map(j=>w.reduce((sum,v,k)=>sum+v*b[t[k]][j],0));break;}}
  uv.push(...mapped);
 }
 return {uv:new Float32Array(uv),folds,triangles,landmarks:{a,b}};
}
