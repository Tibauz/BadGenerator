/* ---------- Lecture d'un classeur .xlsx (sans bibliothèque) ---------- */

async function openZip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('ZIP');
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const files = new Map(), dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/').replace(/^\//, '');
    files.set(name.toLowerCase(), { method, csize, off });
    p += 46 + nl + xl + cl;
  }
  const bytes = async name => {
    const f = files.get(name.toLowerCase());
    if (!f) return null;
    const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
    const raw = u8.subarray(start, start + f.csize);
    return f.method === 0 ? raw : pipeBytes(raw, new DecompressionStream('deflate-raw'));
  };
  const xml = async name => {
    const b = await bytes(name);
    return b ? new DOMParser().parseFromString(new TextDecoder().decode(b), 'application/xml') : null;
  };
  return { files, bytes, xml };
}

const tags = (node, name) => node ? [...node.getElementsByTagNameNS('*', name)] : [];
const tag1 = (node, name) => node ? node.getElementsByTagNameNS('*', name)[0] || null : null;
const rAttr = (el, name) => el.getAttribute('r:' + name)
  || el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', name)
  || el.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships', name);

function resolvePath(base, target) {
  if (target[0] === '/') return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const s of target.split('/')) { if (s === '..') parts.pop(); else if (s !== '.') parts.push(s); }
  return parts.join('/');
}
async function readRels(zip, part) {
  const i = part.lastIndexOf('/');
  const doc = await zip.xml(part.slice(0, i + 1) + '_rels/' + part.slice(i + 1) + '.rels');
  const m = new Map();
  for (const r of tags(doc, 'Relationship'))
    m.set(r.getAttribute('Id'), { type: r.getAttribute('Type') || '', target: resolvePath(part, r.getAttribute('Target') || '') });
  return m;
}

function colIndex(ref) {
  let n = 0;
  for (const ch of ref) { const c = ch.charCodeAt(0); if (c < 65 || c > 90) break; n = n * 26 + c - 64; }
  return n - 1;
}
const richText = si => tags(si, 't').filter(t => !(t.parentNode && t.parentNode.localName === 'rPh')).map(t => t.textContent).join('');

const BUILTIN_FMT = { 14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm', 19: 'h:mm:ss', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd/mm/yyyy h:mm', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss' };
function fmtNumber(v, fmt, date1904) {
  const first = (fmt || '').split(';')[0];
  const bare = first.replace(/\[(?!h|m|s)[^\]]*\]/gi, '').replace(/"[^"]*"/g, '').replace(/\\./g, '');
  const general = /general|standard/i.test(bare);
  const isTime = !general && /[hs]/i.test(bare), isDate = !general && /[yd]/i.test(bare);
  if (isTime || isDate) {
    const ms = Math.round((v + (date1904 ? 1462 : 0)) * 86400) * 1000;
    const d = new Date(Date.UTC(1899, 11, 30) + ms), p2 = n => String(n).padStart(2, '0');
    const hm = `${p2(d.getUTCHours())}h${p2(d.getUTCMinutes())}`;
    const dm = `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
    return isTime && isDate ? `${dm} ${hm}` : isTime ? hm : dm;
  }
  // Masques du type « 00 00 00 00 00 » (téléphones)
  const mask = first.replace(/"([^"]*)"/g, '$1').replace(/\\(.)/g, '$1').replace(/_./g, '').trim();
  const isMask = /^[0#\s.\-  ]+$/.test(mask) && /0.*[\s\-]|^0{2,}$/.test(mask) && !/^[#0]+\.0+$/.test(mask);
  if (isMask && v >= 0 && Number.isInteger(v)) {
    const digits = String(v).split('');
    let out = '';
    for (let i = mask.length - 1; i >= 0; i--) {
      const c = mask[i];
      if (c === '0') out = (digits.length ? digits.pop() : '0') + out;
      else if (c === '#') out = (digits.length ? digits.pop() : '') + out;
      else out = c + out;
    }
    return (digits.join('') + out).trim();
  }
  return String(Number(v.toPrecision(15)));
}

async function readWorkbook(buf) {
  let zip;
  try { zip = await openZip(buf); }
  catch (e) { throw new Error('Ce fichier n’est pas un classeur .xlsx. Dans Excel : Fichier > Enregistrer sous > « Classeur Excel (.xlsx) ».'); }
  if (!zip.files.has('xl/workbook.xml')) throw new Error('Ce fichier n’est pas un classeur Excel .xlsx (ou il est protégé par un mot de passe).');
  const wb = await zip.xml('xl/workbook.xml');
  const rels = await readRels(zip, 'xl/workbook.xml');
  const date1904 = /^(1|true)$/.test((tag1(wb, 'workbookPr') || wb.documentElement).getAttribute('date1904') || '');
  const shared = tags(await zip.xml('xl/sharedStrings.xml'), 'si').map(richText);
  const st = await zip.xml('xl/styles.xml');
  const custom = {};
  for (const f of tags(st, 'numFmt')) custom[f.getAttribute('numFmtId')] = f.getAttribute('formatCode');
  const xfs = tags(tag1(st, 'cellXfs'), 'xf').map(x => { const id = x.getAttribute('numFmtId'); return custom[id] || BUILTIN_FMT[id] || ''; });
  const cellImages = await readCellImages(zip);

  const sheets = [];
  for (const s of tags(wb, 'sheet')) {
    const rel = rels.get(rAttr(s, 'id'));
    if (!rel || !/worksheet$/.test(rel.type)) continue;
    const doc = await zip.xml(rel.target);
    if (!doc) continue;
    const rows = new Map(), inCell = new Map(), heights = new Map();
    const fmtPr = tag1(doc, 'sheetFormatPr');
    const defH = parseFloat(fmtPr && fmtPr.getAttribute('defaultRowHeight')) || 15;
    let auto = 0;
    for (const r of tags(doc, 'row')) {
      const ri = auto = parseInt(r.getAttribute('r'), 10) || auto + 1;
      if (r.getAttribute('ht')) heights.set(ri, parseFloat(r.getAttribute('ht')));
      const cells = [];
      let ci = -1;
      for (const c of tags(r, 'c')) {
        const ref = c.getAttribute('r');
        ci = ref ? colIndex(ref) : ci + 1;
        const t = c.getAttribute('t'), vEl = tag1(c, 'v'), v = vEl ? vEl.textContent : '';
        let out = '', num = false;
        const vm = c.getAttribute('vm');
        if (vm && cellImages.has(+vm)) inCell.set(ri, cellImages.get(+vm));
        else if (t === 's') out = shared[+v] || '';
        else if (t === 'inlineStr') out = richText(c);
        else if (t === 'str' || t === 'd') out = v;
        else if (t === 'b') out = v === '1' ? 'Oui' : 'Non';
        else if (t === 'e') out = '';
        else if (v !== '') { num = true; out = fmtNumber(parseFloat(v), xfs[+c.getAttribute('s') || 0], date1904); }
        cells[ci] = { v: out.replace(/[  ]/g, ' ').trim(), num };
      }
      rows.set(ri, cells);
    }
    const floating = await readFloatingImages(zip, rel.target, doc, heights, defH);
    sheets.push({ name: s.getAttribute('name'), rows, images: new Map([...floating, ...inCell]) });
  }
  return { zip, sheets };
}

/* Images « placées sur les cellules » : rattachées à la ligne de leur centre */
async function readFloatingImages(zip, part, doc, heights, defH) {
  const out = new Map(), dEl = tag1(doc, 'drawing');
  if (!dEl) return out;
  const rel = (await readRels(zip, part)).get(rAttr(dEl, 'id'));
  if (!rel) return out;
  const d = await zip.xml(rel.target), drels = await readRels(zip, rel.target);
  const hEmu = r => (heights.get(r) || defH) * 12700;
  const topOf = r => { let y = 0; for (let i = 1; i < r; i++) y += hEmu(i); return y; };
  const int = (n, name) => { const e = tag1(n, name); return e ? parseInt(e.textContent, 10) || 0 : 0; };
  for (const a of [...tags(d, 'twoCellAnchor'), ...tags(d, 'oneCellAnchor')]) {
    const blip = tag1(a, 'blip'), from = tag1(a, 'from');
    if (!blip || !from) continue;
    const img = drels.get(rAttr(blip, 'embed'));
    if (!img) continue;
    const y1 = topOf(int(from, 'row') + 1) + int(from, 'rowOff');
    const to = tag1(a, 'to'), ext = tag1(a, 'ext');
    const y2 = to ? topOf(int(to, 'row') + 1) + int(to, 'rowOff') : y1 + (ext ? parseInt(ext.getAttribute('cy'), 10) || 0 : 0);
    const mid = (y1 + y2) / 2;
    let row = 1, acc = 0;
    while (acc + hEmu(row) <= mid && row < 100000) { acc += hEmu(row); row++; }
    out.set(row, img.target);
  }
  return out;
}

/* Images « placées dans la cellule » (Excel 365) */
async function readCellImages(zip) {
  const out = new Map();
  const meta = await zip.xml('xl/metadata.xml'), relDoc = await zip.xml('xl/richData/richValueRel.xml');
  if (!meta || !relDoc) return out;
  const rv = tags(await zip.xml('xl/richData/rdrichvalue.xml'), 'rv');
  const structs = tags(await zip.xml('xl/richData/rdrichvaluestructure.xml'), 's')
    .map(s => tags(s, 'k').map(k => k.getAttribute('n')));
  const rels = await readRels(zip, 'xl/richData/richValueRel.xml');
  const relIds = tags(relDoc, 'rel').map(r => rAttr(r, 'id'));
  const fut = tags(meta, 'futureMetadata').find(f => f.getAttribute('name') === 'XLRICHVALUE');
  const rvb = fut ? tags(fut, 'bk').map(b => { const e = tag1(b, 'rvb'); return e ? +e.getAttribute('i') : -1; }) : [];
  tags(tag1(meta, 'valueMetadata'), 'bk').forEach((bk, i) => {
    const rc = tag1(bk, 'rc');
    const val = rc && rv[rvb[+rc.getAttribute('v')]];
    if (!val) return;
    const keys = structs[+val.getAttribute('s')] || [];
    const pos = keys.indexOf('_rvRel:LocalImageIdentifier');
    const vEl = pos < 0 ? null : tags(val, 'v')[pos];
    const ref = vEl && rels.get(relIds[+vEl.textContent]);
    if (ref) out.set(i + 1, ref.target);
  });
  return out;
}

const HEADERS = {
  nom: ['nom', 'nom de famille', 'last name', 'name'],
  prenom: ['prenom', 'first name'],
  role: ['role', 'fonction', 'statut'],
  commission: ['commission', 'pole', 'equipe', 'service'],
  photo: ['photo', 'fichier photo', 'portrait', 'image'],
  telephone: ['telephone', 'tel', 'portable', 'mobile', 'numero de telephone', 'numero'],
  horaires: ['horaires de passage', 'horaires', 'horaire', 'heure de passage', 'passage', 'creneau'],
  scene: ['scene', 'plateau']
};
function matchHeaders(cells) {
  const names = Array.from(cells, c => norm(c && c.v));
  const map = {}, used = new Set();
  for (const pass of [(n, s) => n === s, (n, s) => n.startsWith(s + ' ')])
    for (const key in HEADERS) {
      if (key in map) continue;
      const i = names.findIndex((n, j) => n && !used.has(j) && HEADERS[key].some(s => pass(n, s)));
      if (i >= 0) { map[key] = i; used.add(i); }
    }
  return map;
}

/* Renvoie la liste des personnes, ou lève une erreur explicite */
async function readParticipants(buf) {
  const { zip, sheets } = await readWorkbook(buf);
  let best = null;
  for (const sh of sheets)
    for (const [ri, cells] of [...sh.rows].slice(0, 20)) {
      const map = matchHeaders(cells);
      const score = ['nom', 'prenom', 'role'].filter(k => k in map).length * 10 + Object.keys(map).length;
      if (!best || score > best.score) best = { sh, ri, map, score };
    }
  const missing = [['nom', 'Nom'], ['prenom', 'Prénom'], ['role', 'Rôle']].filter(([k]) => !best || !(k in best.map)).map(x => x[1]);
  if (missing.length) {
    const s = missing.length > 1 ? 's' : '';
    throw new Error(`Colonne${s} introuvable${s} : ${missing.join(', ')}. Repartez du modèle Excel, ou renommez les en-têtes de votre fichier.`);
  }
  const people = [], { sh, ri, map } = best;
  for (const [r, cells] of sh.rows) {
    if (r <= ri) continue;
    const get = k => k in map && cells[map[k]] ? cells[map[k]].v : '';
    const nom = get('nom'), prenom = get('prenom');
    if (!nom && !prenom) continue;
    let tel = get('telephone');
    if (tel && cells[map.telephone].num && /^[1-9]\d{8}$/.test(tel)) tel = '0' + tel;   // zéro initial perdu par Excel
    if (/^0\d{9}$/.test(tel)) tel = tel.replace(/(\d\d)(?=\d)/g, '$1 ');
    const img = sh.images.get(r);
    people.push({
      nom, prenom, role: get('role'), commission: get('commission'), photoName: get('photo'),
      telephone: tel, horaires: get('horaires'), scene: get('scene'),
      image: img ? { name: img, bytes: await zip.bytes(img) } : null
    });
  }
  if (!people.length) throw new Error('Aucune personne trouvée sous la ligne d’en-têtes de la feuille « ' + sh.name + ' ».');
  return people;
}
