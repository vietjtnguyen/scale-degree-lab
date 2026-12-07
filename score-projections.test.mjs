import assert from 'node:assert/strict';
import {inferFingering,splitStaff,buildProjection} from './score-projections.mjs';
const t=[64,59,55,50,45,40];
assert.deepEqual(inferFingering([64],t),[{s:0,f:0}]);
assert.deepEqual(inferFingering([60],t),[{s:1,f:1}]);
assert.deepEqual(inferFingering([64,67],t),[{s:1,f:5},{s:0,f:3}]);
assert.deepEqual(inferFingering([40,41],t),[null,{s:5,f:1}]);
assert.deepEqual(inferFingering([39,83],t),[null,null]);
assert.deepEqual(inferFingering([64],[62,57,55,50,45,40]),[{s:0,f:2}]);
assert.equal(splitStaff(60),0);assert.equal(splitStaff(59),1);
for(let m=40;m<=82;m++)for(let n=40;n<=82;n++){
  const notes=[m,n],positions=inferFingering(notes,t);
  const used=new Set();
  positions.forEach((p,i)=>{if(!p)return;assert.equal(t[p.s]+p.f,notes[i]);assert.ok(p.f>=0&&p.f<=18);assert.ok(!used.has(p.s));used.add(p.s)});
}

// A small model double exercises projection wiring without an engraving engine.
class Score{constructor(){this.masterBars=[];this.tracks=[]}addMasterBar(b){b.score=this;b.index=this.masterBars.length;this.masterBars.push(b)}addTrack(t){this.tracks.push(t)}finish(){}}
class Track{constructor(){this.staves=[]}addStaff(s){this.staves.push(s)}}
class Staff{constructor(){this.bars=[];this.stringTuning={tunings:[]}}addBar(b){this.bars.push(b)}}
class Bar{constructor(){this.voices=[]}addVoice(v){this.voices.push(v)}}
class Voice{constructor(){this.beats=[]}addBeat(b){this.beats.push(b)}}
class Beat{constructor(){this.notes=[]}addNote(n){this.notes.push(n)}}
class Note{}
const model={Score,Track,Staff,Bar,Voice,Beat,Note,MasterBar:class{get keySignature(){return this.score.tracks[0].staves[0].bars[this.index].keySignature}set keySignature(v){this.score.tracks[0].staves[0].bars[this.index].keySignature=v}get keySignatureType(){return this.score.tracks[0].staves[0].bars[this.index].keySignatureType}set keySignatureType(v){this.score.tracks[0].staves[0].bars[this.index].keySignatureType=v}},Clef:{G2:1,F4:2},Duration:{Whole:1}};
const source={masterBars:[{timeSignatureNumerator:3,timeSignatureDenominator:4,keySignature:1}],tracks:[{staves:[{tuning:t,capo:0,transpositionPitch:0,bars:[{keySignature:1,keySignatureType:0,voices:[{beats:[{duration:4,dots:1,displayStart:0,notes:[{realValue:64,isStringed:true,string:5,fret:5},{realValue:55,isStringed:true,string:4,fret:0}]},{duration:8,displayStart:1440,notes:[]}]}]}]}]}]};
const before=JSON.stringify(source);
const grand=buildProjection(model,source,0,'grand',t,{}).score.tracks[0].staves;
assert.equal(grand.length,2);
assert.equal(grand[0].bars[0].voices[0].beats[0].notes[0].octave*12+grand[0].bars[0].voices[0].beats[0].notes[0].tone,64);
assert.equal(grand[1].bars[0].voices[0].beats[0].notes[0].octave*12+grand[1].bars[0].voices[0].beats[0].notes[0].tone,55);
assert.equal(grand[0].bars[0].voices[0].beats[0].dots,1);
assert.equal(grand[0].bars[0].voices[0].beats[1].notes.length,0);
const guitar=buildProjection(model,source,0,'gstaff',t,{}).score.tracks[0].staves[0];
assert.equal(guitar.displayTranspositionPitch,-12);
const tab=kind=>buildProjection(model,source,0,kind,[62,57,55,50,45,40],{}).score.tracks[0].staves[0];
const inferred=tab('inferred-tab');
assert.deepEqual(inferred.stringTuning.tunings,[62,57,55,50,45,40]);
assert.equal(inferred.bars[0].voices[0].beats[0].notes[0].string,6);
assert.equal(inferred.bars[0].voices[0].beats[0].notes[0].fret,2);
assert.equal(JSON.stringify(source),before);
const withoutTab=JSON.parse(before);for(const n of withoutTab.tracks[0].staves[0].bars[0].voices[0].beats[0].notes)n.isStringed=false;
assert.deepEqual(buildProjection(model,withoutTab,0,'inferred-tab',t,{}).score.tracks,buildProjection(model,source,0,'inferred-tab',t,{}).score.tracks);

for(const kind of ['grand','gstaff','inferred-tab']){
  const result=buildProjection(model,source,0,kind,t,{});
  for(const staff of result.score.tracks[0].staves){assert.equal(staff.bars[0].keySignature,1);assert.equal(staff.bars[0].keySignatureType,0)}
}

// A tab-only input must still produce both staff projections, without mutation.
source.tracks[0].staves[0].showStandardNotation=false;
source.tracks[0].staves[0].showTablature=true;
const tabOnlyBefore=JSON.stringify(source);
for(const kind of ['grand','gstaff']){
  const projected=buildProjection(model,source,0,kind,t,{}).score.tracks[0].staves;
  const pitches=projected.flatMap(s=>s.bars.flatMap(b=>b.voices.flatMap(v=>v.beats.flatMap(e=>e.notes.map(n=>n.octave*12+n.tone))))).sort((a,b)=>a-b);
  assert.deepEqual(pitches,[55,64]);
  assert.ok(projected.every(s=>s.showStandardNotation&&!s.showTablature));
}
assert.equal(JSON.stringify(source),tabOnlyBefore);


// The same source transforms consistently in each projection, with original
// beat identity retained for chord context and source-to-derived selection.
const transformed=buildProjection(model,source,0,'grand',t,{},18,{semitones:5});
const highBeat=transformed.score.tracks[0].staves[0].bars[0].voices[0].beats[0];
assert.deepEqual(highBeat.notes.map(n=>n.octave*12+n.tone),[69,60]);
assert.equal(transformed.sourceBeats.get(highBeat),source.tracks[0].staves[0].bars[0].voices[0].beats[0]);
assert.equal(transformed.score.tracks[0].staves[0].bars[0].keySignature,0);
const shiftedTab=buildProjection(model,source,0,'inferred-tab',t,{},18,{semitones:5}).score.tracks[0].staves[0].bars[0].voices[0].beats[0];
assert.deepEqual(shiftedTab.notes.map(n=>t[t.length-n.string]+n.fret),[69,60]);
assert.equal(JSON.stringify(source),tabOnlyBefore);
class Chord{}
class ChordStaff extends Staff{
  constructor(){super();this.chords=new Map()}
  addChord(id,chord){this.chords.set(id,chord)}
  hasChord(id){return this.chords.has(id)}
}
const withHarmony=buildProjection({...model,Staff:ChordStaff,Chord},source,0,'grand',t,{},18,{
  semitones:2,chordName:beat=>beat.displayStart===0?'Am7':null
}).score.tracks[0].staves;
assert.equal(withHarmony[0].bars[0].voices[0].beats[0].chordId,'lab-chord:Am7');
assert.equal(withHarmony[0].chords.get('lab-chord:Am7').showDiagram,false);
assert.equal(withHarmony[1].chords.size,0);

// More than one octave of transposition preserves the key change while
// recomputing absolute pitches and playable tab positions.
const pitchesFor=(kind,shift)=>buildProjection(model,source,0,kind,t,{},18,{semitones:shift}).score.tracks[0].staves;
const wideGrand=pitchesFor('grand',17);
assert.equal(wideGrand[0].bars[0].keySignature,0);
assert.deepEqual(wideGrand[0].bars[0].voices[0].beats[0].notes.map(n=>n.octave*12+n.tone),[81,72]);
const wideTab=pitchesFor('inferred-tab',17)[0];
assert.deepEqual(wideTab.bars[0].voices[0].beats[0].notes.map(n=>t[t.length-n.string]+n.fret),[81,72]);
const lowGrand=pitchesFor('grand',-19);
assert.equal(lowGrand[1].bars[0].keySignature,0);
assert.deepEqual(lowGrand[1].bars[0].voices[0].beats[0].notes.map(n=>n.octave*12+n.tone),[45,36]);
assert.equal(JSON.stringify(source),tabOnlyBefore);

// A staff signature override affects every bar, never the notes or source.
// A fixed override is not shifted again by the transpose control.
const multi=JSON.parse(tabOnlyBefore);
multi.masterBars.push({...multi.masterBars[0]});
multi.tracks[0].staves[0].bars.push({...multi.tracks[0].staves[0].bars[0],keySignature:-3,keySignatureType:1});
const unchanged=JSON.stringify(multi);
const projected=(kind,options)=>buildProjection(model,multi,0,kind,t,{},18,options).score.tracks[0].staves;
const values=staves=>staves.flatMap(s=>s.bars.flatMap(b=>b.voices.flatMap(v=>v.beats.flatMap(e=>e.notes.map(n=>n.octave*12+n.tone)))));
for(const kind of ['grand','gstaff']){
  const follow=projected(kind,{semitones:5});
  for(const fifths of [-7,0,7]){
    const override=projected(kind,{semitones:5,keySignature:fifths});
    assert.ok(override.every(s=>s.bars.every(b=>b.keySignature===fifths&&b.keySignatureType===0)));
    assert.deepEqual(values(override),values(follow));
  }
  const reset=projected(kind,{semitones:5,keySignature:null});
  assert.deepEqual(reset,follow);
}
assert.deepEqual(projected('inferred-tab',{semitones:5,keySignature:7}),projected('inferred-tab',{semitones:5}));
assert.equal(JSON.stringify(multi),unchanged);
