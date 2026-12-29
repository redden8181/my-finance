export type HSV = {h: number; s: number; v: number};
export const DEFAULT_ACCENT = "#a8d900";
export const ACCENT_KEY = "koshelek_ui_accent_v1";
type RGB = [number, number, number];
const clamp = (n: number) => Math.min(1, Math.max(0, n));
export const validHex = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
export const readAccent = () => {
  try { const color = localStorage.getItem(ACCENT_KEY); return validHex(color) ? color : null; }
  catch { return null; }
};
export const saveAccent = (color: string | null) => {
  try { if (color === null) localStorage.removeItem(ACCENT_KEY); else if (validHex(color)) localStorage.setItem(ACCENT_KEY, color); } catch { /* private browsing */ }
};
const rgb = (hex: string): RGB => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)) as RGB;
const hex = (color: RGB) => "#" + color.map(n => Math.round(n).toString(16).padStart(2,"0")).join("");
const mix = (a: RGB,b: RGB,t: number): RGB => a.map((n,i)=>n*(1-t)+b[i]*t) as RGB;
const lum = (c: RGB) => c.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
export const contrast = (a:string,b:string) => (Math.max(lum(rgb(a)),lum(rgb(b)))+.05)/(Math.min(lum(rgb(a)),lum(rgb(b)))+.05);
export function hsvToHex({h,s,v}: HSV) {
  h = ((h%360)+360)%360; s=clamp(s); v=clamp(v);
  const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
  const channels = [[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(h/60)];
  return hex(channels.map(n=>(n+m)*255) as RGB);
}
export function hexToHsv(color:string):HSV {
  const [r,g,b] = rgb(validHex(color)?color:DEFAULT_ACCENT).map(n=>n/255);
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
  const h=d===0?0:max===r?60*((g-b)/d%6):max===g?60*((b-r)/d+2):60*((r-g)/d+4);
  return {h:(h+360)%360,s:max===0?0:d/max,v:max};
}
const rgba = (c: RGB, a:number) => `rgba(${c.map(Math.round).join(",")},${a})`;
export function accentTokens(color:string | null,dark:boolean):Record<string,string> {
  if (!validHex(color)) return dark ? {
    "--chart-accent":"#d3ff4d","--chosen-accent":"#d3ff4d","--bg":"#0b0c10","--surface":"#14161d","--surface2":"#1f222c",
    "--accent":"#d3ff4d","--accent-soft":"rgba(211, 255, 77, 0.12)","--accent-ink":"#d3ff4d","--on-accent":"#10130a",
    "--orb-1":"rgba(211, 255, 77, 0.13)","--orb-2":"rgba(106, 168, 255, 0.1)"
  } : {
    "--chart-accent":"#d3ff4d","--chosen-accent":"#a8d900","--bg":"#eceee8","--surface":"#fbfbf7","--surface2":"#e3e5da",
    "--accent":"#a8d900","--accent-soft":"rgba(140, 190, 0, 0.15)","--accent-ink":"#4f6f00","--on-accent":"#161a05",
    "--orb-1":"rgba(168, 217, 0, 0.18)","--orb-2":"rgba(90, 140, 255, 0.1)"
  };
  const chosen=rgb(validHex(color)?color:DEFAULT_ACCENT);
  const black:RGB=[0,0,0], white:RGB=[255,255,255];
  const base=rgb(dark?"#0b0c10":"#eceee8");
  const surface=rgb(dark?"#14161d":"#fbfbf7");
  const safeSurface=hex(mix(surface,chosen,dark?.08:.04));
  const readable=(background:string, against:RGB, min=4.5)=>{
    for(let i=0;i<=100;i++){ const candidate=hex(mix(chosen,against,i/100)); if(contrast(candidate,background)>=min)return candidate; }
    return hex(against);
  };
  const accent=readable(safeSurface,dark?white:black,4.5);
  const on=contrast(accent,"#ffffff")>=4.5?"#ffffff":"#000000";
  const tint=mix(chosen,dark?white:black,dark?.17:.05);
  const hsv=hexToHsv(hex(chosen));
  const companion=(offset:number)=>rgb(hsvToHex({h:hsv.h+offset,s:hsv.s*.7,v:Math.max(.35,hsv.v)}));
  const dimCard=hex(mix(surface,chosen,dark?.16:.09));
  return {
    "--chosen-accent":hex(chosen),
    "--chart-accent":accent,
    "--bg":hex(mix(base,chosen,dark?.06:.07)),
    "--surface":safeSurface,
    "--surface2":hex(mix(surface,chosen,dark?.16:.12)),
    "--accent":accent,
    "--accent-ink":readable(dimCard,dark?white:black,5.5),
    "--on-accent":on,
    "--accent-soft":rgba(tint,dark?.17:.13),
    "--orb-1":rgba(tint,.25),"--orb-2":rgba(companion(36),.18),
  };
}


/** Test visual theme. Explicit custom colors retain their original semantics and
 * get a hue-matched silk material; no financial data is affected. */
export function silkAccentTokens(color:string|null,dark:boolean):Record<string,string>{
  const chosen=validHex(color)?color:(dark?"#9a84f4":"#7158cb");
  const hsv=hexToHsv(chosen);
  const tokens=accentTokens(chosen,dark);
  const neutral=rgb(dark?"#0e0d15":"#f2f1f8");
  const surface=rgb(dark?"#171521":"#fbfaff");
  const c=rgb(chosen);
  const newSurface=hex(mix(surface,c,dark?.045:.025));
  const readable=(background:string,minimum:number)=>{
    const against=rgb(dark?"#ffffff":"#000000");
    for(let i=0;i<=100;i++){const value=hex(mix(c,against,i/100));if(contrast(value,background)>=minimum)return value;}
    return hex(against);
  };
  const accent=readable(newSurface,4.5);
  const dimCard=hex(mix(surface,c,dark?.14:.08));
  return{
    ...tokens,"--bg":hex(mix(neutral,c,dark?.045:.025)),"--surface":newSurface,
    "--surface2":hex(mix(surface,c,dark?.15:.09)),
    "--accent":accent,"--chart-accent":accent,"--accent-ink":readable(dimCard,5.5),
    "--on-accent":contrast(accent,"#ffffff")>=4.5?"#ffffff":"#000000",
    "--silk-hue-shift":`${Math.round(hsv.h-252)}deg`,
    "--silk-saturation":String(Math.round((.25+hsv.s*1.35)*100)/100),
    "--silk-brightness":String(Math.round((.72+hsv.v*.35)*100)/100)
  };
}
