import {degree,scoreKey,mod,LETTERS,NATURAL,transposeSignature} from './theory.mjs';

// A reading aid should reflect the engraved pitch, not the analysis key.
// The notation model supplies its display pitch (including instrument
// transposition) and any forced accidental. Tab uses sounding pitch.
export function scoreNoteName(note,bar,midi,tablature=false){
  const value=tablature?midi:note?.displayValue??midi;
  if(!Number.isFinite(value))return '';
  const pc=mod(Math.round(value),12),fifths=Number(bar?.keySignature)||0;
  // alphaTab NoteAccidentalMode: force natural, sharp, double sharp,
  // flat or double flat. Default/ForceNone use the written key.
  const offset=new Map([[2,0],[3,1],[4,2],[5,-1],[6,-2]]).get(note?.accidentalMode);
  if(offset!==undefined){
    const index=NATURAL.findIndex(n=>mod(n+offset,12)===pc);
    if(index>=0)return LETTERS[index]+(offset<0?'♭'.repeat(-offset):'♯'.repeat(offset));
  }
  const diatonic=degree(pc,scoreKey(fifths,bar?.keySignatureType));
  if(diatonic)return diatonic.name;
  const sharp=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const flat=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
  return (fifths<0?flat:sharp)[pc];
}

// Keep the original written note readable, but show the corresponding
// pitch name in the linked projections whenever it is different.
export function sourceNoteName(note,bar,midi,semitones=0,tablature=false,projectionBar=bar){
  const written=scoreNoteName(note,bar,midi-semitones,tablature);
  const projectedKey={
    keySignature:transposeSignature(projectionBar?.keySignature,Number(projectionBar?.keySignatureType)===1,semitones),
    keySignatureType:projectionBar?.keySignatureType
  };
  const linked=scoreNoteName(null,projectedKey,midi,true);
  return written&&linked&&written!==linked?written+' → '+linked:written;
}

// Match note rows and avoid colliding with neighboring labels when possible.
// Use the left side near a panel edge, without altering notation layout.
export function placeNoteLabels(items,width){
  const placed=[];
  for(const item of items){
    const {box,name}=item;
    if(!name)continue;
    const w=name.includes('→')?Math.max(38,8+name.length*6):name.length>2?30:22,h=16,y=box.y+box.h/2-h/2;
    const right=box.x+box.w+5,left=box.x-5-w;
    const candidates=[right,left,right+w+3,left-w-3,right+2*(w+3),left-2*(w+3)];
    const fits=x=>x>=0&&x+w<=width;
    const collides=(x,r)=>x<r.x+r.w+2&&x+w+2>r.x&&y<r.y+r.h+1&&y+h+1>r.y;
    const x=candidates.find(x=>fits(x)&&!placed.some(r=>collides(x,r)))??Math.max(0,Math.min(right,width-w));
    placed.push({...item,x,y,w,h});
  }
  return placed;
}

export function isNoteNameShortcut(event,dialogOpen=false){
  if(dialogOpen||event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.key?.toLowerCase()!=='n')return false;
  const target=event.target,tag=target?.tagName;
  return !target?.isContentEditable&&tag!=='TEXTAREA'&&tag!=='SELECT'&&
    !(tag==='INPUT'&&!['checkbox','radio','button'].includes(target.type));
}
