import { SilkPanel } from "./SilkPanel";
import { useState, type PointerEvent } from "react";
import { ChevronDown, Check, RotateCcw } from "lucide-react";
import { hsvToHex, hexToHsv, type HSV } from "../utils/accent";
const presets=["#a8d900","#7158cb","#2374d3","#c98733","#d34c7a","#727680"];
export function AccentPicker({color:custom,defaultColor,onChange}:{color:string|null;defaultColor:string;onChange:(color:string|null)=>void}) {
  const color=custom ?? defaultColor;
  const [expanded,setExpanded]=useState(false);
  const [hsv,setHSV]=useState<HSV>(()=>hexToHsv(color));
  const update=(next:HSV)=>{setHSV(next);onChange(hsvToHex(next));};
  const choose=(next:string)=>{setHSV(hexToHsv(next));onChange(next);};
  const wheel=(e:PointerEvent<HTMLDivElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect();
    const x=(e.clientX-rect.left-rect.width/2)/(rect.width/2);
    const y=(e.clientY-rect.top-rect.height/2)/(rect.height/2);
    update({...hsv,h:(Math.atan2(x,-y)*180/Math.PI+360)%360,s:Math.min(1,Math.hypot(x,y))});
  };
  const rad=hsv.h*Math.PI/180;
  return <div className="mt-3 rounded-[22px] border border-line bg-surface p-3.5">
    <button type="button" className="flex w-full items-center gap-3 text-left" aria-expanded={expanded} onClick={()=>{setHSV(hexToHsv(color));setExpanded(!expanded);}}>
      <span className="h-10 w-10 shrink-0 rounded-full border border-line" style={{background:color}}/>
      <span className="flex-1"><span className="block text-sm font-bold text-ink">Цвет оформления</span><span className="block text-xs text-muted">Любой оттенок · {color.toUpperCase()}</span></span>
      <ChevronDown size={18} className={expanded?"rotate-180 text-muted":"text-muted"}/>
    </button>
    {expanded && <div className="mt-4 space-y-4">
      <div className="accent-wheel mx-auto" aria-label="Цветовой круг: стрелки влево и вправо меняют оттенок, вверх и вниз — насыщенность" tabIndex={0} role="group" onKeyDown={e=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;e.preventDefault();update({...hsv,h:(hsv.h+(e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0)+360)%360,s:Math.max(0,Math.min(1,hsv.s+(e.key==="ArrowUp"?.01:e.key==="ArrowDown"?-.01:0)))});}} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);wheel(e);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))wheel(e);}} style={{backgroundImage:`linear-gradient(rgba(0,0,0,${1-hsv.v}),rgba(0,0,0,${1-hsv.v})),radial-gradient(circle closest-side,white,transparent),conic-gradient(red,yellow,lime,cyan,blue,magenta,red)`}}>
        <span aria-hidden className="accent-wheel-marker" style={{left:`${50+50*hsv.s*Math.sin(rad)}%`,top:`${50-50*hsv.s*Math.cos(rad)}%`,background:color}}/>
      </div>
      <label className="block text-xs font-semibold text-muted">
        <span className="flex justify-between">Яркость<span>{Math.round(hsv.v*100)}%</span></span>
        <input aria-label="Яркость" type="range" min={0} max={1} step={.01} value={hsv.v} onChange={e=>update({...hsv,v:Number(e.target.value)})} className="accent-range" style={{background:`linear-gradient(90deg,#000,${hsvToHex({...hsv,v:1})})`}} />
      </label>
      <div className="flex items-center justify-between gap-2" aria-label="Готовые цвета">
        {presets.map(c=><button type="button" key={c} aria-label={c} aria-pressed={color.toLowerCase()===c} onClick={()=>choose(c)} className="press flex h-9 w-9 items-center justify-center rounded-full border border-line" style={{background:c}}>{color.toLowerCase()===c&&<Check size={17} color="white"/>}</button>)}
      </div>
      <SilkPanel label="Предпросмотр оформления" contentClassName="flex items-center justify-between gap-2 p-3.5"><div><p className="text-xs text-muted">Предпросмотр баланса</p><p className="mt-1 font-display text-lg font-bold text-ink">25 000 ₽</p></div><span className="rounded-full bg-accent px-3 py-2 text-xs font-bold text-on-accent">+ Добавить</span></SilkPanel>
      <div className="flex items-center justify-between gap-2"><button type="button" className="flex items-center gap-1 text-xs text-muted" onClick={()=>{setHSV(hexToHsv(defaultColor));onChange(null);}}><RotateCcw size={14}/>Стандартный цвет</button><button type="button" className="rounded-full bg-accent px-4 py-2 text-xs font-bold text-on-accent" onClick={()=>setExpanded(false)}>Готово</button></div>
      <p className="text-[11px] text-muted">Цвет сохраняется автоматически. Цвета доходов, расходов и долгов не меняются.</p>
    </div>}
  </div>;
}
