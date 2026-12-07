/* ---------- Étape 5 : mise en page ---------- */
let matObserver = null;
function watchMat(el) {
  if (matObserver) matObserver.disconnect();
  matObserver = new ResizeObserver(() => {
    const w = el.clientWidth, hh = el.clientHeight;
    if (w && (Math.abs(w - App.ui.matW) > 1 || Math.abs(hh - App.ui.matH) > 1)) { App.ui.matW = w; App.ui.matH = hh; redraw(); }
  });
  matObserver.observe(el);
}

function edDesign() {
  const p = App.p;
  let d = p.designs.find(x => x.id === App.ui.designId);
  if (!d) { d = designFor(p, curPerson()) || p.designs[0]; App.ui.designId = d ? d.id : null; }
  return d;
}
function edPerson(d) {
  const x = curPerson();
  if (designFor(App.p, x) === d) return x;
  const i = App.p.people.findIndex(y => designFor(App.p, y) === d);
  if (i >= 0) { App.ui.person = i; return App.p.people[i]; }
  return SAMPLE;
}
const findEl = (p, did, side, id) => p.designs.find(d => d.id === did).els[side].find(e => e.id === id);
function selEl() {
  const { designId, side, sel } = App.ui, d = App.p.designs.find(x => x.id === designId);
  return d && sel ? d.els[side].find(e => e.id === sel) || null : null;
}
/* Verso centré automatiquement : position affichée, et passage au placement manuel dès qu'on déplace un élément */
const isCentred = (d, side, el) => side === 'back' && !!d.centerBack && el.type !== 'logo' && el.type !== 'photo';
const shownBox = (d, side, el) => isCentred(d, side, el) && arrangeBack(App.p, d, edPerson(d)).get(el.id) || el;
function unpin(p, did, side, id) {
  const d = p.designs.find(x => x.id === did);
  if (!isCentred(d, side, findEl(p, did, side, id))) return;
  bakeBack(p, d, edPerson(d));
  toast('Le verso se place maintenant à la main.', 'info', { label: 'Recentrer', fn: () => setCentre(did, true) });
}
const setCentre = (did, on) => mutate(p => { const d = p.designs.find(x => x.id === did); if (on) d.centerBack = true; else bakeBack(p, d, edPerson(d)); });
function setEl(patch, key) {
  const { designId, side, sel } = App.ui;
  mutate(p => { if ('x' in patch || 'y' in patch) unpin(p, designId, side, sel); Object.assign(findEl(p, designId, side, sel), patch); }, key && key + sel + side);
}
function setSub(name, patch, key) {
  const { designId, side, sel } = App.ui;
  mutate(p => { const e = findEl(p, designId, side, sel); e[name] = { ...e[name], ...patch }; }, key && key + name + sel + side);
}
function selectEl(side, id) { App.ui.side = side; App.ui.sel = id; redraw(); }

const MOVABLE = ['stage', 'schedule', 'logo'];                 // éléments qui peuvent changer de face
function switchSide(did, id, to, at) {
  mutate(p => { const d = p.designs.find(x => x.id === did); moveElSide(p, d, id, to); if (at) Object.assign(findEl(p, did, to, id), at); });
  App.ui.side = to; App.ui.sel = id; redraw();
}
async function chooseImage(fn) {
  const [f] = await pickFiles({ accept: IMG_ACCEPT + ',image/svg+xml' });
  if (!f) return;
  try { fn(await addImage(f, 2000, f.name)); } catch (e) { toast(e.message, 'error'); }
}
const newLogo = (did, side) => chooseImage(a => { const id = 'logo' + uid(); mutate(p => addLogo(p, p.designs.find(d => d.id === did), side, a, id)); selectEl(side, id); });

const hasArtist = d => !!d && d.roles.some(isArtist);
const usable = (el, p) => el.field === 'date' ? p.event.showDate : el.field === 'stage' ? p.event.showStage && hasArtist(edDesign()) : el.field === 'schedule' ? p.event.showSchedule && hasArtist(edDesign()) : true;
const offered = (el, d) => (el.field !== 'stage' && el.field !== 'schedule') || hasArtist(d);      // scène et horaires : designs d'artistes seulement
const isShown = el => el.visible !== false && usable(el, App.p);
function toggleEl(side, el) {
  const { designId } = App.ui, show = !isShown(el);
  mutate(p => {
    findEl(p, designId, side, el.id).visible = show;
    if (show) { if (el.field === 'date') p.event.showDate = true; if (el.field === 'stage') p.event.showStage = true; if (el.field === 'schedule') p.event.showSchedule = true; }
  });
}

/* Déplacement et redimensionnement, avec aimantation */
function startDrag(ev, side, id, mode) {
  if (ev.button) return;
  ev.preventDefault(); ev.stopPropagation();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const again = App.ui.sel === id && App.ui.side === side;
  selectEl(side, id);
  const { w: W, h: H } = App.p.size, d = edDesign(), o = { ...shownBox(d, side, d.els[side].find(e => e.id === id)) };
  const svg = ev.currentTarget.ownerSVGElement || ev.currentTarget, k = W / svg.getBoundingClientRect().width;
  const x0 = ev.clientX, y0 = ev.clientY, gid = 'g:' + uid(), did = d.id;
  const others = d.els[side].filter(e => e.id !== id && isShown(e)).map(e => shownBox(d, side, e));
  const lx = [0, W / 2, W, ...others.flatMap(e => [e.x, e.x + e.w / 2, e.x + e.w])], ly = [0, H / 2, H, ...others.flatMap(e => [e.y, e.y + e.h / 2, e.y + e.h])];
  const tol = 6 * k;
  const snap = (cands, lines) => {
    let best = null;
    for (const c of cands) for (const l of lines) { const dd = l - c; if (Math.abs(dd) < tol && (!best || Math.abs(dd) < Math.abs(best.d))) best = { d: dd, l }; }
    return best;
  };
  const centred = isCentred(d, side, o);
  let moved = false, pinned = centred;
  const crossable = mode === 'move' && MOVABLE.includes(o.field);
  const faceAt = e => { const n = crossable && document.elementFromPoint(e.clientX, e.clientY), s = n && n.closest('svg.edit'); return s && s.dataset.side !== side ? s : null; };
  const mv = e => {
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 3) return;
    moved = true;
    const dx = (e.clientX - x0) * k, dy = (e.clientY - y0) * k, free = e.altKey, g = { x: null, y: null };
    let { x, y, w, h: hh } = o;
    if (mode === 'move') {
      x += dx; y += dy;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) y = o.y; else x = o.x; }
      if (!free) {
        const sx = snap([x, x + w / 2, x + w], lx), sy = snap([y, y + hh / 2, y + hh], ly);
        if (sx) { x += sx.d; g.x = sx.l; }
        if (sy) { y += sy.d; g.y = sy.l; }
      }
      if (!crossable) { x = clamp(x, 2 - w, W - 2); y = clamp(y, 2 - hh, H - 2); }
    } else {
      const min = 3;
      if (mode.includes('e')) { let r = x + w + dx; const s = !free && snap([r], lx); if (s) { r += s.d; g.x = s.l; } w = Math.max(min, r - x); }
      if (mode.includes('w')) { let l = x + dx; const s = !free && snap([l], lx); if (s) { l += s.d; g.x = s.l; } l = Math.min(l, x + w - min); w = x + w - l; x = l; }
      if (mode.includes('s')) { let b = y + hh + dy; const s = !free && snap([b], ly); if (s) { b += s.d; g.y = s.l; } hh = Math.max(min, b - y); }
      if (mode.includes('n')) { let t = y + dy; const s = !free && snap([t], ly); if (s) { t += s.d; g.y = s.l; } t = Math.min(t, y + hh - min); hh = y + hh - t; y = t; }
      if (e.shiftKey !== (o.type === 'logo') && mode.length === 2) {            // proportions conservées (logo : par défaut)
        const r = o.w / o.h;
        if (w / hh > r) { const nw = hh * r; if (mode.includes('w')) x += w - nw; w = nw; } else { const nh = w / r; if (mode.includes('n')) y += hh - nh; hh = nh; }
        g.x = g.y = null;
      }
    }
    App.ui.guides = { side, ...g };
    mutate(p => {
      if (pinned) { pinned = false; unpin(p, did, side, id); }
      Object.assign(findEl(p, did, side, id), { x: round2(x), y: round2(y), w: round2(w), h: round2(hh) });
    }, gid);
  };
  const end = e => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    App.ui.guides = null; redraw();
    if (moved && crossable) {                        // lâché sur l'autre face, ou hors du badge
      const other = faceAt(e), to = side === 'front' ? 'back' : 'front', c = findEl(App.p, did, side, id);
      mutate(p => {
        const t = findEl(p, did, side, id);
        if (other) {
          const r = other.getBoundingClientRect(), q = { x: (e.clientX - r.left) * k - c.w / 2, y: (e.clientY - r.top) * k - c.h / 2 };
          const t2 = p.designs.find(q2 => q2.id === did);
          if (centred) { t2.centerBack = true; App.ui.toast = null; }
          moveElSide(p, t2, id, to);
          const n = findEl(p, did, to, id);
          Object.assign(n, { x: round2(clamp(q.x, Math.min(0, W - n.w), Math.max(0, W - n.w))), y: round2(clamp(q.y, 0, H - n.h)) });
        } else Object.assign(t, { x: round2(clamp(t.x, 2 - t.w, W - 2)), y: round2(clamp(t.y, 2 - t.h, H - 2)) });
      }, gid);
      if (other) { App.ui.side = to; App.ui.sel = id; }
    }
    App.lastKey = null;
    if (!moved && again && mode === 'move') {        // simple clic sur l'élément déjà choisi : passe à celui du dessous
      const under = document.elementsFromPoint(x0, y0).find(n => n.classList.contains('hit') && n.parentNode.dataset.el !== id);
      if (under) selectEl(under.ownerSVGElement.dataset.side, under.parentNode.dataset.el);
    }
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

const HANDLES = [['nw', 0, 0], ['n', 0.5, 0], ['ne', 1, 0], ['e', 1, 0.5], ['se', 1, 1], ['s', 0.5, 1], ['sw', 0, 1], ['w', 0, 0.5]];
function EditFace({ d, side, person, zoom }) {
  const p = App.p, { w: W, h: H } = p.size, o = layoutSide(p, d, side, person), px = SVG_U / zoom, gd = App.ui.guides;
  const sel = App.ui.side === side ? App.ui.sel : null;
  return h('svg', { class: 'badge-svg edit' + (App.ui.side === side ? ' above' : ''), viewBox: `0 0 ${U(W)} ${U(H)}`, width: W * zoom, height: H * zoom, 'data-side': side, onPointerdown: () => { App.ui.sel = null; App.ui.side = side; redraw(); } },
    h('g', { key: 'bg' }, primsToSvg(o.bg, 'e' + side + 'b')),
    o.groups.map((g, i) => h('g', { key: g.el.id, class: 'el', 'data-el': g.el.id },
      primsToSvg(g.prims, 'e' + side + i),
      isShown(g.el) ? h('rect', {
        class: 'hit' + (g.prims.length ? '' : ' ghost'), x: U(g.v.x), y: U(g.v.y), width: U(g.v.w), height: U(g.v.h), 'stroke-width': px,
        onPointerdown: e => startDrag(e, side, g.el.id, 'move'), onDblclick: () => { if (g.el.type === 'photo' && person !== SAMPLE) openPerson(person.id); }
      }, h('title', {}, FIELD_LABEL[g.el.field])) : null,
      isShown(g.el) && !g.prims.length ? h('text', { class: 'ghost-t', x: U(g.v.x + g.v.w / 2), y: U(g.v.y + g.v.h / 2) + 3 * px, 'font-size': 10 * px }, FIELD_LABEL[g.el.field]) : null)),
    gd && gd.side === side && gd.x != null ? h('line', { key: 'gx', class: 'guide', x1: U(gd.x), x2: U(gd.x), y1: 0, y2: U(H), 'stroke-width': px }) : null,
    gd && gd.side === side && gd.y != null ? h('line', { key: 'gy', class: 'guide', y1: U(gd.y), y2: U(gd.y), x1: 0, x2: U(W), 'stroke-width': px }) : null,
    o.groups.filter(g => g.el.id === sel && isShown(g.el)).map(({ v: el }) => h('g', { key: 'sel' },
      h('rect', { class: 'selbox', x: U(el.x), y: U(el.y), width: U(el.w), height: U(el.h), 'stroke-width': 1.5 * px, onPointerdown: e => startDrag(e, side, el.id, 'move'), onDblclick: () => { if (el.type === 'photo' && person !== SAMPLE) openPerson(person.id); } }),
      HANDLES.map(([m, fx, fy]) => h('rect', { key: m, class: 'handle ' + m, x: U(el.x + el.w * fx) - 4.5 * px, y: U(el.y + el.h * fy) - 4.5 * px, width: 9 * px, height: 9 * px, 'stroke-width': 1.5 * px, onPointerdown: e => startDrag(e, side, el.id, m) })))));
}

function FontSelect({ value, on }) {
  const { custom, system } = fontList(), known = new Set([...custom, ...system]);
  const opt = f => h('option', { key: f, value: f, style: `font-family:${fontStack(f)};font-size:15px` }, f);
  return h('select', {
    value, 'aria-label': 'Police', style: `font-family:${fontStack(value)}`,
    onChange: async e => {
      const v = e.target.value;
      if (v[0] !== '_') return on(v);
      e.target.value = value;
      if (v === '__import') { const f = await importFont(); if (f) on(f); } else loadAllSystemFonts();
    }
  },
    known.has(value) ? null : h('option', { value }, value + (fontInstalled(value) ? '' : ' (absente)')),
    custom.length ? h('optgroup', { key: 'c', label: 'Importées' }, custom.map(opt)) : null,
    h('optgroup', { key: 's', label: 'Sur cet ordinateur' }, system.map(opt)),
    h('optgroup', { key: 'm', label: 'Autres' }, h('option', { value: '__import' }, 'Importer une police…'), window.queryLocalFonts && !App.ui.fontsAll ? h('option', { value: '__all' }, 'Afficher toutes les polices') : null));
}
/* Fond et contour d'un cadre (name : 'bg' ou 'cards') */
function FrameProps({ name, f }) {
  return h('div', { class: 'grid2' },
    h(Group, { label: 'Fond' }, h(Color, { value: f.color, on: v => setSub(name, { color: v }, 'c') })),
    h(Field, { label: `Opacité ${Math.round(f.opacity * 100)} %` }, h(Range, { value: f.opacity, min: 0, max: 1, step: 0.05, on: v => setSub(name, { opacity: v }, 'o') })),
    h(Field, { label: 'Contour' }, h(Num, { value: round2(f.border || 0), min: 0, max: 5, step: 0.1, unit: 'mm', on: v => setSub(name, { border: v }) })),
    h(Group, { label: 'Couleur du contour' }, h(Color, { value: f.borderColor || 'auto', auto: true, label: 'Couleur du contour', on: v => setSub(name, { borderColor: v }, 'bc') })),
    h(Field, { label: 'Arrondi' }, h(Num, { value: round1(f.radius), min: 0, max: 50, step: 0.5, unit: 'mm', on: v => setSub(name, { radius: v }) })),
    h(Field, { label: 'Marge intérieure' }, h(Num, { value: round1(f.pad), min: 0, max: 20, step: 0.5, unit: 'mm', on: v => setSub(name, { pad: v }) })));
}
function BgProps({ el, title }) {
  return h('section', {}, h('h3', {}, title || 'Fond'),
    h(Seg, { label: title || 'Fond', value: el.bg.mode, on: v => setSub('bg', { mode: v }), options: [['none', 'Aucun'], ['text', 'Au contenu'], ['box', 'Boîte']] }),
    el.bg.mode !== 'none' ? h(FrameProps, { name: 'bg', f: el.bg }) : null);
}
const alignSeg = (value, on) => h(Seg, { label: 'Alignement', value, on, options: [['left', h(Icon, { n: 'alignL' }), 'À gauche'], ['center', h(Icon, { n: 'alignC' }), 'Au centre'], ['right', h(Icon, { n: 'alignR' }), 'À droite']] });

function FaceProps({ el }) {
  return h(Group, { label: 'Face du badge', hint: 'Vous pouvez aussi glisser l’élément d’une face à l’autre.' }, h(Seg, { label: 'Face du badge', value: App.ui.side, on: v => { if (v !== App.ui.side) switchSide(App.ui.designId, el.id, v); }, options: [['front', 'Recto'], ['back', 'Verso']] }));
}
function LogoProps({ el }) {
  const { designId, side } = App.ui, p = App.p, a = Assets.get(el.assetId);
  const everywhere = () => {
    mutate(q => {
      for (const d of q.designs) if (d.id !== designId) {
        for (const s of ['front', 'back']) d.els[s] = d.els[s].filter(e => e.id !== el.id);
        d.els[side].push(JSON.parse(JSON.stringify(el)));
      }
    });
    toast('Logo placé sur tous les designs.', 'ok', { label: 'Annuler', fn: undo });
  };
  return h('div', { key: 'logo' },
    h('section', {}, h('h3', {}, 'Image'),
      a ? h('div', { class: 'imgprev' }, h('img', { src: a.url, alt: 'Logo' })) : null,
      h('div', { class: 'row tight' }, h(Btn, { onClick: () => chooseImage(n => setEl({ assetId: n.id })) }, 'Changer'),
        h(Btn, { kind: 'ghost', onClick: () => { App.ui.sel = null; mutate(q => { const d = q.designs.find(x => x.id === designId); d.els[side] = d.els[side].filter(e => e.id !== el.id); }); toast('Logo retiré.', 'info', { label: 'Annuler', fn: undo }); } }, 'Retirer')),
      h(FaceProps, { el }),
      p.designs.length > 1 ? h(Btn, { onClick: everywhere }, 'Mettre sur tous les designs') : null));
}
function TextProps({ el }) {
  return h('div', { key: 'text' },
    h('section', {}, h('h3', {}, 'Texte'),
      el.field === 'title' ? h(Field, { label: 'Titre' }, h(Text, { value: el.text, on: v => setEl({ text: v }, 't') })) : null,
      el.field === 'stage' || el.field === 'schedule' ? h(Field, { label: 'Texte avant', hint: 'Ex. : « Scène : » ou « Passage : »' }, h(Text, { value: el.prefix, on: v => setEl({ prefix: v }, 'pf') })) : null,
      MOVABLE.includes(el.field) ? h(FaceProps, { el }) : null,
      el.field === 'name' ? h(Group, { label: 'Ordre' }, h(Seg, { label: 'Ordre', value: el.order, on: v => setEl({ order: v }), options: [['pn', 'Prénom Nom'], ['np', 'Nom Prénom']] })) : null,
      el.field === 'name' ? h(Check, { label: 'Sur deux lignes', checked: el.twoLines, on: v => setEl({ twoLines: v }) }) : null,
      el.field === 'name' ? h(Check, { label: 'NOM en majuscules', checked: el.lastUpper, on: v => setEl({ lastUpper: v }) }) : null,
      h(Field, { label: 'Police' }, h(FontSelect, { value: el.font, on: v => setEl({ font: v }) })),
      h('div', { class: 'grid2' },
        h(Field, { label: 'Taille' }, h(Num, { value: round1(el.size), min: 3, max: 200, step: 0.5, unit: 'pt', on: v => setEl({ size: v }) })),
        h(Field, { label: 'Interlettrage' }, h(Num, { value: el.ls, min: -10, max: 60, step: 1, unit: '%', on: v => setEl({ ls: v }) }))),
      h('div', { class: 'row tight' },
        h('button', { type: 'button', class: 'chip b', 'aria-pressed': String(!!el.bold), title: 'Gras', onClick: () => setEl({ bold: !el.bold }) }, 'G'),
        h('button', { type: 'button', class: 'chip i', 'aria-pressed': String(!!el.italic), title: 'Italique', onClick: () => setEl({ italic: !el.italic }) }, 'I'),
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!el.upper), title: 'Majuscules', onClick: () => setEl({ upper: !el.upper }) }, 'AA')),
      h(Group, { label: 'Couleur' }, h(Color, { value: el.color, auto: true, on: v => setEl({ color: v }, 'col') })),
      h('div', { class: 'row tight' }, alignSeg(el.align, v => setEl({ align: v })),
        h(Seg, { label: 'Alignement vertical', value: el.valign, on: v => setEl({ valign: v }), options: [['top', h(Icon, { n: 'top' }), 'En haut'], ['middle', h(Icon, { n: 'mid' }), 'Au milieu'], ['bottom', h(Icon, { n: 'bot' }), 'En bas']] })),
      h('small', {}, 'Un texte trop long est réduit pour tenir dans sa boîte.')),
    h(BgProps, { el }));
}
function PhotoProps({ el }) {
  const f = el.frame, fi = f.image, fa = fi && Assets.get(fi.assetId);
  const setImg = (o, key) => setSub('frame', { image: { ...fi, ...o } }, key);
  const pick = () => chooseImage(a => setSub('frame', { image: { size: 130, dx: 0, dy: 0, fit: 'contain', ...fi, assetId: a.id }, ...(fi ? {} : { style: 'none' }) }));
  return h('div', { key: 'photo' },
    h('section', {}, h('h3', {}, 'Forme'),
      h('div', { class: 'shapes' }, SHAPES.map(([s, l]) => h('button', { type: 'button', key: s, title: l, 'aria-label': l, 'aria-pressed': String(el.shape === s), onClick: () => setEl({ shape: s }) },
        h('svg', { viewBox: '0 0 300 340', width: 30, height: 34 }, h('path', { d: pathD(shapePath(s, 2, 2, 26, 30, 25)) }))))),
      el.shape === 'rounded' ? h(Field, { label: `Arrondi ${Math.round(el.radius)} %` }, h(Range, { value: el.radius, min: 0, max: 50, on: v => setEl({ radius: v }, 'rad') })) : null),
    h('section', {}, h('h3', {}, 'Cadre'),
      h(Field, { label: 'Style' }, h(Sel, { value: f.style, options: FRAMES, on: v => setSub('frame', { style: v, width: f.width || 0.8 }) })),
      f.style !== 'none' ? h('div', {}, h(Field, { label: `Épaisseur ${String(round1(f.width)).replace('.', ',')} mm` }, h(Range, { value: f.width, min: 0.2, max: 6, step: 0.1, on: v => setSub('frame', { width: v }, 'w') })),
        h(Group, { label: 'Couleur' }, h(Color, { value: f.color, on: v => setSub('frame', { color: v }, 'c') }))) : null),
    h('section', {}, h('h3', {}, 'Image de cadre'), fa ? h('div', {},
      h('div', { class: 'imgprev' }, h('img', { src: fa.url, alt: 'Image de cadre' })),
      h('div', { class: 'row tight' }, h(Btn, { onClick: pick }, 'Changer'), h(Btn, { kind: 'ghost', onClick: () => setSub('frame', { image: null }) }, 'Retirer')),
      h(Field, { label: `Taille ${Math.round(fi.size)} % de la photo` }, h(Range, { value: fi.size, min: 80, max: 260, on: v => setImg({ size: v }, 'is') })),
      h('div', { class: 'grid2' },
        h(Field, { label: 'Décaler à droite' }, h(Num, { value: round1(fi.dx), min: -100, max: 100, step: 0.5, unit: 'mm', on: v => setImg({ dx: v }) })),
        h(Field, { label: 'Décaler en bas' }, h(Num, { value: round1(fi.dy), min: -100, max: 100, step: 0.5, unit: 'mm', on: v => setImg({ dy: v }) }))),
      h(Group, { label: 'Proportions' }, h(Seg, { label: 'Proportions', value: fi.fit || 'contain', on: v => setImg({ fit: v }), options: [['contain', 'De l’image'], ['stretch', 'De la photo']] })))
      : h('div', {}, h('small', {}, 'Votre image passe derrière la photo : couronne, vague, logo… Un PNG transparent convient bien.'), h(Btn, { onClick: pick }, 'Choisir une image'))),
    h('small', {}, 'Double-cliquez sur la photo pour la changer ou la recadrer.'));
}
const THUMB_CONTACTS = [['Léa', 'Roy', 'Sécurité', '06 12 34 56 78'], ['Karim', 'Diallo', 'Accueil', '06 98 76 54 32'], ['Inès', 'Petit', 'Régie', '07 11 22 33 44'], ['Paul', 'Morel', 'Secours', '06 55 44 33 22']].map(([prenom, nom, role, telephone]) => ({ prenom, nom, role, telephone }));
const badgeUnit = () => Math.sqrt(App.p.size.w * App.p.size.h) / 83.67;
/* Vignette : la vraie présentation, avec des contacts d'exemple */
function StyleThumb({ el, st }) {
  const W = 54, H = 37, e = JSON.parse(JSON.stringify(el));
  applyContactStyle(e, st, 1);
  Object.assign(e, { x: 2.5, y: 2.5, w: W - 5, h: H - 5, valign: 'middle', fill: false, font: el.font });
  for (const [k, size] of [['name', 9], ['role', 7], ['phone', 8.5]]) e[k] = { ...e[k], size, color: 'auto' };
  Object.assign(e.bg, { pad: 2, radius: 2 }); Object.assign(e.cards, { pad: 1, radius: 1.5 }); e.gap = Math.min(e.gap, 2);
  const solid = [e.cards.on ? e.cards : null, e.bg.mode !== 'none' ? e.bg : null].find(f => f && f.opacity > 0.45);
  const ink = solid && lumaOf(...hexToRgb(solid.color)) <= 0.55 ? LIGHT : DARK;
  return h('svg', { viewBox: `0 0 ${U(W)} ${U(H)}`, 'aria-hidden': 'true' }, h('rect', { x: 0, y: 0, width: U(W), height: U(H), fill: '#c9dbd2' }),
    primsToSvg(layoutContacts(e, THUMB_CONTACTS.slice(0, st.columns > 1 ? 4 : st.layout === 'stack' ? 2 : 3), ink).prims, 'th' + st.id));
}
function ContactProps({ el }) {
  const setStyle = st => { const { designId, side, sel } = App.ui; mutate(p => applyContactStyle(findEl(p, designId, side, sel), st, badgeUnit())); };
  const part = (k, label) => h('div', { class: 'part', key: k }, h('b', {}, label),
    h(Num, { value: round1(el[k].size), min: 3, max: 60, step: 0.5, unit: 'pt', label: 'Taille ' + label, on: v => setSub(k, { size: v }) }),
    h('button', { type: 'button', class: 'chip b', 'aria-pressed': String(!!el[k].bold), title: 'Gras', onClick: () => setSub(k, { bold: !el[k].bold }) }, 'G'),
    h(Color, { value: el[k].color, auto: true, label: 'Couleur ' + label, on: v => setSub(k, { color: v }, 'c') }));
  return h('div', { key: 'contacts' },
    h('section', {}, h('h3', {}, 'Présentation'),
      h('div', { class: 'styles' }, CONTACT_STYLES.map(st => h('button', { type: 'button', key: st.id, 'aria-pressed': String(el.style === st.id), onClick: () => setStyle(st) }, h(StyleThumb, { el, st }), h('span', {}, st.label))))),
    h('section', {}, h('h3', {}, 'Disposition'),
      h(Seg, { label: 'Disposition', value: el.layout, on: v => setEl({ layout: v }), options: [['line', '2 lignes'], ['compact', '1 ligne'], ['stack', 'Empilée'], ['table', 'Tableau']] }),
      h('div', { class: 'grid2' },
        h(Group, { label: 'Colonnes' }, h(Seg, { label: 'Colonnes', value: el.columns, on: v => setEl({ columns: v }), options: [[1, '1'], [2, '2'], [3, '3']] })),
        el.layout === 'stack' ? h(Group, { label: 'Alignement' }, alignSeg(el.align, v => setEl({ align: v }))) : null),
      h(Field, { label: `Espacement ${fr(round1(el.gap))} mm` }, h(Range, { value: el.gap, min: 0, max: Math.max(12, Math.round(App.p.size.h / 8)), step: 0.2, on: v => setEl({ gap: v }, 'gap') })),
      h(Check, { label: 'Répartir sur toute la hauteur', checked: el.fill, on: v => setEl({ fill: v }) }),
      el.fill ? null : h(Group, { label: 'Position dans la boîte' }, h(Seg, { label: 'Position dans la boîte', value: el.valign, on: v => setEl({ valign: v }), options: [['top', 'En haut'], ['middle', 'Au milieu'], ['bottom', 'En bas']] })),
      h(Check, { label: 'Filets entre les contacts', checked: el.rules, on: v => setEl({ rules: v }) })),
    h('section', {}, h('h3', {}, 'Cadre de chaque contact'),
      h(Check, { label: 'Encadrer chaque contact', checked: el.cards.on, on: v => setSub('cards', { on: v }) }),
      el.cards.on ? h(FrameProps, { name: 'cards', f: el.cards }) : null),
    h('section', {}, h('h3', {}, 'Textes'), h(Field, { label: 'Police' }, h(FontSelect, { value: el.font, on: v => setEl({ font: v }) })),
      part('name', 'Nom'), part('role', 'Rôle'), part('phone', 'Téléphone'),
      h('small', {}, 'La liste est réduite si elle dépasse de sa boîte.')),
    h(BgProps, { el, title: 'Cadre de la liste' }));
}
function PosProps({ el }) {
  const { w: W, h: H } = App.p.size, N = (k, l) => h(Field, { label: l }, h(Num, { value: round1(el[k]), min: k === 'w' || k === 'h' ? 3 : -400, max: 450, step: 0.5, unit: 'mm', on: v => setEl({ [k]: v }) }));
  const d = edDesign();
  if (isCentred(d, App.ui.side, el)) return h('section', {}, h('h3', {}, 'Position'),
    h('p', {}, 'Centré automatiquement au dos. ', h('button', { type: 'button', class: 'link', onClick: () => setCentre(d.id, false) }, 'Placer à la main')),
    h('div', { class: 'grid2' }, N('w', 'Largeur'), el.type !== 'contacts' || el.fill || el.bg.mode === 'box' ? N('h', 'Hauteur') : null));
  return h('section', {}, h('h3', {}, 'Position'),
    h('div', { class: 'grid2' }, N('x', 'Gauche'), N('y', 'Haut'), N('w', 'Largeur'), N('h', 'Hauteur')),
    h('div', { class: 'row tight' }, h(Btn, { onClick: () => setEl({ x: round2((W - el.w) / 2) }) }, 'Centrer'), h(Btn, { onClick: () => setEl({ y: round2((H - el.h) / 2) }) }, 'Centrer en hauteur')));
}

function StepLayout() {
  const p = App.p, d = edDesign();
  if (!d) return h('div', { class: 'pane', key: 'layout-empty' }, h('h1', {}, 'Mise en page'), h('p', { class: 'lead' }, 'Importez d’abord le fichier Excel pour mettre en page les badges.'), h(Btn, { kind: 'primary', onClick: () => go(0) }, 'Importer les participants'));
  const person = edPerson(d), { w: W, h: H } = p.size, el = selEl();
  const aw = App.ui.matW - 72, ah = App.ui.matH - 120;
  const z1 = Math.min((aw - 40) / (2 * W), ah / H), z2 = Math.min(aw / W, (ah - 50) / (2 * H)), zoom = clamp(Math.max(z1, z2), 1, 12), stack = z2 > z1;
  const listSide = side => h('div', { class: 'ellist' }, h('h3', {}, side === 'front' ? 'Recto' : 'Verso'),
    d.els[side].filter(e => offered(e, d)).map(e => h('div', { key: e.id, class: 'elrow' + (App.ui.sel === e.id && App.ui.side === side ? ' on' : '') + (isShown(e) ? '' : ' off') },
      h('button', { type: 'button', class: 'name', onClick: () => selectEl(side, e.id) }, FIELD_LABEL[e.field]),
      h(IconBtn, { n: isShown(e) ? 'eye' : 'eyeoff', label: (isShown(e) ? 'Masquer : ' : 'Afficher : ') + FIELD_LABEL[e.field], onClick: () => toggleEl(side, e) }))),
    h('button', { type: 'button', class: 'link addlogo', onClick: () => newLogo(d.id, side) }, 'Ajouter un logo'));
  const filter = x => designFor(p, x) === d;
  return h('div', { class: 'editor', key: 'editor' },
    h('div', { class: 'ed-left' },
      h(Field, { label: 'Design' }, h(Sel, { value: d.id, options: p.designs.map(x => [x.id, x.name]), on: v => { App.ui.designId = v; App.ui.sel = null; redraw(); } })),
      listSide('front'), listSide('back'),
      h('div', { class: 'centre' }, h(Check, { label: 'Centrer le verso automatiquement', checked: d.centerBack, on: v => setCentre(d.id, v) }),
        d.centerBack ? h(Field, { label: 'Écart entre les éléments' }, h(Num, { value: round1(d.backGap == null ? H * 0.035 : d.backGap), min: 0, max: 40, step: 0.5, unit: 'mm', on: v => mutate(q => { q.designs.find(x => x.id === d.id).backGap = v; }) })) : null),
      h('div', { class: 'ed-actions' },
        p.designs.length > 1 ? h(Btn, { onClick: () => { mutate(q => { const src = q.designs.find(x => x.id === d.id); for (const x of q.designs) if (x.id !== d.id) Object.assign(x, { els: JSON.parse(JSON.stringify(src.els)), centerBack: src.centerBack, backGap: src.backGap }); }); toast('Mise en page appliquée à tous les designs.', 'ok', { label: 'Annuler', fn: undo }); } }, 'Appliquer à tous les designs') : null,
        h(Btn, { kind: 'ghost', onClick: () => { App.ui.sel = null; mutate(q => {
          const t = q.designs.find(x => x.id === d.id), els = defaultElements(W, H);
          for (const s of ['front', 'back']) els[s].push(...t.els[s].filter(e => e.type === 'logo'));      // les logos restent
          Object.assign(t, { els, centerBack: true, backGap: null });
        }); toast('Mise en page réinitialisée.', 'ok', { label: 'Annuler', fn: undo }); } }, 'Réinitialiser'))),
    h('div', { class: 'mat ed-mat', style: { '--cm': zoom * 10 + 'px' }, ref: watchMat, onPointerdown: e => { if (e.target === e.currentTarget || e.target.classList.contains('mat-badges')) { App.ui.sel = null; redraw(); } } },
      h('div', { class: 'mat-badges' + (stack ? ' stack' : '') },
        h('figure', {}, h(EditFace, { d, side: 'front', person, zoom }), h('figcaption', {}, 'Recto')),
        h('figure', {}, h(EditFace, { d, side: 'back', person, zoom }), h('figcaption', {}, 'Verso'))),
      h('div', { class: 'mat-foot' }, h(PersonNav, { filter }), h('span', { class: 'dim' }, 'Glissez pour déplacer. Alt : sans aimantation. Flèches : 0,5 mm.'))),
    h('div', { class: 'ed-right' }, el
      ? h('div', { key: App.ui.side + el.id }, h('h2', {}, FIELD_LABEL[el.field]),
        isShown(el) ? null : h('p', { class: 'alert' }, 'Élément masqué. ', h('button', { type: 'button', class: 'link', onClick: () => toggleEl(App.ui.side, el) }, 'Afficher')),
        el.type === 'photo' ? h(PhotoProps, { el }) : el.type === 'contacts' ? h(ContactProps, { el }) : el.type === 'logo' ? h(LogoProps, { el }) : h(TextProps, { el }),
        h(PosProps, { el }))
      : h('div', { key: 'none', class: 'noselection' }, h('h2', {}, 'Réglages'), h('p', { class: 'dim' }, 'Cliquez sur un élément du badge pour changer sa police, sa couleur, sa forme ou sa position.'))));
}
