// Small browser-native DOM renderer. No React, npm, or build step is required.
const Fragment = Symbol('fragment');
let rootView, slots = new Map(), current, cursor, pending = false, renderTimer = null, lastInputAt = 0, typingDirty = false;
const effects = [];
function isTextEntry(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = (el.tagName || '').toLowerCase();
  if (tag === 'textarea') return true;
  if (tag !== 'input') return false;
  const type = (el.getAttribute('type') || 'text').toLowerCase();
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'date', 'time', 'datetime-local', 'month', 'week'].includes(type);
}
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
// While the user is typing, coalesce renders so the focused input node is not
// replaced mid-keystroke (which drops mobile letters / resets keypad mode).
// State updates immediately; re-render happens after blur (or when not typing).
function schedule() {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (isTextEntry(active)) {
    typingDirty = true;
    if (renderTimer) clearTimeout(renderTimer);
    // If still focused in a text field, don't replace the DOM (keeps mobile keypad mode).
    // When focus leaves, focusout handler flushes the pending render.
    renderTimer = setTimeout(() => {
      renderTimer = null;
      if (isTextEntry(document.activeElement)) { typingDirty = true; return; }
      flushTypingRender();
    }, 800);
    return;
  }
  if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
  if (!pending) { pending = true; queueMicrotask(() => { pending = false; typingDirty = false; render(); }); }
}
function flushTypingRender() {
  if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
  if (pending) return;
  typingDirty = false;
  pending = true;
  queueMicrotask(() => { pending = false; render(); });
}
if (typeof document !== 'undefined') {
  // Flush after the text field loses focus so updated state is reflected.
  // Delay slightly so button clicks/taps on the existing DOM complete first.
  document.addEventListener('focusout', (e) => {
    if (isTextEntry(e.target)) {
      setTimeout(() => { if (!isTextEntry(document.activeElement)) flushTypingRender(); }, 250);
    }
  });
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
