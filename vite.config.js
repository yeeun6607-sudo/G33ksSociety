import {boyLaughUpload} from './scripts/boy-laugh-upload.mjs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({command,isPreview})=>({ plugins: [react(), boyLaughUpload()], base: command === 'build' || isPreview ? '/G33ksSociety/' : '/', server: { watch: { ignored: ["**/public/boy/audio/**"] }, port: 5173, strictPort: true }, preview: { port: 4173, strictPort: true } }));
