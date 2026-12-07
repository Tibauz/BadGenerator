/* ---------- Composants communs ---------- */
const ICONS = {
  undo: 'M4 9h9a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4', redo: 'M20 9h-9a5 5 0 0 0 0 10h5M20 9l-4-4M20 9l-4 4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', eyeoff: 'M3 3l18 18M6 6.5C3.500 8.200 2 12 2 12s4 7 10 7c1.800 0 3.300-.5 4.600-1.200M10 5.200A9 9 0 0 1 12 5c6 0 10 7 10 7s-.8 1.500-2.400 3.200',
  plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  check: 'M5 12.500l4.500 4.500L19 7.500', alignL: 'M4 6h16M4 12h10M4 18h13', alignC: 'M4 6h16M7 12h10M5.500 18h13', alignR: 'M4 6h16M10 12h10M7 18h13',
  top: 'M4 4h16M12 20V9M8 12l4-4 4 4', mid: 'M4 12h16M12 3v5M12 16v5', bot: 'M4 20h16M12 4v11M8 12l4 4 4-4', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'
};
const Icon = ({ n, s }) => h('svg', { class: 'ico', viewBox: '0 0 24 24', width: s || 18, height: s || 18, 'aria-hidden': 'true' }, h('path', { d: ICONS[n] }));
const Btn = ({ kind, children, ...p }) => h('button', { type: 'button', ...p, class: 'btn ' + (kind || '') }, children);
const IconBtn = ({ n, label, ...p }) => h('button', { type: 'button', title: label, 'aria-label': label, ...p, class: 'ibtn ' + (p.class || '') }, h(Icon, { n }));
const Field = ({ label, hint, children, cls }) => h('label', { class: 'field ' + (cls || '') }, h('span', { class: 'lbl' }, label), children, hint ? h('small', {}, hint) : null);
const Group = ({ label, hint, children, cls }) => h('div', { class: 'field ' + (cls || '') }, h('span', { class: 'lbl' }, label), children, hint ? h('small', {}, hint) : null);
const Check = ({ label, checked, on, hint }) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!checked, onChange: e => on(e.target.checked) }), h('span', {}, label, hint ? h('small', {}, hint) : null));
const Seg = ({ value, options, on, label }) => h('div', { class: 'seg', role: 'group', 'aria-label': label || null },
  options.map(([v, l, t]) => h('button', { type: 'button', key: String(v), title: t || null, 'aria-label': t || null, 'aria-pressed': String(v === value), onClick: () => on(v) }, l)));
const Sel = ({ value, options, on, label }) => h('select', { value, 'aria-label': label || null, onChange: e => on(e.target.value) }, options.map(([v, l]) => h('option', { key: v, value: v }, l)));
const Text = ({ value, on, ...p }) => h('input', { type: 'text', value: value || '', ...p, onInput: e => on(e.target.value) });
function Num({ value, on, min, max, step, unit, label }) {
  const commit = e => {
    const v = parseNum(e.target.value);
    if (v == null) { e.target.value = value; return; }
    const c = clamp(v, min == null ? -1e6 : min, max == null ? 1e6 : max);
    e.target.value = c;
    if (c !== value) on(c);
  };
  return h('span', { class: 'num' }, h('input', { type: 'number', value, min, max, step: step || 1, 'aria-label': label || null, onChange: commit }), unit ? h('i', {}, unit) : null);
}
const Range = ({ value, on, min, max, step, label }) => h('input', { type: 'range', min, max, step: step || 1, value, 'aria-label': label || null, onInput: e => on(parseFloat(e.target.value)) });
function Color({ value, on, auto, label }) {
  const isAuto = value === 'auto';
  return h('span', { class: 'color' },
    auto ? h('button', { type: 'button', class: 'chip', 'aria-pressed': String(isAuto), title: 'Noir ou blanc selon le fond', onClick: () => on(isAuto ? DARK : 'auto') }, 'Auto') : null,
    h('input', { type: 'color', value: isAuto ? '#808080' : value, class: isAuto ? 'dim' : '', 'aria-label': label || 'Couleur', onInput: e => on(e.target.value) }),
    h('code', {}, isAuto ? '' : value));
}

/* ---------- Personne et design affichés dans l'aperçu ---------- */
const SAMPLE = { id: 'sample', prenom: 'Camille', nom: 'Martin', role: 'Coordinateur', commission: 'Accueil', horaires: '', scene: '', photoId: null };
let sampleDesign = null;
function curPerson() {
  const { people } = App.p;
  if (!people.length) return SAMPLE;
  App.ui.person = clamp(App.ui.person, 0, people.length - 1);
  return people[App.ui.person];
}
function curDesign(person) {
  const d = designFor(App.p, person) || App.p.designs[0];
  if (d) return d;
  if (!sampleDesign || sampleDesign.k !== App.p.size.w + 'x' + App.p.size.h) sampleDesign = { ...newDesign(App.p, 'Exemple', []), k: App.p.size.w + 'x' + App.p.size.h };
  return sampleDesign;
}
function stepPerson(dir, filter) {
  const n = App.p.people.length;
  for (let i = 1; i <= n; i++) {
    const k = (App.ui.person + dir * i + n * 2) % n;
    if (!filter || filter(App.p.people[k])) { App.ui.person = k; break; }
  }
  redraw();
}
function PersonNav({ filter }) {
  const list = filter ? App.p.people.filter(filter) : App.p.people, x = curPerson();
  if (!App.p.people.length) return h('div', { class: 'pnav' }, h('span', {}, 'Exemple'));
  return h('div', { class: 'pnav' },
    h(IconBtn, { n: 'left', label: 'Personne précédente', onClick: () => stepPerson(-1, filter), disabled: list.length < 2 }),
    h('span', {}, h('b', {}, fullName(x)), ' · ', roleLabel(x.role)),
    h(IconBtn, { n: 'right', label: 'Personne suivante', onClick: () => stepPerson(1, filter), disabled: list.length < 2 }));
}

/* Tapis de coupe avec le badge recto et verso */
function Mat() {
  const person = curPerson(), d = curDesign(person), { w: W, h: H } = App.p.size, land = W > H;
  const mw = App.ui.matW - 44, width = Math.max(90, land ? Math.min(330, mw, 250 * W / H) : Math.min(188, (mw - 28) / 2, 300 * W / H));
  return h('aside', { class: 'mat', style: { '--cm': width / W * 10 + 'px' }, ref: watchMat },
    h('div', { class: 'mat-badges' + (land ? ' stack' : '') },
      h('figure', {}, h(BadgeSvg, { p: App.p, design: d, side: 'front', person, width, idp: 'mf' }), h('figcaption', {}, 'Recto')),
      h('figure', {}, h(BadgeSvg, { p: App.p, design: d, side: 'back', person, width, idp: 'mb' }), h('figcaption', {}, 'Verso'))),
    h('div', { class: 'mat-foot' }, h(PersonNav, {}), h('span', { class: 'dim' }, `${fr(App.p.size.w)} × ${fr(App.p.size.h)} mm`)));
}

/* ---------- Fenêtres ---------- */
function Modal({ title, children, foot, onClose, wide }) {
  return h('div', { class: 'veil', onPointerdown: e => { if (e.target === e.currentTarget) onClose(); } },
    h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header', {}, h('h2', {}, title), h(IconBtn, { n: 'x', label: 'Fermer', onClick: onClose })),
      h('div', { class: 'modal-body' }, children),
      foot ? h('footer', {}, foot) : null));
}
function openPerson(id) {
  const x = App.p.people.find(q => q.id === id);
  if (!x) return;
  App.ui.person = App.p.people.indexOf(x);
  App.ui.modal = { type: 'person', draft: JSON.parse(JSON.stringify(x)) };
  redraw();
}
function PersonModal({ m }) {
  const x = m.draft, set = (k, v) => { x[k] = v; redraw(); };
  const close = () => { App.ui.modal = null; redraw(); };
  const save = () => {
    mutate(p => {
      const t = p.people.find(q => q.id === x.id);
      if (t) Object.assign(t, x);
      syncDesigns(p);
    });
    close();
  };
  const d = designFor(App.p, x) || curDesign(x), el0 = d.els.front.find(e => e.type === 'photo');
  const el = { ...el0, x: 0, y: 0 }, crop = x.crop || { x: 0.5, y: 0.35, z: 1 }, setCrop = c => set('crop', { ...crop, ...c });
  const k = Math.min(220 / el.w, 260 / el.h);
  const drag = e => {
    const a = Assets.get(x.photoId);
    if (!a) return;
    e.preventDefault();
    const box = shapeBox(el.shape, 0, 0, el.w, el.h), pl = placeImage(a, box, 'cover', crop.x, crop.y, crop.z);
    const x0 = e.clientX, y0 = e.clientY;
    const mv = ev => {
      const dx = (ev.clientX - x0) / k / box.w * pl.sw, dy = (ev.clientY - y0) / k / box.h * pl.sh;
      setCrop({ x: pl.sw < 0.999 ? clamp(crop.x - dx / (1 - pl.sw), 0, 1) : crop.x, y: pl.sh < 0.999 ? clamp(crop.y - dy / (1 - pl.sh), 0, 1) : crop.y });
    };
    const upH = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', upH); };
    addEventListener('pointermove', mv); addEventListener('pointerup', upH);
  };
  const choose = async () => {
    const [f] = await pickFiles({ accept: IMG_ACCEPT });
    if (!f) return;
    try { const a = await addImage(f, PHOTO_MAX, f.name); x.photoId = a.id; x.crop = null; redraw(); } catch (e) { toast(e.message, 'error'); }
  };
  const F = (k2, label, p) => h(Field, { label }, h(Text, { value: x[k2], on: v => set(k2, v), ...p }));
  return h(Modal, { title: fullName(x) || 'Personne', onClose: close, wide: true, foot: [h(Btn, { key: 'c', onClick: close }, 'Annuler'), h(Btn, { key: 's', kind: 'primary', onClick: save }, 'Enregistrer')] },
    h('div', { class: 'person' },
      h('div', { class: 'person-photo' },
        h('svg', { viewBox: `0 0 ${U(el.w)} ${U(el.h)}`, width: el.w * k, height: el.h * k, class: x.photoId ? 'grab' : '', onPointerdown: drag }, primsToSvg(layoutPhoto(el, x), 'pm')),
        x.photoId ? h(Field, { label: 'Zoom' }, h(Range, { value: crop.z || 1, min: 1, max: 4, step: 0.05, on: v => setCrop({ z: v }) })) : null,
        x.photoId ? h('small', {}, 'Glissez la photo pour la recadrer.') : null,
        h('div', { class: 'row' }, h(Btn, { onClick: choose }, x.photoId ? 'Changer la photo' : 'Choisir une photo'), x.photoId ? h(Btn, { kind: 'ghost', onClick: () => { x.photoId = null; x.crop = null; redraw(); } }, 'Retirer') : null)),
      h('div', { class: 'grid2' }, F('prenom', 'Prénom'), F('nom', 'Nom'), F('role', 'Rôle', { list: 'roles' }), F('commission', 'Commission'), F('telephone', 'Téléphone'),
        isArtist(x.role) ? F('scene', 'Scène') : null, isArtist(x.role) ? F('horaires', 'Horaires de passage', { placeholder: '21h30 - 22h45' }) : null,
        h('datalist', { id: 'roles' }, rolesOf(App.p).map(r => h('option', { key: r.key, value: r.label }))))));
}
