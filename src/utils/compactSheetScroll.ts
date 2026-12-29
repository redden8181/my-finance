/** A gesture may scroll only a scrollable surface that has room in its direction. */
export function canScrollInDirection(top:number, height:number, contentHeight:number, delta:number):boolean {
  if(delta===0 || contentHeight<=height+1) return false;
  return delta>0 ? top+height<contentHeight-1 : top>1;
}
