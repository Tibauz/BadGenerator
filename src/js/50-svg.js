/* ---------- Rendu écran (SVG) ---------- */
const U = v => +(v * SVG_U).toFixed(2);
const pathD = d => d.map(c => c[0] + c.slice(1).map(U).join(' ')).join('');

function primsToSvg(prims, idp) {
  return prims.map((q, i) => {
    if (q.k === 'path') return h('path', {
      key: 'p' + i, d: pathD(q.d), fill: q.fill || 'none', 'fill-opacity': q.opacity == null ? null : q.opacity,
      stroke: q.stroke || null, 'stroke-opacity': q.stroke && q.opacity != null ? q.opacity : null, 'stroke-width': q.stroke ? U(q.sw) : null,
      'stroke-dasharray': q.dash ? q.dash.map(U).join(' ') : null, 'stroke-linecap': q.round ? 'round' : null
    });
    if (q.k === 'img') {
      const a = Assets.get(q.id), id = `${idp}c${i}`, fw = q.w / q.sw, fh = q.h / q.sh;
      return h('g', { key: 'i' + i },
        h('clipPath', { id }, h('path', { d: pathD(q.clip || rectPath(q.x, q.y, q.w, q.h)) })),
        h('g', { 'clip-path': `url(#${id})` },
          h('image', { href: a ? a.url : '', x: U(q.x - q.sx * fw), y: U(q.y - q.sy * fh), width: U(fw), height: U(fh), preserveAspectRatio: 'none' })));
    }
    return h('text', {
      key: 't' + i, x: U(q.x), y: U(q.y), fill: q.color, 'font-family': fontStack(q.font), 'font-size': U(q.size),
      'font-weight': q.bold ? 700 : 400, 'font-style': q.italic ? 'italic' : null, 'letter-spacing': q.ls ? U(q.ls) : null, 'xml:space': 'preserve'
    }, q.str);
  });
}

/* Une face de badge en lecture seule */
function BadgeSvg({ p, design, side, person, width, idp, cls }) {
  const { w: W, h: H } = p.size, o = layoutSide(p, design, side, person);
  return h('svg', { class: 'badge-svg ' + (cls || ''), viewBox: `0 0 ${U(W)} ${U(H)}`, width, height: width * H / W, 'aria-label': side === 'front' ? 'Recto du badge' : 'Verso du badge' },
    h('g', { key: 'bg' }, primsToSvg(o.bg, idp + 'b')),
    o.groups.map((g, i) => h('g', { key: g.el.id }, primsToSvg(g.prims, idp + i))));
}

/* Repères de coupe, en mm */
function cropMarks(L) {
  const out = [], off = Math.max(1, (L.bleed || 0) + 0.5), len = 4;       // hors du fond perdu
  const xs = new Set(), ys = new Set();
  for (let c = 0; c < L.cols; c++) { const x = L.x0 + c * (L.w + L.gutter); xs.add(round2(x)); xs.add(round2(x + L.w)); }
  for (let r = 0; r < L.rows; r++) { const y = L.y0 + r * (L.h + L.gutter); ys.add(round2(y)); ys.add(round2(y + L.h)); }
  const yb = L.y0 + L.gh, xr = L.x0 + L.gw;
  for (const x of xs) {
    out.push([x, Math.max(0, L.y0 - off - len), x, Math.max(0, L.y0 - off)]);
    out.push([x, Math.min(L.ph, yb + off), x, Math.min(L.ph, yb + off + len)]);
  }
  for (const y of ys) {
    out.push([Math.max(0, L.x0 - off - len), y, Math.max(0, L.x0 - off), y]);
    out.push([Math.min(L.pw, xr + off), y, Math.min(L.pw, xr + off + len), y]);
  }
  return out;
}

/* Une page complète de la planche */
function SheetSvg({ p, people, page, side, width, idp }) {
  const L = computeSheet(p.sheet), sh = p.sheet, b = sh.bleed;
  const items = people.slice(page * L.per, (page + 1) * L.per);
  const off = side === 'back' ? { x: sh.dx, y: sh.dy } : { x: 0, y: 0 };
  return h('svg', { class: 'sheet-svg', viewBox: `0 0 ${U(L.pw)} ${U(L.ph)}`, width, height: width * L.ph / L.pw },
    h('rect', { x: 0, y: 0, width: U(L.pw), height: U(L.ph), fill: '#fff' }),
    h('g', { transform: `translate(${U(off.x)} ${U(off.y)})` },
      items.map((person, i) => {
        const r = side === 'back' ? backRect(L, i, sh.flip) : { ...cellRect(L, i), rot: false };
        const d = designFor(p, person), id = `${idp}${i}`;
        const o = layoutSide(p, d, side, person, b);
        const tf = r.rot ? `translate(${U(r.x + L.w)} ${U(r.y + L.h)}) rotate(180)` : `translate(${U(r.x)} ${U(r.y)})`;
        return h('g', { key: 'c' + i, transform: tf },
          h('clipPath', { id: id + 'k' }, h('rect', { x: U(-b), y: U(-b), width: U(L.w + 2 * b), height: U(L.h + 2 * b) })),
          h('g', { 'clip-path': `url(#${id}k)` },
            h('g', {}, primsToSvg(o.bg, id + 'b')),
            o.groups.map((g, j) => h('g', { key: g.el.id }, primsToSvg(g.prims, id + 'g' + j)))),
          sh.marks === 'outline' && side === 'front' ? h('rect', { x: 0, y: 0, width: U(L.w), height: U(L.h), fill: 'none', stroke: '#9aa5a0', 'stroke-width': 1 }) : null);
      }),
      sh.marks === 'corner' ? h('g', {}, cropMarks(L).map((m, i) => h('line', { key: i, x1: U(m[0]), y1: U(m[1]), x2: U(m[2]), y2: U(m[3]), stroke: '#000', 'stroke-width': 1 }))) : null));
}
