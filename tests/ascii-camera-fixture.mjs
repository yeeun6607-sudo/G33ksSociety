import sharp from 'sharp';import {open} from 'node:fs/promises';
// Real hand photograph from Google's official MediaPipe test asset bucket.
// Makes a short deterministic camera stream without requiring a physical webcam.
export async function makeCameraFixture(path){
 const W=640,H=480;const image=await sharp('verification/ascii/hand-fixture.jpg').resize(500,340,{fit:'contain',background:'#eee'}).png().toBuffer();const file=await open(path,'w');await file.write(`YUV4MPEG2 W${W} H${H} F20:1 Ip A1:1 C420jpeg\n`);
 try{for(let frame=0;frame<60;frame++){const x=Math.round(70+55*Math.sin(frame/60*Math.PI*2)),y=Math.round(65+30*Math.cos(frame/60*Math.PI*2));const rgb=await sharp({create:{width:W,height:H,channels:3,background:'#eee'}}).composite([{input:image,left:x,top:y}]).removeAlpha().raw().toBuffer();const Y=Buffer.alloc(W*H),U=Buffer.alloc(W*H/4),V=Buffer.alloc(W*H/4);for(let j=0;j<H;j++)for(let i=0;i<W;i++){const p=(j*W+i)*3,r=rgb[p],g=rgb[p+1],b=rgb[p+2];Y[j*W+i]=Math.round(16+.257*r+.504*g+.098*b);if(!(i%2)&&!(j%2)){const k=j/2*(W/2)+i/2;U[k]=Math.round(128-.148*r-.291*g+.439*b);V[k]=Math.round(128+.439*r-.368*g-.071*b);}}await file.write('FRAME\n');await file.write(Y);await file.write(U);await file.write(V);}}finally{await file.close();}
}
