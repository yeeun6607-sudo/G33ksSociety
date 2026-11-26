// Flood only the background connected to the image border. White highlights
// enclosed inside the horse are retained; open gaps between legs remain clear.
// No inference service, AI image, or frame substitution is involved.
export function extractMatte(image, config) {
  const {width:w, height:h, data} = image, n = w*h;
  const distance = new Uint8Array(n), outside = new Uint8Array(n), queue = new Uint32Array(n);
  const x0=Math.floor(w*config.inset), y0=Math.floor(h*config.inset), x1=w-x0-1, y1=h-y0-1;
  const low=Math.max(0,config.threshold-config.feather), high=config.threshold+config.feather;
  const light=config.background==='light';
  for(let p=0,i=0;p<n;p++,i+=4) distance[p]=light?255-Math.min(data[i],data[i+1],data[i+2]):Math.max(data[i],data[i+1],data[i+2]);
  let head=0,tail=0;
  const visit=p=>{if(!outside[p]&&distance[p]<=high){outside[p]=1;queue[tail++]=p;}};
  if(config.preserveHighlights){
    for(let x=x0;x<=x1;x++){visit(y0*w+x);visit(y1*w+x);}
    for(let y=y0;y<=y1;y++){visit(y*w+x0);visit(y*w+x1);}
    while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);if(x>x0)visit(p-1);if(x<x1)visit(p+1);if(y>y0)visit(p-w);if(y<y1)visit(p+w);}
  }
  let visible=0,transparent=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x,i=p*4;
    if(x<x0||x>x1||y<y0||y>y1){data[i+3]=0;transparent++;continue;}
    let a=1;
    if(!config.preserveHighlights||outside[p]){const t=Math.max(0,Math.min(1,(distance[p]-low)/Math.max(1,high-low)));a=t*t*(3-2*t);}
    data[i+3]=Math.round(255*a);
    // Remove the source background's fringe, rather than carrying a white halo.
    if(a>0&&a<1)for(let c=0;c<3;c++)data[i+c]=Math.max(0,Math.min(255,(data[i+c]-(light?255:0)*(1-a))/a));
    if(a>.1)visible++;if(a===0)transparent++;
  }
  return { visible, transparent, pixels:n };
}
