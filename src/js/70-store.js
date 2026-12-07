/* ---------- État, historique, imports, enregistrement ---------- */

const App = {
  p: newProject(), hist: [], fut: [], lastKey: null, lastT: 0, rev: 0,
  ui: {
    step: 0, person: 0, designId: null, side: 'front', sel: null, guides: null, page: 0, roleOff: new Set(),
    toast: null, modal: null, busy: null, matW: 900, matH: 600, search: '', fontsAll: null, saved: true, savedAt: null, loc: null, dropping: null
  },
  photoPool: new Map()     // nom de fichier normalisé → assetId (photos importées, attribuées ou non)
};

let redrawQueued = false;
function redraw() {
  if (redrawQueued) return;
  redrawQueued = true;
  const run = () => { if (redrawQueued) { redrawQueued = false; renderInto(document.getElementById('app'), View()); } };
  requestAnimationFrame(run);
  setTimeout(run, 80);            // onglet en arrière-plan
}

/* Toute modification du projet passe par ici. Une même clé regroupe les étapes (glissement, curseur). */
function mutate(fn, key) {
  const now = Date.now();
  const same = key && App.lastKey === key && (key.startsWith('g:') || now - App.lastT < 1200);
  if (!same) {
    App.hist.push(JSON.stringify(App.p));
    if (App.hist.length > 80) App.hist.shift();
    App.fut.length = 0;
  }
  App.lastKey = key || null; App.lastT = now;
  fn(App.p);
  normalise(App.p);
  App.ui.saved = false; App.rev++;
  scheduleAutosave();
  redraw();
}
function timeTravel(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(App.p));
  App.p = JSON.parse(from.pop());
  App.lastKey = null; App.ui.sel = null; App.ui.saved = false; App.rev++;
  scheduleAutosave(); redraw();
}
const undo = () => timeTravel(App.hist, App.fut);
const redo = () => timeTravel(App.fut, App.hist);

let toastTimer = 0;
function toast(msg, kind, action) {
  App.ui.toast = { msg, kind: kind || 'info', action };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { App.ui.toast = null; redraw(); }, kind === 'error' ? 9000 : action ? 8000 : 4500);
  redraw();
}
function confirmBox(title, text, okLabel, danger) {
  return new Promise(res => {
    const close = v => { App.ui.modal = null; redraw(); res(v); };
    App.ui.modal = { type: 'confirm', title, text, okLabel, danger, ok: () => close(true), cancel: () => close(false) };
    redraw();
  });
}
async function busy(label, fn) {
  App.ui.busy = { label, done: 0, total: 0 }; redraw(); await tick();
  try { return await fn((d, t) => { App.ui.busy = { label, done: d, total: t }; redraw(); }); }
  finally { App.ui.busy = null; redraw(); }
}

/* ---------- Images ---------- */
function computeLuma(cv) {
  const n = 24, c = newCanvas(n, n), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(cv, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, l = [], a = [];
  for (let i = 0; i < n * n; i++) { l.push(lumaOf(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])); a.push(d[i * 4 + 3] / 255); }
  return { n, l, a };
}
async function decodeImage(blob, isSvg, maxSide) {
  if (!isSvg) return createImageBitmap(blob);
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url; });
    const w = img.naturalWidth || 1000, hh = img.naturalHeight || 1000, k = maxSide / Math.max(w, hh);
    const cv = newCanvas(Math.round(w * k), Math.round(hh * k));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}
async function addImage(blob, maxSide, name) {
  const isSvg = /svg/.test(blob.type) || /\.svg$/i.test(name || '');
  let src;
  try { src = await decodeImage(isSvg && !/svg/.test(blob.type) ? new Blob([blob], { type: 'image/svg+xml' }) : blob, isSvg, maxSide); }
  catch (e) { throw new Error(`L’image « ${name || 'sans nom'} » n’est pas lisible. Utilisez un fichier JPG, PNG, WebP ou SVG.`); }
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const cv = newCanvas(Math.max(1, Math.round(src.width * k)), Math.max(1, Math.round(src.height * k)));
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(src, 0, 0, cv.width, cv.height);
  if (src.close) src.close();
  let alpha = false;
  if (!/jpe?g|bmp/.test(blob.type)) {
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { alpha = true; break; }
  }
  const out = await new Promise(r => cv.toBlob(r, alpha ? 'image/png' : 'image/jpeg', 0.93));
  const a = { id: uid(), blob: out, url: URL.createObjectURL(out), w: cv.width, h: cv.height, alpha, luma: computeLuma(cv), name: name || '' };
  Assets.set(a.id, a);
  return a;
}
async function restoreAsset(id, blob, name) {
  const bmp = await createImageBitmap(blob), cv = newCanvas(bmp.width, bmp.height);
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0); bmp.close();
  Assets.set(id, { id, blob, url: URL.createObjectURL(blob), w: cv.width, h: cv.height, alpha: blob.type === 'image/png', luma: computeLuma(cv), name: name || '' });
}

/* ---------- Photos ---------- */
const PHOTO_MAX = 1400, DESIGN_MAX = 4000, IMG_RE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;
const IMG_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif';
const fileKey = n => norm(String(n).replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,5}$/i, ''));
function matchPhotos(p) {
  let n = 0;
  for (const x of p.people) {
    if (x.photoId) continue;
    const keys = [x.photoName && fileKey(x.photoName), norm(`${x.prenom} ${x.nom}`), norm(`${x.nom} ${x.prenom}`)];
    for (const k of keys) if (k && App.photoPool.has(k)) { x.photoId = App.photoPool.get(k); x.crop = null; n++; break; }
  }
  return n;
}
async function importPhotos(files) {
  const imgs = files.filter(f => /^image\//.test(f.type) || IMG_RE.test(f.name));
  if (!imgs.length) return toast('Aucune image dans cette sélection.', 'error');
  const bad = [];
  await busy('Import des photos', async prog => {
    for (let i = 0; i < imgs.length; i++) {
      try { const a = await addImage(imgs[i], PHOTO_MAX, imgs[i].name); App.photoPool.set(fileKey(imgs[i].name), a.id); }
      catch (e) { bad.push(imgs[i].name); }
      prog(i + 1, imgs.length);
      if (i % 4 === 3) await tick();
    }
  });
  let n = 0;
  mutate(p => { n = matchPhotos(p); });
  const used = new Set(App.p.people.map(x => x.photoId));
  const unused = [...App.photoPool].filter(([, id]) => !used.has(id)).length;
  toast(`${plural(n, 'photo attribuée', 'photos attribuées')}`
    + (App.p.people.length && unused ? `, ${unused} sans correspondance` : '')
    + (!App.p.people.length ? ` : ${plural(App.photoPool.size, 'photo')} en attente du fichier Excel` : '')
    + (bad.length ? `. Illisibles : ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? '…' : ''}` : '.'), bad.length ? 'error' : 'ok');
}

/* ---------- Excel ---------- */
async function importExcel(file) {
  try {
    const rows = await readParticipants(await file.arrayBuffer());
    const bad = [];
    const photos = await busy('Lecture du fichier Excel', async prog => {
      const out = [];
      for (let i = 0; i < rows.length; i++) {
        const im = rows[i].image;
        if (im && im.bytes) {
          try { out[i] = (await addImage(new Blob([im.bytes], { type: /\.png$/i.test(im.name) ? 'image/png' : /\.jpe?g$/i.test(im.name) ? 'image/jpeg' : '' }), PHOTO_MAX, im.name)).id; }
          catch (e) { bad.push(fullName(rows[i])); }
        }
        prog(i + 1, rows.length);
      }
      return out;
    });
    const before = App.p.people.length;
    mutate(p => {
      const old = new Map(p.people.map(x => [personKey(x), x])), labels = new Map();
      for (const r of rows) { const k = roleKey(r.role); if (!labels.has(k)) labels.set(k, r.role); r.role = labels.get(k); }   // « membre » = « Membre »
      p.people = rows.map((r, i) => {
        const o = old.get(personKey(r));
        if (o) old.delete(personKey(r));
        return {
          id: o ? o.id : uid(), nom: r.nom, prenom: r.prenom, role: r.role, commission: r.commission,
          photoName: r.photoName, telephone: r.telephone || (o ? o.telephone : ''),
          horaires: r.horaires || (o ? o.horaires : ''), scene: r.scene || (o ? o.scene : ''),
          photoId: photos[i] || (o ? o.photoId : null), crop: o ? o.crop : null, included: o ? o.included : true
        };
      });
      matchPhotos(p);
      syncDesigns(p);
      const art = p.people.filter(x => isArtist(x.role));
      if (!before && art.length) { p.event.showSchedule = art.some(x => x.horaires); p.event.showStage = art.some(x => x.scene); }
    });
    App.ui.person = 0; App.ui.page = 0; App.ui.roleOff = new Set();
    App.ui.designId = App.p.designs[0] ? App.p.designs[0].id : null;
    const nr = rolesOf(App.p).length;
    toast(`${plural(App.p.people.length, 'personne')}, ${plural(nr, 'rôle')}` + (bad.length ? `. Photo illisible pour ${bad.join(', ')}.` : ' importés.'), bad.length ? 'error' : 'ok');
  } catch (e) {
    console.error(e);
    toast(e.message || 'Le fichier n’a pas pu être lu.', 'error');
  }
}
function downloadTemplate() {
  downloadBlob(new Blob([b64ToBytes(document.getElementById('xlsx-template').textContent.trim())], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Modele_BadGenerator.xlsx');
}

/* ---------- Polices ---------- */
const FONT_CANDIDATES = ['Arial', 'Arial Black', 'Arial Narrow', 'Bahnschrift', 'Baskerville', 'Bodoni MT', 'Book Antiqua', 'Bookman Old Style', 'Bradley Hand ITC', 'Calibri', 'Cambria', 'Candara', 'Century Gothic', 'Century Schoolbook', 'Comic Sans MS', 'Consolas', 'Constantia', 'Cooper Black', 'Copperplate Gothic Bold', 'Corbel', 'Courier New', 'Didot', 'Elephant', 'Franklin Gothic Medium', 'Futura', 'Gabriola', 'Garamond', 'Georgia', 'Gill Sans MT', 'Goudy Old Style', 'Haettenschweiler', 'Helvetica', 'Helvetica Neue', 'Impact', 'Ink Free', 'Lucida Bright', 'Lucida Handwriting', 'Lucida Sans Unicode', 'Monotype Corsiva', 'Optima', 'Palatino Linotype', 'Rockwell', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Segoe UI Black', 'Segoe UI Light', 'Segoe UI Semibold', 'Sitka Text', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Tw Cen MT', 'Verdana'];
let sysFonts = null;
function fontInstalled(name) {
  const c = mctx, s = 'mmmmWWiil0123&ÉÀ';
  return ['monospace', 'serif', 'sans-serif'].some(b => {
    c.font = `72px ${b}`; const w0 = c.measureText(s).width;
    c.font = `72px "${name}", ${b}`; return Math.abs(c.measureText(s).width - w0) > 0.1;
  });
}
function fontList() {
  if (!sysFonts) sysFonts = FONT_CANDIDATES.filter(fontInstalled);
  const all = new Set([...(App.ui.fontsAll || sysFonts)]);
  return { custom: App.p.fonts.map(f => f.family), system: [...all].sort((a, b) => a.localeCompare(b)) };
}
const FontBlobs = new Map();     // id → Blob
async function loadFont(f, blob) {
  const face = new FontFace(f.family, await blob.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  FontBlobs.set(f.id, blob);
  mCache.clear();
}
async function importFont() {
  const [file] = await pickFiles({ accept: '.ttf,.otf,.woff,.woff2' });
  if (!file) return null;
  const family = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/"/g, '').trim();
  const f = { id: uid(), family };
  try { await loadFont(f, file); }
  catch (e) { toast('Cette police n’est pas lisible. Formats acceptés : TTF, OTF, WOFF, WOFF2.', 'error'); return null; }
  mutate(p => { p.fonts = p.fonts.filter(x => x.family !== family); p.fonts.push(f); });
  return family;
}
async function loadAllSystemFonts() {
  try {
    const list = await window.queryLocalFonts();
    App.ui.fontsAll = [...new Set(list.map(f => f.family))];
    redraw();
  } catch (e) { toast('Le navigateur n’a pas donné accès à la liste des polices. La liste courante reste disponible.', 'error'); }
}

/* ---------- Enregistrement ---------- */
function usedAssets(p) {
  const s = new Set();
  for (const x of p.people) if (x.photoId) s.add(x.photoId);
  for (const d of p.designs) for (const k of ['front', 'back']) {
    if (d[k].assetId) s.add(d[k].assetId);
    for (const e of d.els[k]) { if (e.assetId) s.add(e.assetId); if (e.frame && e.frame.image) s.add(e.frame.image.assetId); }
  }
  return [...s].map(id => Assets.get(id)).filter(Boolean);
}
async function projectBlob() {
  const out = { ...App.p, assets: {}, fontFiles: {} };
  for (const a of usedAssets(App.p)) out.assets[a.id] = { type: a.blob.type, name: a.name, data: await blobToB64(a.blob) };
  for (const f of App.p.fonts) if (FontBlobs.has(f.id)) out.fontFiles[f.id] = await blobToB64(FontBlobs.get(f.id));
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}
/* Emplacement du fichier. Un navigateur ne donne jamais le chemin complet à une page :
   on connaît le nom du fichier, et son dossier si l'utilisateur l'a indiqué une fois. */
let fileHandle = null, dirHandle = null;
/* Un projet s'enregistre en .badge. Les anciens fichiers .badgen s'ouvrent toujours. */
const PROJECT_EXT = '.badge', PROJECT_OPEN_EXTS = ['.badge', '.badgen', '.json'];
const SAVE_TYPES = [{ description: 'Projet BadGenerator', accept: { 'application/json': [PROJECT_EXT] } }];
const locText = l => l ? [...(l.dir || []), l.name].join(' › ') : '';
async function setLocation(handle) {
  fileHandle = handle;
  let path = null;
  if (handle && dirHandle) try { path = await dirHandle.resolve(handle); } catch (e) { path = null; }
  App.ui.loc = handle ? { name: handle.name, dir: path ? [dirHandle.name, ...path.slice(0, -1)] : null } : null;
  storeLocation(); redraw();
}
async function storeLocation() {
  try {
    const db = await idb(), kv = db.transaction('kv', 'readwrite').objectStore('kv');
    await idbReq(kv.put({ fileHandle, dirHandle, loc: App.ui.loc, savedAt: App.ui.savedAt }, 'loc'));
    db.close();
  } catch (e) { console.warn('Emplacement non mémorisé', e); }
}
async function restoreLocation() {
  try {
    const db = await idb(), l = await idbReq(db.transaction('kv').objectStore('kv').get('loc'));
    db.close();
    if (!l) return;
    fileHandle = l.fileHandle || null; dirHandle = l.dirHandle || null; App.ui.loc = l.loc || null; App.ui.savedAt = l.savedAt || null;
  } catch (e) { /* aucun emplacement mémorisé */ }
}
async function chooseFolder() {
  let d;
  try { d = await window.showDirectoryPicker({ id: 'badgen', ...(fileHandle ? { startIn: fileHandle } : {}) }); }
  catch (e) { if (e.name !== 'AbortError') toast('Ce dossier n’est pas accessible au navigateur.', 'error'); return; }
  let path = null;
  try { path = await d.resolve(fileHandle); } catch (e) { path = null; }
  if (!path) return toast(`« ${fileHandle.name} » n’est pas dans le dossier « ${d.name} ».`, 'error');
  dirHandle = d;
  await setLocation(fileHandle);
}
async function pickSave(name) {
  const opt = { suggestedName: name, types: SAVE_TYPES };
  try { return await window.showSaveFilePicker({ ...opt, startIn: fileHandle || dirHandle || 'documents' }); }
  catch (e) {
    if (e.name === 'AbortError' || e.name === 'SecurityError') throw e;
    return window.showSaveFilePicker(opt);              // ancien dossier introuvable
  }
}
const isSavedFile = () => !!(fileHandle && App.ui.loc);
async function saveProject(saveAs) {
  if (App.ui.modal && App.ui.modal.type === 'loc') App.ui.modal = null;
  try {
    const name = safeFileName(App.p.name) + PROJECT_EXT, done = rev => { App.ui.saved = rev === App.rev; App.ui.savedAt = Date.now(); scheduleAutosave(); };
    if (window.showSaveFilePicker) {
      let target = saveAs ? null : fileHandle;
      if (target && target.requestPermission && await target.requestPermission({ mode: 'readwrite' }) !== 'granted') target = null;
      if (!target) {
        try { target = await pickSave(saveAs && fileHandle ? fileHandle.name.replace(/\.badgen$/i, PROJECT_EXT) : name); }
        catch (e) { if (e.name === 'AbortError') return; target = null; }
      }
      if (target) {
        const rev = App.rev;
        try { const w = await target.createWritable(); await w.write(await projectBlob()); await w.close(); }
        catch (e) {
          if (e.name !== 'NotFoundError') throw e;
          return toast(`« ${target.name} » n’est plus à son emplacement.`, 'error', { label: 'Enregistrer sous…', fn: () => saveProject(true) });
        }
        done(rev);
        await setLocation(target);
        return toast(`Enregistré : ${locText(App.ui.loc)}`, 'ok');
      }
    }
    const rev = App.rev;
    downloadBlob(await projectBlob(), name);
    done(rev);
    fileHandle = null; App.ui.loc = { name, dir: ['Téléchargements'], download: true }; storeLocation();
    toast(`Enregistré : ${locText(App.ui.loc)}`, 'ok');
  } catch (e) { console.error(e); toast('L’enregistrement a échoué : ' + e.message, 'error'); }
}
/* Travail en cours, pas enregistré dans un fichier */
const unsavedWork = () => !App.ui.saved && !!(App.p.people.length || App.p.contacts.length || App.p.designs.length);
async function loadProjectData(raw) {
  if (!raw || raw.app !== 'BadGenerator') throw new Error('Ce fichier n’est pas un projet BadGenerator.');
  await busy('Ouverture du projet', async prog => {
    const entries = Object.entries(raw.assets || {});
    for (let i = 0; i < entries.length; i++) {
      const [id, a] = entries[i];
      if (!Assets.has(id)) await restoreAsset(id, a.blob || new Blob([b64ToBytes(a.data)], { type: a.type }), a.name);
      prog(i + 1, entries.length);
    }
    for (const f of raw.fonts || []) {
      const d = (raw.fontFiles || {})[f.id];
      if (d) try { await loadFont(f, d instanceof Blob ? d : new Blob([b64ToBytes(d)])); } catch (e) { console.warn('Police illisible', f.family); }
    }
  });
  const { assets, fontFiles, ...p } = raw;
  App.p = migrate(p);
  App.hist.length = App.fut.length = 0; App.lastKey = null;
  Object.assign(App.ui, { person: 0, page: 0, sel: null, side: 'front', designId: App.p.designs[0] ? App.p.designs[0].id : null, roleOff: new Set() });
  normalise(App.p);
}
async function openProjectFile(file, handle) {
  if (unsavedWork() && !await confirmBox('Ouvrir un autre projet ?', 'Les modifications du projet en cours qui ne sont pas enregistrées dans un fichier seront remplacées.', 'Ouvrir')) return;
  try {
    let raw;
    try { raw = JSON.parse(await file.text()); } catch (e) { throw new Error('Ce fichier n’est pas un projet BadGenerator (.badge).'); }
    await loadProjectData(raw);
    App.ui.saved = true; App.ui.savedAt = file.lastModified || null;
    await setLocation(handle || null);
    if (!handle) { App.ui.loc = { name: file.name, dir: null }; storeLocation(); }
    scheduleAutosave(); redraw();
    toast(`« ${App.p.name} » ouvert.`, 'ok');
  } catch (e) { console.error(e); toast(e.message, 'error'); }
}
async function openProject() {
  let file = null, handle = null;
  if (window.showOpenFilePicker) {
    try { [handle] = await window.showOpenFilePicker({ types: [{ description: 'Projet BadGenerator', accept: { 'application/json': PROJECT_OPEN_EXTS } }] }); file = await handle.getFile(); }
    catch (e) { if (e.name === 'AbortError') return; handle = null; }
  }
  if (!file) [file] = await pickFiles({ accept: PROJECT_OPEN_EXTS.join(',') });
  if (file) openProjectFile(file, handle);
}
async function resetProject() {
  if (!await confirmBox('Commencer un nouveau projet ?', App.ui.saved ? 'Le projet en cours sera fermé.' : 'Le projet en cours n’est pas enregistré dans un fichier. Il sera perdu.', 'Nouveau projet', !App.ui.saved)) return;
  App.p = newProject(); App.hist.length = App.fut.length = 0; App.photoPool.clear(); setLocation(null);
  Object.assign(App.ui, { step: 0, person: 0, page: 0, sel: null, designId: null, saved: true, savedAt: null, roleOff: new Set() });
  scheduleAutosave(); redraw();
}

/* Sauvegarde automatique dans le navigateur (IndexedDB) */
const idb = () => new Promise((ok, ko) => {
  const r = indexedDB.open('BadGenerator', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('assets'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
const idbReq = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const storedAssets = new Set();
let autosaveTimer = 0;
function scheduleAutosave() { clearTimeout(autosaveTimer); autosaveTimer = setTimeout(autosave, 1200); }
async function autosave() {
  try {
    const db = await idb(), used = usedAssets(App.p), keep = new Set(used.map(a => a.id));
    const t = db.transaction(['kv', 'assets'], 'readwrite'), as = t.objectStore('assets');
    for (const a of used) if (!storedAssets.has(a.id)) { as.put({ blob: a.blob, name: a.name }, a.id); storedAssets.add(a.id); }
    for (const id of await idbReq(as.getAllKeys())) if (!keep.has(id)) { as.delete(id); storedAssets.delete(id); }
    const fonts = {};
    for (const f of App.p.fonts) if (FontBlobs.has(f.id)) fonts[f.id] = FontBlobs.get(f.id);
    t.objectStore('kv').put({ project: App.p, fonts, step: App.ui.step, saved: App.ui.saved }, 'current');
    db.close();
  } catch (e) { console.warn('Sauvegarde automatique indisponible', e); }
}
async function restoreAutosave() {
  try {
    const db = await idb(), t = db.transaction(['kv', 'assets'], 'readonly');
    const cur = await idbReq(t.objectStore('kv').get('current'));
    if (!cur || !cur.project || !(cur.project.people.length || cur.project.contacts.length)) { db.close(); return false; }
    const as = t.objectStore('assets'), [keys, vals] = await Promise.all([idbReq(as.getAllKeys()), idbReq(as.getAll())]);
    db.close();
    const assets = {};
    keys.forEach((k, i) => { assets[k] = vals[i]; storedAssets.add(k); });
    await loadProjectData({ ...cur.project, assets, fontFiles: cur.fonts || {} });
    App.ui.step = cur.step || 0; App.ui.saved = !!cur.saved;
    await restoreLocation();
    return true;
  } catch (e) { console.warn('Reprise impossible', e); return false; }
}
