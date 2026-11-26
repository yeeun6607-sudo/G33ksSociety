import {publicAsset} from '../paths.js';
export const audioStorageKey=key=>key==='swipe'?'swipe-chimes-v1':key;
export const defaultAudio={bgm:publicAsset('ascii/audio/bgm.wav'),bgm2:null,swipe:publicAsset('ascii/audio/chimes.wav')};
export function parseAudioBundle(raw){
 if(raw?.kind!=='ascii-audio'||raw.version!==1||!raw.settings||!raw.files)throw new Error('ASCII 오디오 패키지를 선택하세요.');
 const files={};for(const key of ['bgm','bgm2','swipe']){const file=raw.files[key];if(!file)continue;if(typeof file.data!=='string'||!/^data:audio\/[\w.+-]+;base64,[A-Za-z0-9+/=]+$/.test(file.data)||file.data.length>140*1024*1024)throw new Error('오디오 패키지 파일이 올바르지 않습니다.');files[key]={...file,name:typeof file.name==='string'?file.name:key};}
 return {...raw,files};
}
export async function readPackagedAudio(){try{const r=await fetch(publicAsset('ascii/audio/exhibition-audio.json'));if(!r.ok)return null;return parseAudioBundle(await r.json());}catch{return null;}}
export const blobData=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob.type.startsWith('audio/')?blob:new Blob([blob],{type:'audio/wav'}));});
