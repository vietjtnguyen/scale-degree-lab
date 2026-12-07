export const mod=(n,d)=>((n%d)+d)%d;
export const COLORS=['#f4a3a3','#f9c18e','#f4de83','#a7d9a0','#9cceef','#bcb1eb','#dfa7d5'];
export const STEPS={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],phrygian:[0,1,3,5,7,8,10],lydian:[0,2,4,6,7,9,11],mixolydian:[0,2,4,5,7,9,10],locrian:[0,1,3,5,6,8,10]};
export const LETTERS=['C','D','E','F','G','A','B'];
export const NATURAL=[0,2,4,5,7,9,11];
export const TONICS=['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'];
export const MINOR=['Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#','G#','D#','A#'];
export const ROOTS=[...new Set([...TONICS,...MINOR])];
function rootPc(root){return mod(NATURAL[LETTERS.indexOf(root[0])]+(root[1]==='#'?1:root[1]==='b'?-1:0),12)}
export function makeKey(root,mode){const pc=rootPc(root),letter=LETTERS.indexOf(root[0]);return {root,mode,pc,scale:STEPS[mode].map((s,i)=>{const l=mod(letter+i,7),p=mod(pc+s,12),a=mod(p-NATURAL[l]+6,12)-6;return {pc:p,name:LETTERS[l]+(a<0?'♭'.repeat(-a):'♯'.repeat(a)),degree:i+1}})}}
export function degree(m,key){return key.scale.find(s=>s.pc===mod(m,12))}
export function pitchName(m,key){const d=degree(m,key);const chromatic=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];const name=d?.name??chromatic[mod(m,12)];const l=LETTERS.indexOf(name[0]),a=(name.match(/♯/g)||[]).length-(name.match(/♭/g)||[]).length;return name+((m-NATURAL[l]-a)/12-1)}
export function color(m,key){const d=degree(m,key);return d?COLORS[d.degree-1]:null}
export function tuningForInput(value){const parts=value.split(',').map(x=>x.trim());if(parts.length!==6||parts.some(x=>! /^\d+$/.test(x)))return null;const nums=parts.map(Number);return nums.every(x=>Number.isInteger(x)&&x>=0&&x<=103)?nums:null}


// Choose a conventional written key for chromatic transposition; preserve the
// original spelling for zero/octave shifts. The mode (major/minor) is unchanged.
export function transposeSignature(fifths,minor,semitones){
  const original=Math.max(-7,Math.min(7,Number(fifths)||0));
  if(mod(semitones,12)===0)return original;
  const names=minor?MINOR:TONICS;
  const pc=mod(rootPc(names[original+7])+semitones,12);
  const candidates=names.map((name,i)=>({fifths:i-7,pc:rootPc(name)})).filter(x=>x.pc===pc);
  candidates.sort((a,b)=>Math.abs(a.fifths)-Math.abs(b.fifths)||Math.abs(a.fifths-original)-Math.abs(b.fifths-original));
  return candidates[0].fifths;
}
export function transposePitch(midi,semitones){
  const m=midi+semitones;
  return Number.isInteger(m)&&m>=0&&m<=127?m:null;
}

// Whole-score transposition must keep all sounding pitches within MIDI.
export function transposeRange(pitches){
  let low=127,high=0;
  for(const midi of pitches){low=Math.min(low,midi);high=Math.max(high,midi)}
  return {min:-low,max:127-high};
}

// Follow tonic and mode independently. The score key is in the derived
// concert-pitch domain, while an explicit viewer override never transposes it.
export function scoreKey(fifths,keySignatureType,semitones=0){
  const minor=Number(keySignatureType)===1;
  const shifted=transposeSignature(fifths,minor,semitones);
  return makeKey((minor?MINOR:TONICS)[shifted+7],minor?'minor':'major');
}
export function analysisKey(followed,tonic='auto',mode='auto'){
  return makeKey(tonic==='auto'?followed.root:tonic,mode==='auto'?followed.mode:mode);
}
export function diatonicFill(midi,key,enabled,neutral){
  return enabled?(color(midi,key)??neutral):neutral;
}

// A conventional signature is the relative major of a diatonic mode.
// Enumerate its exact spellings rather than conflating enharmonic tonics.
export const MODE_LABELS={major:'Major',dorian:'Dorian',phrygian:'Phrygian',lydian:'Lydian',mixolydian:'Mixolydian',minor:'Natural minor',locrian:'Locrian'};
export function modalSignatures(mode){
  const degreeIndex=Object.keys(MODE_LABELS).indexOf(mode);
  if(degreeIndex<0)return [];
  return TONICS.map((major,i)=>({major,fifths:i-7,
    tonic:makeKey(major,'major').scale[degreeIndex].name.replace('♭','b').replace('♯','#')}));
}
export function modalSignature(tonic,mode){
  return modalSignatures(mode).find(key=>key.tonic===tonic)??null;
}
export function modalTonicForMode(tonic,mode){
  const keys=modalSignatures(mode);
  return (keys.find(k=>k.tonic===tonic)??keys.find(k=>rootPc(k.tonic)===rootPc(tonic))??keys.find(k=>k.tonic==='C'))?.tonic??'C';
}
