import assert from 'node:assert/strict';
import test from 'node:test';
import {beatPosition,chordAtBeat,chordTimeline,interpretChord,normalizeChordSymbol} from './harmony.mjs';
import {makeKey,TONICS,MINOR,mod,transposeSignature,transposePitch} from './theory.mjs';

function fixture(){
  const staff={tuning:[64,59,55,50,45,40],bars:[]};
  for(let i=0;i<4;i++){
    const bar={masterBar:{index:i},voices:[]},voice={bar,beats:[]};
    bar.voices.push(voice);staff.bars.push(bar);
    for(const [index,tick] of [0,480,960].entries())voice.beats.push({voice,index,displayStart:tick});
  }
  const beat=(bar,tick)=>staff.bars[bar].voices[0].beats[tick];
  beat(0,1).chord={name:'Dm7'};
  beat(2,1).chord={name:'G7'};
  beat(3,0).chord={name:'N.C.'};
  return {track:{staves:[staff]},staff,beat};
}
test('chord timing follows the actual beat and persists across measures',()=>{
  const {track,beat}=fixture();const events=chordTimeline(track);
  assert.deepEqual(events.map(e=>[e.bar,e.tick,e.name]),[[0,480,'Dm7'],[2,480,'G7'],[3,0,'N.C.']]);
  assert.deepEqual(beatPosition(beat(0,1)),{bar:0,tick:480});
  assert.equal(chordAtBeat(events,beat(0,0)),null);
  assert.equal(chordAtBeat(events,beat(0,1)).name,'Dm7');
  assert.equal(chordAtBeat(events,beat(1,2)).name,'Dm7');
  assert.equal(chordAtBeat(events,beat(2,0)).name,'Dm7');
  assert.equal(chordAtBeat(events,beat(2,1)).name,'G7');
  assert.equal(chordAtBeat(events,beat(3,2)).name,'N.C.');
});
test('normalization, unknown symbols, explicit diagram fallback, and N.C.',()=>{
  assert.equal(normalizeChordSymbol('D♭Δ7'),'Dbmaj7');
  assert.equal(normalizeChordSymbol('Bø7'),'Bm7b5');
  assert.equal(normalizeChordSymbol('G7M'),'Gmaj7');
  assert.equal(normalizeChordSymbol('Cm7M/G'),'CmMaj7/G');
  const {track,beat,staff}=fixture();const events=chordTimeline(track);
  assert.equal(interpretChord(events[2],2,null).kind,'none');
  assert.equal(interpretChord(events[0],0,null).kind,'unknown');
  const event={name:'custom',chord:{strings:[0,1,0,2,3,-1]},staff};
  const result=interpretChord(event,2,null);
  assert.equal(result.kind,'diagram');assert.deepEqual(result.pcs,[6,2,9]);
  assert.equal(interpretChord({...event,chord:{strings:[-1,-1,-1,-1,-1,-1]}},0,null).kind,'unknown');
});
test('Tonal adapter maps note classes, bass, root and symbol coherently',()=>{
  // Adapter double isolates the UI contract; Tonal owns chord semantics.
  const calls=[];
  const chroma=n=>['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].indexOf(n);
  const transpose=(n,i)=>['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][mod(chroma(n)+i,12)];
  const tonal={Chord:{get:n=>{calls.push(n);return {notes:['D','F','A','C'],tonic:'D',bass:'G',empty:false}},transpose:()=> 'Em7/A'},Note:{chroma,transpose},Interval:{fromSemitones:n=>n}};
  const result=interpretChord({name:'Dm7/G',chord:{},staff:{}},2,tonal);
  assert.deepEqual(calls,['Dm7/G']);assert.equal(result.name,'Em7/A');
  assert.deepEqual(result.pcs,[4,7,11,2,9]);assert.equal(result.root,4);assert.equal(result.bass,9);
  const event={name:'Dm7/G',chord:{},staff:{}};
  assert.deepEqual(interpretChord(event,26,tonal),result);
  assert.equal(interpretChord(event,-24,tonal).name,event.name);
  assert.deepEqual(interpretChord(event,-24,tonal).pcs,[2,5,9,0,7]);
});
test('all supported key signatures transpose to the expected chroma, preserving mode and source octave spellings',()=>{
  for(const minor of [false,true])for(let k=-7;k<=7;k++)for(let shift=-127;shift<=127;shift++){
    const names=minor?MINOR:TONICS,mode=minor?'minor':'major';
    const dest=transposeSignature(k,minor,shift);assert.ok(dest>=-7&&dest<=7);
    assert.equal(makeKey(names[dest+7],mode).pc,mod(makeKey(names[k+7],mode).pc+shift,12));
    if(shift%12===0)assert.equal(dest,k);
  }
  assert.equal(transposePitch(127,1),null);assert.equal(transposePitch(0,-1),null);assert.equal(transposePitch(60,-12),48);
});
