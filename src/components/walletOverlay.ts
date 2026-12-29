/** Freeze the underlying document while an overlay is visible. iOS Safari can
 * chain a touch scroll through a fixed dialog even with overflow:hidden; the
 * compact-sheet path fixes the body at the existing scroll offset too. */
const entries: { panel:HTMLElement; mode:"full"|"compact" }[]=[];
let rootInitiallyInert=false;
let fixedBody: { y:number; x:number; position:string; top:string; left:string; right:string; width:string }|null=null;

function refresh() {
  const html=document.documentElement;
  html.toggleAttribute("data-wallet-overlay-active",entries.length>0);
  html.toggleAttribute("data-wallet-fullscreen-active",entries.some(entry=>entry.mode==="full"));
  entries.forEach((entry,index)=>{
    const hidden=index!==entries.length-1;
    entry.panel.toggleAttribute("inert",hidden);
    // A previous overlay is never a second interactive scroll surface.
    entry.panel.toggleAttribute("data-wallet-inactive",hidden);
  });
  const body=document.body;
  const compact=entries.some(entry=>entry.mode==="compact");
  if(compact&&!fixedBody){
    fixedBody={x:window.scrollX,y:window.scrollY,position:body.style.position,top:body.style.top,left:body.style.left,right:body.style.right,width:body.style.width};
    body.style.position="fixed";body.style.top=`-${fixedBody.y}px`;body.style.left=`-${fixedBody.x}px`;body.style.right="0";body.style.width="100%";
  }else if(!compact&&fixedBody){
    const previous=fixedBody;fixedBody=null;
    body.style.position=previous.position;body.style.top=previous.top;body.style.left=previous.left;body.style.right=previous.right;body.style.width=previous.width;
    // Restore before opening another screen or overlay, without animated scrolling.
    window.scrollTo({left:previous.x,top:previous.y,behavior:"instant"});
  }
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
