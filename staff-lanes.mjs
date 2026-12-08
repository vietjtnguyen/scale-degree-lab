import {COLORS,LETTERS,NATURAL,TONICS,makeKey,degree,mod} from './theory.mjs';

// Diatonic staff position, from the top line down. Clef values are
// alphaTab 1.9's public Clef enum (C3, C4, F4, G2).
const topSteps={1:32,2:30,3:26,4:38};
export function staffPitches(clef,fifths,offset=0){
  const top=topSteps[clef];
  if(top===undefined)return [];
  const signature=makeKey(TONICS[Math.max(-7,Math.min(7,Number(fifths)||0))+7],'major');
  return Array.from({length:9},(_,i)=>{
    const step=top-i,letter=mod(step,7);
    const name=signature.scale.find(n=>n.name[0]===LETTERS[letter]).name;
    const accidental=(name.match(/♯/g)||[]).length-(name.match(/♭/g)||[]).length;
    return (Math.floor(step/7)+1)*12+NATURAL[letter]+accidental+offset;
  });
}

// The SVG backend engraves each staff-line run as five equal, long,
// thin rectangles. Short ledger lines, stems and six-string tab runs
// are not candidates. Do not infer the grid from arbitrary noteheads.
export function staffRows(rects){
  const runs=new Map();
  for(const r of rects){
    if(![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.h<=0||r.w<30||r.w/r.h<20)continue;
    const key=[r.x,r.w,r.h].map(n=>n.toFixed(3)).join(':');
    if(!runs.has(key))runs.set(key,[]);
    runs.get(key).push({...r,center:r.y+r.h/2});
  }
  const rows=[];
  for(const run of runs.values()){
    run.sort((a,b)=>a.center-b.center);
    // Find consecutive runs of uniformly spaced lines.
    for(let i=0;i<run.length-4;){
      const gap=run[i+1].center-run[i].center;
      if(gap<run[i].h*2||gap>30){i++;continue}
      let end=i+2;
      while(end<run.length&&Math.abs(run[end].center-run[end-1].center-gap)<0.06)end++;
      if(end-i===5){const r=run[i];rows.push({x:r.x,w:r.w,y:r.center,gap})}
      i=end;
    }
  }
  return rows;
}

// Match every measure's bounds to the physical row; use the closest
// vertical bar bounds and clip horizontally to the actual painted staff.
export function rowMeasures(row,barBounds){
  const bottom=row.y+4*row.gap,mid=(row.y+bottom)/2;
  const byMeasure=new Map();
  for(const item of barBounds){
    const {box,bar,index}=item;
    if(!box||!bar||!Number.isFinite(index)||!Number.isFinite(box.y)||!Number.isFinite(box.h))continue;
    const x=Math.max(row.x,box.x),end=Math.min(row.x+row.w,box.x+box.w);
    if(!(end>x)||mid<box.y-row.gap||mid>box.y+box.h+row.gap)continue;
    const distance=Math.abs(mid-(box.y+box.h/2));
    if(!byMeasure.has(index)||distance<byMeasure.get(index).distance)byMeasure.set(index,{bar,index,x,w:end-x,distance});
  }
  return [...byMeasure.values()].sort((a,b)=>a.x-b.x);
}
function boundsFor(lookup){
  const bars=[];
  for(const system of lookup?.staffSystems??[])
    for(const master of system.bars??[])
      for(const item of master.bars??[]){
        const box=item.realBounds??item.visualBounds;
        const bar=item.bar??item.beats?.[0]?.beat?.voice?.bar;
        if(box&&bar)bars.push({box,bar,index:bar.index??master.index});
      }
  return bars;
}
const ns='http://www.w3.org/2000/svg';
const isClef=text=>{
  const code=text.codePointAt(0);
  // SMuFL G, C and F clefs, including octave variants.
  return code>=0xe050&&code<=0xe056||code>=0xe05c&&code<=0xe05f||code>=0xe062&&code<=0xe067;
};
function hasClef(surface,row){
  return [...surface.querySelectorAll('g.at > text')].some(t=>{
    if(!isClef(t.textContent.trim()))return false;
    const transform=t.parentElement.getAttribute('transform')??'';
    const match=transform.match(/^translate\(\s*([-\d.eE+]+)[ ,]+([-\d.eE+]+)\s*\)$/);
    if(!match)return false;
    const x=Number(match[1]),y=Number(match[2]);
    return x>=row.x-1&&x<=row.x+row.w+1&&y>=row.y-row.gap/2&&y<=row.y+row.gap*4.5;
  });
}
export function paintStaffLanes(container,lookup,keyForMeasure,{enabled=true,semitones=0}={}){
  if(!container)return;
  const origin=container.getBoundingClientRect();
  const bars=enabled&&origin.width>0?boundsFor(lookup):[];
  for(const surface of container.querySelectorAll('svg.at-surface-svg')){
    surface.querySelector(':scope > .staff-lanes')?.remove();
    if(!bars.length)continue;
    const rect=surface.getBoundingClientRect(),width=surface.width.baseVal.value,height=surface.height.baseVal.value;
    if(!(rect.width>0&&rect.height>0&&width>0&&height>0))continue;
    const sx=rect.width/width,sy=rect.height/height,dx=rect.left-origin.left,dy=rect.top-origin.top;
    const rows=staffRows([...surface.querySelectorAll(':scope > rect')].map(r=>({
      x:Number(r.getAttribute('x')),y:Number(r.getAttribute('y')),w:Number(r.getAttribute('width')),h:Number(r.getAttribute('height'))
    })));
    const group=document.createElementNS(ns,'g');group.setAttribute('class','staff-lanes');
    group.setAttribute('aria-hidden','true');group.setAttribute('pointer-events','none');group.setAttribute('fill-opacity','0.56');
    for(const row of rows){
      // A real clef distinguishes a standard staff from a five-string tab.
      // In uncommon hidden-clef scores prefer no overlay over an incorrect one.
      if(!hasClef(surface,row))continue;
      const screenRow={x:dx+row.x*sx,w:row.w*sx,y:dy+row.y*sy,gap:row.gap*sy};
      for(const {bar,index,x,w} of rowMeasures(screenRow,bars)){
        if(bar.staff?.showStandardNotation===false||bar.staff?.isPercussion)continue;
        const key=keyForMeasure(index);
        const pitches=staffPitches(bar.clef,bar.keySignature,(bar.staff?.displayTranspositionPitch??0)+semitones);
        for(let i=0;i<pitches.length;i++){
          const d=degree(pitches[i],key);
          if(!d)continue;
          const lane=document.createElementNS(ns,'rect');
          for(const [k,v] of Object.entries({x:(x-dx)/sx,y:row.y+(i-.5)*row.gap/2,width:w/sx,height:row.gap/2,fill:COLORS[d.degree-1],'data-degree':d.degree,'data-measure':index,'data-pitch-class':mod(pitches[i],12)}))lane.setAttribute(k,String(v));
          group.append(lane);
        }
      }
    }
    if(group.childNodes.length)surface.prepend(group);
  }
}
