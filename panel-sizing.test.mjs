import assert from 'node:assert/strict';
import {instrumentSize} from './panel-sizing.mjs';
assert.deepEqual(instrumentSize(1000,200,600,120,true),{width:600,height:120});
assert.deepEqual(instrumentSize(1000,200,300,60,true),{width:500,height:100});
assert.deepEqual(instrumentSize(1000,200,1200,100,true),{width:600,height:100});
assert.deepEqual(instrumentSize(1000,200,500,500,true),{width:500,height:120});
assert.deepEqual(instrumentSize(1000,200,100,100,false,.75),{width:750,height:150});
assert.deepEqual(instrumentSize(1000,200,9000,9000,true),{width:3000,height:600});
assert.equal(instrumentSize(0,200,300,60,true),null);
assert.equal(instrumentSize(1000,200,0,0,true),null);
for(let w=100;w<=2000;w+=50)for(let h=50;h<=500;h+=25){
  const s=instrumentSize(1000,200,w,h,true);
  assert.ok(s.width>=500&&s.height>=100);
  assert.ok(s.width<=3000&&s.height<=600);
  const ratio=(s.width/1000)/(s.height/200);
  assert.ok(ratio<=1.21&&ratio>=1/1.21);
  if(w>=500&&h>=100)assert.ok(s.width<=w&&s.height<=h);
}
