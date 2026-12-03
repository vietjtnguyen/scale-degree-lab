import assert from 'node:assert/strict';
import {inferFingering,splitStaff} from './score-projections.mjs';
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
