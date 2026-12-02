export const mod=(n,d)=>((n%d)+d)%d;
export const COLORS=['#f4a3a3','#f9c18e','#f4de83','#a7d9a0','#9cceef','#bcb1eb','#dfa7d5'];
export const STEPS={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],phrygian:[0,1,3,5,7,8,10],lydian:[0,2,4,6,7,9,11],mixolydian:[0,2,4,5,7,9,10],locrian:[0,1,3,5,6,8,10]};
export const LETTERS=['C','D','E','F','G','A','B'];
export const NATURAL=[0,2,4,5,7,9,11];
export const TONICS=['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'];
export const MINOR=['Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#','G#','D#','A#'];
export const ROOTS=[...new Set([...TONICS,...MINOR])];
function rootPc(root){return mod(NATURAL[LETTERS.indexOf(root[0])]+(root[1]==='#'?1:root[1]==='b'?-1:0),12)}
export function makeKey(root,mode){const pc=rootPc(root),letter=LETTERS.indexOf(root[0]);return {root,mode,pc,scale:STEPS[mode].map((s,i)=>{const l=mod(letter+i,7),p=mod(pc+s,12),a=mod(p-NATURAL[l]+6,12)-6;return {pc:p,name:LETTERS[l]+(a<0?'♭'.repeat(-a):'♯'.repeat(a)),degree:i+1}})}}
export function degree(m,key){return key.scale.find(s=>s.pc===mod(m,12))}
export function pitchName(m,key){const d=degree(m,key);const chromatic=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];const name=d?.name??chromatic[mod(m,12)];const l=LETTERS.indexOf(name[0]),a=(name.match(/♯/g)||[]).length-(name.match(/♭/g)||[]).length;return name+((m-NATURAL[l]-a)/12-1)}
export function color(m,key){const d=degree(m,key);return d?COLORS[d.degree-1]:null}
export function tuningForInput(value){const parts=value.split(',').map(x=>x.trim());if(parts.length!==6||parts.some(x=>! /^\d+$/.test(x)))return null;const nums=parts.map(Number);return nums.every(x=>Number.isInteger(x)&&x>=0&&x<=103)?nums:null}
