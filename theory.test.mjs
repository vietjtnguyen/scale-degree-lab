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
