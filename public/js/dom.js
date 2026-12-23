// Small browser-native DOM renderer. No React, npm, or build step is required.
const Fragment = Symbol('fragment');
let rootView, slots = new Map(), current, cursor, pending = false, renderTimer = null, lastInputAt = 0;
const effects = [];
// State belongs to each screen/component instance, identified by its render path.
function useState(initial) {
  const bucket = current, index = cursor++;
  if (!(index in bucket)) bucket[index] = typeof initial === 'function' ? initial() : initial;
  return [bucket[index], value => { bucket[index] = typeof value === 'function' ? value(bucket[index]) : value; schedule(); }];
}
function useMemo(fn) { return fn(); }
function useEffect(fn, deps) {
  const bucket = current, index = cursor++, old = bucket[index];
  if (!old || deps.some((v,i)=>v!==old[i])) { bucket[index]=deps; effects.push(fn); }
}
// Build lightweight element descriptions; actual HTML nodes are created below.
function h(tag, props, ...children) { return {tag, props:props||{}, children}; }
// While the user is typing, renders are coalesced until the keystrokes pause:
// the input keeps its native text, so a phone keyboard never waits for a full
// re-render between keys.
function schedule() {
  if (lastInputAt && Date.now() - lastInputAt < 180) {
    if (renderTimer) clearTimeout(renderTimer);
    pending = true;
    renderTimer = setTimeout(() => { renderTimer = null; pending = false; render(); }, 180);
    return;
  }
  if (!pending) { pending = true; queueMicrotask(() => { pending = false; render(); }); }
}
function start(view) { rootView=view; render(); }
const svgNS='http://www.w3.org/2000/svg';
function mount(v,path,svg=false) {
  if (v==null || typeof v==='boolean') return document.createDocumentFragment();
  if (Array.isArray(v)) { const f=document.createDocumentFragment(); v.forEach((x,i)=>f.append(mount(x,path+'.'+i,svg))); return f; }
  if (typeof v!=='object') return document.createTextNode(String(v));
  const {tag,props,children}=v;
  if(tag===Fragment) return mount(children,path,svg);
  if(typeof tag==='function') {
    const key=path+':'+tag.name; if(!slots.has(key)) slots.set(key,[]);
    current=slots.get(key); cursor=0;
    return mount(tag({...props,children:children.length===1?children[0]:children}),key,svg);
  }
  svg=svg||tag==='svg'; const el=svg?document.createElementNS(svgNS,tag):document.createElement(tag);
  let pendingValue, pendingChecked;
  for(const [k,val] of Object.entries(props)) {
    if(k==='key'||val==null||val===false) continue;
    if(k.startsWith('on')&&typeof val==='function') {
      const evt = k==='onChange' ? 'input' : k.slice(2).toLowerCase();
      el.addEventListener(evt, (e) => { if (evt === 'input') lastInputAt = Date.now(); val(e); });
      continue;
    }
    if(k==='style') { Object.assign(el.style,val); continue; }
    // Applied after children are mounted: a <select> can only take a value
    // once its <option>s exist.
    if(k==='defaultValue'||k==='value') { pendingValue=val; continue; }
    if(k==='defaultChecked'||k==='checked') { pendingChecked=val; continue; }
    const name=({className:'class',htmlFor:'for',strokeWidth:'stroke-width',strokeLinecap:'stroke-linecap',strokeLinejoin:'stroke-linejoin',stopColor:'stop-color',stopOpacity:'stop-opacity'})[k]||k;
    el.setAttribute(name,val===true?'':String(val));
  }
  children.forEach((x,i)=>el.append(mount(x,path+'.'+i,svg)));
  if(pendingValue!==undefined) el.value=pendingValue;
  if(pendingChecked!==undefined) el.checked=pendingChecked;
  return el;
}
// Preserve typing focus and scroll while updating the interface.
function render(){const root=document.getElementById('app'); const active=document.activeElement; const inputs=[...root.querySelectorAll('input,textarea')]; const idx=inputs.indexOf(active); const pos=idx>=0?active.selectionStart:null; root.replaceChildren(mount(h(rootView,null),'root')); if(idx>=0){const next=root.querySelectorAll('input,textarea')[idx];if(next){next.focus();try{next.setSelectionRange(pos,pos)}catch{}}}else root.querySelector('[autofocus]')?.focus(); effects.splice(0).forEach(fn=>fn());}
