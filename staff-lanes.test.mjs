import test from 'node:test';
import assert from 'node:assert/strict';
import {staffPitches,staffRows,rowMeasures} from './staff-lanes.mjs';
import {makeKey,degree} from './theory.mjs';
test('staff lines and spaces follow written clef and signature',()=>{
  assert.deepEqual(staffPitches(4,0),[77,76,74,72,71,69,67,65,64]);
  assert.deepEqual(staffPitches(3,0),[57,55,53,52,50,48,47,45,43]);
  assert.equal(staffPitches(1,0)[4],60);
  assert.equal(staffPitches(2,0)[2],60);
  assert.deepEqual(staffPitches(4,1),[78,76,74,72,71,69,67,66,64]);
  assert.deepEqual(staffPitches(4,-1),[77,76,74,72,70,69,67,65,64]);
  assert.equal(staffPitches(4,0,-12)[0],65);
  assert.deepEqual(staffPitches(0,0),[]);
  assert.deepEqual(staffPitches(4,-1).map(n=>degree(n,makeKey('C','major'))?.degree??null),[4,3,2,1,null,6,5,4,3]);
});
test('detect staff line runs without confusing six-string tabs or ledger lines',()=>{
  const run=(y,count,x=35,w=460)=>Array.from({length:count},(_,i)=>({x,y:y+i*9,w,h:1.17}));
  const rows=staffRows([...run(20,5),...run(110,5),...run(195,6),{x:100,y:11,w:17,h:1.4}]);
  assert.equal(rows.length,2);
  assert.equal(rows[0].gap,9);
  assert.equal(rows[1].y,110.585);
  assert.equal(staffRows(run(20,6)).length,0);
});
test('match physical staff rows and measure edges even with no notes',()=>{
  const row={x:35,w:460,y:20,gap:9};
  const treble={clef:4},bass={clef:3};
  const bars=[{box:{x:35,y:19,w:265,h:38},index:0,bar:treble},
    {box:{x:300,y:19,w:195,h:38},index:1,bar:treble},
    {box:{x:35,y:110,w:265,h:38},index:0,bar:bass}];
  assert.deepEqual(rowMeasures(row,bars).map(({index,x,w,bar})=>({index,x,w,clef:bar.clef})),[
    {index:0,x:35,w:265,clef:4},{index:1,x:300,w:195,clef:4}]);
  assert.equal(rowMeasures({...row,y:110},bars)[0].bar,bass);
});
