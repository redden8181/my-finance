import { canScrollInDirection } from "../utils/compactSheetScroll";

/** Keep compact sheets on their original iOS viewport geometry. Freezing body
 * with position:fixed changes the standalone viewport and can reveal a stripe.
 * Cancel scroll gestures outside the active sheet and at its scroll boundaries,
 * without changing the layout of html/body. */
const entries: { panel:HTMLElement; mode:"full"|"compact" }[]=[];
let rootInitiallyInert=false;
let stopCompactLock:(()=>void)|null=null;

function lockCompactScroll(){
  const initialX=window.scrollX,initialY=window.scrollY;
  let previousY:number|null=null;

  function canScroll(target:EventTarget|null,delta:number){
    const sheet=entries.at(-1)?.panel;
    if(!sheet || !(target instanceof Element) || !sheet.contains(target))return false;
    for(let node:Element|null=target; node && node!==sheet; node=node.parentElement){
      if(node.matches(".wallet-sheet-panel, textarea") || /^(auto|scroll)$/.test(getComputedStyle(node).overflowY)){
        if(canScrollInDirection(node.scrollTop,node.clientHeight,node.scrollHeight,delta))return true;
      }
    }
    return false;
  }
  const touchStart=(event:TouchEvent)=>{previousY=event.touches.length===1?event.touches[0].clientY:null;};
  const touchMove=(event:TouchEvent)=>{
    if(entries.at(-1)?.mode!=="compact")return;
    if(event.touches.length!==1||previousY===null){if(event.cancelable)event.preventDefault();return;}
    const next=event.touches[0].clientY,delta=previousY-next;previousY=next;
    if(!canScroll(event.target,delta)&&event.cancelable)event.preventDefault();
  };
  const wheel=(event:WheelEvent)=>{
    if(entries.at(-1)?.mode==="compact"&&!canScroll(event.target,event.deltaY)&&event.cancelable)event.preventDefault();
  };
  // Stop residual momentum or scrollbar movement without repositioning the body.
  const scroll=()=>{
    if(entries.at(-1)?.mode!=="compact")return;
    const maxY=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
    const y=Math.min(initialY,maxY);
    if(Math.abs(window.scrollY-y)>1||Math.abs(window.scrollX-initialX)>1)
      window.scrollTo({left:initialX,top:y,behavior:"instant"});
  };
  document.addEventListener("touchstart",touchStart,{capture:true,passive:true});
  document.addEventListener("touchmove",touchMove,{capture:true,passive:false});
  document.addEventListener("wheel",wheel,{capture:true,passive:false});
  window.addEventListener("scroll",scroll,{passive:true});
  return ()=>{
    document.removeEventListener("touchstart",touchStart,true);
    document.removeEventListener("touchmove",touchMove,true);
    document.removeEventListener("wheel",wheel,true);
    window.removeEventListener("scroll",scroll);
  };
}

function refresh() {
  const html=document.documentElement;
  html.toggleAttribute("data-wallet-overlay-active",entries.length>0);
  html.toggleAttribute("data-wallet-fullscreen-active",entries.some(entry=>entry.mode==="full"));
  entries.forEach((entry,index)=>{
    const hidden=index!==entries.length-1;
    entry.panel.toggleAttribute("inert",hidden);
    entry.panel.toggleAttribute("data-wallet-inactive",hidden);
  });
  const compact=entries.some(entry=>entry.mode==="compact");
  if(compact&&!stopCompactLock)stopCompactLock=lockCompactScroll();
  else if(!compact&&stopCompactLock){stopCompactLock();stopCompactLock=null;}
}

export function isTopWalletOverlay(panel:HTMLElement){return entries.at(-1)?.panel===panel;}
export function registerWalletOverlay(panel:HTMLElement, mode:"full"|"compact") {
  const background=document.getElementById("root");
  if(!entries.length&&background){rootInitiallyInert=background.hasAttribute("inert");background.setAttribute("inert","");}
  const entry={panel,mode};entries.push(entry);refresh();
  return ()=>{
    const index=entries.indexOf(entry);if(index>=0)entries.splice(index,1);
    refresh();if(!entries.length&&background&&!rootInitiallyInert)background.removeAttribute("inert");
  };
}
