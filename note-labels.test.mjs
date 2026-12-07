import assert from 'node:assert/strict';
import {test} from 'node:test';
import {scoreNoteName,sourceNoteName,placeNoteLabels,isNoteNameShortcut} from './note-labels.mjs';

test('note names follow written key, not analysis key, including enharmonics',()=>{
  assert.equal(scoreNoteName({}, {keySignature:1},66),'F♯');
  assert.equal(scoreNoteName({}, {keySignature:-1},70),'B♭');
  assert.equal(scoreNoteName({}, {keySignature:0},63),'D♯');
  assert.equal(scoreNoteName({accidentalMode:5}, {keySignature:0},63),'E♭');
  assert.equal(scoreNoteName({accidentalMode:4}, {keySignature:0},67),'F♯♯');
  assert.equal(scoreNoteName({accidentalMode:6}, {keySignature:0},65),'G♭♭');
  assert.equal(scoreNoteName({accidentalMode:2}, {keySignature:1},65),'F');
  assert.equal(scoreNoteName({}, {keySignature:7},60),'B♯');
});
test('written transposing instrument and sounding tablature use correct local pitch',()=>{
  assert.equal(scoreNoteName({displayValue:62},{keySignature:2},60),'D');
  assert.equal(scoreNoteName({displayValue:62},{keySignature:2},60,true),'C');
  assert.equal(scoreNoteName({displayValue:76},{keySignature:0},64),'E');
});
test('source badges distinguish written pitch from linked pitch',()=>{
  const dMajor={keySignature:2};
  // E-flat alto saxophone: written B4 sounds as D4.
  assert.equal(sourceNoteName({displayValue:71},dMajor,62),'B → D');
  assert.equal(sourceNoteName({displayValue:72},{keySignature:0},60),'C');
  assert.equal(sourceNoteName({displayValue:60},{keySignature:0},62,2),'C → D');
  assert.equal(sourceNoteName({displayValue:62},dMajor,62),'D');
  assert.equal(sourceNoteName({displayValue:71},dMajor,62,0,true),'D');
  assert.equal(sourceNoteName({displayValue:63,accidentalMode:5},{keySignature:0},63),'E♭ → D♯');
});
test('combined labels have enough width and remain inside the panel',()=>{
  const [label]=placeNoteLabels([{box:{x:80,y:10,w:10,h:8},name:'B → D'}],100);
  assert.ok(label.w>=38);
  assert.ok(label.x>=0&&label.x+label.w<=100);
});
test('labels align to note rows, stay inside the width and stagger close labels',()=>{
  const items=[{box:{x:40,y:10,w:10,h:8},name:'C'},{box:{x:40,y:15,w:10,h:8},name:'E'},{box:{x:94,y:40,w:6,h:8},name:'F♯'}];
  const labels=placeNoteLabels(items,100);
  assert.equal(labels[0].x,55);assert.equal(labels[0].y,6);
  assert.notEqual(labels[0].x,labels[1].x);
  assert.ok(labels.every(l=>l.x>=0&&l.x+l.w<=100));
  assert.ok(labels[2].x<items[2].box.x);
});
test('N shortcut ignores editing, dialogs, modifiers, composition and repeats',()=>{
  for(const key of ['n','N'])assert.ok(isNoteNameShortcut({key}));
  assert.ok(isNoteNameShortcut({key:'n',target:{tagName:'INPUT',type:'checkbox'}}));
  for(const extra of [{repeat:true},{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{defaultPrevented:true},{target:{tagName:'INPUT',type:'text'}},{target:{tagName:'SELECT'}},{target:{tagName:'TEXTAREA'}},{target:{isContentEditable:true}}])
    assert.equal(isNoteNameShortcut({key:'n',...extra}),false);
  assert.equal(isNoteNameShortcut({key:'n'},true),false);
  assert.equal(isNoteNameShortcut({key:'m'}),false);
});
