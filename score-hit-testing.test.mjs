import assert from 'node:assert/strict';
import {test} from 'node:test';
import {scoreGeometry,hitScore} from './score-hit-testing.mjs';

const box=(x,y,w,h)=>({x,y,w,h});
const upper={notes:[{realValue:64},{realValue:67}]};
const lower={notes:[{realValue:48}]};
const rest={notes:[]};
// Two staves share onsets, and alphaTab's horizontal lookup could return
// the lower rest while the user is pointing at a note in the upper staff.
const bounds=(beat,x,y,heads)=>({
  beat,realBounds:box(x,y,35,50),onNotesX:x+15,
  notes:heads.map(([note,head])=>({note,noteHeadBounds:head}))
});
const lookup={staffSystems:[{bars:[{bars:[
  {realBounds:box(0,10,100,50),beats:[
    bounds(upper,10,10,[[upper.notes[0],box(20,45,10,7)],[upper.notes[1],box(20,31,10,7)]]),
    bounds(rest,50,10,[])
  ]},
  {realBounds:box(0,90,100,50),beats:[
    bounds(rest,10,90,[]),
    bounds(lower,50,90,[[lower.notes[0],box(60,115,10,7)]])
  ]}
]}]}]};
const geometry=scoreGeometry(lookup,n=>n.realValue);
test('selects individual noteheads across staves independently of onset lookup',()=>{
  assert.equal(geometry.notes.length,3);
  assert.deepEqual(hitScore(geometry,25,48),{beat:upper,midi:64});
  assert.deepEqual(hitScore(geometry,25,34),{beat:upper,midi:67});
  assert.deepEqual(hitScore(geometry,65,118),{beat:lower,midi:48});
  assert.deepEqual(hitScore(geometry,25,110),{beat:rest,midi:null});
});
test('notehead padding is stable at the edges and exact hits outrank padding',()=>{
  for(const [x,y] of [[17,48],[33,48],[25,42],[25,55]])
    assert.deepEqual(hitScore(geometry,x,y),{beat:upper,midi:64});
  const overlapping={notes:[{midi:64,beat:upper,box:box(0,0,10,10)},{midi:48,beat:lower,box:box(10,0,10,10)}]};
  assert.equal(hitScore(overlapping,11,5).midi,48);
  assert.equal(hitScore(overlapping,9,5).midi,64);
});
test('beat context stays staff-local; inter-staff whitespace does not select a beat',()=>{
  assert.deepEqual(hitScore(geometry,35,20),{beat:upper,midi:null});
  assert.deepEqual(hitScore(geometry,65,30),{beat:rest,midi:null});
  assert.equal(hitScore(geometry,25,75),null);
  assert.equal(hitScore(null,25,48),null);
});
test('geometry ignores missing and nonpitched heads and supports transposed source pitches',()=>{
  assert.equal(scoreGeometry(null,n=>n.realValue).notes.length,0);
  assert.deepEqual(scoreGeometry(lookup,n=>n.realValue+2).notes.map(n=>n.midi),[66,69,50]);
  assert.equal(scoreGeometry(lookup,()=>null).notes.length,0);
});
