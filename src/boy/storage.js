const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('g33ks-boy-assets',1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
export async function storedImage(key){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('images').objectStore('images').get(key);r.onsuccess=()=>{resolve(r.result);d.close();};r.onerror=()=>{reject(r.error);d.close();};});}
export async function saveImage(key,blob){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('images','readwrite');t.objectStore('images').put(blob,key);t.oncomplete=()=>{d.close();resolve();};t.onerror=()=>{reject(t.error);d.close();};});}
export async function prepareImage(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('JPG, PNG, WEBP 이미지를 선택하세요.');
 if(file.size>40*1024*1024)throw new Error('이미지는 40MB 이하로 선택하세요.');
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));const c=document.createElement('canvas');c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0,c.width,c.height);bitmap.close();return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('이미지 변환 실패')),file.type==='image/jpeg'?'image/jpeg':'image/png',.95));
}
