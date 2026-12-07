/* ---------- Écriture du PDF (sans bibliothèque) ----------
   Formes vectorielles, photos en JPEG 300 ppp, textes en masque 600 ppp :
   toutes les polices de l'ordinateur sont donc imprimables. */

const MM2PT = 72 / 25.4, IMG_PPMM = 300 / 25.4, TXT_PPMM = 600 / 25.4;
const num = v => { const s = (+v).toFixed(4); return s.indexOf('.') < 0 ? s : s.replace(/\.?0+$/, '') || '0'; };
const enc = new TextEncoder();

class PdfDoc {
  constructor() {
    this.parts = []; this.len = 0; this.offsets = []; this.count = 0;
    this.pages = []; this.xobj = new Map(); this.gs = new Map(); this.cache = new Map();
    this.push('%PDF-1.7\n'); this.push(new Uint8Array([37, 226, 227, 207, 211, 10]));
    this.catalog = this.alloc(); this.pagesId = this.alloc(); this.resId = this.alloc();
  }
  push(x) { const b = typeof x === 'string' ? enc.encode(x) : x; this.parts.push(b); this.len += b.length; }
  alloc() { return ++this.count; }
  obj(id, body) { this.offsets[id] = this.len; this.push(`${id} 0 obj\n${body}\nendobj\n`); }
  stream(id, dict, bytes) {
    this.offsets[id] = this.len;
    this.push(`${id} 0 obj\n<< ${dict} /Length ${bytes.length} >>\nstream\n`); this.push(bytes); this.push('\nendstream\nendobj\n');
  }
  async flate(id, dict, bytes) {
    this.stream(id, dict + ' /Filter /FlateDecode', await pipeBytes(bytes, new CompressionStream('deflate')));
  }
  name(id) { const n = 'X' + id; this.xobj.set(n, id); return n; }
  gstate(alpha) {
    const a = num(alpha), n = 'G' + a.replace('.', '_');
    if (!this.gs.has(n)) { const id = this.alloc(); this.obj(id, `<< /Type /ExtGState /ca ${a} /CA ${a} >>`); this.gs.set(n, id); }
    return n;
  }
  async page(wMm, hMm, content) {
    const c = this.alloc(), pg = this.alloc();
    await this.flate(c, '', enc.encode(content));
    this.obj(pg, `<< /Type /Page /Parent ${this.pagesId} 0 R /MediaBox [0 0 ${num(wMm * MM2PT)} ${num(hMm * MM2PT)}] /Resources ${this.resId} 0 R /Contents ${c} 0 R >>`);
    this.pages.push(pg);
  }
  finish(title, duplex) {
    const ref = m => [...m].map(([n, id]) => `/${n} ${id} 0 R`).join(' ');
    this.obj(this.resId, `<< /XObject << ${ref(this.xobj)} >> /ExtGState << ${ref(this.gs)} >> >>`);
    this.obj(this.pagesId, `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map(i => i + ' 0 R').join(' ')}] >>`);
    this.obj(this.catalog, `<< /Type /Catalog /Pages ${this.pagesId} 0 R /ViewerPreferences << /PrintScaling /None ${duplex ? '/Duplex /' + duplex : ''} /PickTrayByPDFSize true >> >>`);
    const info = this.alloc();
    const hex = '<FEFF' + [...title].flatMap(ch => { const o = []; for (let i = 0; i < ch.length; i++) o.push(ch.charCodeAt(i).toString(16).padStart(4, '0')); return o; }).join('').toUpperCase() + '>';
    this.obj(info, `<< /Title ${hex} /Producer (BadGenerator) >>`);
    const start = this.len;
    let x = `xref\n0 ${this.count + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= this.count; i++) x += String(this.offsets[i]).padStart(10, '0') + ' 00000 n \n';
    this.push(x + `trailer\n<< /Size ${this.count + 1} /Root ${this.catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(this.parts, { type: 'application/pdf' });
  }
}

const pdfPath = d => d.map(c => c[0] === 'Z' ? 'h' : c.slice(1).map(num).join(' ') + (c[0] === 'M' ? ' m' : c[0] === 'L' ? ' l' : ' c')).join(' ');
const pdfRgb = hex => hexToRgb(hex).map(v => num(v / 255)).join(' ');

function newCanvas(w, hh) { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; }
async function bitmapOf(a) { if (!a.bmp) a.bmp = await createImageBitmap(a.blob); return a.bmp; }
function splitAlpha(cv) {
  const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, n = cv.width * cv.height;
  const rgb = new Uint8Array(n * 3), al = new Uint8Array(n);
  for (let i = 0; i < n; i++) { rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2]; al[i] = px[i * 4 + 3]; }
  return { rgb, al };
}
async function pdfRgba(doc, cv) {
  const { rgb, al } = splitAlpha(cv), m = doc.alloc(), id = doc.alloc();
  const dims = `/Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /BitsPerComponent 8`;
  await doc.flate(m, dims + ' /ColorSpace /DeviceGray', al);
  await doc.flate(id, dims + ` /ColorSpace /DeviceRGB /SMask ${m} 0 R`, rgb);
  return doc.name(id);
}

async function pdfImage(doc, q) {
  const a = Assets.get(q.id);
  if (!a) return null;
  const key = ['img', q.id, q.sx, q.sy, q.sw, q.sh, q.w, q.h].map(v => typeof v === 'number' ? v.toFixed(5) : v).join('|');
  if (doc.cache.has(key)) return doc.cache.get(key);
  const bmp = await bitmapOf(a);
  const k = Math.min(1, q.w * IMG_PPMM / (a.w * q.sw), q.h * IMG_PPMM / (a.h * q.sh));
  const cw = Math.max(1, Math.round(a.w * q.sw * k)), ch = Math.max(1, Math.round(a.h * q.sh * k));
  const cv = newCanvas(cw, ch), cx = cv.getContext('2d');
  cx.imageSmoothingQuality = 'high';
  if (!a.alpha) { cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch); }
  cx.drawImage(bmp, q.sx * a.w, q.sy * a.h, q.sw * a.w, q.sh * a.h, 0, 0, cw, ch);
  let name;
  if (a.alpha) name = await pdfRgba(doc, cv);
  else {
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)), id = doc.alloc();
    doc.stream(id, `/Type /XObject /Subtype /Image /Width ${cw} /Height ${ch} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, new Uint8Array(await blob.arrayBuffer()));
    name = doc.name(id);
  }
  doc.cache.set(key, name);
  return name;
}

/* Groupe de textes d'une même couleur → une image à masque de transparence */
async function pdfText(doc, list) {
  const key = 'txt' + JSON.stringify(list);
  if (doc.cache.has(key)) return doc.cache.get(key);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of list) {
    mctx.font = fontCss(t, MS);
    const m = mctx.measureText(t.str), k = t.size / MS, e = 0.3;
    x0 = Math.min(x0, t.x - Math.max(0, m.actualBoundingBoxLeft) * k - e); x1 = Math.max(x1, t.x + Math.max(t.w, m.actualBoundingBoxRight * k + t.ls * t.str.length) + e);
    y0 = Math.min(y0, t.y - m.actualBoundingBoxAscent * k - e); y1 = Math.max(y1, t.y + m.actualBoundingBoxDescent * k + e);
  }
  const w = x1 - x0, hh = y1 - y0;
  const r = Math.min(TXT_PPMM, Math.sqrt(4e7 / (w * hh)), 12000 / Math.max(w, hh));
  const cw = Math.ceil(w * r), ch = Math.ceil(hh * r), cv = newCanvas(cw, ch), cx = cv.getContext('2d', { willReadFrequently: true });
  try { cx.textRendering = 'geometricPrecision'; } catch (e) { /* sans effet */ }
  cx.textBaseline = 'alphabetic'; cx.fillStyle = list[0].color;
  for (const t of list) {
    cx.font = fontCss(t, t.size * r);
    const px = (t.x - x0) * r, py = (t.y - y0) * r;
    if (!t.ls) cx.fillText(t.str, px, py);
    else if ('letterSpacing' in cx) { cx.letterSpacing = t.ls * r + 'px'; cx.fillText(t.str, px, py); cx.letterSpacing = '0px'; }
    else { let x = px; for (const c of t.str) { cx.fillText(c, x, py); x += cx.measureText(c).width + t.ls * r; } }
  }
  let name;
  if (list.some(t => /\p{Extended_Pictographic}/u.test(t.str))) name = await pdfRgba(doc, cv);   // émojis en couleur
  else {
    const px = cx.getImageData(0, 0, cw, ch).data, al = new Uint8Array(cw * ch);
    for (let i = 0; i < al.length; i++) al[i] = px[i * 4 + 3];
    const m = doc.alloc(), id = doc.alloc(), col = hexToRgb(list[0].color).map(v => v.toString(16).padStart(2, '0')).join('');
    await doc.flate(m, `/Type /XObject /Subtype /Image /Width ${cw} /Height ${ch} /ColorSpace /DeviceGray /BitsPerComponent 8`, al);
    await doc.flate(id, `/Type /XObject /Subtype /Image /Width ${cw} /Height ${ch} /ColorSpace [/Indexed /DeviceRGB 0 <${col}>] /BitsPerComponent 1 /SMask ${m} 0 R`, new Uint8Array(Math.ceil(cw / 8) * ch));
    name = doc.name(id);
  }
  const out = { name, x: x0, y: y0, w: cw / r, h: ch / r };
  doc.cache.set(key, out);
  return out;
}

const drawX = (name, x, y, w, hh) => `q ${num(w)} 0 0 ${num(-hh)} ${num(x)} ${num(y + hh)} cm /${name} Do Q\n`;

async function pdfPrims(doc, prims) {
  let s = '';
  for (const q of prims) {
    if (q.k === 'path') {
      s += 'q ';
      if (q.opacity != null && q.opacity < 1) s += `/${doc.gstate(q.opacity)} gs `;
      if (q.fill) s += `${pdfRgb(q.fill)} rg ${pdfPath(q.d)} f `;
      if (q.stroke) s += `${pdfRgb(q.stroke)} RG ${num(q.sw)} w ${q.dash ? `[${q.dash.map(num).join(' ')}] 0 d ` : ''}${q.round ? '1 J ' : ''}${pdfPath(q.d)} S `;
      s += 'Q\n';
    } else if (q.k === 'img') {
      const name = await pdfImage(doc, q);
      if (name) s += `q ${pdfPath(q.clip || rectPath(q.x, q.y, q.w, q.h))} W n ${drawX(name, q.x, q.y, q.w, q.h)}Q\n`;
    }
  }
  const byColor = new Map();
  for (const q of prims) if (q.k === 'text') { if (!byColor.has(q.color)) byColor.set(q.color, []); byColor.get(q.color).push(q); }
  for (const list of byColor.values()) { const t = await pdfText(doc, list); s += drawX(t.name, t.x, t.y, t.w, t.h); }
  return s;
}
async function pdfSide(doc, p, design, side, person) {
  const o = layoutSide(p, design, side, person, p.sheet.bleed);
  let s = await pdfPrims(doc, o.bg);
  for (const g of o.groups) s += await pdfPrims(doc, g.prims);
  return s;
}

const pageOpen = L => `q ${num(MM2PT)} 0 0 ${num(-MM2PT)} 0 ${num(L.ph * MM2PT)} cm\n`;
function cellOps(L, r, b, ops) {
  const cm = r.rot ? `-1 0 0 -1 ${num(r.x + L.w)} ${num(r.y + L.h)}` : `1 0 0 1 ${num(r.x)} ${num(r.y)}`;
  return `q ${cm} cm ${num(-b)} ${num(-b)} ${num(L.w + 2 * b)} ${num(L.h + 2 * b)} re W n\n${ops}Q\n`;
}
const marksOps = L => 'q 0 0 0 RG 0.1 w ' + cropMarks(L).map(m => `${num(m[0])} ${num(m[1])} m ${num(m[2])} ${num(m[3])} l S`).join(' ') + ' Q\n';
const duplexName = flip => flip === 'long' ? 'DuplexFlipLongEdge' : 'DuplexFlipShortEdge';

/* Recto puis verso de chaque feuille ; le verso est imposé en miroir */
async function buildPdf(p, people, onProgress) {
  const L = computeSheet(p.sheet), sh = p.sheet, b = sh.bleed, doc = new PdfDoc();
  await document.fonts.ready;
  const backs = new Map();
  const nPages = Math.ceil(people.length / L.per);
  let done = 0;
  for (let pg = 0; pg < nPages; pg++) {
    const items = people.slice(pg * L.per, (pg + 1) * L.per);
    let front = pageOpen(L), back = pageOpen(L) + `1 0 0 1 ${num(sh.dx)} ${num(sh.dy)} cm\n`;
    for (let i = 0; i < items.length; i++) {
      const person = items[i], d = designFor(p, person), fr = cellRect(L, i);
      front += cellOps(L, { ...fr, rot: false }, b, await pdfSide(doc, p, d, 'front', person));
      const bk = d.id + '|' + d.els.back.map(e => e.type === 'text' && e.visible !== false ? fieldText(e, person, p) : '').join('|');
      if (!backs.has(bk)) {                          // verso identique pour plusieurs badges : un seul objet réutilisé
        const id = doc.alloc(), ops = await pdfSide(doc, p, d, 'back', person);
        await doc.flate(id, `/Type /XObject /Subtype /Form /BBox [${num(-b)} ${num(-b)} ${num(L.w + b)} ${num(L.h + b)}] /Resources ${doc.resId} 0 R`, enc.encode(ops));
        backs.set(bk, doc.name(id));
      }
      back += cellOps(L, backRect(L, i, sh.flip), b, `/${backs.get(bk)} Do\n`);
      if (onProgress) onProgress(++done, people.length);
      await tick();
    }
    if (sh.marks === 'outline')
      front += 'q 0.6 0.65 0.63 RG 0.1 w ' + items.map((_, i) => { const r = cellRect(L, i); return `${num(r.x)} ${num(r.y)} ${num(L.w)} ${num(L.h)} re S`; }).join(' ') + ' Q\n';
    if (sh.marks === 'corner') { front += marksOps(L); back += marksOps(L); }
    await doc.page(L.pw, L.ph, front + 'Q');
    await doc.page(L.pw, L.ph, back + 'Q');
  }
  for (const a of Assets.values()) if (a.bmp) { a.bmp.close(); a.bmp = null; }
  return doc.finish('Badges – ' + p.name, duplexName(sh.flip));
}

/* Feuille de réglage : mêmes cases, numérotées, avec une croix graduée en mm */
async function buildTestPdf(p) {
  const L = computeSheet(p.sheet), sh = p.sheet, doc = new PdfDoc();
  const f = { font: 'Segoe UI', bold: true, italic: false, ls: 0 };
  const cell = (i, side) => {
    const cx = L.w / 2, cy = L.h / 2, s = [], st = { stroke: side === 'front' ? '#14211d' : '#d6006f', sw: 0.12 };
    s.push({ k: 'path', d: rectPath(0, 0, L.w, L.h), ...st });
    s.push({ k: 'path', d: [['M', cx - 6, cy], ['L', cx + 6, cy]], ...st }, { k: 'path', d: [['M', cx, cy - 6], ['L', cx, cy + 6]], ...st });
    for (let m = -5; m <= 5; m++) if (m) {
      const t = m % 5 ? 0.7 : 1.4;
      s.push({ k: 'path', d: [['M', cx + m, cy - t], ['L', cx + m, cy + t]], ...st }, { k: 'path', d: [['M', cx - t, cy + m], ['L', cx + t, cy + m]], ...st });
    }
    const str = `${i + 1} ${side === 'front' ? 'recto' : 'verso'}`, size = Math.min(5, L.w * 0.09), w = textWidth(str, f, size, 0);
    s.push({ k: 'text', str, x: (L.w - w) / 2, y: cy - 9, w, ...f, size, color: st.stroke });
    return s;
  };
  let front = pageOpen(L), back = pageOpen(L) + `1 0 0 1 ${num(sh.dx)} ${num(sh.dy)} cm\n`;
  for (let i = 0; i < L.per; i++) {
    front += cellOps(L, { ...cellRect(L, i), rot: false }, 0.1, await pdfPrims(doc, cell(i, 'front')));
    back += cellOps(L, backRect(L, i, sh.flip), 0.1, await pdfPrims(doc, cell(i, 'back')));
  }
  await doc.page(L.pw, L.ph, front + 'Q');
  await doc.page(L.pw, L.ph, back + 'Q');
  return doc.finish('Test recto-verso', duplexName(sh.flip));
}
