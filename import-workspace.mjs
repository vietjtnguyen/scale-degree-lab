import {buildProjection,PROJECTION_VIEWS} from './score-projections.mjs';
import {setupPanels} from './panels.mjs';
const BASE='https://cdn.jsdelivr.net/npm/@coderline/alphatab@1.9.0/dist/';
const $=id=>document.getElementById(id);
import {mod,COLORS,STEPS,LETTERS,NATURAL,TONICS,MINOR,ROOTS,makeKey,degree,pitchName,color,tuningForInput} from './theory.mjs';
for(const root of ROOTS){const o=document.createElement('option');o.value=root;o.textContent=root;$('key').append(o)}
// alphaTab owns the imported musical model and layout; the lab owns only
// selection, harmonic analysis, and projections of sounding pitches.
let alphaTab,api,score=null,trackIndex=0,activeBar=null,selected=[],pinned=[],pinnedBeat=null,tuning=[64,59,55,50,45,40],geometry=[],analysis=makeKey('C','major'),pitchRange=[40,84],requestId=0;
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error)}
function keyForBar(bar){if($('key').value!=='auto')return makeKey($('key').value,$('mode').value);const index=bar?.index??0;const b=score?.tracks?.[trackIndex]?.staves?.[0]?.bars?.[index];const k=Number(b?.keySignature??0);const minor=Number(b?.keySignatureType??0)===1;return makeKey((minor?MINOR:TONICS)[Math.max(0,Math.min(14,k+7))]??'C',minor?'minor':'major')}
function sounding(note){const value=note?.realValue;return Number.isInteger(value)&&value>=0&&value<=127&&!note?.isPercussion?value:null}
function trackNotes(track){const result=[];for(const staff of track?.staves??[]){for(const bar of staff.bars){for(const voice of bar.voices){for(const beat of voice.beats){for(const note of beat.notes){const midi=sounding(note);if(midi!==null)result.push({note,beat,bar:bar.masterBar,midi})}}}}}return result}
function svg(parent,tag,attrs={},label){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;parent.append(e);return e}
function setup(id,w,h){const p=$(id);p.replaceChildren();p.setAttribute('viewBox','0 0 '+w+' '+h);return p}
function drawLegend(){const el=$('legend');el.replaceChildren();for(const d of analysis.scale){const c=document.createElement('span');c.className='chip';c.style.background=COLORS[d.degree-1];c.textContent=d.degree+' · '+d.name;el.append(c)}}
function drawPiano(){const [low,high]=pitchRange,white=[],black=[];let x=9;for(let m=low;m<=high;m++){if(NATURAL.includes(mod(m,12))){white.push({m,x});x+=28}else if(x>0)black.push({m,x:x-9})}const p=setup('piano',Math.max(x+9,28),112);for(const {m,x} of white){svg(p,'rect',{x,y:0,width:28,height:108,rx:2,stroke:'#8490a0',fill:color(m,analysis)||'#fff','data-midi':m});svg(p,'text',{x:x+14,y:100,'text-anchor':'middle','font-size':9,'pointer-events':'none'},pitchName(m,analysis));if(degree(m,analysis))svg(p,'text',{x:x+14,y:85,'text-anchor':'middle','font-size':10,'pointer-events':'none'},degree(m,analysis).degree)}for(const {m,x} of black){svg(p,'rect',{x,y:0,width:18,height:65,rx:2,stroke:'#263246',fill:color(m,analysis)||'#283345','data-midi':m});if(degree(m,analysis))svg(p,'text',{x:x+9,y:56,'text-anchor':'middle','font-size':9,'pointer-events':'none'},degree(m,analysis).degree)}}
function drawGuitar(){const p=setup('guitar',1000,190),w=50,left=50;for(let f=0;f<=18;f++){const x=left+(f+.5)*w;svg(p,'text',{x,y:14,'font-size':11,'text-anchor':'middle'},f);svg(p,'line',{x1:left+f*w,x2:left+f*w,y1:20,y2:174,stroke:'#b5a899','stroke-width':f===1?3:1})}for(let s=0;s<6;s++){const y=32+s*26;svg(p,'text',{x:42,y:y+4,'font-size':10,'text-anchor':'end'},pitchName(tuning[s],analysis));svg(p,'line',{x1:left,x2:1000,y1:y,y2:y,stroke:'#9c8c7a'});for(let f=0;f<=18;f++){const m=tuning[s]+f,x=left+(f+.5)*w,d=degree(m,analysis);svg(p,'circle',{cx:x,cy:y,r:10,fill:color(m,analysis)||'#eee9e1',stroke:'#9b9b9b','data-midi':m});svg(p,'text',{x,y:y+3.5,'text-anchor':'middle','font-size':10,'pointer-events':'none'},d?.degree??'·')}}}
function redrawInstruments(){drawLegend();drawPiano();drawGuitar();highlight(selected)}
function highlight(values){selected=[...new Set(values)];const pitches=new Set(selected);for(const e of document.querySelectorAll('.instrument [data-midi]'))e.classList.toggle('linked',pitches.has(Number(e.dataset.midi)));const overlay=$('overlay');overlay.replaceChildren();for(const {midi,box} of geometry){if(!pitches.has(midi))continue;const marker=document.createElement('div');marker.className='mark';Object.assign(marker.style,{left:(box.x-2)+'px',top:(box.y-2)+'px',width:(box.w+4)+'px',height:(box.h+4)+'px'});overlay.append(marker)}drawProjectionHighlights()}
function setSelection(values,beat=null){if(beat?.voice?.bar?.masterBar)activeBar=score?.masterBars?.[beat.voice.bar.masterBar.index]??beat.voice.bar.masterBar;const k=keyForBar(activeBar);const changed=k.root!==analysis.root||k.mode!==analysis.mode;analysis=k;selected=values;if(changed)redrawInstruments();else highlight(values);$('readout').textContent=values.length?values.map(m=>pitchName(m,analysis)+(degree(m,analysis)?' · '+degree(m,analysis).degree:' · chromatic')).join(' / '):'Hover or tap a note';const details=[analysis.root+' '+analysis.mode];if(activeBar)details.push('Measure '+(activeBar.index+1));if(beat){details.push('Duration: '+beat.duration+(beat.dots?' · dots '+beat.dots:''));if(beat.tupletNumerator>1)details.push('Tuplet '+beat.tupletNumerator+':'+beat.tupletDenominator)}$('detail').textContent=details.join(' | ')}
function restoreSelection(){setSelection(pinned,pinnedBeat)}
function geometryFor(instance){const found=[];const lookup=instance.boundsLookup??instance.renderer?.boundsLookup;for(const system of lookup?.staffSystems??[]){for(const master of system.bars??[]){for(const bar of master.bars??[]){for(const beat of bar.beats??[]){for(const n of beat.notes??[]){const midi=sounding(n.note),box=n.noteHeadBounds;if(midi!==null&&box&&[box.x,box.y,box.w,box.h].every(Number.isFinite))found.push({midi,box})}}}}}return found}
function collectGeometry(){geometry=geometryFor(api);highlight(selected)}
function scoreHit(e,pin=false,instance=api,container=$('score')){const lookup=instance?.boundsLookup??instance?.renderer?.boundsLookup;if(!lookup)return;const rect=container.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;const beat=lookup.getBeatAtPos(x,y);if(!beat){if(!pin)restoreSelection();return}const note=lookup.getNoteAtPos(beat,x,y);const values=(note?[note]:beat.notes??[]).map(sounding).filter(m=>m!==null);if(pin){pinned=values;pinnedBeat=beat}setSelection(values,beat)}
function changeTrack(){if(!score)return;trackIndex=Number($('track').value);const track=score.tracks[trackIndex];if(!track)return;const notes=trackNotes(track);const m=notes.map(n=>n.midi);const low=m.reduce((a,b)=>Math.min(a,b),48),high=m.reduce((a,b)=>Math.max(a,b),84);pitchRange=[Math.max(0,low-mod(low,12)),high];const sourceTuning=track.staves.find(s=>s.tuning?.length===6)?.tuning;if(sourceTuning){const parsed=tuningForInput(Array.from(sourceTuning).join(','));if(parsed)tuning=parsed}else tuning=[64,59,55,50,45,40];$('tuning').value=tuning.join(',');activeBar=score.masterBars[0];analysis=keyForBar(activeBar);selected=[];pinned=[];pinnedBeat=null;geometry=[];redrawInstruments();setSelection([]);api.renderScore(score,[trackIndex]);renderProjections();status((score.title||'Untitled')+' · '+(track.name||'Part '+(trackIndex+1))+' · '+score.masterBars.length+' measures · '+notes.length+' pitched notes')}
function loadScore(next){if(!next?.tracks?.length)throw Error('No score parts found');score=next;$('track').replaceChildren();score.tracks.forEach((t,i)=>{const o=document.createElement('option');o.value=i;o.textContent=t.name||'Part '+(i+1);$('track').append(o)});$('track').disabled=false;$('track').value='0';changeTrack()}
const EXAMPLE='<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Rhythm example</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>1</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type></note><note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration><type>eighth</type></note><note><pitch><step>B</step><octave>4</octave></pitch><duration>1</duration><type>eighth</type></note><note><rest/><duration>2</duration><type>quarter</type></note><note><pitch><step>D</step><octave>5</octave></pitch><duration>2</duration><type>quarter</type></note><note><chord/><pitch><step>B</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type></note></measure><measure number="2"><note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>3</duration><type>quarter</type><dot/></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>eighth</type></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><type>half</type></note></measure></part></score-partwise>';
function importBytes(bytes){return alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes)}
$('track').onchange=changeTrack;
$('key').onchange=$('mode').onchange=()=>{analysis=keyForBar(activeBar);redrawInstruments();setSelection(selected)};
$('tuning').onchange=()=>{const next=tuningForInput($('tuning').value);if(!next){$('tuning').setCustomValidity('Enter six integer MIDI pitches between 0 and 103');$('tuning').reportValidity();return}$('tuning').setCustomValidity('');tuning=next;drawGuitar();renderProjection('inferred-tab');highlight(selected)};
$('score').addEventListener('pointermove',e=>{if(e.pointerType!=='touch')scoreHit(e)});
$('score').addEventListener('click',e=>scoreHit(e,true));$('score').addEventListener('pointerleave',restoreSelection);
for(const id of ['piano','guitar']){const el=$(id);const hit=e=>{const target=e.target.closest('[data-midi]');return target?Number(target.dataset.midi):null};el.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const m=hit(e);if(m!==null)setSelection([m]);else restoreSelection()});el.addEventListener('pointerleave',restoreSelection);el.addEventListener('click',e=>{const m=hit(e);if(m!==null){pinned=[m];pinnedBeat=null;setSelection(pinned)}})}
$('file').disabled=true;
const scoreScales=new Map(),projectionApis=new Map(),projectionGeometry=new Map();
function drawProjectionHighlights(){
  const pitches=new Set(selected);
  for(const [id,items] of projectionGeometry){
    const overlay=$(id+'-overlay');overlay.replaceChildren();
    for(const {midi,box} of items){if(!pitches.has(midi))continue;const marker=document.createElement('div');marker.className='mark';Object.assign(marker.style,{left:(box.x-2)+'px',top:(box.y-2)+'px',width:(box.w+4)+'px',height:(box.h+4)+'px'});overlay.append(marker)}
  }
}
function renderProjection(id){
  const instance=projectionApis.get(id);if(!score||!instance)return;
  try{
    projectionGeometry.set(id,[]);$(id+'-overlay').replaceChildren();
    const result=buildProjection(alphaTab.model,score,trackIndex,id,tuning,instance.settings);
    $(id+'-notice').textContent=result.notice;
    $(id+'-score').hidden=!result.score;
    if(result.score)instance.renderScore(result.score,[0]);
  }catch(e){$(id+'-score').hidden=true;$(id+'-notice').textContent='Projection unavailable: '+(e?.message??String(e))}
}
function renderProjections(){for(const id of PROJECTION_VIEWS)renderProjection(id)}
function initProjection(id){
  const container=$(id+'-score');
  try{
    const instance=new alphaTab.AlphaTabApi(container,{core:{engine:'svg',fontDirectory:BASE+'font/',useWorkers:false,enableLazyLoading:false,includeNoteBounds:true},display:{scale:scoreScales.get(id)??1},notation:{rhythmMode:2},player:{enablePlayer:false}});
    projectionApis.set(id,instance);
    instance.postRenderFinished.on(()=>{projectionGeometry.set(id,geometryFor(instance));drawProjectionHighlights()});
    instance.error.on(e=>{$(id+'-notice').textContent='Engraving error: '+(e?.message??String(e))});
    container.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')scoreHit(e,false,instance,container)});
    container.addEventListener('click',e=>scoreHit(e,true,instance,container));
    container.addEventListener('pointerleave',restoreSelection);
  }catch(e){$(id+'-notice').textContent='Could not initialize notation view: '+(e?.message??String(e))}
}
await setupPanels({onScoreScale(id,scale){if(scoreScales.get(id)===scale)return;scoreScales.set(id,scale);const instance=id==='notation'?api:projectionApis.get(id);if(instance){instance.settings.display.scale=scale;instance.updateSettings();if(score&&!(id!=='notation'&&$(id+'-score').hidden))instance.render()}}});
try{
  alphaTab=await import(BASE+'alphaTab.min.mjs');
  api=new alphaTab.AlphaTabApi($('score'),{core:{engine:'svg',fontDirectory:BASE+'font/',useWorkers:false,enableLazyLoading:false,includeNoteBounds:true},display:{scale:scoreScales.get('notation')??1},player:{enablePlayer:false}});
  api.postRenderFinished.on(collectGeometry);
  for(const id of PROJECTION_VIEWS)initProjection(id);
  api.error.on(e=>status('Notation engine: '+(e?.message??String(e)),true));
  $('file').disabled=false;$('example').disabled=false;
  $('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;const id=++requestId;status('Reading '+f.name+'…');try{if(f.size>20*1024*1024)throw Error('File exceeds the 20 MiB prototype limit');const bytes=new Uint8Array(await f.arrayBuffer());if(id!==requestId)return;const next=/\.(alphatex|atex)$/i.test(f.name)?alphaTab.importer.ScoreLoader.loadAlphaTex(new TextDecoder().decode(bytes)):importBytes(bytes);loadScore(next)}catch(e){status('Import failed: '+(e?.message??String(e)),true)}};
  $('example').onclick=()=>{++requestId;try{loadScore(importBytes(new TextEncoder().encode(EXAMPLE)))}catch(e){status('Example failed: '+(e?.message??String(e)),true)}};
  status('Ready. Select a local file or load the example.');redrawInstruments();
}catch(e){status('Could not initialize alphaTab: '+(e?.message??String(e)),true)}