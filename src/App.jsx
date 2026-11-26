import React,{lazy,Suspense} from 'react';
const AsciiApp=lazy(()=>import('./ascii/AsciiApp.jsx'));
// Chapter 1-1 keeps its original root / ?work=archive address.
export default function App(){return <Suspense fallback={null}><AsciiApp/></Suspense>;}
