import type { ReactNode } from "react";
import { CompactSheet } from "./CompactSheet";
import { FullscreenForm } from "./FullscreenForm";

/** Detail and confirmation screens use the same opaque, non-sliding viewport
 * as normal forms. The shared edge button goes back to the invoking screen. */
export function Sheet({open,onClose,children,label="Подробности",compact=false}:{open:boolean;onClose:()=>void;children:ReactNode;label?:string;compact?:boolean}) {
  if(!open)return null;
  if(compact)return <CompactSheet open={open} onClose={onClose} label={label}>{children}</CompactSheet>;
  return <FullscreenForm label={label} onHome={onClose} back>
    <header className="flex shrink-0 items-center gap-3 px-5 pt-safe pb-3">
      <span className="w-10" aria-hidden="true"/><h1 className="flex-1 text-center font-display text-[13px] font-semibold tracking-[0.18em] uppercase">{label}</h1><span className="w-10" aria-hidden="true"/>
    </header>
    <div className="px-5 pt-2 pb-[calc(2rem+env(safe-area-inset-bottom))]">{children}</div>
  </FullscreenForm>;
}
