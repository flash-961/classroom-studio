// Small browser-native DOM renderer. No React, npm, or build step is required.
const Fragment = Symbol('fragment');
let rootView, slots = new Map(), current, cursor, pending = false, renderTimer = null, typingDirty = false, flushing = false;
const effects = [];
const effectCleanups = new Map();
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
  if (!old || deps.some((v,i)=>v!==old[i])) {
    let map = effectCleanups.get(bucket);
    if (!map) { map = new Map(); effectCleanups.set(bucket, map); }
    if (map.has(index)) { try { map.get(index)(); } catch {} map.delete(index); }
    bucket[index] = deps;
    effects.push(() => { const c = fn(); if (typeof c === 'function') map.set(index, c); });
  }
}
function h(tag, props, ...children) { return {tag, props:props||{}, children}; }

// While a text field is focused we do NOT replace the DOM (keeps mobile keypad
// mode and prevents dropped letters). State updates immediately; any click or
// form submit flushes a synchronous render first so handlers always see fresh
// state, then re-dispatches the action onto the equivalent fresh element.
function schedule(force) {
  if (force) { flushTypingRender(true); return; }
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (isTextEntry(active)) {
    typingDirty = true;
    return;
  }
  if (!pending) { pending = true; queueMicrotask(() => { pending = false; typingDirty = false; render(); }); }
}
function flushTypingRender(force) {
  if (!force && !typingDirty) return;
  typingDirty = false;
  pending = false;
  render();
}
function findByPath(path) {
  const root = document.getElementById('app');
  if (!root || !path) return null;
  if (root.__csPath === path) return root;
  return root.querySelector('[data-cs-path="' + CSS.escape(path) + '"]');
}
if (typeof document !== 'undefined') {
  const flushForAction = (e) => {
    if (!typingDirty || flushing) return;
    const path = e.target && e.target.__csPath;
    if (!path) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    flushing = true;
    try {
      flushTypingRender();
      const fresh = findByPath(path);
      if (!fresh) return;
      if (e.type === 'submit' && fresh.tagName === 'FORM') fresh.requestSubmit();
      else if (e.type === 'click') {
        // Clicking an icon inside a button targets an SVG child, which has no
        // click() method. Walk up to the nearest clickable HTML element.
        let clickTarget = fresh;
        while (clickTarget && typeof clickTarget.click !== 'function') clickTarget = clickTarget.parentElement;
        if (clickTarget) clickTarget.click();
      }
    } finally { flushing = false; }
  };
  document.addEventListener('submit', flushForAction, true);
  document.addEventListener('click', flushForAction, true);
  document.addEventListener('focusout', (e) => {
    if (isTextEntry(e.target)) {
      setTimeout(() => { if (!isTextEntry(document.activeElement)) flushTypingRender(); }, 200);
    }
  });
}
// Clear all component state and effect listeners when the signed-in user changes.
function resetApp() {
  // Keep the root App instance (its auth listener and ready flag stay alive);
  // clear every screen/component bucket so no user's stale state leaks.
  const rootBucket = slots.get('root:App');
  const rootCleanups = rootBucket ? effectCleanups.get(rootBucket) : null;
  for (const [bucket, map] of effectCleanups.entries()) {
    if (bucket === rootBucket) continue;
    for (const c of map.values()) { try { c(); } catch {} }
  }
  effectCleanups.clear();
  if (rootBucket && rootCleanups) effectCleanups.set(rootBucket, rootCleanups);
  slots.clear();
  if (rootBucket) slots.set('root:App', rootBucket);
  pending = false; typingDirty = false; flushing = false;
  if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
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
  el.__csPath = path;
  if (!svg) el.setAttribute('data-cs-path', path);
  let pendingValue, pendingChecked;
  for(const [k,val] of Object.entries(props)) {
    if(k==='key'||val==null||val===false) continue;
    if(k.startsWith('on')&&typeof val==='function') {
      const evt = k==='onChange' ? 'input' : k.slice(2).toLowerCase();
      el.addEventListener(evt, val);
      continue;
    }
    if(k==='style') { Object.assign(el.style,val); continue; }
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
function render(){
  const root=document.getElementById('app');
  const active=document.activeElement;
  const inputs=[...root.querySelectorAll('input,textarea')];
  const idx=inputs.indexOf(active);
  const pos=idx>=0?active.selectionStart:null;
  const targetPath=idx>=0?active.__csPath:null;
  root.replaceChildren(mount(h(rootView,null),'root'));
  if(targetPath){
    const next=findByPath(targetPath);
    if(next){ next.focus(); try{next.setSelectionRange(pos,pos)}catch{} }
  } else root.querySelector('[autofocus]')?.focus();
  effects.splice(0).forEach(fn=>fn());
}
