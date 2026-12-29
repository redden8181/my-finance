import { useState, type PointerEvent } from "react";
import { ChevronDown, Check, RotateCcw } from "lucide-react";
import { DEFAULT_ACCENT, hsvToHex, hexToHsv, type HSV } from "../utils/accent";
const presets=["#15996c","#6a50c7","#2374d3","#c98733","#d34c7a","#727680"];
export function AccentPicker({color,onChange}:{color:string;onChange:(color:string)=>void}) {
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
  const hue=hsvToHex({...hsv,s:1,v:1});
  return <div className="mt-3 rounded-[22px] border border-line bg-surface p-3.5">
    <button type="button" className="flex w-full items-center gap-3 text-left" aria-expanded={expanded} onClick={()=>{setHSV(hexToHsv(color));setExpanded(!expanded);}}>
      <span className="h-10 w-10 shrink-0 rounded-full border border-line" style={{background:color}}/>
      <span className="flex-1"><span className="block text-sm font-bold text-ink">Цвет оформления</span><span className="block text-xs text-muted">Любой оттенок · {color.toUpperCase()}</span></span>
      <ChevronDown size={18} className={expanded?"rotate-180 text-muted":"text-muted"}/>
    </button>
    {expanded && <div className="mt-4 space-y-4">
      <div className="accent-wheel mx-auto" aria-label="Цветовой круг" onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);wheel(e);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))wheel(e);}} style={{backgroundImage:`linear-gradient(rgba(0,0,0,${1-hsv.v}),rgba(0,0,0,${1-hsv.v})),radial-gradient(circle closest-side,white,transparent),conic-gradient(red,yellow,lime,cyan,blue,magenta,red)`}}>
        <span aria-hidden className="accent-wheel-marker" style={{left:`${50+50*hsv.s*Math.sin(rad)}%`,top:`${50-50*hsv.s*Math.cos(rad)}%`,background:color}}/>
      </div>
      <div className="space-y-3">
        {([{label:"Оттенок",key:"h",max:359,step:1,background:"linear-gradient(90deg,red,yellow,lime,cyan,blue,magenta,red)"},{label:"Насыщенность",key:"s",max:1,step:.01,background:`linear-gradient(90deg,#fff,${hue})`},{label:"Яркость",key:"v",max:1,step:.01,background:`linear-gradient(90deg,#000,${hsvToHex({...hsv,v:1})})`} ] as const).map(({label,key,max,step,background})=>
          <label key={key} className="block text-xs font-semibold text-muted"><span className="flex justify-between">{label}<span>{key==="h"?Math.round(hsv.h)+"°":Math.round(hsv[key]*100)+"%"}</span></span><input aria-label={label} type="range" min={0} max={max} step={step} value={hsv[key]} onChange={e=>update({...hsv,[key]:Number(e.target.value)})} className="accent-range" style={{background}}/></label>
        )}
      </div>
      <div className="flex items-center justify-between gap-2" aria-label="Готовые цвета">
        {presets.map(c=><button type="button" key={c} aria-label={c} aria-pressed={color.toLowerCase()===c} onClick={()=>choose(c)} className="press flex h-9 w-9 items-center justify-center rounded-full border border-line" style={{background:c}}>{color.toLowerCase()===c&&<Check size={17} color="white"/>}</button>)}
      </div>
      <div className="rounded-2xl border border-line bg-accent-soft p-3" aria-label="Предпросмотр оформления"><div className="flex items-center justify-between gap-2"><div><p className="text-xs text-muted">Предпросмотр</p><p className="text-lg font-bold text-accent-ink">25 000 ₽</p></div><span className="rounded-full bg-accent px-4 py-2 text-xs font-bold text-on-accent">+ Добавить</span></div></div>
      <div className="flex items-center justify-between gap-2"><button type="button" className="flex items-center gap-1 text-xs text-muted" onClick={()=>choose(DEFAULT_ACCENT)}><RotateCcw size={14}/>Сбросить цвет</button><button type="button" className="rounded-full bg-accent px-4 py-2 text-xs font-bold text-on-accent" onClick={()=>setExpanded(false)}>Готово</button></div>
      <p className="text-[11px] text-muted">Цвет сохраняется автоматически. Цвета доходов, расходов и долгов не меняются.</p>
    </div>}
  </div>;
}
