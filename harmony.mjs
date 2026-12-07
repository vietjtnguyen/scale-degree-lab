// Chord annotations are harmonic events, distinct from individual sounding notes.
// Tonal supplies the chord dictionary and transposition; do not infer harmony
// from arbitrary subsets of notes, or silently treat unknown symbols as triads.
import {mod} from './theory.mjs?v=20261206-viewer-settings';

export function beatPosition(beat){
  return {bar:beat?.voice?.bar?.masterBar?.index??beat?.voice?.bar?.index??0,
    tick:beat?.displayStart??beat?.playbackStart??beat?.index??0};
}
const compare=(a,b)=>a.bar-b.bar||a.tick-b.tick;
export function chordTimeline(track){
  const events=[];
  for(const staff of track?.staves??[])for(const bar of staff.bars??[])for(const voice of bar.voices??[])for(const beat of voice.beats??[]){
    const chord=beat.chord;
    if(!chord||!String(chord.name??'').trim())continue;
    events.push({...beatPosition(beat),beat,chord,staff,name:String(chord.name).trim()});
  }
  events.sort(compare);
  // Stable ordering for simultaneous identical annotations on multiple staves.
  return events.filter((e,i)=>i===0||compare(e,events[i-1])!==0||e.name!==events[i-1].name);
}
export function chordAtBeat(events,beat){
  if(!beat)return null;
  const at=beatPosition(beat);
  let low=0,high=events.length;
  while(low<high){
    const mid=(low+high)>>1;
    if(compare(events[mid],at)<=0)low=mid+1;else high=mid;
  }
  return events[low-1]??null;
}
export function normalizeChordSymbol(name){
  return String(name).trim().replace(/♯/g,'#').replace(/♭/g,'b')
    .replace(/Δ/g,'maj').replace(/−/g,'-').replace(/ø7/g,'m7b5').replace(/ø/g,'m7b5')
    .replace(/°/g,'dim')
    // alphaTab's MusicXML importer spells major sevenths 7M (e.g. G7M).
    .replace(/([mM]?)7M(?=$|[/(])/,(_,minor)=>minor==='m'?'mMaj7':'maj7');
}
export function interpretChord(event,semitones,tonal){
  if(!event)return null;
  const source=event.name, name=normalizeChordSymbol(source);
  if(/^(?:N\.?\s*C\.?|no chord)$/i.test(name))return {name:source,notes:[],pcs:[],root:null,bass:null,kind:'none'};
  const parsed=tonal?.Chord?.get(name);
  if(parsed&&!parsed.empty&&parsed.notes?.length){
    // Chord names and pitch classes are octave-independent.
    const chromaticShift=semitones%12;
    const shift=tonal.Interval.fromSemitones(chromaticShift);
    const transpose=note=>chromaticShift?tonal.Note.transpose(note,shift):note;
    const notes=parsed.notes.map(transpose);
    const sourceBass=parsed.bass||name.match(/\/([A-G][#b]*)$/)?.[1];
    const bass=sourceBass?transpose(sourceBass):null;
    if(bass&&!notes.some(n=>tonal.Note.chroma(n)===tonal.Note.chroma(bass)))notes.push(bass);
    return {name:chromaticShift?tonal.Chord.transpose(name,shift):source,notes,
      pcs:[...new Set(notes.map(n=>tonal.Note.chroma(n)).filter(Number.isInteger))],
      root:tonal.Note.chroma(transpose(parsed.tonic)),bass:bass?tonal.Note.chroma(bass):null,kind:'symbol'};
  }
  // An explicit imported diagram can still be explored if its name is unknown.
  // It is a voicing, not necessarily the complete chord definition.
  const frets=event.chord.strings??[],tuning=event.staff.tuning??[];
  if(frets.length&&frets.length===tuning.length&&frets.every(Number.isInteger)){
    const pcs=[...new Set(frets.flatMap((f,i)=>f>=0?[mod(tuning[i]+f+semitones,12)]:[]))];
    if(pcs.length)return {name:source,notes:[],pcs,root:null,bass:null,kind:'diagram'};
  }
  return {name:source,notes:[],pcs:[],root:null,bass:null,kind:'unknown'};
}
