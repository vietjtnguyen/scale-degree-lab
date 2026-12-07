import {instrumentSize} from './panel-sizing.mjs';
import {MODE_LABELS,modalSignatures,modalSignature,modalTonicForMode} from './theory.mjs?v=20261207-staff-keys';
// Dockview owns layout, resizing, drag/drop and serialization.
// Each current view is a singleton: move its DOM, never clone its renderer.
const CDN='https://cdn.jsdelivr.net/npm/dockview@8.8.2/';
const STORAGE='scale-degree-lab.dock.v1',STAFF_STORAGE='scale-degree-lab.staff-keys.v1';
const VIEWS={notation:'Source score',grand:'Grand staff',gstaff:'Guitar staff', 'inferred-tab':'Inferred tab',piano:'Piano',guitar:'Guitar fretboard'};
const isScoreView=v=>v!=='piano'&&v!=='guitar';
const ZOOMS=[50,75,100,125,150,200];
const $=id=>document.getElementById(id);
const validView=v=>Object.prototype.hasOwnProperty.call(VIEWS,v);
const validZoom=z=>ZOOMS.includes(Number(z))?Number(z):100;
export async function setupPanels({onScoreScale,onStaffKey}){
  const host=$('dock'),parking=$('view-parking'),toolbar=$('panel-toolbar');
  const views=new Map(Object.keys(VIEWS).map(v=>[v,$('view-'+v)]));
  const panels=new Map(),staffKeys=new Map();
  const isStaff=v=>v==='grand'||v==='gstaff';
  const defaultKey=()=>({mode:'auto',tonic:'C'});
  const keyFor=v=>staffKeys.get(v)??defaultKey();
  const normalizeKey=key=>Object.hasOwn(MODE_LABELS,key?.mode)?{mode:key.mode,tonic:modalTonicForMode(key.tonic??'C',key.mode)}:defaultKey();
  function staffKeyControls(onChange){
    const element=document.createElement('div');element.className='staff-key-controls';
    const label=document.createElement('span');label.textContent='Signature';
    const mode=document.createElement('select');mode.setAttribute('aria-label','Staff signature mode');mode.title='Choose the diatonic mode for the written key signature (not analysis or transposition)';
    mode.add(new Option('Follow score','auto'));
    for(const [value,name] of Object.entries(MODE_LABELS))mode.add(new Option(name,value));
    const tonic=document.createElement('select');tonic.setAttribute('aria-label','Staff signature tonic');
    const summary=document.createElement('span');summary.className='signature-summary';
    const pretty=s=>s.replace('b','♭').replace('#','♯');
    function update(key){
      mode.value=key.mode;tonic.replaceChildren();tonic.disabled=key.mode==='auto';
      if(tonic.disabled){tonic.add(new Option('—',''));summary.textContent='';return}
      for(const item of modalSignatures(key.mode))tonic.add(new Option(pretty(item.tonic),item.tonic));
      tonic.value=key.tonic;const sig=modalSignature(key.tonic,key.mode);
      summary.textContent=pretty(sig.major)+' major · '+(sig.fifths===0?'0':Math.abs(sig.fifths)+(sig.fifths<0?'♭':'♯'));
      summary.title='Relative major and number of accidentals in the written key signature';
    }
    mode.onchange=()=>onChange(normalizeKey({mode:mode.value,tonic:tonic.value||'C'}));
    tonic.onchange=()=>onChange(normalizeKey({mode:mode.value,tonic:tonic.value}));
    element.append(label,mode,tonic,summary);return {element,update};
  }
  function setStaffKey(view,key){
    staffKeys.set(view,key);onStaffKey(view,modalSignature(key.tonic,key.mode)?.fifths??null);
    try{localStorage.setItem(STAFF_STORAGE,JSON.stringify(Object.fromEntries(staffKeys)))}catch{}
  }
  try{const saved=JSON.parse(localStorage.getItem(STAFF_STORAGE));for(const view of ['grand','gstaff'])if(saved?.[view])setStaffKey(view,normalizeKey(saved[view]))}catch{}
  let api,restoring=false,serial=0;
  const announce=message=>{$('layout-status').textContent=message};
  const save=()=>{if(!restoring&&api){try{localStorage.setItem(STORAGE,JSON.stringify(api.toJSON()))}catch{announce('Layout storage unavailable; changes still work.')}}};
  function refreshAdd(){
    const used=new Set([...panels.values()].map(p=>p.view));
    for(const option of $('add-view').options)option.disabled=used.has(option.value);
    const free=[...$('add-view').options].find(o=>!o.disabled);
    if(free)$('add-view').value=free.value;
    $('add-panel').disabled=!free;$('add-view').disabled=!free;
  }
  function updateControls(p){
    const isScore=isScoreView(p.view);
    p.fitControl.hidden=isScore;
    p.tuningButton.hidden=p.view!=='guitar';
    p.staffKey.element.hidden=!isStaff(p.view);
    if(isStaff(p.view))p.staffKey.update(keyFor(p.view));
    p.fitInput.checked=p.fit;
    p.zoomSelect.disabled=!isScore&&p.fit;
    p.zoomSelect.title=isScore?'Notation scale (staff reflows to panel width)':p.fit?'Turn off Fit to use a fixed zoom':'Fixed instrument zoom';
  }
  function applyScale(p){
    updateControls(p);
    if(isScoreView(p.view)){onScoreScale(p.view,p.zoom/100);return}
    const node=views.get(p.view),viewport=node.querySelector('.scroll'),svg=viewport?.querySelector('svg');
    if(!svg)return;
    const {width:w,height:h}=svg.viewBox.baseVal;
    const size=instrumentSize(w,h,viewport.clientWidth,viewport.clientHeight,p.fit,p.zoom/100);
    if(!size)return;
    svg.style.width=size.width+'px';svg.style.height=size.height+'px';
    svg.style.minWidth='0';svg.style.maxWidth='none';
    svg.setAttribute('preserveAspectRatio',p.fit?'none':'xMidYMid meet');
  }
  function observe(p){
    p.resizeObserver.disconnect();p.viewObserver.disconnect();
    if(isScoreView(p.view))return;
    const viewport=views.get(p.view).querySelector('.scroll');
    p.resizeObserver.observe(viewport);
    p.viewObserver.observe(viewport.querySelector('svg'),{attributes:true,attributeFilter:['viewBox']});
  }
  function parameters(p){return {view:p.view,zoom:p.zoom,fit:p.fit,...(isStaff(p.view)?{staffKey:keyFor(p.view)}:{})}}
  function mount(p){
    p.body.replaceChildren(views.get(p.view));
    p.select.value=p.view;p.zoomSelect.value=String(p.zoom);
    p.api.setTitle(VIEWS[p.view]);observe(p);applyScale(p);
  }
  function changeView(p,next){
    if(!validView(next)||next===p.view)return;
    const other=[...panels.values()].find(x=>x!==p&&x.view===next);
    const prev=p.view;
    // Park both before either is mounted, so swapping never destroys a view.
    parking.append(views.get(prev),views.get(next));
    p.view=next;
    if(other){other.view=prev;mount(other);other.api.updateParameters(parameters(other))}
    mount(p);p.api.updateParameters(parameters(p));
    refreshAdd();save();
  }
  class Panel{
    constructor(){
      this.element=document.createElement('div');this.element.className='lab-panel';
      const controls=document.createElement('div');controls.className='panel-controls';
      this.select=document.createElement('select');this.select.setAttribute('aria-label','Panel view');
      for(const [value,label] of Object.entries(VIEWS))this.select.add(new Option(label,value));
      this.zoomSelect=document.createElement('select');this.zoomSelect.setAttribute('aria-label','Panel zoom');
      for(const z of ZOOMS)this.zoomSelect.add(new Option(z+'%',String(z)));
      this.fitControl=document.createElement('label');this.fitControl.className='fit-control';this.fitControl.title='Fit the instrument to the available panel size';
      this.fitInput=document.createElement('input');this.fitInput.type='checkbox';this.fitInput.setAttribute('aria-label','Auto fit instrument');
      this.fitControl.append(this.fitInput,document.createTextNode('Fit'));
      const max=document.createElement('button');max.type='button';max.textContent='⛶';max.title='Maximize / restore';max.setAttribute('aria-label','Maximize or restore panel');
      this.tuningButton=document.createElement('button');this.tuningButton.type='button';this.tuningButton.className='tuning-button';
      this.tuningButton.textContent='Tuning…';this.tuningButton.title='Guitar tuning';this.tuningButton.setAttribute('aria-label','Guitar tuning');
      this.tuningButton.hidden=true;this.tuningButton.onclick=()=>$('guitar-tuning-dialog').showModal();
      this.staffKey=staffKeyControls(key=>{if(!isStaff(this.view))return;setStaffKey(this.view,key);this.staffKey.update(key);this.api.updateParameters(parameters(this));save()});
      controls.append(this.select,this.fitControl,this.zoomSelect,this.staffKey.element,this.tuningButton,max);
      this.body=document.createElement('div');this.body.className='panel-body';
      this.element.append(controls,this.body);
      this.resizeObserver=new ResizeObserver(()=>applyScale(this));
      this.viewObserver=new MutationObserver(()=>applyScale(this));
      this.select.onchange=()=>changeView(this,this.select.value);
      this.zoomSelect.onchange=()=>{this.zoom=validZoom(this.zoomSelect.value);applyScale(this);this.api.updateParameters(parameters(this));save()};
      this.fitInput.onchange=()=>{this.fit=this.fitInput.checked;applyScale(this);this.api.updateParameters(parameters(this));save()};
      max.onclick=()=>{if(this.api.isMaximized())this.api.exitMaximized();else this.api.maximize()};
    }
    init(params){
      this.api=params.api;this.id=this.api.id;
      const claimed=new Set([...panels.values()].map(p=>p.view));
      const wanted=params.params?.view;
      // Restore old layouts with a temporary placeholder; consolidate after fromJSON.
      if(wanted==='source-tab'){
        this.view=wanted;this.zoom=validZoom(params.params?.zoom);this.fit=params.params?.fit!==false;
        panels.set(this.id,this);this.body.textContent='Migrating source view…';return;
      }
      this.view=validView(wanted)&&!claimed.has(wanted)?wanted:Object.keys(VIEWS).find(v=>!claimed.has(v));
      if(!this.view)throw Error('No unused view for panel');
      this.zoom=validZoom(params.params?.zoom);
      this.fit=params.params?.fit!==false;
      if(isStaff(this.view)&&!staffKeys.has(this.view)&&params.params?.staffKey)setStaffKey(this.view,normalizeKey(params.params.staffKey));
      panels.set(this.id,this);mount(this);refreshAdd();
    }
    dispose(){
      this.resizeObserver.disconnect();this.viewObserver.disconnect();
      if(views.has(this.view)&&this.body.contains(views.get(this.view)))parking.append(views.get(this.view));
      panels.delete(this.id);refreshAdd();
    }
  }
  function add(view,direction='below',reference=api.activePanel){
    if(!validView(view)||[...panels.values()].some(p=>p.view===view))return;
    let id;do{id='view-'+(++serial)}while(api.getPanel(id));
    const position=reference?{referencePanel:reference.id,direction}:undefined;
    return api.addPanel({id,component:'music-view',title:VIEWS[view],params:{view,zoom:100,fit:true,...(isStaff(view)?{staffKey:keyFor(view)}:{})},renderer:'always',position});
  }
  function consolidateSource(){
    for(const p of [...panels.values()]){
      if(p.view!=='source-tab')continue;
      if([...panels.values()].some(x=>x.view==='notation')){
        api.removePanel(api.getPanel(p.id));
      }else{
        p.view='notation';mount(p);p.api.updateParameters(parameters(p));
      }
    }
  }
  function defaults(resetSignatures=false){
    restoring=true;
    try{
      api.clear();
      if(resetSignatures)for(const view of ['grand','gstaff'])setStaffKey(view,defaultKey());
      const notation=add('notation');
      if(matchMedia('(max-width:700px)').matches){
        for(const view of ['grand','gstaff','inferred-tab','piano','guitar'])add(view,'within',notation);notation.api.setActive();
      }else{
        for(const view of ['grand','gstaff','inferred-tab'])add(view,'within',notation);notation.api.setActive();
        const piano=add('piano','below',notation);add('guitar','right',piano);
      }
    }finally{restoring=false;refreshAdd();save()}
  }
  try{
    const css=document.createElement('link');css.rel='stylesheet';css.href=CDN+'dist/styles/dockview.css';
    const cssReady=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=()=>reject(Error('Dockview stylesheet unavailable'))});
    document.head.append(css);
    const [library]=await Promise.all([import(CDN+'+esm'),cssReady]);
    host.hidden=false;toolbar.hidden=false;parking.classList.add('parked');document.body.classList.add('docked');
    api=library.createDockview(host,{theme:library.themeLight,defaultRenderer:'always',createComponent:()=>new Panel()});
    restoring=true;
    let loaded=false;
    try{const raw=localStorage.getItem(STORAGE);if(raw){api.fromJSON(JSON.parse(raw));consolidateSource();loaded=true}}catch{announce('Saved layout could not be restored; using defaults.')}
    restoring=false;
    if(!loaded)defaults();
    api.onDidLayoutChange(save);
    $('add-panel').onclick=()=>{add($('add-view').value,$('dock-direction').value);refreshAdd();save()};
    $('reset-layout').onclick=()=>defaults(true);
    refreshAdd();save();
    $('open-layout').disabled=false;
    return api;
  }catch(e){
    restoring=true;
    try{api?.dispose()}catch{}
    for(const node of views.values()){parking.append(node);const svg=node.querySelector('.instrument');if(svg){svg.style.removeProperty('width');svg.style.removeProperty('height');svg.style.removeProperty('min-width');svg.style.removeProperty('max-width');svg.setAttribute('preserveAspectRatio','xMidYMid meet')}}
    for(const view of ['grand','gstaff']){const controls=staffKeyControls(key=>{setStaffKey(view,key);controls.update(key)});controls.update(keyFor(view));views.get(view).querySelector('h2').after(controls.element)}
    parking.classList.remove('parked');document.body.classList.remove('docked');host.hidden=true;toolbar.hidden=true;
    announce('Docking unavailable; using stacked views. '+(e?.message??String(e)));
    return null;
  }
}

