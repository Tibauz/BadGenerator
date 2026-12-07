/* ---------- Mini DOM virtuel ---------- */
const SVGNS = 'http://www.w3.org/2000/svg';
const txt = v => ({ t: '#', p: {}, c: [], v: String(v) });

function flatKids(list, out) {
  for (const k of list) {
    if (Array.isArray(k)) flatKids(k, out);
    else if (k == null || k === false || k === true) out.push(txt(''));   // garde la position
    else if (typeof k === 'object') out.push(k);
    else out.push(txt(k));
  }
  return out;
}
function h(t, p, ...c) {
  p = p || {};
  if (typeof t === 'function') return t({ ...p, children: c });
  return { t, p, k: p.key, c: flatKids(c, []) };
}

const PROP = new Set(['checked', 'disabled', 'selected', 'indeterminate']);
function setProp(el, name, val, old, svg) {
  if (name === 'key' || name === 'ref') return;
  if (name[0] === 'o' && name[1] === 'n') { el[name.toLowerCase()] = val || null; return; }
  if (name === 'style') {
    if (typeof val === 'string' || val == null) { if (val !== old) el.setAttribute('style', val || ''); return; }
    const o = typeof old === 'object' && old ? old : {};
    for (const k in o) if (!(k in val)) k.startsWith('--') ? el.style.removeProperty(k) : (el.style[k] = '');
    for (const k in val) if (val[k] !== o[k]) k.startsWith('--') ? el.style.setProperty(k, val[k]) : (el.style[k] = val[k]);
    return;
  }
  if (PROP.has(name) && !svg) { if (el[name] !== !!val) el[name] = !!val; return; }
  if (val === old) return;
  if (val == null || val === false) el.removeAttribute(name);
  else el.setAttribute(name, val === true ? '' : val);
}
/* Un champ en cours de saisie n'est pas réécrit tant que le modèle n'a pas changé */
function setValueProp(el, val, old) {
  const s = val == null ? '' : String(val);
  if (old !== undefined && old === val && document.activeElement === el) return;
  if (el.value !== s) el.value = s;
}
function mount(v, svg) {
  if (v.t === '#') return (v.el = document.createTextNode(v.v));
  svg = svg || v.t === 'svg';
  const el = v.el = svg ? document.createElementNS(SVGNS, v.t) : document.createElement(v.t);
  for (const k in v.p) if (k !== 'value') setProp(el, k, v.p[k], undefined, svg);
  for (const c of v.c) el.appendChild(mount(c, svg));
  if ('value' in v.p && !svg) { if (v.t === 'option') el.setAttribute('value', v.p.value); else setValueProp(el, v.p.value, undefined); }
  if (v.p.ref) v.p.ref(el);
  return el;
}
function patch(o, n, svg) {
  const el = n.el = o.el;
  if (n.t === '#') { if (o.v !== n.v) el.nodeValue = n.v; return; }
  svg = svg || n.t === 'svg';
  for (const k in o.p) if (!(k in n.p)) setProp(el, k, null, o.p[k], svg);
  for (const k in n.p) if (k !== 'value') setProp(el, k, n.p[k], o.p[k], svg);
  patchKids(el, o.c, n.c, svg);
  if ('value' in n.p && !svg) { if (n.t === 'option') { if (o.p.value !== n.p.value) el.setAttribute('value', n.p.value); } else setValueProp(el, n.p.value, o.p.value); }
}
const keyOf = (v, i) => v.k != null ? 'k:' + v.k + ':' + v.t : 'i:' + i + ':' + v.t;
function patchKids(el, o, n, svg) {
  const map = new Map();
  o.forEach((v, i) => map.set(keyOf(v, i), v));
  n.forEach((v, i) => {
    const key = keyOf(v, i), old = map.get(key);
    if (old) { patch(old, v, svg); map.delete(key); }
    else mount(v, svg);
  });
  map.forEach(v => v.el.remove());
  let cur = el.firstChild;
  for (const v of n) {
    if (v.el === cur) cur = cur.nextSibling;
    else el.insertBefore(v.el, cur);
  }
}
let vroot = null;
function renderInto(container, vnode) {
  if (!vroot) { container.textContent = ''; container.appendChild(mount(vnode)); }
  else if (vroot.t === vnode.t) patch(vroot, vnode);
  else container.replaceChild(mount(vnode), vroot.el);
  vroot = vnode;
}
