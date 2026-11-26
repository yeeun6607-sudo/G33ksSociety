import {readFile,readdir,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const base='/G33ksSociety/';let checked=0;
async function exists(path){await stat(join('dist',path));checked++;}
const html=await readFile('dist/index.html','utf8');
for(const match of html.matchAll(/(?:src|href)="([^"]+)"/g)){
 const url=match[1];if(url.startsWith('data:'))continue;
 if(!url.startsWith(base))throw Error('Build entry escapes Pages base: '+url);
 await exists(url.slice(base.length));
}
async function inspect(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory()){await inspect(p);continue;}if(!/\.(jsx?|css)$/.test(p))continue;const text=await readFile(p,'utf8');for(const m of text.matchAll(/publicAsset\(['"]([^'"]*)['"]\)/g))if(m[1])await exists(m[1]);}}
await inspect('src');
for(const path of ['ascii/hand-worker.js','ascii/swipe-flow.worker.js','ascii/palm-motion.js','ascii/mediapipe/vision_bundle.js','ascii/mediapipe/wasm/vision_wasm_internal.js','ascii/mediapipe/wasm/vision_wasm_internal.wasm','ascii/mediapipe/hand_landmarker.task','boy/audio/manifest.json'])await exists(path);
const manifest=JSON.parse(await readFile('dist/boy/audio/manifest.json','utf8'));if(manifest.file)await exists('boy/audio/'+manifest.file);
const worker=await readFile('dist/ascii/hand-worker.js','utf8');if(/['"]\/ascii\//.test(worker))throw Error('Root-relative worker URL remains');
await writeFile('dist/.nojekyll','');
console.log(`Pages assets verified: ${checked}; base=${base}; chapters=1-1,1-2,1-3`);
