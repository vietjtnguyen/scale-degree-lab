import assert from 'node:assert/strict';
import {makeKey,degree,pitchName,tuningForInput,ROOTS,STEPS} from './theory.mjs';
for (const root of ROOTS) {
  for (const mode of Object.keys(STEPS)) {
    const key=makeKey(root,mode);
    assert.equal(new Set(key.scale.map(s=>s.pc)).size,7);
    assert.equal(new Set(key.scale.map(s=>s.name[0])).size,7);
    assert.deepEqual(key.scale.map(s=>s.degree),[1,2,3,4,5,6,7]);
    for(let m=0;m<128;m++){
      const name=pitchName(m,key);
      assert.match(name,/^[A-G][♭♯]*-?\d+$/);
      const [,letter,acc,octave]=name.match(/^([A-G])([♭♯]*)(-?\d+)$/);
      const offset=Array.from(acc).reduce((a,c)=>a+(c==='♯'?1:-1),0);
      assert.equal((Number(octave)+1)*12+({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[letter]+offset,m);
    }
  }
}
const g=makeKey('G','major');
assert.equal(degree(66,g).degree,7);
assert.equal(degree(65,g),undefined);
assert.equal(pitchName(66,g),'F♯4');
assert.equal(pitchName(60,makeKey('B','major')),'C4');
assert.equal(pitchName(60,makeKey('C#','major')),'B♯3');
assert.equal(pitchName(59,makeKey('Cb','major')),'C♭4');
assert.equal(degree(64,makeKey('C','major')).degree,3);
assert.equal(degree(64,makeKey('G','major')).degree,6);
assert.deepEqual(tuningForInput('64,59,55,50,45,40'),[64,59,55,50,45,40]);
for(const bad of ['64,59,55,50,45','64,59,55,50,45,','64,59,55,50,45,-1','64,59,55,50,45,104'])assert.equal(tuningForInput(bad),null);
console.log('Theory tests passed');


// Viewer analysis state follows the score's tonic and mode independently.
const {scoreKey,analysisKey,diatonicFill,transposeRange,transposePitch}=await import('./theory.mjs');
const gMajor=scoreKey(1,0),am=scoreKey(0,1),bm=scoreKey(0,1,2);
assert.equal(gMajor.root,'G');assert.equal(gMajor.mode,'major');
assert.equal(am.root,'A');assert.equal(am.mode,'minor');
assert.equal(bm.root,'B');assert.equal(bm.mode,'minor');
assert.equal(analysisKey(bm).root,'B');
assert.equal(analysisKey(bm,'D').mode,'minor');
assert.equal(analysisKey(bm,'auto','dorian').root,'B');
assert.equal(analysisKey(bm,'auto','dorian').mode,'dorian');
assert.equal(analysisKey(bm,'C','major').pc,0);
assert.notEqual(diatonicFill(60,analysisKey(gMajor,'C','major'),true,'#fff'),'#fff');
assert.equal(diatonicFill(60,analysisKey(gMajor,'C','major'),false,'#fff'),'#fff');
assert.equal(diatonicFill(61,analysisKey(gMajor,'C','major'),true,'#283345'),'#283345');

// The input permits any integer shift that keeps the entire part in MIDI range.
assert.deepEqual(transposeRange([60,84,72]),{min:-60,max:43});
assert.deepEqual(transposeRange([]),{min:-127,max:127});
assert.deepEqual(transposeRange([0,127]),{min:-0,max:0});
assert.equal(transposePitch(84,-24),60);
assert.equal(transposePitch(60,43),103);
assert.equal(transposePitch(84,44),null);
assert.equal(scoreKey(1,0,-19).root,'C');
assert.equal(scoreKey(1,0,17).root,'C');

// Each rotation maps to the exact same written major signature, including
// enharmonic spellings (C-sharp versus D-flat, E-sharp versus F).
const {MODE_LABELS,modalSignatures,modalSignature,modalTonicForMode}=await import('./theory.mjs');
for(const mode of Object.keys(MODE_LABELS)){
  const signatures=modalSignatures(mode);
  assert.equal(signatures.length,15);
  for(const {major,tonic,fifths} of signatures){
    const spellings=key=>key.scale.map(n=>n.name).sort();
    assert.deepEqual(spellings(makeKey(tonic,mode)),spellings(makeKey(major,'major')));
    assert.equal(modalSignature(tonic,mode).fifths,fifths);
  }
}
assert.equal(modalSignature('D','dorian').fifths,0);
assert.equal(modalSignature('A','minor').fifths,0);
assert.equal(modalSignature('C','dorian').fifths,-2);
assert.equal(modalSignature('C#','major').fifths,7);
assert.equal(modalSignature('Db','major').fifths,-5);
assert.equal(modalSignature('E#','phrygian').fifths,7);
assert.equal(modalSignature('C','auto'),null);
assert.equal(modalTonicForMode('Cb','locrian'),'B');
