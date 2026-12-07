// alphaTab's getBeatAtPos chooses an onset across all staves by X alone.
// Index the actual rendered noteheads and staff-local beat bounds instead.
// The same notehead geometry drives both hover and highlight overlays.
const validBox=b=>b&&[b.x,b.y,b.w,b.h].every(Number.isFinite)&&b.w>0&&b.h>0;
const contains=(b,x,y,pad=0)=>validBox(b)&&x>=b.x-pad&&x<=b.x+b.w+pad&&y>=b.y-pad&&y<=b.y+b.h+pad;
const centerDistance=(b,x,y)=>(x-b.x-b.w/2)**2+(y-b.y-b.h/2)**2;

export function scoreGeometry(lookup,pitchOf){
  const notes=[],beats=[];
  for(const system of lookup?.staffSystems??[])
    for(const master of system.bars??[])
      for(const bar of master.bars??[])
        for(const bounds of bar.beats??[]){
          const beat=bounds.beat,box=bounds.realBounds;
          if(validBox(box))beats.push({beat,box,onNotesX:bounds.onNotesX,staffBox:bar.realBounds});
          for(const n of bounds.notes??[]){
            const midi=pitchOf(n.note),box=n.noteHeadBounds;
            if(midi!==null&&validBox(box))notes.push({midi,box,beat,note:n.note});
          }
        }
  return {notes,beats};
}

export function hitScore(geometry,x,y,padding=4){
  // Exact noteheads outrank padded ones; padded overlaps resolve to the
  // nearest head. Never require the engine's beat lookup to agree.
  let best=null,bestRank=Infinity,bestDistance=Infinity;
  for(const item of geometry?.notes??[]){
    if(!contains(item.box,x,y,padding))continue;
    const rank=contains(item.box,x,y)?0:1;
    const distance=centerDistance(item.box,x,y);
    if(rank<bestRank||(rank===bestRank&&distance<bestDistance)){
      best=item;bestRank=rank;bestDistance=distance;
    }
  }
  if(best)return {beat:best.beat,midi:best.midi};

  // Preserve beat/chord exploration in the space around the notes, but
  // only on the staff actually under the pointer. Rests remain valid.
  best=null;bestRank=Infinity;bestDistance=Infinity;
  for(const item of geometry?.beats??[]){
    if(!contains(item.staffBox,x,y)||!contains(item.box,x,y))continue;
    const rank=Math.abs(y-item.staffBox.y-item.staffBox.h/2);
    const distance=Math.abs(x-(item.onNotesX??item.box.x));
    if(rank<bestRank||(rank===bestRank&&(distance<bestDistance||
      (distance===bestDistance&&item.beat.notes?.length&&!best?.beat.notes?.length)))){
      best=item;bestRank=rank;bestDistance=distance;
    }
  }
  return best?{beat:best.beat,midi:null}:null;
}
