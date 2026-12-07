/* ---------- Modèle : projet, formats, rôles, éléments par défaut ---------- */

const PAPERS = {
  A4: { label: 'A4', w: 210, h: 297 }, A3: { label: 'A3', w: 297, h: 420 }, A5: { label: 'A5', w: 148, h: 210 },
  SRA3: { label: 'SRA3', w: 320, h: 450 }, Letter: { label: 'US Letter', w: 215.9, h: 279.4 }
};
const PRESETS = [
  { id: 'cb', label: 'Carte bancaire', w: 54, h: 85.6 }, { id: 'm', label: 'Tour de cou', w: 70, h: 100 },
  { id: 'a7', label: 'A7', w: 74, h: 105 }, { id: 'l', label: 'Grand pass', w: 90, h: 130 },
  { id: 'a6', label: 'A6', w: 105, h: 148 }
];
const COUNTS = [1, 2, 4, 6, 8, 9, 10, 12, 15, 16];

const SHAPES = [
  ['rect', 'Rectangle'], ['rounded', 'Coins arrondis'], ['circle', 'Cercle'], ['ellipse', 'Ovale'],
  ['arch', 'Arche'], ['hexagon', 'Hexagone'], ['octagon', 'Octogone'], ['diamond', 'Losange']
];
const FRAMES = [['none', 'Aucun'], ['simple', 'Simple'], ['double', 'Double'], ['dashed', 'Tirets'], ['dotted', 'Points']];

const FIELD_LABEL = {
  photo: 'Photo', name: 'Nom et prénom', role: 'Rôle', commission: 'Commission', date: 'Date de l’événement',
  logo: 'Logo', stage: 'Scène (artiste)', schedule: 'Horaires (artiste)', title: 'Titre du verso', contacts: 'Contacts'
};

function newProject() {
  return {
    app: 'BadGenerator', version: 1, name: 'Mon événement',
    event: { showDate: false, start: '', end: '', format: 'long', text: '', showSchedule: false, showStage: false },
    people: [], contacts: [], designs: [], fonts: [],
    sheet: {
      mode: 'size', paper: 'A4', orient: 'auto', w: 70, h: 100, count: 8, badgeOrient: 'portrait',
      margin: 5, gutter: 0, bleed: 0, marks: 'corner', flip: 'long', dx: 0, dy: 0, order: 'role'
    },
    size: { w: 70, h: 100 }
  };
}

/* ---------- Rôles ---------- */
const roleKey = r => norm(r);
const isArtist = r => /\bartist/.test(norm(r));
const roleLabel = r => r || '(sans rôle)';
function rolesOf(p) {
  const m = new Map();
  for (const x of p.people) {
    const k = roleKey(x.role);
    if (!m.has(k)) m.set(k, { key: k, label: x.role, count: 0 });
    m.get(k).count++;
  }
  return [...m.values()];
}
const designFor = (p, person) => p.designs.find(d => d.roles.includes(roleKey(person.role))) || null;
const fullName = x => [x.prenom, x.nom].filter(Boolean).join(' ');
const personKey = x => norm(x.prenom) + '|' + norm(x.nom);

function newSide() { return { assetId: null, fit: 'cover', bg: '#ffffff' }; }
function newDesign(p, name, roles) {
  return { id: uid(), name, roles, front: newSide(), back: newSide(), sameBack: true, centerBack: true, els: defaultElements(p.size.w, p.size.h) };
}
/* Un design par rôle non couvert ; les rôles disparus du fichier sont retirés */
function syncDesigns(p) {
  const roles = rolesOf(p), keys = new Set(roles.map(r => r.key));
  for (const d of p.designs) d.roles = d.roles.filter(k => keys.has(k));
  const covered = new Set(p.designs.flatMap(d => d.roles));
  for (const r of roles) if (!covered.has(r.key)) {
    const reuse = p.designs.find(d => !d.roles.length && norm(d.name) === r.key);
    if (reuse) reuse.roles.push(r.key);
    else p.designs.push(newDesign(p, roleLabel(r.label), [r.key]));
  }
  p.designs = p.designs.filter(d => d.roles.length || d.front.assetId || d.back.assetId);
}
function moveRole(p, key, designId) {
  const label = (rolesOf(p).find(r => r.key === key) || {}).label;
  const src = p.designs.find(d => d.roles.includes(key));
  if (src) src.roles = src.roles.filter(k => k !== key);
  let dst = p.designs.find(d => d.id === designId);
  if (!dst) {                                   // nouveau design, en partant de l'ancien
    dst = newDesign(p, roleLabel(label), []);
    if (src) { dst.els = JSON.parse(JSON.stringify(src.els)); dst.centerBack = src.centerBack; dst.backGap = src.backGap; }
    p.designs.push(dst);
  }
  dst.roles.push(key);
  for (const d of p.designs) if (d.autoName !== false) d.name = designAutoName(p, d);
  p.designs = p.designs.filter(d => d.roles.length);
}
function designAutoName(p, d) {
  const roles = rolesOf(p);
  const names = d.roles.map(k => roleLabel((roles.find(r => r.key === k) || {}).label));
  return names.length ? names.join(' + ') : d.name;
}
const sideOf = (d, side) => side === 'back' && d.sameBack ? d.front : d[side];

/* ---------- Dates ---------- */
function formatDate(ev) {
  if (ev.format === 'text') return ev.text.trim();
  const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  const a = parse(ev.start); let b = parse(ev.end);
  if (!a) return '';
  if (b && b <= a) b = null;
  if (ev.format === 'short') {
    const f = d => d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return b ? `${f(a)} – ${f(b)}` : f(a);
  }
  const day = d => d.getDate() === 1 ? '1er' : String(d.getDate());
  const mon = d => d.toLocaleDateString('fr-FR', { month: 'long' });
  const full = d => `${day(d)} ${mon(d)} ${d.getFullYear()}`;
  if (!b) return full(a);
  if (a.getFullYear() !== b.getFullYear()) return `${full(a)} – ${full(b)}`;
  if (a.getMonth() !== b.getMonth()) return `${day(a)} ${mon(a)} – ${full(b)}`;
  return `${day(a)} – ${full(b)}`;
}

/* ---------- Planche ---------- */
function gridFor(pw, ph, w, h, m, g) {
  const n = (P, s) => Math.max(0, Math.floor((P - 2 * m + g + 0.02) / (s + g)));
  return { cols: n(pw, w), rows: n(ph, h) };
}
function computeSheet(sh) {
  const paper = PAPERS[sh.paper] || PAPERS.A4;
  const orients = sh.orient === 'auto' ? ['portrait', 'landscape'] : [sh.orient];
  const g = Math.max(sh.gutter, 2 * sh.bleed), m = Math.max(sh.margin, sh.bleed);
  let best = null;
  for (const o of orients) {
    const pw = o === 'portrait' ? paper.w : paper.h, ph = o === 'portrait' ? paper.h : paper.w;
    if (sh.mode === 'count') {
      for (let c = 1; c <= sh.count; c++) {
        if (sh.count % c) continue;
        const r = sh.count / c;
        const w = Math.floor((pw - 2 * m - (c - 1) * g) / c * 10) / 10, hh = Math.floor((ph - 2 * m - (r - 1) * g) / r * 10) / 10;
        if (w < 15 || hh < 15) continue;
        const target = sh.badgeOrient === 'portrait' ? 1 / Math.SQRT2 : Math.SQRT2;
        const score = -Math.abs(Math.log(w / hh / target));
        if (!best || score > best.score) best = { o, pw, ph, cols: c, rows: r, w, h: hh, score };
      }
    } else {
      const { cols, rows } = gridFor(pw, ph, sh.w, sh.h, m, g);
      if (!best || cols * rows > best.cols * best.rows) best = { o, pw, ph, cols, rows, w: sh.w, h: sh.h };
    }
  }
  if (!best) {
    const pw = paper.w, ph = paper.h;
    best = { o: 'portrait', pw, ph, cols: 0, rows: 0, w: sh.w, h: sh.h };
  }
  const per = best.cols * best.rows;
  const gw = best.cols * best.w + (best.cols - 1) * g, gh = best.rows * best.h + (best.rows - 1) * g;
  return { ...best, per, gutter: g, margin: m, bleed: sh.bleed, x0: (best.pw - gw) / 2, y0: (best.ph - gh) / 2, gw, gh };
}
/* Position d'une case au recto (côté 'front') et, en miroir, au verso */
function cellRect(L, i) {
  const c = i % L.cols, r = Math.floor(i / L.cols);
  return { x: L.x0 + c * (L.w + L.gutter), y: L.y0 + r * (L.h + L.gutter) };
}
/* Retournement : 'cols' = autour d'un axe vertical, 'rows' = autour d'un axe horizontal (contenu tourné de 180°) */
function flipAxis(L, flip) {
  const landscape = L.o === 'landscape';
  return (flip === 'long') !== landscape ? 'cols' : 'rows';
}
function backRect(L, i, flip) {
  const f = cellRect(L, i);
  return flipAxis(L, flip) === 'cols'
    ? { x: L.pw - f.x - L.w, y: f.y, rot: false }
    : { x: f.x, y: L.ph - f.y - L.h, rot: true };
}
function printList(p, roleFilter) {
  let list = p.people.filter(x => x.included !== false && designFor(p, x));
  if (roleFilter) list = list.filter(x => roleFilter.has(roleKey(x.role)));
  const order = p.sheet.order;
  if (order === 'alpha') list = [...list].sort((a, b) => (a.nom || a.prenom).localeCompare(b.nom || b.prenom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
  if (order === 'role') {
    const idx = new Map(rolesOf(p).map((r, i) => [r.key, i]));
    list = list.map((x, i) => [x, i]).sort((a, b) => idx.get(roleKey(a[0].role)) - idx.get(roleKey(b[0].role)) || a[1] - b[1]).map(x => x[0]);
  }
  return list;
}

/* ---------- Éléments ---------- */
function textEl(id, field, x, y, w, hh, size, extra) {
  return {
    id, type: 'text', field, x, y, w, h: hh, font: 'Segoe UI', bold: false, italic: false, size, color: 'auto',
    align: 'center', valign: 'middle', upper: false, ls: 0, visible: true,
    bg: { mode: 'none', color: '#ffffff', opacity: 0.85, radius: 2, pad: 1.5, border: 0, borderColor: 'auto' }, ...extra
  };
}
function defaultElements(W, H) {
  const land = W > H * 1.1, u = Math.sqrt(W * H) / 83.67;        // 1 pour un badge 70 × 100
  const s = v => Math.max(4, Math.round(v * u * 2) / 2);
  const R = (x, y, w, hh) => [round2(x * W), round2(y * H), round2(w * W), round2(hh * H)];
  const photo = (x, y, w, hh) => ({
    id: 'photo', type: 'photo', field: 'photo', x, y, w, h: hh, visible: true, shape: 'rounded', radius: 12,
    frame: { style: 'simple', width: round1(0.8 * u), color: '#ffffff', image: null }
  });
  let front;
  if (land) {
    const pw = Math.min(0.3 * W, 0.62 * H);
    const A = { align: 'left' };
    front = [
      photo(round2(0.06 * W), round2(0.5 * H - pw * 0.6), round2(pw), round2(pw * 1.2)),
      textEl('name', 'name', ...R(0.42, 0.2, 0.53, 0.22), s(15), { ...A, bold: true, lastUpper: false, order: 'pn', twoLines: false }),
      textEl('role', 'role', ...R(0.42, 0.44, 0.53, 0.11), s(10), { ...A, bold: true, upper: true, ls: 4 }),
      textEl('commission', 'commission', ...R(0.42, 0.56, 0.53, 0.1), s(9), A),
      textEl('stage', 'stage', ...R(0.42, 0.66, 0.53, 0.09), s(8), { ...A, prefix: '' }),
      textEl('schedule', 'schedule', ...R(0.42, 0.75, 0.53, 0.09), s(8), { ...A, prefix: '' }),
      textEl('date', 'date', ...R(0.42, 0.86, 0.53, 0.08), s(7), A)
    ];
  } else {
    const pw = Math.min(0.46 * W, 0.34 * H / 1.15);
    front = [
      photo(round2((W - pw) / 2), round2(0.16 * H), round2(pw), round2(pw * 1.15)),
      textEl('name', 'name', ...R(0.06, 0.565, 0.88, 0.12), s(17), { bold: true, lastUpper: false, order: 'pn', twoLines: false }),
      textEl('role', 'role', ...R(0.06, 0.695, 0.88, 0.06), s(11), { bold: true, upper: true, ls: 4 }),
      textEl('commission', 'commission', ...R(0.06, 0.76, 0.88, 0.05), s(9.5), {}),
      textEl('stage', 'stage', ...R(0.06, 0.815, 0.88, 0.045), s(8.5), { prefix: '' }),
      textEl('schedule', 'schedule', ...R(0.06, 0.86, 0.88, 0.045), s(8.5), { prefix: '' }),
      textEl('date', 'date', ...R(0.06, 0.925, 0.88, 0.045), s(8), {})
    ];
  }
  const back = [
    textEl('title', 'title', ...R(0.06, land ? 0.06 : 0.05, 0.88, land ? 0.13 : 0.09), s(13), { bold: true, text: 'Contacts' }),
    {
      id: 'contacts', type: 'contacts', field: 'contacts', visible: true, font: 'Segoe UI',
      ...(([x, y, w, hh]) => ({ x, y, w, h: hh }))(R(0.06, land ? 0.22 : 0.16, 0.88, land ? 0.7 : 0.78)),
      style: 'list', columns: land ? 2 : 1, layout: 'line', align: 'left', valign: 'middle', fill: false, gap: round2(1.6 * u), rules: true, cards: { ...CARD0 },
      name: { bold: true, size: s(9), color: 'auto' }, role: { bold: false, size: s(7), color: 'auto' }, phone: { bold: true, size: s(9), color: 'auto' },
      bg: { mode: 'text', color: '#ffffff', opacity: 0.9, radius: 2.5, pad: 3, border: 0, borderColor: 'auto' }
    }
  ];
  return { front, back };
}
/* Change d'orientation : reprend le style, pas la position. Logos et éléments changés de face gardent leur place relative. */
function restyle(els, from, to) {
  const def = defaultElements(to.w, to.h), keep = ['x', 'y', 'w', 'h', 'size', 'align', 'columns'], out = {};
  for (const side of ['front', 'back'])
    out[side] = els[side].map(old => {
      const d = def[side].find(e => e.id === old.id);
      if (!d) {
        const k = Math.sqrt(to.w * to.h / (from.w * from.h)), wide = old.type === 'logo' ? 1 : to.w / from.w / k;
        const w = Math.min(old.w * k * wide, to.w), h = old.h * k;
        return { ...old, w, h, x: (old.x + old.w / 2) / from.w * to.w - w / 2, y: (old.y + old.h / 2) / from.h * to.h - h / 2, ...(old.size ? { size: old.size * k } : {}) };
      }
      const n = { ...old };
      for (const k of keep) if (k in d) n[k] = d[k];
      if (d.type === 'contacts') for (const k of ['name', 'role', 'phone']) n[k] = { ...old[k], size: d[k].size };
      return n;
    });
  return out;
}
function rescale(els, from, to) {
  const orient = s => s.w > s.h * 1.1 ? 1 : 0;
  if (orient(from) !== orient(to)) return restyle(els, from, to);
  const kx = to.w / from.w, ky = to.h / from.h, k = Math.sqrt(kx * ky);
  const out = JSON.parse(JSON.stringify(els));
  for (const side of ['front', 'back'])
    for (const e of out[side]) {
      e.x *= kx; e.y *= ky; e.w *= kx; e.h *= ky;
      if (e.size) e.size *= k;
      if (e.frame) { e.frame.width *= k; if (e.frame.image) { e.frame.image.dx *= kx; e.frame.image.dy *= ky; } }
      for (const f of [e.bg, e.cards]) if (f) { f.pad *= k; f.radius *= k; f.border = (f.border || 0) * k; }
      if (e.gap) e.gap *= k;
      if (e.type === 'contacts') for (const n of ['name', 'role', 'phone']) e[n].size *= k;
    }
  return out;
}
/* Appelé après chaque modification */
function normalise(p) {
  const L = computeSheet(p.sheet);
  if (L.per > 0 && (L.w !== p.size.w || L.h !== p.size.h)) {
    const to = { w: L.w, h: L.h };
    for (const d of p.designs) { d.els = rescale(d.els, p.size, to); if (d.backGap != null) d.backGap *= to.h / p.size.h; }
    p.size = to;
  }
  if (p.contacts.length > 10) p.contacts.length = 10;
}
/* Fichier enregistré → projet utilisable */
function migrate(raw) {
  const base = newProject();
  const p = { ...base, ...raw, event: { ...base.event, ...raw.event }, sheet: { ...base.sheet, ...raw.sheet } };
  for (const k of ['people', 'contacts', 'designs', 'fonts']) if (!Array.isArray(p[k])) p[k] = [];
  for (const d of p.designs) for (const side of ['front', 'back']) for (const e of d.els[side])       // projets d'une version antérieure
    if (e.type === 'contacts') { e.cards = { ...CARD0, ...e.cards }; if (!e.valign) e.valign = 'top'; }
  return p;
}

/* ---------- Logos, changement de face ---------- */
function addLogo(p, d, side, asset, id) {
  const { w: W, h: H } = p.size, ar = asset.w / asset.h;
  let w = W * 0.3, h = w / ar;
  if (h > H * 0.11) { h = H * 0.11; w = h * ar; }
  d.els[side].push({ id, type: 'logo', field: 'logo', assetId: asset.id, visible: true, x: round2((W - w) / 2), y: round2(side === 'front' ? H * 0.025 : H * 0.975 - h), w: round2(w), h: round2(h) });
}
const faceOf = (d, id) => d.els.back.some(e => e.id === id) ? 'back' : 'front';
function moveElSide(p, d, id, to) {
  const from = to === 'back' ? 'front' : 'back', i = d.els[from].findIndex(e => e.id === id);
  if (i < 0) return;
  const [e] = d.els[from].splice(i, 1), { w: W, h: H } = p.size, land = W > H * 1.1;
  if (e.type === 'logo') e.y = round2(clamp(e.y, 0, H - e.h));
  else if (to === 'front') { const q = defaultElements(W, H).front.find(x => x.id === id); if (q) Object.assign(e, { x: q.x, y: q.y, w: q.w, h: q.h, align: q.align }); }
  else {
    const hh = H * (land ? 0.085 : 0.05);
    Object.assign(e, { x: round2(W * 0.06), w: round2(W * 0.88), h: round2(hh), y: round2(H * (id === 'stage' ? (land ? 0.79 : 0.855) : (land ? 0.885 : 0.91))), align: 'center' });
    const c = d.els.back.find(x => x.type === 'contacts'), limit = H * (land ? 0.77 : 0.84);
    if (c && !d.centerBack && c.y + c.h > limit) c.h = round2(Math.max(H * 0.2, limit - c.y));
  }
  d.els[to].push(e);
}
