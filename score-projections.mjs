import {transposeSignature,transposePitch} from './theory.mjs?v=20261206-viewer-settings';
// Pure projection policies. Strings are indexed high to low in the lab.
// alphaTab numbers strings in the opposite direction.
export function inferFingering(pitches,tuning,maxFret=18){
  // Maximize distinct-string assignments, then prefer the highest string
  // for the highest sounding notes. No hand-span optimization.
  const order=pitches.map((m,i)=>({m,i})).sort((a,b)=>b.m-a.m||a.i-b.i);
  const memo=new Map();
  function solve(i,mask){
    if(i===order.length)return {count:0,positions:[]};
    const key=i+':'+mask;if(memo.has(key))return memo.get(key);
    const m=order[i].m;let best=null;
    for(let s=0;s<=tuning.length;s++){
      const omit=s===tuning.length,f=m-tuning[s];
      if(!omit&&((mask&(1<<s))||f<0||f>maxFret))continue;
      const next=solve(i+1,omit?mask:mask|(1<<s));
      const candidate={count:next.count+(omit?0:1),positions:[omit?null:{s,f},...next.positions]};
      if(!best||candidate.count>best.count)best=candidate;
    }
    memo.set(key,best);return best;
  }
  const result=Array(pitches.length).fill(null);
  solve(0,0).positions.forEach((p,i)=>result[order[i].i]=p);
  return result;
}
export function sounding(note){
  const m=note?.realValue;
  return Number.isInteger(m)&&m>=0&&m<=127&&!note.isPercussion?m:null;
}
export function splitStaff(midi){return midi>=60?0:1}
export const PROJECTION_VIEWS=['grand','gstaff','inferred-tab'];
function copyBeat(model,source){
  const beat=new model.Beat();
  for(const k of ['duration','dots','tupletNumerator','tupletDenominator','graceType','isEmpty'])if(source[k]!==undefined)beat[k]=source[k];
  return beat;
}
function pitchedNote(model,m,source){
  const note=new model.Note();
  note.octave=Math.floor(m/12);note.tone=m%12;
  if(source.isTieDestination)note.isTieDestination=true;
  return note;
}
function tabNote(model,string,fret,source){
  const note=new model.Note();note.string=string;note.fret=fret;
  if(source.isTieDestination)note.isTieDestination=true;
  return note;
}
export function buildProjection(model,source,trackIndex,kind,tuning,settings,maxFret=18,options={}){
  const semitones=options.semitones??0,sourceBeats=new WeakMap();
  if(!PROJECTION_VIEWS.includes(kind))throw new Error('Unknown projection: '+kind);
  const input=source.tracks[trackIndex],out=new model.Score();
  out.title='';const track=new model.Track();out.addTrack(track);track.name='';
  // Constructors may supply a default staff; use the public collection
  // and addStaff to establish the new parent references and indexes.
  track.staves.length=0;
  for(const src of source.masterBars){
    const b=new model.MasterBar();
    for(const k of ['timeSignatureNumerator','timeSignatureDenominator','isAnacrusis','isRepeatStart','repeatCount','alternateEndings'])if(src[k]!==undefined)b[k]=src[k];
    out.addMasterBar(b);
  }
  const notesFor=beat=>beat.notes.map(note=>{const m=sounding(note);return {note,m:m===null?null:transposePitch(m,semitones)}}).filter(x=>x.m!==null);
  const sources=input.staves;
  if(!sources.length)return {score:null,notice:'No pitched staves in this part.'};
  const warnings=[];
  function staffFor(clef,tab){
    const staff=new model.Staff();staff.showStandardNotation=!tab;staff.showTablature=tab;staff.showSlash=false;staff.showNumbered=false;staff.isPercussion=false;
    if(tab){
      staff.stringTuning.tunings=Array.from(tuning);
    }else{
      staff.stringTuning.tunings=[];staff.displayTranspositionPitch=kind==='gstaff'?-12:0;staff.transpositionPitch=0;
    }
    track.addStaff(staff);
    return {staff,clef};
  }
  const destinations=kind==='grand'?[staffFor(model.Clef.G2,false),staffFor(model.Clef.F4,false)]:
    [staffFor(model.Clef.G2,kind==='inferred-tab')];
  for(let bi=0;bi<source.masterBars.length;bi++){
    const assigned=new Map();
    if(kind==='inferred-tab'){
      // Combine exact onset groups across source staves/voices before assigning.
      const groups=new Map();
      for(const s of sources)for(const v of s.bars[bi]?.voices??[])for(const b of v.beats){
        const at=b.displayStart??b.playbackStart??b.index;
        if(!groups.has(at))groups.set(at,[]);
        groups.get(at).push(...notesFor(b));
      }
      for(const group of groups.values()){
        const positions=inferFingering(group.map(n=>n.m),tuning,maxFret);
        const missing=group.filter((_,i)=>!positions[i]);
        if(missing.length)warnings.push('Measure '+(bi+1)+': no distinct string in range for MIDI '+missing.map(x=>x.m).join(', '));
        const fretted=positions.filter(p=>p&&p.f>0).map(p=>p.f);
        if(fretted.length>1&&Math.max(...fretted)-Math.min(...fretted)>4)warnings.push('Measure '+(bi+1)+': wide fret span (not guaranteed playable)');
        group.forEach((x,i)=>assigned.set(x.note,positions[i]));
      }
    }
    for(let di=0;di<destinations.length;di++){
      const {staff,clef}=destinations[di],bar=new model.Bar();
      bar.clef=clef;staff.addBar(bar);
      // alphaTab 1.9 stores keys on staff bars. MasterBar's legacy setter
      // dereferences score.tracks[0].staves[0].bars before they exist.
      const keyBar=sources[0]?.bars[bi];
      if(kind!=='inferred-tab'&&Number.isInteger(options.keySignature)&&Math.abs(options.keySignature)<=7){
        // Signature override is engraving-only, defined in the derived pitch domain.
        bar.keySignature=options.keySignature;bar.keySignatureType=0;
      }else if(keyBar){
        bar.keySignature=transposeSignature(keyBar.keySignature,Number(keyBar.keySignatureType)===1,semitones);
        if(keyBar.keySignatureType!==undefined)bar.keySignatureType=keyBar.keySignatureType;
      }
      for(const src of sources)for(const sourceVoice of src.bars[bi]?.voices??[]){
        const voice=new model.Voice();bar.addVoice(voice);
        for(const sourceBeat of sourceVoice.beats){
          const beat=copyBeat(model,sourceBeat);voice.addBeat(beat);sourceBeats.set(beat,sourceBeat);
          // Chord names are semantic annotations, not imported fingerings.
          // Only show on the upper staff of an inferred grand staff.
          const chordName=di===0?options.chordName?.(sourceBeat):null;
          if(chordName&&model.Chord&&staff.addChord){
            const id='lab-chord:'+chordName;
            if(!staff.hasChord(id)){
              const chord=new model.Chord();chord.name=chordName;chord.showName=true;
              chord.showDiagram=false;chord.showFingering=false;staff.addChord(id,chord);
            }
            beat.chordId=id;
          }
          for(const {note,m} of notesFor(sourceBeat)){
            if(kind==='grand'&&splitStaff(m)!==di)continue;
            if(kind==='inferred-tab'){
              const p=assigned.get(note);if(p)beat.addNote(tabNote(model,tuning.length-p.s,p.f,note));
            }else beat.addNote(pitchedNote(model,m,note));
          }
          // Keep explicit rests and empty beat timing after pitch filtering.
          if(beat.notes.length)beat.isEmpty=false;
        }
      }
      if(!bar.voices.length){const v=new model.Voice();bar.addVoice(v);const b=new model.Beat();b.duration=model.Duration.Whole;b.isEmpty=true;v.addBeat(b)}
    }
  }
  out.finish(settings);
  const notice=kind==='inferred-tab'?warnings.length?warnings.join(' · '):'Highest available string; distinct strings at each onset. Not a hand-position or sustain-aware fingering algorithm.':
    'Concert-pitch notes projected by range; original rhythms retained.';
  return {score:out,notice,sourceBeats};
}

