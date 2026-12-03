// Sizes are in CSS pixels; fit may adjust the aspect ratio by at most 20%.
// A lower bound keeps the pitch targets legible; an undersized panel scrolls.
export function instrumentSize(naturalWidth,naturalHeight,width,height,fit,zoom=1){
  if(![naturalWidth,naturalHeight,width,height,zoom].every(n=>Number.isFinite(n)&&n>0))return null;
  if(!fit)return {width:naturalWidth*zoom,height:naturalHeight*zoom};
  const clamp=n=>Math.max(.5,Math.min(3,n));
  let sx=clamp(width/naturalWidth),sy=clamp(height/naturalHeight);
  if(sx>sy*1.2)sx=sy*1.2;
  if(sy>sx*1.2)sy=sx*1.2;
  return {width:Math.floor(naturalWidth*sx),height:Math.floor(naturalHeight*sy)};
}
