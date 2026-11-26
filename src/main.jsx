import './exhibition/bridge.js';
import React,{lazy,Suspense} from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import BoyApp from './boy/BoyApp.jsx';
import './styles.css';
const Operations=lazy(()=>import('./exhibition/Admin.jsx'));
const HorseApp=lazy(()=>import('./horse/HorseApp.jsx'));
const url=new URL(location.href);
// Retired portrait bookmarks open the retained version without changing its
// saved settings, uploaded images, exhibition mode or other URL parameters.
if(url.searchParams.get('work')==='boy'){
 url.searchParams.set('work','boy-compare');
 history.replaceState(null,'',url);
}
createRoot(document.getElementById('root')).render(url.searchParams.get('work')==='admin'?<Suspense fallback={null}><Operations/></Suspense>:url.searchParams.get('work')==='horse'?<Suspense fallback={null}><HorseApp /></Suspense>:url.searchParams.get('work')==='boy-compare'?<BoyApp />:<App />);
