/* ---------- Contacts : présentations, encadrés, espacement ---------- */

const CARD0 = { on: false, color: '#ffffff', opacity: 0.9, radius: 2, pad: 1.6, border: 0, borderColor: 'auto' };

/* Présentations toutes faites, modifiables ensuite */
const CONTACT_STYLES = [
  { id: 'list', label: 'Liste encadrée', layout: 'line', columns: 1, rules: true, gap: 1.6, align: 'left', frame: 'panel' },
  { id: 'clean', label: 'Sans encadré', layout: 'line', columns: 1, rules: false, gap: 2.4, align: 'left', frame: 'none' },
  { id: 'cards', label: 'Cartes', layout: 'line', columns: 1, rules: false, gap: 1.4, align: 'left', frame: 'cards' },
  { id: 'outline', label: 'Contours', layout: 'line', columns: 1, rules: false, gap: 1.6, align: 'left', frame: 'outline' },
  { id: 'center', label: 'Centrée', layout: 'stack', columns: 1, rules: false, gap: 2.2, align: 'center', frame: 'none' },
  { id: 'cards2', label: 'Cartes centrées', layout: 'stack', columns: 2, rules: false, gap: 2, align: 'center', frame: 'cards' },
  { id: 'table', label: 'Tableau', layout: 'table', columns: 1, rules: true, gap: 1.4, align: 'left', frame: 'panel' },
  { id: 'compact', label: 'Une ligne', layout: 'compact', columns: 1, rules: true, gap: 1.2, align: 'left', frame: 'panel' }
];
function applyContactStyle(el, st, u) {
  Object.assign(el, { style: st.id, layout: st.layout, columns: st.columns, rules: st.rules, gap: round2(st.gap * u), align: st.align });
  const cards = { ...CARD0, ...el.cards };
  if (st.frame === 'cards') Object.assign(cards, { on: true, opacity: cards.opacity > 0.45 ? cards.opacity : 0.9, border: 0 });
  else if (st.frame === 'outline') Object.assign(cards, { on: true, opacity: 0, border: round2(0.3 * u), borderColor: 'auto' });
  else cards.on = false;
  el.cards = cards;
  el.bg = { ...el.bg, mode: st.frame === 'panel' ? (el.bg.mode === 'box' ? 'box' : 'text') : 'none' };
  if (st.frame === 'panel' && el.bg.opacity < 0.45) el.bg.opacity = 0.9;
  for (const k of ['name', 'role', 'phone']) if (['#14211d', '#4b5a54'].includes(el[k].color)) el[k] = { ...el[k], color: 'auto' };
}

function frameBox(f, box, auto) {
  const out = [], r = Math.min(f.radius || 0, box.w / 2, box.h / 2);
  if (f.opacity > 0) out.push({ k: 'path', d: roundPath(box.x, box.y, box.w, box.h, r), fill: f.color, opacity: f.opacity });
  if (f.border > 0) {
    const i = f.border / 2;
    out.push({ k: 'path', d: roundPath(box.x + i, box.y + i, box.w - f.border, box.h - f.border, Math.max(0, r - i)), stroke: f.borderColor === 'auto' || !f.borderColor ? auto : f.borderColor, sw: f.border });
  }
  return out;
}

/* Renvoie { prims, y, h } : y et h sont la zone réellement occupée */
function layoutContacts(el, contacts, auto) {
  const list = contacts.filter(c => c.nom || c.prenom || c.telephone || c.role);
  if (!list.length) return { prims: [], y: el.y, h: 0 };
  const has = el.bg.mode !== 'none', pad = has ? el.bg.pad : 0;
  const card = el.cards && el.cards.on ? el.cards : null;
  const ix = el.x + pad, iy = el.y + pad, iw = Math.max(4, el.w - 2 * pad), ih = Math.max(4, el.h - 2 * pad);
  const cols = Math.min(el.columns, list.length), rows = Math.ceil(list.length / cols);
  const colGap = cols > 1 ? Math.max(2, iw * 0.05) : 0, cw = (iw - colGap * (cols - 1)) / cols;
  const st = k => ({ font: el.font, bold: el[k].bold, italic: false });
  const col = k => el[k].color === 'auto' ? auto : el[k].color;
  const sz = (k, s) => el[k].size * PT * s, L = 1.22;
  const oneLine = el.layout === 'compact' || el.layout === 'table';
  const itemH = (c, s) => {
    const n = fullName(c) ? sz('name', s) * L : 0, r = c.role ? sz('role', s) * L : 0, t = c.telephone ? sz('phone', s) * L : 0;
    return (el.layout === 'stack' ? n + r + t : oneLine ? Math.max(n, r, t) : Math.max(n + r, t)) + (card ? 2 * card.pad * s : 0);
  };
  const rowHs = s => { const a = []; for (let r = 0; r < rows; r++) a.push(Math.max(...list.slice(r * cols, (r + 1) * cols).map(c => itemH(c, s)))); return a; };
  const sum = a => a.reduce((x, y) => x + y, 0);
  let s = 1, hs = rowHs(1);
  while (sum(hs) + (rows - 1) * el.gap * s > ih + 0.01 && s > 0.2) { s *= 0.97; hs = rowHs(s); }
  let gap = el.gap * s;
  const free = ih - sum(hs) - (rows - 1) * gap;
  if (el.fill && rows > 1 && free > 0) gap += free / (rows - 1);            // réparti sur toute la hauteur
  const used = sum(hs) + (rows - 1) * gap;
  const top = iy + (el.valign === 'middle' ? Math.max(0, (ih - used) / 2) : el.valign === 'bottom' ? Math.max(0, ih - used) : 0);

  const prims = [], cpx = card ? card.pad * s : 0, w = Math.max(2, cw - 2 * cpx);
  /* Un texte trop large est réduit individuellement */
  const put = (str, k, x, wd, base, align) => {
    if (!str || wd <= 0) return;
    const f = st(k); let size = sz(k, s) * shrink, tw = textWidth(str, f, size, 0);
    if (tw > wd) { size *= wd / tw; tw = wd; }
    prims.push({ k: 'text', x: align === 'right' ? x + wd - tw : align === 'center' ? x + (wd - tw) / 2 : x, y: base(size, capEm(f) * size), w: tw, str, ...f, size, color: col(k), ls: 0 });
  };
  const inLine = (y, k) => (size, cap) => y + sz(k, s) * L / 2 + cap / 2;
  const natural = (c, k) => { const str = k === 'phone' ? c.telephone : k === 'role' ? c.role : fullName(c); return str ? textWidth(str, st(k), sz(k, s), 0) : 0; };
  const widest = k => Math.max(0, ...list.map(c => natural(c, k))), g = Math.max(1.2 * s, w * 0.03);
  /* Tous les contacts gardent le même corps : réduction commune limitée, puis au cas par cas pour les noms très longs */
  let shrink = 1, nCol = 0, pCol = 0;
  if (!oneLine) {
    const need = Math.max(...list.map(c => el.layout === 'stack' ? Math.max(natural(c, 'name'), natural(c, 'role'), natural(c, 'phone')) : Math.max(natural(c, 'name'), natural(c, 'role')) + natural(c, 'phone') + Math.max(1.5, w * 0.06)));
    shrink = clamp(w / need, 0.8, 1);
  } else {
    const need = el.layout === 'table' ? widest('name') + widest('role') + widest('phone') + 2 * g : Math.max(...list.map(c => natural(c, 'name') + natural(c, 'role') + natural(c, 'phone') + 2 * g));
    shrink = clamp(w / need, 0.7, 1);
    pCol = Math.min(w * 0.4, widest('phone') * shrink);
    const rest = w - pCol - 2 * g, a = widest('name'), b = widest('role');
    nCol = a + b ? rest * a / (a + b) : rest;
  }
  let y = top;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ct = list[r * cols + c];
      if (!ct) continue;
      const inRow = Math.min(cols, list.length - r * cols);                       // dernière rangée incomplète : centrée avec le reste
      const x0 = ix + (c + (el.layout === 'stack' && el.align === 'center' ? (cols - inRow) / 2 : 0)) * (cw + colGap), x = x0 + cpx, name = fullName(ct), mid = y + hs[r] / 2, onMid = (size, cap) => mid + cap / 2;
      if (card) prims.push(...frameBox(card, { x: x0, y, w: cw, h: hs[r] }, auto));
      if (el.layout === 'stack') {
        const lines = [['name', name], ['role', ct.role], ['phone', ct.telephone]].filter(q => q[1]);
        let yy = mid - sum(lines.map(q => sz(q[0], s) * L)) / 2;
        for (const [k, str] of lines) { put(str, k, x, w, inLine(yy, k), el.align); yy += sz(k, s) * L; }
      } else if (el.layout === 'table') {
        put(name, 'name', x, nCol, onMid, 'left');
        put(ct.role, 'role', x + nCol + g, w - pCol - 2 * g - nCol, onMid, 'left');
        put(ct.telephone, 'phone', x + w - pCol, pCol, onMid, 'right');
      } else {
        const pw = Math.min(w * 0.5, natural(ct, 'phone') * shrink), lw = w - pw - (pw ? oneLine ? g : Math.max(1.5, w * 0.06) : 0);
        put(ct.telephone, 'phone', x + w - pw, pw, onMid, 'right');
        if (el.layout === 'compact') {
          const nw = Math.min(natural(ct, 'name') * shrink, ct.role ? Math.max(lw * 0.62, lw - g - natural(ct, 'role') * shrink) : lw), off = nw ? nw + g : 0;
          put(name, 'name', x, nw, onMid, 'left');
          put(ct.role, 'role', x + off, lw - off, onMid, 'left');
        } else {
          const nh = name ? sz('name', s) * L : 0, rh = ct.role ? sz('role', s) * L : 0, t0 = mid - (nh + rh) / 2;
          put(name, 'name', x, lw, inLine(t0, 'name'), 'left');
          put(ct.role, 'role', x, lw, inLine(t0 + nh, 'role'), 'left');
        }
      }
      if (el.rules && !card && r < rows - 1 && list[(r + 1) * cols + c]) {
        const ly = y + hs[r] + gap / 2;
        prims.push({ k: 'path', d: [['M', x, ly], ['L', x + w, ly]], stroke: col('role'), sw: 0.15, opacity: 0.35 });
      }
    }
    y += hs[r] + gap;
  }
  if (!has) return { prims, y: top, h: used };
  const box = el.bg.mode === 'text' ? { x: el.x, y: top - pad, w: el.w, h: used + 2 * pad } : { x: el.x, y: el.y, w: el.w, h: el.h };
  prims.unshift(...frameBox(el.bg, box, auto));
  return { prims, y: box.y, h: box.h };
}

/* ---------- Centrage automatique du verso ----------
   Empile les éléments visibles (hors logos) dans leur ordre vertical, centrés sur le badge.
   Renvoie Map(id → élément repositionné). */
function arrangeBack(p, design, person) {
  const { w: W, h: H } = p.size, out = new Map(), m = Math.max(2.5, H * 0.04), gap = design.backGap == null ? H * 0.035 : design.backGap;
  const items = [];
  for (const el of design.els.back) {
    if (el.visible === false || el.type === 'logo' || el.type === 'photo') continue;
    if (el.type === 'contacts') {
      if (p.contacts.some(c => c.nom || c.prenom || c.telephone || c.role)) items.push({ el, contacts: true });
      continue;
    }
    const s = fieldText(el, person, p);
    if (!s.trim()) continue;
    const b = primsBox(layoutText(el, s, '#000000'));
    items.push({ el, b });
  }
  items.sort((a, b) => a.el.y - b.el.y);
  /* Deux éléments côte à côte restent sur la même rangée */
  const rows = [];
  for (const it of items) {
    const last = rows[rows.length - 1], e = it.el;
    const beside = last && !it.contacts && last.every(q => !q.contacts && (q.el.x + q.el.w <= e.x + 0.5 || e.x + e.w <= q.el.x + 0.5)
      && Math.min(q.el.y + q.el.h, e.y + e.h) - Math.max(q.el.y, e.y) > 0.5 * Math.min(q.el.h, e.h));
    if (beside) last.push(it); else rows.push([it]);
  }
  const bounds = row => { const x0 = Math.min(...row.map(i => i.b.x)), x1 = Math.max(...row.map(i => i.b.x + i.b.w)), y0 = Math.min(...row.map(i => i.b.y)), y1 = Math.max(...row.map(i => i.b.y + i.b.h)); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
  let others = 0;
  for (const row of rows) if (!row[0].contacts) { row.box = bounds(row); others += row.box.h; }
  const avail = Math.max(H * 0.15, H - 2 * m - others - (rows.length - 1) * gap);
  for (const row of rows) if (row[0].contacts) {
    const el = row[0].el, boxed = el.bg.mode === 'box' || el.fill;
    const h = boxed ? Math.min(el.h, avail) : avail;
    row.h = layoutContacts({ ...el, y: 0, h }, p.contacts, '#000000').h;
  } else row.h = row.box.h;
  const total = rows.reduce((a, r) => a + r.h, 0) + (rows.length - 1) * gap;
  let y = (H - total) / 2;
  for (const row of rows) {
    if (row[0].contacts) { const el = row[0].el; out.set(el.id, { ...el, x: (W - el.w) / 2, y, h: row.h + 0.02 }); }
    else {
      const dx = (W - row.box.w) / 2 - row.box.x, dy = y - row.box.y;
      for (const it of row) out.set(it.el.id, { ...it.el, x: it.el.x + dx, y: it.el.y + dy });
    }
    y += row.h + gap;
  }
  return out;
}
/* Fige les positions calculées, pour reprendre la main à la souris */
function bakeBack(p, design, person) {
  for (const [id, v] of arrangeBack(p, design, person)) {
    const e = design.els.back.find(x => x.id === id);
    Object.assign(e, { x: round2(v.x), y: round2(v.y), h: Math.ceil(v.h * 100) / 100 });
  }
  design.centerBack = false;
}

/* Encombrement d'une liste de primitives (texte : hauteur des capitales) */
function primsBox(prims) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  for (const q of prims) {
    if (q.k === 'path') for (const c of q.d) for (let i = 1; i < c.length; i += 2) add(c[i], c[i + 1]);
    else if (q.k === 'img') { add(q.x, q.y); add(q.x + q.w, q.y + q.h); }
    else { add(q.x, q.y - capEm(q) * q.size); add(q.x + q.w, q.y); }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
