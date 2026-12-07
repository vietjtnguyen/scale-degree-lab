import test from 'node:test';
import assert from 'node:assert/strict';
import {readSettings,writeSettings,restorePart} from './workspace-storage.mjs';
test('settings round-trip and gracefully handle invalid or unavailable storage',()=>{
  const map=new Map(),storage={getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)};
  assert.deepEqual(readSettings(storage),{});
  const settings={views:{'note-names':true,key:'D',mode:'dorian'},score:{id:'abc',part:2,semitones:-17,tuning:'64,59,55,50,45,38'}};
  assert.equal(writeSettings(settings,storage),true);
  assert.deepEqual(readSettings(storage),settings);
  const invalid={getItem:()=>'{invalid',setItem:()=>{throw Error('quota')}};
  assert.deepEqual(readSettings(invalid),{});
  assert.equal(writeSettings(settings,invalid),false);
});
test('restore score-specific settings only for the matching import and valid part',()=>{
  const saved={id:'abc',part:2,semitones:-17,tuning:'64,59,55,50,45,38'};
  assert.deepEqual(restorePart(saved,'abc',3),{part:2,semitones:-17,tuning:saved.tuning});
  for(const [id,count] of [['other',3],['abc',2]])assert.deepEqual(restorePart(saved,id,count),{part:0,semitones:0,tuning:null});
  assert.deepEqual(restorePart({...saved,semitones:1.5,tuning:123},'abc',3),{part:2,semitones:0,tuning:null});
});
