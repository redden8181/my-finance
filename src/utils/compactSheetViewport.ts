/** Keep a compact modal at the physical viewport bottom until an actual keyboard
 * obscures the layout viewport. Small iOS VisualViewport offsets are not a keyboard. */
export function compactSheetKeyboardInset(layoutHeight:number, visibleHeight:number, visibleTop:number, editing:boolean):number {
  if(!editing||![layoutHeight,visibleHeight,visibleTop].every(Number.isFinite))return 0;
  const obscured=Math.max(0,layoutHeight-visibleHeight-Math.max(0,visibleTop));
  return obscured>100?Math.round(obscured):0;
}
