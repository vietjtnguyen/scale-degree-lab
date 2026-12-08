import {paintStaffLanes} from './staff-lanes.mjs?v=20261207-lanes';
import {scoreGeometry,hitScore} from './score-hit-testing.mjs?v=20261206-note-names';
import {scoreNoteName,sourceNoteName,placeNoteLabels,isNoteNameShortcut} from './note-labels.mjs?v=20261206-linked-note-names';
import {buildProjection,PROJECTION_VIEWS} from './score-projections.mjs?v=20261207-staff-keys';
import {setupPanels} from './panels.mjs?v=20261207-staff-keys';
import {chordTimeline,chordAtBeat,interpretChord} from './harmony.mjs?v=20261206-transpose-input';
import {readSettings,writeSettings,readImport,writeImport,forgetImport,restorePart} from './workspace-storage.mjs';
const BASE='https://cdn.jsdelivr.net/npm/@coderline/alphatab@1.9.0/dist/';
const $=id=>document.getElementById(id);
import {mod,COLORS,STEPS,LETTERS,NATURAL,TONICS,MINOR,ROOTS,makeKey,degree,pitchName,color,tuningForInput,transposePitch,transposeRange,scoreKey,analysisKey,diatonicFill} from './theory.mjs?v=20261206-transpose-input';
$('transpose').value='0';
$('open-import').onclick=()=>$('import-dialog').showModal();
$('open-layout').onclick=()=>$('layout-dialog').showModal();
$('open-tuning-fallback').onclick=()=>$('guitar-tuning-dialog').showModal();
for(const root of ROOTS){const o=document.createElement('option');o.value=root;o.textContent=root;$('key').append(o)}
// alphaTab owns the imported musical model and layout; the lab owns only
// selection, harmonic analysis, and projections of sounding pitches.
let alphaTab,api,score=null,trackIndex=0,activeBar=null,selected=[],pinned=[],pinnedBeat=null,tuning=[64,59,55,50,45,40],geometry=null,analysis=makeKey('C','major'),pitchRange=[40,84],requestId=0;
let semitones=0,transpositionLimits={min:-127,max:127},tonal=null,tonalFailed=false,chords=[],contextBeat=null,pinnedChord=null,chordHover=null;
let savedSettings=readSettings(),scoreId=null;
const viewSettings=['note-names','diatonic-colors','harmony','key','mode'];
function restoreViewSettings(){
  for(const id of viewSettings){
    const el=$(id),value=savedSettings.views?.[id];
    if(el.type==='checkbox'&&typeof value==='boolean')el.checked=value;
    else if(el.tagName==='SELECT'&&[...el.options].some(o=>o.value===value))el.value=value;
  }
}
function saveSettings(){
  const views=Object.fromEntries(viewSettings.map(id=>[$(id).id,$(id).type==='checkbox'?$(id).checked:$(id).value]));
  savedSettings={views,score:scoreId?{id:scoreId,part:trackIndex,semitones,tuning:tuning.join(',')}:savedSettings.score};
  if(!writeSettings(savedSettings))$('storage-status').textContent='Settings could not be saved in this browser.';
}
restoreViewSettings();
const chordCache=new Map();let activeChord=null,sourceChordNames=new WeakMap();
const projectedSources=new Map();let labelEvents=new WeakMap();
function status(message,error=false){for(const id of ['status','import-status']){const el=$(id);el.textContent=message;el.title=message;el.classList.toggle('error',error)}}
function pitchInView(note,source){const midi=sounding(note);return midi===null?null:source?transposePitch(midi,semitones):midi}
function writtenChord(event){
  if(!event)return null;
  if(!chordCache.has(event))chordCache.set(event,interpretChord(event,semitones,tonal));
  return chordCache.get(event);
}
function harmonyEnabled(){return $('harmony').checked}
function updateHarmony(){
  const enabled=harmonyEnabled();
  const event=enabled?(chordHover??pinnedChord??chordAtBeat(chords,contextBeat)):null;
  activeChord=writtenChord(event);
  const message=!activeChord?(!enabled?'Harmony off':'No chord at this position'):
    activeChord.name+(activeChord.notes.length?' · '+activeChord.notes.join(' '):
      activeChord.kind==='diagram'?' · imported voicing':activeChord.kind==='none'?' · no chord':
      tonalFailed?' · chord library unavailable':!tonal?' · loading chord library':' · unrecognized chord');
  $('chord-readout').textContent=message;
  $('chord-readout').title=message;
  $('pin-chord').disabled=!enabled||!event;
  $('pin-chord').textContent=pinnedChord?'Unpin':'Pin';
  for(const label of document.querySelectorAll('.chord-symbol'))label.setAttribute('aria-disabled',String(!enabled));
  for(const id of ['piano','guitar']){
    const el=$(id),pcs=new Set(activeChord?.pcs??[]);
    el.classList.toggle('harmony-active',pcs.size>0);
    for(const element of el.querySelectorAll('[data-midi],[data-label-midi]')){
      const pc=mod(Number(element.dataset.midi??element.dataset.labelMidi),12);
      element.classList.toggle('chord-tone',pcs.has(pc));
      element.classList.toggle('chord-root',pcs.has(pc)&&pc===activeChord?.root);
    }
  }
}
function chooseChord(event){
  pinnedChord=event;chordHover=null;
  updateHarmony();
}
function updatePitchRange(){
  const notes=trackNotes(score?.tracks?.[trackIndex]).map(n=>n.midi+semitones);
  const low=notes.reduce((a,b)=>Math.min(a,b),48),high=notes.reduce((a,b)=>Math.max(a,b),84);
  pitchRange=[Math.max(0,low-mod(low,12)),Math.min(127,high)];
}
function updateChordCache(){chordCache.clear();updateHarmony()}

function analysisForMeasure(index){
  const b=score?.tracks?.[trackIndex]?.staves?.[0]?.bars?.[index];
  return analysisKey(scoreKey(b?.keySignature,b?.keySignatureType,semitones),$('key').value,$('mode').value);
}
function keyForBar(bar){
  const index=bar?.index??0;
  const b=score?.tracks?.[trackIndex]?.staves?.[0]?.bars?.[index];
  const original=scoreKey(b?.keySignature,b?.keySignatureType);
  const followed=scoreKey(b?.keySignature,b?.keySignatureType,semitones);
  // Always update both auto-option labels, including when only one (or
  // neither) setting is following the score. Show both tonics if shifted.
  const tonic=followed.root.replace('b','♭').replace('#','♯');
  const originalTonic=original.root.replace('b','♭').replace('#','♯');
  const tonicLabel=b?(originalTonic===tonic?tonic:originalTonic+' → '+tonic):tonic+' default';
  const modeLabel=(original.mode==='minor'?'Minor':'Major')+(b?'':' default');
  for(const [id,label] of [['key',tonicLabel],['mode',modeLabel]]){
    const option=$(id).options[0],text='Follow score ('+label+')';
    if(option.textContent!==text)option.textContent=text;
  }
  return analysisKey(followed,$('key').value,$('mode').value);
}
function colorsEnabled(){return $('diatonic-colors').checked}
function noteFill(midi,neutral){return diatonicFill(midi,analysis,colorsEnabled(),neutral)}

function sounding(note){const value=note?.realValue;return Number.isInteger(value)&&value>=0&&value<=127&&!note?.isPercussion?value:null}
function trackNotes(track){const result=[];for(const staff of track?.staves??[]){for(const bar of staff.bars){for(const voice of bar.voices){for(const beat of voice.beats){for(const note of beat.notes){const midi=sounding(note);if(midi!==null)result.push({note,beat,bar:bar.masterBar,midi})}}}}}return result}
function svg(parent,tag,attrs={},label){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;parent.append(e);return e}
function setup(id,w,h){const p=$(id);p.replaceChildren();p.setAttribute('viewBox','0 0 '+w+' '+h);return p}
function drawLegend(){const el=$('legend');el.replaceChildren();for(const d of analysis.scale){const c=document.createElement('span');c.className='chip';c.style.background=colorsEnabled()?COLORS[d.degree-1]:'#f2f4f6';c.textContent=d.degree+' · '+d.name;el.append(c)}}
function drawPiano(){const [low,high]=pitchRange,white=[],black=[];let x=9;for(let m=low;m<=high;m++){if(NATURAL.includes(mod(m,12))){white.push({m,x});x+=28}else if(x>0)black.push({m,x:x-9})}const p=setup('piano',Math.max(x+9,28),112);for(const {m,x} of white){svg(p,'rect',{x,y:0,width:28,height:108,rx:2,stroke:'#8490a0',fill:noteFill(m,'#fff'),'data-midi':m});svg(p,'text',{x:x+14,y:100,'text-anchor':'middle','font-size':9,'pointer-events':'none','data-label-midi':m},pitchName(m,analysis));if(degree(m,analysis))svg(p,'text',{x:x+14,y:85,'text-anchor':'middle','font-size':10,'pointer-events':'none','data-label-midi':m},degree(m,analysis).degree)}for(const {m,x} of black){svg(p,'rect',{x,y:0,width:18,height:65,rx:2,stroke:'#263246',fill:noteFill(m,'#283345'),'data-midi':m,'data-dark-key':'true'});if(degree(m,analysis))svg(p,'text',{x:x+9,y:56,'text-anchor':'middle','font-size':9,'pointer-events':'none','data-label-midi':m,fill:colorsEnabled()?'#182336':'#fff',class:colorsEnabled()?'':'dark-key-label'},degree(m,analysis).degree)}}
function drawGuitar(){
  const width=1000,height=183,first=64,last=979,step=(last-first)/18;
  const left=first-step/2,right=998,p=setup('guitar',width,height);
  for(let f=0;f<=18;f++){
    const x=first+f*step,boundary=x-step/2;
    svg(p,'text',{x,y:13,'font-size':13,'font-weight':600,'text-anchor':'middle'},f);
    svg(p,'line',{x1:boundary,x2:boundary,y1:18,y2:181,stroke:'#b5a899','stroke-width':f===1?3:1});
  }
  svg(p,'line',{x1:right,x2:right,y1:18,y2:181,stroke:'#b5a899'});
  for(let s=0;s<6;s++){
    const y=31+s*27;
    svg(p,'text',{x:left-5,y,'font-size':13,'font-weight':500,'text-anchor':'end','dominant-baseline':'central'},pitchName(tuning[s],analysis));
    svg(p,'line',{x1:left,x2:right,y1:y,y2:y,stroke:'#9c8c7a'});
    for(let f=0;f<=18;f++){
      const m=tuning[s]+f,x=first+f*step,d=degree(m,analysis);
      svg(p,'ellipse',{cx:x,cy:y,rx:17,ry:11.5,fill:noteFill(m,'#eee9e1'),stroke:'#9b9b9b','data-midi':m});
      svg(p,'text',{x,y,'text-anchor':'middle','dominant-baseline':'central','font-size':15,'font-weight':600,'pointer-events':'none','data-label-midi':m},d?.degree??'·');
    }
  }
}
function redrawInstruments(){drawLegend();drawPiano();drawGuitar();highlight(selected)}
function drawScoreHighlights(overlay,items,source=false,tablature=false){
  const pitches=new Set(selected),labels=[];
  overlay.replaceChildren();
  for(const {midi,box,beat,note} of items?.notes??[]){
    if(!pitches.has(midi))continue;
    const marker=document.createElement('div');marker.className='mark';
    Object.assign(marker.style,{left:(box.x-2)+'px',top:(box.y-2)+'px',width:(box.w+4)+'px',height:(box.h+4)+'px'});
    overlay.append(marker);
    if($('note-names').checked){
      const bar=beat?.voice?.bar;
      const tab=tablature||(source&&bar?.staff?.showStandardNotation===false);
      const projectionBar=score?.tracks?.[trackIndex]?.staves?.[0]?.bars?.[bar?.index]??bar;
      const name=source?sourceNoteName(note,bar,midi,semitones,tab,projectionBar):scoreNoteName(note,bar,midi,tab);
      labels.push({box,name});
    }
  }
  for(const {name,x,y,w,h} of placeNoteLabels(labels,overlay.clientWidth)){
    const label=document.createElement('span');label.className='note-name';label.textContent=name;
    Object.assign(label.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    overlay.append(label);
  }
}
function redrawScoreHighlights(){
  drawScoreHighlights($('overlay'),geometry,true);
  drawProjectionHighlights();
}
function highlight(values){selected=[...new Set(values)];const pitches=new Set(selected);for(const e of document.querySelectorAll('.instrument [data-midi],.instrument [data-label-midi]'))e.classList.toggle('linked',pitches.has(Number(e.dataset.midi??e.dataset.labelMidi)));updateHarmony();redrawScoreHighlights()}
function setSelection(values,beat=null){if(beat)contextBeat=beat;if(beat?.voice?.bar?.masterBar)activeBar=score?.masterBars?.[beat.voice.bar.masterBar.index]??beat.voice.bar.masterBar;const k=keyForBar(activeBar);const changed=k.root!==analysis.root||k.mode!==analysis.mode;analysis=k;selected=values;if(changed)redrawInstruments();else highlight(values);$('readout').textContent=values.length?values.map(m=>pitchName(m,analysis)+(degree(m,analysis)?' · '+degree(m,analysis).degree:' · chromatic')).join(' / '):'Hover or tap a note';const details=[analysis.root+' '+analysis.mode];if(activeBar)details.push('Measure '+(activeBar.index+1));if(beat){details.push('Duration: '+beat.duration+(beat.dots?' · dots '+beat.dots:''));if(beat.tupletNumerator>1)details.push('Tuplet '+beat.tupletNumerator+':'+beat.tupletDenominator)}$('detail').textContent=details.join(' · ');$('readout').title=$('readout').textContent}
function restoreSelection(){chordHover=null;setSelection(pinned,pinnedBeat)}
function geometryFor(instance,source=false){
  return scoreGeometry(instance.boundsLookup??instance.renderer?.boundsLookup,note=>pitchInView(note,source));
}
// alphaTab's SVG chord names are text. Decorate matching, geometrically
// associated chord labels after rendering. The harmony toggle and beat
// tracking also work when a notation engine renders labels as paths.
function labelChords(instance,container,source){
  const lookup=instance.boundsLookup??instance.renderer?.boundsLookup;
  if(!lookup?.findBeat||!container.clientWidth)return;
  const candidates=new Map(),rect=container.getBoundingClientRect();
  const lookupBeat=source?null:projectedSources.get(instance);
  if(!source&&!lookupBeat)return;
  const add=(beat,event)=>{
    if(!event)return;
    const bounds=lookup.findBeat(beat);
    for(const b of Array.isArray(bounds)?bounds:bounds?[bounds]:[]){
      const box=b.realBounds??b.visualBounds;
      if(!box)continue;
      const name=source?event.name:writtenChord(event)?.name;
      if(!name)continue;
      if(!candidates.has(name))candidates.set(name,[]);
      candidates.get(name).push({event,x:b.onNotesX??box.x,y:box.y,box});
    }
  };
  if(source){for(const event of chords)add(event.beat,event)}
  else for(const staff of instance.score?.tracks?.[0]?.staves??[])
    for(const bar of staff.bars)for(const voice of bar.voices)for(const beat of voice.beats){
      const input=lookupBeat.get(beat);if(input?.chord)add(beat,sourceChordNames.get(input));
    }
  for(const text of container.querySelectorAll('svg text')){
    const name=text.textContent.trim(),group=candidates.get(name);if(!group)continue;
    const box=text.getBoundingClientRect(),x=box.left-rect.left,y=box.top-rect.top;
    let best=null,distance=Infinity;
    for(const c of group){const dx=Math.abs(x-c.x),dy=Math.abs(y-c.y);const d=dx+dy*2;if(dx<Math.max(50,c.box.w)&&dy<150&&d<distance){best=c;distance=d}}
    if(!best)continue;
    labelEvents.set(text,best.event);text.classList.add('chord-symbol');text.setAttribute('tabindex','0');text.setAttribute('role','button');text.setAttribute('aria-label','Pin '+name);text.setAttribute('aria-disabled',String(!harmonyEnabled()));
    text.onkeydown=e=>{if(harmonyEnabled()&&(e.key==='Enter'||e.key===' ')){e.preventDefault();chooseChord(best.event);setSelection([],best.event.beat)}};
  }
}
function drawStaffLanes(instance,container,source=false){
  if(!instance)return;
  paintStaffLanes(container,instance.boundsLookup??instance.renderer?.boundsLookup,analysisForMeasure,{enabled:colorsEnabled(),semitones:source?semitones:0});
}
function redrawStaffLanes(){
  drawStaffLanes(api,$('score'),true);
  for(const id of ['grand','gstaff'])drawStaffLanes(projectionApis.get(id),$(id+'-score'));
}
function watchStaffLanes(instance,container,source=false){
  let pending=0;
  const observer=new ResizeObserver(()=>{cancelAnimationFrame(pending);pending=requestAnimationFrame(()=>drawStaffLanes(instance,container,source))});
  observer.observe(container);
}
function collectGeometry(){geometry=geometryFor(api,true);labelChords(api,$('score'),true);drawStaffLanes(api,$('score'),true);highlight(selected)}

function scoreHit(e,pin=false,instance=api,container=$('score')){
  if(harmonyEnabled()){
    const target=e.target.closest?.('text'),event=target&&labelEvents.get(target);
    if(event){
      if(pin){chooseChord(event);pinned=[];pinnedBeat=event.beat}else chordHover=event;
      setSelection([],event.beat);return;
    }
  }
  chordHover=null;
  const source=instance===api;
  const rect=container.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const id=container.id.replace(/-score$/,'');
  const hit=hitScore(source?geometry:projectionGeometry.get(id),x,y);
  if(!hit){if(!pin)restoreSelection();return}
  const {beat,midi}=hit;
  const sourceBeat=source?beat:projectedSources.get(instance)?.get(beat);
  if(!sourceBeat){if(!pin)restoreSelection();return}
  const values=midi!==null?[midi]:(beat.notes??[]).map(n=>pitchInView(n,source)).filter(m=>m!==null);
  if(pin){pinned=values;pinnedBeat=sourceBeat}
  setSelection(values,sourceBeat);
  if(source&&semitones&&values.length){
    const original=values.map(m=>pitchName(m-semitones,makeKey('C','major'))).join(' / ');
    $('detail').textContent+=' · source '+original+' → derived';
  }
}
function changeTrack(restoredTuning=null){if(!score)return;trackIndex=Number($('track').value);const track=score.tracks[trackIndex];if(!track)return;const notes=trackNotes(track);transpositionLimits=transposeRange(notes.map(n=>n.midi));$('transpose').min=String(transpositionLimits.min);$('transpose').max=String(transpositionLimits.max);if(!Number.isInteger(semitones)||semitones<transpositionLimits.min||semitones>transpositionLimits.max)semitones=0;$('transpose').value=String(semitones);$('source-offset').hidden=!semitones;updatePitchRange();const sourceTuning=track.staves.find(s=>s.tuning?.length===6)?.tuning;tuning=tuningForInput(restoredTuning??'')??(sourceTuning?tuningForInput(Array.from(sourceTuning).join(',')):null)??[64,59,55,50,45,40];$('tuning').value=tuning.join(',');activeBar=score.masterBars[0];analysis=keyForBar(activeBar);selected=[];pinned=[];pinnedBeat=null;geometry=null;
  chords=chordTimeline(track);sourceChordNames=new WeakMap();labelEvents=new WeakMap();
  for(const event of chords)sourceChordNames.set(event.beat,event);
  // Deduplicated cross-staff annotations still resolve by their own symbol.
  for(const staff of track.staves)for(const bar of staff.bars)for(const voice of bar.voices)for(const beat of voice.beats){
    if(beat.chord&&!sourceChordNames.has(beat)){const event=chordAtBeat(chords,beat);if(event?.name===beat.chord.name)sourceChordNames.set(beat,event)}
  }
  contextBeat=track.staves[0]?.bars[0]?.voices[0]?.beats[0]??null;pinnedChord=null;chordHover=null;
  chordCache.clear();redrawInstruments();setSelection([]);api.renderScore(score,[trackIndex]);renderProjections();status((score.title||'Untitled')+' · '+(track.name||'Part '+(trackIndex+1))+' · '+score.masterBars.length+' measures · '+notes.length+' pitched notes');saveSettings()}
function loadScore(next,id,restore=false){if(!next?.tracks?.length)throw Error('No score parts found');score=next;scoreId=id;const part=restore?restorePart(savedSettings.score,id,next.tracks.length):{part:0,semitones:0,tuning:null};semitones=part.semitones;$('transpose').disabled=false;$('track').replaceChildren();score.tracks.forEach((t,i)=>{const o=document.createElement('option');o.value=i;o.textContent=t.name||'Part '+(i+1);$('track').append(o)});$('track').disabled=false;$('track').value=String(part.part);changeTrack(part.tuning)}
const EXAMPLE='<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Rhythm example</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>1</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><harmony><root><root-step>G</root-step></root><kind>major-seventh</kind></harmony><note><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type></note><note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration><type>eighth</type></note><note><pitch><step>B</step><octave>4</octave></pitch><duration>1</duration><type>eighth</type></note><note><rest/><duration>2</duration><type>quarter</type></note><note><pitch><step>D</step><octave>5</octave></pitch><duration>2</duration><type>quarter</type></note><note><chord/><pitch><step>B</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type></note></measure><measure number="2"><harmony><root><root-step>D</root-step></root><kind>dominant</kind></harmony><note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>3</duration><type>quarter</type><dot/></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>eighth</type></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><type>half</type></note></measure></part></score-partwise>';
function importBytes(bytes){return alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes)}
$('track').onchange=()=>changeTrack();
$('key').onchange=$('mode').onchange=()=>{analysis=keyForBar(activeBar);redrawInstruments();redrawStaffLanes();setSelection(selected);saveSettings()};
$('diatonic-colors').onchange=()=>{redrawInstruments();redrawStaffLanes();saveSettings()};
$('note-names').onchange=()=>{redrawScoreHighlights();saveSettings()};
document.addEventListener('keydown',event=>{
  if(!isNoteNameShortcut(event,!!document.querySelector('dialog[open]')))return;
  event.preventDefault();
  $('note-names').checked=!$('note-names').checked;
  redrawScoreHighlights();saveSettings();
});
$('harmony').onchange=()=>{chordHover=null;updateHarmony();saveSettings()};
$('pin-chord').onclick=()=>{if(pinnedChord)chooseChord(null);else chooseChord(chordHover??chordAtBeat(chords,contextBeat))};
$('transpose').onchange=()=>{
  if(!score)return;
  const next=$('transpose').valueAsNumber;
  if(!Number.isInteger(next)||next<transpositionLimits.min||next>transpositionLimits.max){
    $('transpose').value=String(semitones);
    status('Enter a whole number of semitones from '+transpositionLimits.min+' to '+transpositionLimits.max+' for this part.',true);return;
  }
  $('transpose').value=String(next);
  if(next===semitones)return;
  semitones=next;$('source-offset').hidden=!semitones;selected=[];pinned=[];pinnedBeat=null;chordHover=null;
  updatePitchRange();analysis=keyForBar(activeBar);updateChordCache();
  redrawInstruments();setSelection([]);collectGeometry();renderProjections();
  saveSettings();status((score.title||'Untitled')+' · derived views '+(semitones>0?'+':'')+semitones+' semitones · source unchanged');
};
$('transpose').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}});
$('tuning').onchange=()=>{const next=tuningForInput($('tuning').value);if(!next){$('tuning').setCustomValidity('Enter six integer MIDI pitches between 0 and 103');$('tuning').reportValidity();return}$('tuning').setCustomValidity('');tuning=next;drawGuitar();renderProjection('inferred-tab');highlight(selected);saveSettings()};
$('score').addEventListener('pointermove',e=>{if(e.pointerType!=='touch')scoreHit(e)});
$('score').addEventListener('click',e=>scoreHit(e,true));$('score').addEventListener('pointerleave',restoreSelection);
for(const id of ['piano','guitar']){const el=$(id);const hit=e=>{const target=e.target.closest('[data-midi]');return target?Number(target.dataset.midi):null};el.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const m=hit(e);if(m!==null)setSelection([m]);else restoreSelection()});el.addEventListener('pointerleave',restoreSelection);el.addEventListener('click',e=>{const m=hit(e);if(m!==null){pinned=[m];pinnedBeat=null;setSelection(pinned)}})}
$('file').disabled=true;
const staffSignatures=new Map(),scoreScales=new Map(),projectionApis=new Map(),projectionGeometry=new Map();
function drawProjectionHighlights(){
  for(const [id,items] of projectionGeometry)
    drawScoreHighlights($(id+'-overlay'),items,false,id==='inferred-tab');
}
function renderProjection(id){
  const instance=projectionApis.get(id);if(!score||!instance)return;
  try{
    projectionGeometry.delete(id);$(id+'-overlay').replaceChildren();
    const result=buildProjection(alphaTab.model,score,trackIndex,id,tuning,instance.settings,18,{
      semitones,keySignature:staffSignatures.get(id),chordName:beat=>{
        const event=sourceChordNames.get(beat);
        if(!event)return null;
        const chord=writtenChord(event);
        // A name we cannot transpose must never masquerade as transposed harmony.
        return semitones&&chord?.kind!=='symbol'&&chord?.kind!=='none'?null:chord?.name;
      }
    });projectedSources.set(instance,result.sourceBeats);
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
    instance.postRenderFinished.on(()=>{projectionGeometry.set(id,geometryFor(instance));labelChords(instance,container,false);if(id!=='inferred-tab')drawStaffLanes(instance,container);drawProjectionHighlights()});
    if(id!=='inferred-tab')watchStaffLanes(instance,container);
    instance.error.on(e=>{$(id+'-notice').textContent='Engraving error: '+(e?.message??String(e))});
    container.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')scoreHit(e,false,instance,container)});
    container.addEventListener('click',e=>scoreHit(e,true,instance,container));
    container.addEventListener('pointerleave',restoreSelection);
  }catch(e){$(id+'-notice').textContent='Could not initialize notation view: '+(e?.message??String(e))}
}
// Optional theory library: notation and individual notes remain usable if this CDN fails.
import('https://cdn.jsdelivr.net/npm/tonal@6.4.3/+esm').then(module=>{
  if(!module.Chord?.get||!module.Note?.chroma||!module.Interval?.fromSemitones)throw Error('Tonal exports unavailable');
  tonal=module;updateChordCache();if(score)renderProjections();
}).catch(()=>{tonalFailed=true;updateChordCache()});
await setupPanels({onStaffKey(id,fifths){if(staffSignatures.get(id)===fifths)return;staffSignatures.set(id,fifths);renderProjection(id)},onScoreScale(id,scale){if(scoreScales.get(id)===scale)return;scoreScales.set(id,scale);const instance=id==='notation'?api:projectionApis.get(id);if(instance){instance.settings.display.scale=scale;instance.updateSettings();if(score&&!(id!=='notation'&&$(id+'-score').hidden))instance.render()}}});
try{
  alphaTab=await import(BASE+'alphaTab.min.mjs');
  api=new alphaTab.AlphaTabApi($('score'),{core:{engine:'svg',fontDirectory:BASE+'font/',useWorkers:false,enableLazyLoading:false,includeNoteBounds:true},display:{scale:scoreScales.get('notation')??1},player:{enablePlayer:false}});
  api.postRenderFinished.on(collectGeometry);
  watchStaffLanes(api,$('score'),true);
  for(const id of PROJECTION_VIEWS)initProjection(id);
  api.error.on(e=>status('Notation engine: '+(e?.message??String(e)),true));
  const parseRecord=record=>/\.(alphatex|atex)$/i.test(record.name)?alphaTab.importer.ScoreLoader.loadAlphaTex(new TextDecoder().decode(record.bytes)):importBytes(record.bytes);
  let storageQueue=Promise.resolve();
  function queueStorage(operation){const pending=storageQueue.then(operation);storageQueue=pending.catch(()=>{});return pending}
  async function remember(record){
    try{await queueStorage(()=>writeImport(record));if(scoreId===record.id){$('storage-status').textContent='Saved locally: '+record.name;$('forget-score').disabled=false}}
    catch(e){$('storage-status').textContent='Score could not be saved locally: '+(e?.message??String(e))}
  }
  async function importRecord(name,bytes,request){
    if(request!==requestId)return;
    const record={id:crypto.randomUUID(),name,bytes};
    loadScore(parseRecord(record),record.id);$('import-dialog').close();
    await remember(record);
  }
  $('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;$('file').value='';const id=++requestId;status('Reading '+f.name+'…');try{if(f.size>20*1024*1024)throw Error('File exceeds the 20 MiB prototype limit');await importRecord(f.name,new Uint8Array(await f.arrayBuffer()),id)}catch(e){status('Import failed: '+(e?.message??String(e)),true)}};
  $('example').onclick=async()=>{const id=++requestId;try{await importRecord('Rhythm example.musicxml',new TextEncoder().encode(EXAMPLE),id)}catch(e){status('Example failed: '+(e?.message??String(e)),true)}};
  $('forget-score').onclick=async()=>{
    try{const id=scoreId;await queueStorage(forgetImport);if(scoreId===id){scoreId=null;delete savedSettings.score;saveSettings();$('forget-score').disabled=true;$('storage-status').textContent='Saved score forgotten. The current score remains open until reload.'}}
    catch(e){$('storage-status').textContent='Could not forget the saved score: '+(e?.message??String(e))}
  };
  status('Ready. Select a local file or load the example.');analysis=keyForBar(null);redrawInstruments();
  try{
    const record=await readImport();
    if(record){
      $('forget-score').disabled=false;
      loadScore(parseRecord(record),record.id,true);
      $('storage-status').textContent='Restored locally: '+record.name;
    }
  }catch(e){$('storage-status').textContent='Saved score could not be restored: '+(e?.message??String(e))}
  $('file').disabled=false;$('example').disabled=false;
}catch(e){status('Could not initialize alphaTab: '+(e?.message??String(e)),true)}
