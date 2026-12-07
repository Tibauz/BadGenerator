/* ---------- Application ---------- */
const STEPS = [
  { t: 'Participants', view: StepPeople, side: Mat, done: p => p.people.length > 0 },
  { t: 'Format', view: StepFormat, side: SheetAside, done: p => p.people.length > 0 && computeSheet(p.sheet).per > 0 },
  { t: 'Designs', view: StepDesigns, side: Mat, done: p => p.designs.length > 0 && p.designs.every(d => d.front.assetId) },
  { t: 'Verso et infos', view: StepInfos, side: Mat, done: p => p.contacts.length > 0 },
  { t: 'Mise en page', view: StepLayout, side: null, done: () => false },
  { t: 'Impression', view: StepPrint, side: SheetsMat, done: () => false }
];
function go(i) { App.ui.step = clamp(i, 0, STEPS.length - 1); App.ui.sel = null; App.ui.guides = null; scheduleAutosave(); redraw(); }

/* Nom et emplacement du fichier, dans l'en-tête */
function SaveState() {
  const { saved, loc } = App.ui;
  if (!loc && !App.p.people.length && !App.p.contacts.length) return h('span', { class: 'state' });
  return h('button', { type: 'button', class: 'state', title: 'Emplacement du fichier', onClick: () => { App.ui.modal = { type: 'loc' }; redraw(); } },
    h('b', {}, loc ? locText(loc) : 'Pas encore de fichier'),
    h('span', { class: saved ? '' : 'todo' }, saved ? 'Enregistré' : 'Modifications non enregistrées'));
}
function LocModal() {
  const { loc, saved, savedAt } = App.ui, close = () => { App.ui.modal = null; redraw(); };
  const when = savedAt ? new Date(savedAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : '';
  const row = (k, v) => h('div', { key: k }, h('dt', {}, k), h('dd', {}, v));
  return h(Modal, { title: 'Emplacement du fichier', onClose: close, foot: [
    isSavedFile() && window.showDirectoryPicker ? h(Btn, { key: 'd', onClick: chooseFolder }, loc.dir ? 'Changer le dossier affiché' : 'Indiquer le dossier') : null,
    h(Btn, { key: 's', kind: 'primary', onClick: () => saveProject(true) }, 'Enregistrer sous…')] },
    h('dl', { class: 'loc' },
      row('Fichier', loc ? loc.name : 'Pas encore enregistré'),
      loc ? row('Dossier', loc.dir ? loc.dir.join(' › ') : 'Non indiqué') : null,
      when ? row('Dernier enregistrement', when) : null,
      row('État', saved ? 'Enregistré' : 'Modifications non enregistrées')),
    h('p', { class: 'dim' }, loc && loc.download ? 'Ce navigateur range les fichiers dans son dossier de téléchargement.'
      : 'Le navigateur ne donne pas le chemin complet à l’application. « Enregistrer sous… » ouvre la fenêtre Windows dans le dossier du fichier : le chemin complet s’y affiche en haut.'));
}

function View() {
  const p = App.p, ui = App.ui, st = STEPS[ui.step], full = st.view === StepLayout && p.designs.length;
  return h('div', { class: 'app' },
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('svg', { viewBox: '0 0 24 24', width: 26, height: 26, 'aria-hidden': 'true' }, h('path', { class: 'lan', d: 'M7 1l4 6M17 1l-4 6' }), h('rect', { x: 4, y: 7, width: 16, height: 16, rx: 2.5 }), h('circle', { cx: 12, cy: 13, r: 2.6 }), h('path', { class: 'ln', d: 'M8 19h8' })), 'BadGenerator'),
      h('input', { class: 'pname', type: 'text', value: p.name, 'aria-label': 'Nom du projet', onInput: e => { const v = e.target.value; mutate(q => { q.name = v; }, 'pname'); } }),
      h(SaveState, {}),
      h('div', { class: 'row' },
        h(IconBtn, { n: 'undo', label: 'Annuler (Ctrl+Z)', disabled: !App.hist.length, onClick: undo }), h(IconBtn, { n: 'redo', label: 'Rétablir (Ctrl+Y)', disabled: !App.fut.length, onClick: redo }),
        h(Btn, { kind: 'ghost', onClick: resetProject }, 'Nouveau'), h(Btn, { kind: 'ghost', onClick: openProject }, 'Ouvrir'), h(Btn, { kind: 'ghost', title: 'Choisir un autre nom ou un autre dossier (Ctrl+Maj+S)', onClick: () => saveProject(true) }, 'Enregistrer sous…'), h(Btn, { kind: 'dark', title: 'Ctrl+S', onClick: () => saveProject(false) }, 'Enregistrer'))),
    h('nav', { class: 'steps', 'aria-label': 'Étapes' }, STEPS.map((s, i) => h('button', { type: 'button', key: i, 'aria-current': i === ui.step ? 'step' : null, onClick: () => go(i) },
      h('i', { class: s.done(p) ? 'ok' : '' }, s.done(p) ? h(Icon, { n: 'check', s: 14 }) : i + 1), s.t))),
    h('main', { class: full ? 'full' : 'split' + (st.side === SheetsMat ? ' printing' : '') },
      h('div', { class: 'left', key: 'step' + ui.step }, h(st.view, {}),
        full || (!ui.step && !p.people.length) ? null : h('div', { class: 'foot' },
          ui.step ? h(Btn, { kind: 'ghost', onClick: () => go(ui.step - 1) }, 'Retour') : h('span', {}),
          ui.step < 5 && (p.people.length || ui.step) ? h(Btn, { kind: 'primary', onClick: () => go(ui.step + 1) }, 'Continuer : ' + STEPS[ui.step + 1].t) : null)),
      st.side && !full ? h('div', { class: 'right', key: 'side' + (st.side.name || ui.step) }, h(st.side, {})) : null),
    full ? h('div', { class: 'foot bar' }, h(Btn, { kind: 'ghost', onClick: () => go(ui.step - 1) }, 'Retour'), h(Btn, { kind: 'primary', onClick: () => go(ui.step + 1) }, 'Continuer : Impression')) : null,
    ui.modal ? ui.modal.type === 'person' ? h(PersonModal, { m: ui.modal }) : ui.modal.type === 'loc' ? h(LocModal, {}) : h(Modal, { title: ui.modal.title, onClose: ui.modal.cancel, foot: [h(Btn, { key: 'c', onClick: ui.modal.cancel }, 'Annuler'), h(Btn, { key: 'o', kind: ui.modal.danger ? 'danger' : 'primary', onClick: ui.modal.ok }, ui.modal.okLabel)] }, h('p', {}, ui.modal.text)) : null,
    ui.busy ? h('div', { class: 'veil' }, h('div', { class: 'busy', role: 'status' }, h('p', {}, ui.busy.label, ui.busy.total ? ` : ${ui.busy.done} sur ${ui.busy.total}` : ''), h('progress', ui.busy.total ? { max: ui.busy.total, value: ui.busy.done } : {}))) : null,
    ui.dropping ? h('div', { class: 'dropveil' }, h('p', {}, 'Déposez ici le fichier Excel, les photos ou un projet .badge')) : null,
    ui.toast ? h('div', { class: 'toast ' + ui.toast.kind, role: 'status' }, h('span', {}, ui.toast.msg), ui.toast.action ? h('button', { type: 'button', class: 'link', onClick: () => { const f = ui.toast.action.fn; App.ui.toast = null; f(); redraw(); } }, ui.toast.action.label) : null, h(IconBtn, { n: 'x', label: 'Fermer', onClick: () => { App.ui.toast = null; redraw(); } })) : null);
}

/* Fichiers déposés dans la fenêtre (dossiers compris) */
async function droppedFiles(dt) {
  const out = [], entries = [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (!entries.length) return [...dt.files];
  const walk = async en => {
    if (en.isFile) out.push(await new Promise((ok, ko) => en.file(ok, ko)));
    else if (en.isDirectory) {
      const rd = en.createReader();
      for (;;) { const b = await new Promise((ok, ko) => rd.readEntries(ok, ko)); if (!b.length) break; for (const x of b) await walk(x); }
    }
  };
  for (const e of entries) await walk(e);
  return out;
}
let dragDepth = 0;
const hasFiles = e => e.dataTransfer && e.dataTransfer.types.includes('Files');
addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; if (!App.ui.dropping && App.ui.step !== 2) { App.ui.dropping = true; redraw(); } } });
addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; App.ui.dropping = null; redraw(); } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', async e => {
  dragDepth = 0;
  if (App.ui.dropping) { App.ui.dropping = null; redraw(); }
  if (!hasFiles(e) || e.defaultPrevented) return;
  e.preventDefault();
  const it = e.dataTransfer.items, hp = it.length === 1 && it[0].getAsFileSystemHandle ? it[0].getAsFileSystemHandle().catch(() => null) : null;
  let files;
  try { files = await droppedFiles(e.dataTransfer); } catch (err) { return toast('Les fichiers déposés n’ont pas pu être lus.', 'error'); }
  const xl = files.find(f => /\.(xlsx|xlsm)$/i.test(f.name)), proj = files.find(f => /\.badgen?$/i.test(f.name)), imgs = files.filter(f => IMG_RE.test(f.name));
  if (proj) return openProjectFile(proj, hp ? await hp : null);
  if (xl) await importExcel(xl);
  if (imgs.length) await importPhotos(imgs);
  if (!xl && !imgs.length) toast(files.some(f => /\.xls$/i.test(f.name)) ? 'L’ancien format .xls n’est pas lu. Dans Excel : Fichier > Enregistrer sous > « Classeur Excel (.xlsx) ».' : 'Déposez un fichier Excel (.xlsx), des photos ou un projet .badge.', 'error');
});

addEventListener('keydown', e => {
  const t = e.target, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|range|color)$/.test(t.type), ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (ctrl && k === 's') { e.preventDefault(); saveProject(e.shiftKey); return; }
  if (e.key === 'Escape') {
    if (App.ui.modal) { if (App.ui.modal.cancel) App.ui.modal.cancel(); else { App.ui.modal = null; redraw(); } }
    else if (App.ui.sel) { App.ui.sel = null; redraw(); }
    return;
  }
  if (typing || App.ui.modal || App.ui.busy) return;
  if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (ctrl && k === 'y') { e.preventDefault(); redo(); return; }
  const el = App.ui.step === 4 && selEl();
  if (!el) return;
  const step = e.shiftKey ? 5 : 0.5, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv) { e.preventDefault(); const b = shownBox(edDesign(), App.ui.side, el); setEl({ x: round2(b.x + mv[0]), y: round2(b.y + mv[1]) }, 'nudge'); }
  else if (e.key === 'Delete' && isShown(el)) toggleEl(App.ui.side, el);
});
/* Fermeture : le navigateur affiche son propre message ; si la personne reste, on lui propose d'enregistrer */
addEventListener('beforeunload', e => {
  clearTimeout(autosaveTimer); autosave();
  if (!unsavedWork() && !App.ui.busy) return;
  e.preventDefault(); e.returnValue = '';
  setTimeout(async () => {
    if (App.ui.modal || App.ui.busy || !unsavedWork()) return;
    if (await confirmBox('Travail non enregistré', 'Vos dernières modifications ne sont pas dans un fichier. Enregistrez-les avant de fermer la page.', 'Enregistrer')) saveProject(false);
  }, 400);
});
window.BadGen = App;

(async () => {
  const missing = [['DecompressionStream', window.DecompressionStream], ['CompressionStream', window.CompressionStream], ['createImageBitmap', window.createImageBitmap]].filter(x => !x[1]);
  if (missing.length) { document.getElementById('app').innerHTML = '<p class="old">Ce navigateur est trop ancien pour BadGenerator. Ouvrez ce fichier avec une version récente de Microsoft Edge, Google Chrome ou Firefox.</p>'; return; }
  redraw();
  if (await restoreAutosave()) toast('Votre dernier travail a été repris.', 'ok');
  redraw();
})();
