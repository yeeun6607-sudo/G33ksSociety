import React from 'react';

export function Icon({name,size=18}){
  const shapes={arrowRight:<><path d="M4 12h16M14 6l6 6-6 6"/></>,arrowLeft:<><path d="M20 12H4m6-6-6 6 6 6"/></>,reset:<><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></>,expand:<><path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/></>,download:<><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,upload:<><path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/></>,pause:<><path d="M8 5v14M16 5v14"/></>,link:<><path d="m10 14 4-4m-5 7-2 2a4 4 0 0 1-6-6l4-4m10-2 2-2a4 4 0 0 1 6 6l-4 4"/></>,folder:<><path d="M3 6h7l2 3h9v11H3zM3 6V4h7l2 2h9v3"/></>,cross:<><path d="M5 5l14 14M19 5 5 19"/></>};
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]||shapes.expand}</svg>;
}
export function Slider({label,value,min,max,step=1,onChange,unit=''}){
  const shown=Number.isInteger(value)?value:Number(value.toFixed(2));
  return <label className="slider-field"><span className="field-heading"><span>{label}</span><span className="numeric"><input aria-label={`${label} 값`} type="number" min={min} max={max} step={step} value={shown} onChange={e=>{if(e.target.value!=='')onChange(Number(e.target.value));}}/><small>{unit}</small></span></span><input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/></label>;
}
export function Section({number,title,children,open=false}){
  return <details className="control-section" open={open||undefined}><summary><span className="section-number">{number}</span><span>{title}</span><span className="plus">+</span></summary><div className="section-content">{children}</div></details>;
}
export function Toggle({label,checked,onChange,description}){return <label className="toggle-field"><span>{label}{description&&<small>{description}</small>}</span><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/><span className="switch"/></label>;}
