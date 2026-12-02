// Dockview owns layout, resizing, drag/drop and serialization.
// Each current view is a singleton: move its DOM, never clone its renderer.
const CDN='https://cdn.jsdelivr.net/npm/dockview@8.8.2/';
const STORAGE='scale-degree-lab.dock.v1';
const VIEWS={notation:'Imported notation',piano:'Piano',guitar:'Guitar fretboard'};
const ZOOMS=[50,75,100,125,150,200];
const $=id=>document.getElementById(id);
const validView=v=>Object.prototype.hasOwnProperty.call(VIEWS,v);
const validZoom=z=>ZOOMS.includes(Number(z))?Number(z):100;
export async function setupPanels({onScoreScale}){
  const host=$('dock'),parking=$('view-parking'),toolbar=$('panel-toolbar');
  const views=new Map(Object.keys(VIEWS).map(v=>[v,$('view-'+v)]));
  const panels=new Map();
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
  function applyScale(p){
    const node=views.get(p.view);
    if(p.view==='notation'){onScoreScale(p.zoom/100);return}
    node.style.setProperty('--view-scale',String(p.zoom/100));
  }
  function mount(p){
    p.body.replaceChildren(views.get(p.view));
    p.select.value=p.view;p.zoomSelect.value=String(p.zoom);
    p.api.setTitle(VIEWS[p.view]);applyScale(p);
  }
  function changeView(p,next){
    if(!validView(next)||next===p.view)return;
    const other=[...panels.values()].find(x=>x!==p&&x.view===next);
    const prev=p.view;
    // Park both before either is mounted, so swapping never destroys a view.
    parking.append(views.get(prev),views.get(next));
    p.view=next;
    if(other){other.view=prev;mount(other);other.api.updateParameters({view:prev,zoom:other.zoom})}
    mount(p);p.api.updateParameters({view:next,zoom:p.zoom});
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
      const max=document.createElement('button');max.type='button';max.textContent='Max / restore';max.setAttribute('aria-label','Maximize or restore panel');
      controls.append(this.select,this.zoomSelect,max);
      this.body=document.createElement('div');this.body.className='panel-body';
      this.element.append(controls,this.body);
      this.select.onchange=()=>changeView(this,this.select.value);
      this.zoomSelect.onchange=()=>{this.zoom=validZoom(this.zoomSelect.value);applyScale(this);this.api.updateParameters({view:this.view,zoom:this.zoom});save()};
      max.onclick=()=>{if(this.api.isMaximized())this.api.exitMaximized();else this.api.maximize()};
    }
    init(params){
      this.api=params.api;this.id=this.api.id;
      const claimed=new Set([...panels.values()].map(p=>p.view));
      const wanted=params.params?.view;
      this.view=validView(wanted)&&!claimed.has(wanted)?wanted:Object.keys(VIEWS).find(v=>!claimed.has(v));
      if(!this.view)throw Error('No unused view for panel');
      this.zoom=validZoom(params.params?.zoom);
      panels.set(this.id,this);mount(this);refreshAdd();
    }
    dispose(){
      if(this.view&&this.body.contains(views.get(this.view)))parking.append(views.get(this.view));
      panels.delete(this.id);refreshAdd();
    }
  }
  function add(view,direction='below',reference=api.activePanel){
    if(!validView(view)||[...panels.values()].some(p=>p.view===view))return;
    let id;do{id='view-'+(++serial)}while(api.getPanel(id));
    const position=reference?{referencePanel:reference.id,direction}:undefined;
    return api.addPanel({id,component:'music-view',title:VIEWS[view],params:{view,zoom:100},renderer:'always',position});
  }
  function defaults(){
    restoring=true;
    try{
      api.clear();
      const notation=add('notation');
      if(matchMedia('(max-width:700px)').matches){
        add('piano','within',notation);add('guitar','within',notation);notation.api.setActive();
      }else{
        const piano=add('piano','below',notation);add('guitar','right',piano);
      }
    }finally{restoring=false;refreshAdd();save()}
  }
  try{
    const css=document.createElement('link');css.rel='stylesheet';css.href=CDN+'dist/styles/dockview.css';
    const cssReady=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=()=>reject(Error('Dockview stylesheet unavailable'))});
    document.head.append(css);
    const [library]=await Promise.all([import(CDN+'+esm'),cssReady]);
    host.hidden=false;toolbar.hidden=false;parking.classList.add('parked');
    api=library.createDockview(host,{theme:library.themeLight,defaultRenderer:'always',createComponent:()=>new Panel()});
    restoring=true;
    let loaded=false;
    try{const raw=localStorage.getItem(STORAGE);if(raw){api.fromJSON(JSON.parse(raw));loaded=true}}catch{announce('Saved layout could not be restored; using defaults.')}
    restoring=false;
    if(!loaded)defaults();
    api.onDidLayoutChange(save);
    $('add-panel').onclick=()=>{add($('add-view').value,$('dock-direction').value);refreshAdd();save()};
    $('reset-layout').onclick=defaults;
    refreshAdd();save();
    return api;
  }catch(e){
    restoring=true;
    try{api?.dispose()}catch{}
    for(const node of views.values())parking.append(node);
    parking.classList.remove('parked');host.hidden=true;toolbar.hidden=true;
    announce('Docking unavailable; using stacked views. '+(e?.message??String(e)));
    return null;
  }
}
