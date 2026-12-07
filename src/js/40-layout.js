/* ---------- Moteur de mise en page ----------
   Produit une liste de primitives (image, tracé, texte) en millimètres.
   L'aperçu SVG et le PDF dessinent exactement ces mêmes primitives. */

const Assets = new Map();      // id → {id, blob, url, w, h, alpha, luma}

/* ---------- Mesure du texte ---------- */
const MS = 200;
const mctx = document.createElement('canvas').getContext('2d');
try { mctx.textRendering = 'geometricPrecision'; } catch (e) { /* navigateur ancien */ }
const mCache = new Map();
const fontStack = f => `"${String(f).replace(/"/g, '')}", "Segoe UI", Arial, sans-serif`;
const fontCss = (f, px) => `${f.italic ? 'italic ' : ''}${f.bold ? 700 : 400} ${px}px ${fontStack(f.font)}`;
function measureEm(str, f) {
  const key = (f.bold ? 'b' : '') + (f.italic ? 'i' : '') + f.font + '\n' + str;
  let w = mCache.get(key);
  if (w === undefined) {
    if (mCache.size > 20000) mCache.clear();
    mctx.font = fontCss(f, MS);
    w = mctx.measureText(str).width / MS;
    mCache.set(key, w);
  }
  return w;
}
function capEm(f) {
  const key = 'cap' + (f.bold ? 'b' : '') + (f.italic ? 'i' : '') + f.font;
  let c = mCache.get(key);
  if (c === undefined) {
    mctx.font = fontCss(f, MS);
    c = mctx.measureText('H').actualBoundingBoxAscent / MS || 0.7;
    mCache.set(key, c);
  }
  return c;
}
/* ls : interlettrage en % du corps */
function textWidth(str, f, size, ls) {
  const n = [...str].length;
  return measureEm(str, f) * size + (n > 1 ? (n - 1) * size * (ls || 0) / 100 : 0);
}
function wrapText(str, f, size, ls, maxW) {
  const lines = []; let ok = true;
  for (const para of str.split('\n')) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && textWidth(next, f, size, ls) > maxW) { lines.push(cur); cur = word; }
      else cur = next;
      if (textWidth(cur, f, size, ls) > maxW + 0.01) ok = false;
    }
    if (cur) lines.push(cur);
  }
  return { lines, ok };
}
const LH = 1.18;
/* Réduit le corps jusqu'à ce que le texte tienne dans la boîte */
function fitText(str, f, size, ls, w, hh) {
  const min = Math.min(size, 3 * PT);
  for (let s = size; ; s = Math.max(min, s * 0.97)) {
    const r = wrapText(str, f, s, ls, w);
    if ((r.ok && (r.lines.length - 1) * s * LH + s <= hh + 0.01) || s <= min) return { size: s, lines: r.lines };
  }
}

/* ---------- Formes ---------- */
const K = 0.5522847;
const rectPath = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
function roundPath(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0.001) return rectPath(x, y, w, h);
  const k = r * (1 - K), X = x + w, Y = y + h;
  return [['M', x + r, y], ['L', X - r, y], ['C', X - k, y, X, y + k, X, y + r], ['L', X, Y - r], ['C', X, Y - k, X - k, Y, X - r, Y],
    ['L', x + r, Y], ['C', x + k, Y, x, Y - k, x, Y - r], ['L', x, y + r], ['C', x, y + k, x + k, y, x + r, y], ['Z']];
}
function ellipsePath(x, y, w, h) {
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, a = rx * K, b = ry * K;
  return [['M', cx, y], ['C', cx + a, y, x + w, cy - b, x + w, cy], ['C', x + w, cy + b, cx + a, y + h, cx, y + h],
    ['C', cx - a, y + h, x, cy + b, x, cy], ['C', x, cy - b, cx - a, y, cx, y], ['Z']];
}
const polyPath = pts => [...pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]), ['Z']];
function shapePath(shape, x, y, w, h, radius) {
  const m = Math.min(w, h);
  switch (shape) {
    case 'rounded': return roundPath(x, y, w, h, m * (radius || 0) / 100);
    case 'circle': return ellipsePath(x + (w - m) / 2, y + (h - m) / 2, m, m);
    case 'ellipse': return ellipsePath(x, y, w, h);
    case 'arch': {
      const ry = Math.min(w / 2, h), rx = w / 2, cx = x + rx, a = rx * K, b = ry * K;
      return [['M', x, y + h], ['L', x, y + ry], ['C', x, y + ry - b, cx - a, y, cx, y], ['C', cx + a, y, x + w, y + ry - b, x + w, y + ry], ['L', x + w, y + h], ['Z']];
    }
    case 'hexagon': return polyPath([[x + w / 2, y], [x + w, y + h * 0.25], [x + w, y + h * 0.75], [x + w / 2, y + h], [x, y + h * 0.75], [x, y + h * 0.25]]);
    case 'octagon': { const c = m * 0.293; return polyPath([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]); }
    case 'diamond': return polyPath([[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]]);
    default: return rectPath(x, y, w, h);
  }
}
/* Cadre réellement occupé par la forme (le cercle est inscrit dans la boîte) */
function shapeBox(shape, x, y, w, h) {
  if (shape !== 'circle') return { x, y, w, h };
  const m = Math.min(w, h);
  return { x: x + (w - m) / 2, y: y + (h - m) / 2, w: m, h: m };
}

/* ---------- Images ---------- */
function placeImage(a, box, fit, fx, fy, zoom) {
  const ar = a.w / a.h, tr = box.w / box.h;
  let { x, y, w, h } = box;
  if (fit === 'stretch') return { x, y, w, h, sx: 0, sy: 0, sw: 1, sh: 1 };
  if (fit === 'contain') {
    if (ar > tr) { const nh = w / ar; y += (h - nh) / 2; h = nh; } else { const nw = h * ar; x += (w - nw) / 2; w = nw; }
    return { x, y, w, h, sx: 0, sy: 0, sw: 1, sh: 1 };
  }
  let sw = 1, sh = 1;
  if (ar > tr) sw = tr / ar; else sh = ar / tr;
  sw /= zoom || 1; sh /= zoom || 1;
  return { x, y, w, h, sw, sh, sx: (1 - sw) * (fx == null ? 0.5 : fx), sy: (1 - sh) * (fy == null ? 0.5 : fy) };
}

/* ---------- Couleur automatique : noir ou blanc selon le fond ---------- */
const DARK = '#14211d', LIGHT = '#ffffff';
function autoColor(el, sideCfg, W, H) {
  const solid = [el.cards && el.cards.on ? el.cards : null, el.bg && el.bg.mode !== 'none' ? el.bg : null].find(f => f && f.opacity > 0.45);
  if (solid) return lumaOf(...hexToRgb(solid.color)) > 0.55 ? DARK : LIGHT;
  const base = lumaOf(...hexToRgb(sideCfg.bg));
  const a = Assets.get(sideCfg.assetId);
  if (!a || !a.luma) return base > 0.55 ? DARK : LIGHT;
  const pl = placeImage(a, { x: 0, y: 0, w: W, h: H }, sideCfg.fit);
  const N = a.luma.n; let sum = 0, n = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
    const u = (el.x + el.w * (i + 0.5) / 12 - pl.x) / pl.w, v = (el.y + el.h * (j + 0.5) / 12 - pl.y) / pl.h;
    if (u < 0 || v < 0 || u > 1 || v > 1) { sum += base; n++; continue; }
    const gx = clamp(Math.floor((pl.sx + u * pl.sw) * N), 0, N - 1), gy = clamp(Math.floor((pl.sy + v * pl.sh) * N), 0, N - 1);
    const al = a.luma.a[gy * N + gx];
    sum += a.luma.l[gy * N + gx] * al + base * (1 - al); n++;
  }
  return sum / n > 0.55 ? DARK : LIGHT;
}

/* ---------- Contenu des champs ---------- */
const up = s => s.toLocaleUpperCase('fr-FR');
function fieldText(el, person, p) {
  let s = '';
  switch (el.field) {
    case 'name': {
      const nom = el.lastUpper ? up(person.nom || '') : person.nom || '', pre = person.prenom || '';
      const parts = (el.order === 'np' ? [nom, pre] : [pre, nom]).filter(Boolean);
      s = parts.join(el.twoLines ? '\n' : ' ');
      break;
    }
    case 'role': s = person.role || ''; break;
    case 'commission': s = person.commission || ''; break;
    case 'date': s = p.event.showDate ? formatDate(p.event) : ''; break;
    case 'stage': s = p.event.showStage && isArtist(person.role) && person.scene ? (el.prefix || '') + person.scene : ''; break;
    case 'schedule': s = p.event.showSchedule && isArtist(person.role) && person.horaires ? (el.prefix || '') + person.horaires : ''; break;
    case 'title': s = el.text || ''; break;
  }
  return el.upper ? up(s) : s;
}

/* ---------- Mise en page des éléments ---------- */
function layoutText(el, str, color) {
  const f = { font: el.font, bold: el.bold, italic: el.italic };
  const has = el.bg && el.bg.mode !== 'none', pad = has ? el.bg.pad : 0;
  const ix = el.x + pad, iw = Math.max(1, el.w - 2 * pad), vp = has ? pad * 0.45 : 0;
  const iy = el.y + vp, ih = Math.max(1, el.h - 2 * vp);
  const { size, lines } = fitText(str, f, el.size * PT, el.ls, iw, ih);
  const cap = capEm(f) * size, step = size * LH, total = (lines.length - 1) * step + cap;
  const slack = ih - total;
  let y = iy + (el.valign === 'top' ? Math.min(slack / 2, (size - cap) / 2) : el.valign === 'bottom' ? slack - Math.min(slack / 2, (size - cap) / 2) : slack / 2) + cap;
  const prims = [], ws = lines.map(l => textWidth(l, f, size, el.ls));
  const maxW = Math.max(0, ...ws), top = y - cap;
  lines.forEach((l, i) => {
    const x = el.align === 'left' ? ix : el.align === 'right' ? ix + iw - ws[i] : ix + (iw - ws[i]) / 2;
    prims.push({ k: 'text', x, y: y + i * step, w: ws[i], str: l, ...f, size, color, ls: size * (el.ls || 0) / 100 });
  });
  if (has) {
    let box = { x: el.x, y: el.y, w: el.w, h: el.h };
    if (el.bg.mode === 'text') {
      const vpad = Math.max(pad * 0.8, size * 0.28), bx = el.align === 'left' ? ix : el.align === 'right' ? ix + iw - maxW : ix + (iw - maxW) / 2;
      box = { x: bx - pad, y: top - vpad, w: maxW + 2 * pad, h: total + 2 * vpad };
    }
    prims.unshift(...frameBox(el.bg, box, color));
  }
  return prims;
}

function layoutPhoto(el, person) {
  const { x, y, w, h } = el, fr = el.frame, prims = [];
  const path = shapePath(el.shape, x, y, w, h, el.radius), box = shapeBox(el.shape, x, y, w, h);
  /* Cadre image : dessiné derrière la photo */
  const fi = fr && fr.image, fa = fi && Assets.get(fi.assetId);
  if (fa) {
    const fw = box.w * fi.size / 100, fh = box.h * fi.size / 100;
    prims.push({ k: 'img', id: fa.id, ...placeImage(fa, { x: box.x + (box.w - fw) / 2 + (fi.dx || 0), y: box.y + (box.h - fh) / 2 + (fi.dy || 0), w: fw, h: fh }, fi.fit || 'contain') });
  }
  const a = person.photoId && Assets.get(person.photoId);
  if (a) {
    const c = person.crop || {};
    const solid = fr && fr.width > 0 && (fr.style === 'simple' || fr.style === 'double');
    const i = solid ? Math.min(fr.width, Math.min(box.w, box.h) / 4) * 0.15 : 0;      // la photo ne dépasse pas du cadre
    const clip = !i ? path : el.shape === 'rounded' ? roundPath(x + i, y + i, w - 2 * i, h - 2 * i, Math.max(0, Math.min(box.w, box.h) * (el.radius || 0) / 100 - i)) : shapePath(el.shape, x + i, y + i, w - 2 * i, h - 2 * i, 0);
    prims.push({ k: 'img', id: a.id, clip, ...placeImage(a, box, 'cover', c.x == null ? 0.5 : c.x, c.y == null ? 0.35 : c.y, c.z || 1) });
  } else {
    const ini = ((person.prenom || '')[0] || '') + ((person.nom || '')[0] || '');
    prims.push({ k: 'path', d: path, fill: '#dbe3df' });
    if (ini) {
      const f = { font: 'Segoe UI', bold: true, italic: false }, size = Math.min(box.w, box.h) * 0.36, s = up(ini), tw = textWidth(s, f, size, 0);
      prims.push({ k: 'text', x: box.x + (box.w - tw) / 2, y: box.y + box.h / 2 + capEm(f) * size / 2, w: tw, str: s, ...f, size, color: '#83928c', ls: 0 });
    }
  }
  if (fr && fr.style !== 'none' && fr.width > 0) {
    const ring = (inset, sw, dash, round) => {
      const i = inset, rOut = Math.min(box.w, box.h) * (el.radius || 0) / 100;
      const d = el.shape === 'rounded' ? roundPath(x + i, y + i, w - 2 * i, h - 2 * i, Math.max(0, rOut - i)) : shapePath(el.shape, x + i, y + i, w - 2 * i, h - 2 * i, 0);
      prims.push({ k: 'path', d, stroke: fr.color, sw, dash, round });
    };
    const fw = Math.min(fr.width, Math.min(box.w, box.h) / 4);
    if (fr.style === 'double') { ring(fw / 6, fw / 3); ring(fw * 5 / 6, fw / 3); }
    else if (fr.style === 'dashed') ring(fw / 2, fw, [fw * 2.5, fw * 1.6]);
    else if (fr.style === 'dotted') ring(fw / 2, fw, [0.001, fw * 1.9], true);
    else ring(fw / 2, fw);
  }
  return prims;
}

/* Compose une face de badge */
function layoutSide(p, design, side, person, bleed) {
  const { w: W, h: H } = p.size, b = bleed || 0, cfg = sideOf(design, side);
  const area = { x: -b, y: -b, w: W + 2 * b, h: H + 2 * b };
  const bg = [{ k: 'path', d: rectPath(area.x, area.y, area.w, area.h), fill: cfg.bg }];
  const a = Assets.get(cfg.assetId);
  if (a) bg.push({ k: 'img', id: a.id, clip: rectPath(area.x, area.y, area.w, area.h), ...placeImage(a, area, cfg.fit) });
  const auto = side === 'back' && design.centerBack ? arrangeBack(p, design, person) : null;
  const groups = design.els[side].map(el0 => {
    const el = auto && auto.get(el0.id) || el0;           // position calculée si le verso est centré automatiquement
    const g = { el: el0, v: el, prims: [] };
    if (el.visible === false) return g;
    if (el.type === 'photo') g.prims = layoutPhoto(el, person);
    else if (el.type === 'logo') {
      const la = Assets.get(el.assetId);
      if (la) g.prims = [{ k: 'img', id: la.id, ...placeImage(la, el, 'contain') }];
    } else {
      const ink = autoColor(el, cfg, W, H);
      if (el.type === 'contacts') g.prims = layoutContacts(el, p.contacts, ink).prims;
      else {
        const s = fieldText(el, person, p);
        if (s.trim()) g.prims = layoutText(el, s, el.color === 'auto' ? ink : el.color);
      }
    }
    return g;
  });
  return { bg, groups };
}
