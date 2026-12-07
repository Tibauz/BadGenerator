/* ---------- Étape 1 : participants ---------- */
async function pickExcel() { const [f] = await pickFiles({ accept: '.xlsx,.xlsm' }); if (f) importExcel(f); }
async function pickPhotos(folder) { const f = await pickFiles({ accept: IMG_ACCEPT, multiple: true, folder }); if (f.length) importPhotos(f); }

function StepPeople() {
  const p = App.p;
  if (!p.people.length) return h('div', { class: 'pane', key: 'people-empty' },
    h('h1', {}, 'Qui porte un badge ?'),
    h('p', { class: 'lead' }, 'Remplissez le modèle Excel, une ligne par personne, puis importez-le ici.'),
    h('div', { class: 'start' },
      h('div', { class: 'card' }, h('h3', {}, 'Le modèle Excel'), h('p', {}, 'Nom, prénom, rôle, commission, photo, et pour les artistes la scène et les horaires.'), h(Btn, { onClick: downloadTemplate }, 'Télécharger le modèle')),
      h('div', { class: 'card hot' }, h('h3', {}, 'Votre liste'), h('p', {}, 'Choisissez le fichier rempli, ou déposez-le n’importe où dans cette fenêtre.'), h(Btn, { kind: 'primary', onClick: pickExcel }, 'Importer le fichier Excel')),
      h('div', { class: 'card' }, h('h3', {}, 'Les photos'), h('p', {}, 'Dans le fichier Excel, ou dans un dossier : une photo nommée « Prénom Nom » est reconnue toute seule.'),
        h('div', { class: 'row' }, h(Btn, { onClick: () => pickPhotos(true) }, 'Importer un dossier'), App.photoPool.size ? h('span', { class: 'dim' }, plural(App.photoPool.size, 'photo') + ' en attente') : null))),
    h('p', { class: 'dim' }, 'Un projet déjà commencé ? ', h('button', { type: 'button', class: 'link', onClick: openProject }, 'Ouvrir un fichier .badge')));

  const q = norm(App.ui.search), list = p.people.filter(x => !q || norm([x.prenom, x.nom, x.role, x.commission].join(' ')).includes(q));
  const noPhoto = p.people.filter(x => !x.photoId).length, hasArt = p.people.some(x => isArtist(x.role));
  return h('div', { class: 'pane', key: 'people' },
    h('div', { class: 'head' }, h('h1', {}, plural(p.people.length, 'participant')),
      h('div', { class: 'row' }, h(Btn, { onClick: pickExcel }, 'Réimporter l’Excel'), h(Btn, { onClick: () => pickPhotos(true) }, 'Dossier de photos'), h(Btn, { onClick: () => pickPhotos(false) }, 'Photos…'), h(Btn, { kind: 'ghost', onClick: downloadTemplate }, 'Modèle Excel'))),
    h('div', { class: 'row facts' }, rolesOf(p).map(r => h('span', { class: 'tag', key: r.key }, `${roleLabel(r.label)} `, h('b', {}, r.count))),
      noPhoto ? h('span', { class: 'tag warn' }, plural(noPhoto, 'photo manquante', 'photos manquantes')) : null,
      h('input', { type: 'search', class: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher une personne', value: App.ui.search, onInput: e => { App.ui.search = e.target.value; redraw(); } })),
    h('div', { class: 'tablewrap' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Badge', 'Photo', 'Prénom', 'Nom', 'Rôle', 'Commission', hasArt ? 'Scène et horaires' : null, ''].map((t, i) => t == null ? null : h('th', { key: i }, t)))),
      h('tbody', {}, list.map(x => {
        const a = Assets.get(x.photoId), i = p.people.indexOf(x);
        return h('tr', { key: x.id, class: (i === App.ui.person ? 'on ' : '') + (x.included === false ? 'off' : ''), onClick: () => { App.ui.person = i; redraw(); }, onDblclick: () => openPerson(x.id) },
          h('td', {}, h('input', { type: 'checkbox', checked: x.included !== false, 'aria-label': 'Imprimer le badge de ' + fullName(x), onClick: e => e.stopPropagation(), onChange: e => { const v = e.target.checked; mutate(p2 => { p2.people.find(y => y.id === x.id).included = v; }); } })),
          h('td', {}, a ? h('img', { class: 'thumb', src: a.url, alt: '' }) : h('span', { class: 'thumb none' }, 'Aucune')),
          h('td', {}, x.prenom), h('td', {}, x.nom), h('td', {}, x.role || h('em', {}, 'sans rôle')), h('td', {}, x.commission),
          hasArt ? h('td', { class: 'dim' }, isArtist(x.role) ? [x.scene, x.horaires].filter(Boolean).join(', ') : '') : null,
          h('td', {}, h('button', { type: 'button', class: 'link', onClick: e => { e.stopPropagation(); openPerson(x.id); } }, 'Modifier')));
      })))));
}

/* ---------- Étape 2 : format ---------- */
function StepFormat() {
  const p = App.p, s = p.sheet, L = computeSheet(s);
  const set = (o, key) => mutate(q => Object.assign(q.sheet, o), key);
  const land = s.w > s.h;
  const perOf = (w, hh, m) => computeSheet({ ...s, mode: 'size', w, h: hh, ...(m == null ? {} : { margin: m }) }).per;
  return h('div', { class: 'pane', key: 'format' },
    h('h1', {}, 'Quel format de badge ?'),
    h(Seg, { label: 'Méthode', value: s.mode, on: v => set(v === 'size' ? { mode: v } : { mode: v, badgeOrient: land ? 'landscape' : 'portrait' }), options: [['size', 'Choisir la taille du badge'], ['count', 'Choisir le nombre par feuille']] }),
    s.mode === 'size'
      ? h('section', { key: 'size' },
        h('div', { class: 'row' }, h(Seg, { label: 'Orientation du badge', value: land ? 'l' : 'p', on: v => { if ((v === 'l') !== land) set({ w: s.h, h: s.w }); }, options: [['p', 'Portrait'], ['l', 'Paysage']] })),
        h('div', { class: 'presets' }, PRESETS.map(pr => {
          const w = land ? pr.h : pr.w, hh = land ? pr.w : pr.h, n = perOf(w, hh), n0 = perOf(w, hh, 0);
          return h('button', { type: 'button', key: pr.id, class: 'preset', 'aria-pressed': String(s.w === w && s.h === hh), onClick: () => set({ w, h: hh }) },
            h('span', { class: 'shape', style: { width: w * 0.36 + 'px', height: hh * 0.36 + 'px' } }), h('b', {}, pr.label), h('span', {}, `${fr(w)} × ${fr(hh)} mm`),
            h('small', {}, n ? `${n} par feuille` + (n0 > n ? ` (${n0} sans marge)` : '') : n0 ? `${n0} sans marge` : 'trop grand'));
        })),
        h('div', { class: 'row' }, h(Field, { label: 'Largeur' }, h(Num, { value: s.w, min: 20, max: 420, step: 0.5, unit: 'mm', on: v => set({ w: v }) })), h(Field, { label: 'Hauteur' }, h(Num, { value: s.h, min: 20, max: 420, step: 0.5, unit: 'mm', on: v => set({ h: v }) }))))
      : h('section', { key: 'count' },
        h('div', { class: 'row' }, h(Seg, { label: 'Orientation du badge', value: s.badgeOrient, on: v => set({ badgeOrient: v }), options: [['portrait', 'Portrait'], ['landscape', 'Paysage']] })),
        h('div', { class: 'counts' }, COUNTS.map(n => {
          const l = computeSheet({ ...s, count: n });
          return h('button', { type: 'button', key: n, class: 'preset', 'aria-pressed': String(s.count === n), disabled: !l.per, onClick: () => set({ count: n }) }, h('b', { class: 'big' }, n), h('small', {}, l.per ? `${fr(l.w)} × ${fr(l.h)} mm` : 'trop petit'));
        })),
        h('p', { class: 'dim' }, `La taille est calculée pour remplir la feuille : ${fr(L.w)} × ${fr(L.h)} mm.`)),
    h('h2', {}, 'La feuille'),
    h('div', { class: 'grid3' },
      h(Field, { label: 'Papier' }, h(Sel, { value: s.paper, options: Object.entries(PAPERS).map(([k, v]) => [k, `${v.label} (${v.w} × ${v.h})`]), on: v => set({ paper: v }) })),
      h(Field, { label: 'Sens de la feuille' }, h(Sel, { value: s.orient, options: [['auto', 'Automatique'], ['portrait', 'Portrait'], ['landscape', 'Paysage']], on: v => set({ orient: v }) })),
      h(Field, { label: 'Repères de coupe' }, h(Sel, { value: s.marks, options: [['corner', 'Traits dans la marge'], ['outline', 'Contour des badges'], ['none', 'Aucun']], on: v => set({ marks: v }) })),
      h(Field, { label: 'Marge de la feuille', hint: 'La plupart des imprimantes ont besoin de 5 mm.' }, h(Num, { value: s.margin, min: 0, max: 50, step: 0.5, unit: 'mm', on: v => set({ margin: v }) })),
      h(Field, { label: 'Espace entre badges' }, h(Num, { value: s.gutter, min: 0, max: 30, step: 0.5, unit: 'mm', on: v => set({ gutter: v }) })),
      h(Field, { label: 'Fond perdu', hint: 'L’image déborde du trait de coupe : pas de liseré blanc.' }, h(Num, { value: s.bleed, min: 0, max: 5, step: 0.5, unit: 'mm', on: v => set({ bleed: v }) }))),
    L.per ? h('p', { class: 'sum' }, h('b', {}, plural(L.per, 'badge') + ' par feuille'), ` (${L.cols} × ${L.rows}, ${s.paper} ${L.o === 'portrait' ? 'portrait' : 'paysage'})`,
      p.people.length ? ` : ${plural(Math.ceil(printList(p).length / L.per) || 0, 'feuille')} pour ${plural(printList(p).length, 'badge')}` : '')
      : h('p', { class: 'alert' }, 'Ce badge ne tient pas sur la feuille. Réduisez la taille ou la marge, ou choisissez un papier plus grand.'));
}
function SheetAside() {
  const p = App.p, L = computeSheet(p.sheet), b = p.sheet.bleed;
  const k = Math.min(380 / L.pw, Math.max(120, App.ui.matW - 44) / L.pw, 440 / L.ph), person = curPerson(), d = curDesign(person);
  const art = L.per ? layoutSide(p, d, 'front', person, b) : null;
  return h('aside', { class: 'mat', style: { '--cm': 10 * k + 'px' }, ref: watchMat },
    h('figure', {}, h('svg', { class: 'sheet-svg', viewBox: `0 0 ${U(L.pw)} ${U(L.ph)}`, width: L.pw * k, height: L.ph * k },
      h('rect', { width: U(L.pw), height: U(L.ph), fill: '#fff' }),
      h('g', {}, Array.from({ length: L.per }, (_, i) => {
        const r = cellRect(L, i);
        return h('g', { key: i, transform: `translate(${U(r.x)} ${U(r.y)})` },
          h('g', { opacity: 0.55 }, primsToSvg(art.bg, 's' + i + 'b'), art.groups.map((g, j) => h('g', { key: g.el.id }, primsToSvg(g.prims, 's' + i + 'g' + j)))),
          h('rect', { width: U(L.w), height: U(L.h), fill: 'none', stroke: '#d6006f', 'stroke-width': 4, 'stroke-dasharray': '16 10' }));
      })),
      p.sheet.marks === 'corner' && L.per ? h('g', {}, cropMarks(L).map((m, i) => h('line', { key: i, x1: U(m[0]), y1: U(m[1]), x2: U(m[2]), y2: U(m[3]), stroke: '#000', 'stroke-width': 2 }))) : null),
    h('figcaption', {}, `${p.sheet.paper}, ${fr(L.pw)} × ${fr(L.ph)} mm`)));
}

/* ---------- Étape 3 : designs ---------- */
async function setDesignImage(id, side, file) {
  if (!file) return;
  try {
    const a = await busy('Import de l’image', () => addImage(file, DESIGN_MAX, file.name));
    mutate(p => { const d = p.designs.find(x => x.id === id); d[side].assetId = a.id; if (side === 'back') d.sameBack = false; });
  } catch (e) { toast(e.message, 'error'); }
}
const pickDesign = async (id, side) => { const [f] = await pickFiles({ accept: IMG_ACCEPT + ',image/svg+xml' }); setDesignImage(id, side, f); };
function dropProps(onFile) {
  return {
    onDragover: e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); App.ui.dropping = null; e.currentTarget.classList.add('over'); } },
    onDragleave: e => e.currentTarget.classList.remove('over'),
    onDrop: e => { e.currentTarget.classList.remove('over'); if (e.dataTransfer.files[0]) { e.preventDefault(); e.stopPropagation(); onFile(e.dataTransfer.files[0]); } }
  };
}
function StepDesigns() {
  const p = App.p, roles = rolesOf(p), labelOf = k => roleLabel((roles.find(r => r.key === k) || {}).label);
  const todo = p.designs.filter(d => !d.front.assetId).length;
  if (!p.people.length) return h('div', { class: 'pane', key: 'designs-empty' }, h('h1', {}, 'Les designs'), h('p', { class: 'lead' }, 'Importez d’abord le fichier Excel : l’application demande un design par rôle.'), h(Btn, { kind: 'primary', onClick: () => go(0) }, 'Importer les participants'));
  const { w: W, h: H } = p.size, tw = Math.min(150, 190 * W / H);
  return h('div', { class: 'pane', key: 'designs' },
    h('h1', {}, p.designs.length > 1 ? `${p.designs.length} designs à fournir` : '1 design à fournir'),
    h('p', { class: 'lead' }, `${plural(roles.length, 'rôle')} dans votre fichier. Vous pouvez partager un même design entre plusieurs rôles : glissez une étiquette de rôle sur un autre design, ou utilisez le menu « Ajouter un rôle ».`),
    h('div', { class: 'row' },
      h(Btn, { disabled: p.designs.length < 2, onClick: () => mutate(q => { const d = q.designs.find(x => x.front.assetId) || q.designs[0]; d.roles = roles.map(r => r.key); d.name = designAutoName(q, d); q.designs = [d]; }) }, 'Un seul design pour tous'),
      h(Btn, { disabled: p.designs.length === roles.length, onClick: () => mutate(q => { for (const r of roles) { const d = q.designs.find(x => x.roles.includes(r.key)); if (d.roles.length > 1) moveRole(q, r.key, null); } }) }, 'Un design par rôle'),
      todo ? h('span', { class: 'tag warn' }, plural(todo, 'image manquante', 'images manquantes')) : h('span', { class: 'tag ok' }, 'Toutes les images sont là')),
    h('div', { class: 'designs' }, p.designs.map(d => {
      const person = p.people.find(x => d.roles.includes(roleKey(x.role))) || SAMPLE;
      const upd = (fn, key) => mutate(q => fn(q.designs.find(x => x.id === d.id)), key);
      const face = side => {
        const same = side === 'back' && d.sameBack, cfg = d[side], has = !!cfg.assetId;
        return h('div', { class: 'face' },
          h('div', { class: 'face-t' }, side === 'front' ? 'Recto' : 'Verso'),
          h('button', { type: 'button', class: 'dz', 'aria-label': `Choisir l’image du ${side === 'front' ? 'recto' : 'verso'}`, onClick: () => pickDesign(d.id, side), ...dropProps(f => setDesignImage(d.id, side, f)) },
            h(BadgeSvg, { p, design: d, side, person, width: tw, idp: d.id + side })),
          side === 'back' ? h(Check, { label: 'Identique au recto', checked: d.sameBack, on: v => upd(x => { x.sameBack = v; }) }) : null,
          same ? null : h('div', { class: 'row tight' },
            h(Btn, { kind: has ? '' : 'primary', onClick: () => pickDesign(d.id, side) }, has ? 'Changer l’image' : 'Choisir une image'),
            has ? h(IconBtn, { n: 'trash', label: 'Retirer l’image', onClick: () => upd(x => { x[side].assetId = null; }) }) : null),
          same ? null : h('div', { class: 'row tight' },
            has ? h(Sel, { label: 'Ajustement de l’image', value: cfg.fit, options: [['cover', 'Remplir'], ['contain', 'Image entière'], ['stretch', 'Étirer']], on: v => upd(x => { x[side].fit = v; }) }) : null,
            h(Color, { value: cfg.bg, label: 'Couleur de fond', on: v => upd(x => { x[side].bg = v; }, 'bg' + d.id + side) })));
      };
      return h('article', {
        class: 'card design', key: d.id,
        onDragover: e => { if (e.dataTransfer.types.includes('text/role')) { e.preventDefault(); e.currentTarget.classList.add('over'); } },
        onDragleave: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over'); },
        onDrop: e => { e.currentTarget.classList.remove('over'); const raw = e.dataTransfer.getData('text/role'), k = raw.slice(1); if (raw) { e.preventDefault(); if (!d.roles.includes(k)) mutate(q => moveRole(q, k, d.id)); } }
      },
        h('div', { class: 'roles' },
          d.roles.map(k => h('span', { class: 'rolechip', key: k, draggable: 'true', onDragstart: e => { e.dataTransfer.setData('text/role', '_' + k); e.dataTransfer.effectAllowed = 'move'; } }, labelOf(k),
            d.roles.length > 1 ? h('button', { type: 'button', title: 'Séparer ce rôle', 'aria-label': 'Séparer ' + labelOf(k), onClick: () => mutate(q => moveRole(q, k, null)) }, h(Icon, { n: 'x', s: 13 })) : null)),
          p.designs.length > 1 ? h('select', { class: 'addrole', value: '', 'aria-label': 'Ajouter un rôle à ce design', onChange: e => { const k = e.target.value; e.target.value = ''; if (k) mutate(q => moveRole(q, k.slice(1), d.id)); } },
            h('option', { value: '' }, 'Ajouter un rôle…'), roles.filter(r => !d.roles.includes(r.key)).map(r => h('option', { key: r.key, value: '_' + r.key }, roleLabel(r.label)))) : null),
        h('div', { class: 'faces' }, face('front'), face('back')));
    })));
}

/* ---------- Étape 4 : verso et informations ---------- */
function StepInfos() {
  const p = App.p, ev = p.event, setEv = (o, key) => mutate(q => Object.assign(q.event, o), key);
  const artists = p.people.filter(x => isArtist(x.role));
  const artistDesigns = p.designs.filter(hasArtist);
  const known = [...p.people].sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'));
  const add = x => mutate(q => { if (q.contacts.length < 10) q.contacts.push({ id: uid(), prenom: x ? x.prenom : '', nom: x ? x.nom : '', role: x ? x.role : '', telephone: x ? x.telephone : '' }); });
  const setC = (id, k, v) => mutate(q => { q.contacts.find(c => c.id === id)[k] = v; }, 'ct' + id + k);
  const move = (i, d) => mutate(q => { const [c] = q.contacts.splice(i, 1); q.contacts.splice(i + d, 0, c); });
  return h('div', { class: 'pane', key: 'infos' },
    h('h1', {}, 'Contacts au dos du badge'),
    h('p', { class: 'lead' }, 'De 1 à 10 contacts, imprimés au verso de tous les badges.'),
    p.contacts.length ? h('div', { class: 'contacts' },
      h('div', { class: 'crow chead' }, ['', 'Prénom', 'Nom', 'Rôle', 'Téléphone', ''].map((t, i) => h('span', { key: i }, t))),
      p.contacts.map((c, i) => h('div', { class: 'crow', key: c.id }, h('b', {}, i + 1),
        [['prenom', 'Prénom'], ['nom', 'Nom'], ['role', 'Rôle'], ['telephone', 'Téléphone']].map(([k, l]) => h(Text, { key: k, value: c[k], 'aria-label': `${l} du contact ${i + 1}`, placeholder: k === 'telephone' ? '06 12 34 56 78' : '', class: k === 'telephone' && !c[k] ? 'miss' : '', on: v => setC(c.id, k, v) })),
        h('span', { class: 'row tight' }, h(IconBtn, { n: 'up', label: 'Monter', disabled: i === 0, onClick: () => move(i, -1) }), h(IconBtn, { n: 'down', label: 'Descendre', disabled: i === p.contacts.length - 1, onClick: () => move(i, 1) }), h(IconBtn, { n: 'trash', label: 'Retirer ce contact', onClick: () => mutate(q => { q.contacts = q.contacts.filter(x => x.id !== c.id); }) }))))) : h('p', { class: 'empty' }, 'Aucun contact pour l’instant.'),
    h('div', { class: 'row' },
      p.contacts.length < 10 ? h('select', { class: 'addrole', value: '', 'aria-label': 'Ajouter un contact depuis les participants', disabled: !known.length, onChange: e => { const x = p.people.find(y => y.id === e.target.value); e.target.value = ''; if (x) add(x); } },
        h('option', { value: '' }, 'Ajouter depuis les participants…'), known.map(x => h('option', { key: x.id, value: x.id }, `${fullName(x)} (${roleLabel(x.role)})${x.telephone ? '' : ', sans téléphone'}`))) : null,
      h(Btn, { disabled: p.contacts.length >= 10, onClick: () => add() }, 'Saisir un contact'),
      h('span', { class: 'dim' }, `${p.contacts.length} sur 10`)),

    h('h2', {}, 'Date de l’événement'),
    h(Check, { label: 'Afficher la date à l’avant du badge', checked: ev.showDate, on: v => setEv({ showDate: v }) }),
    ev.showDate ? h('div', { class: 'row end' },
      h(Field, { label: 'Présentation' }, h(Sel, { value: ev.format, options: [['long', '12 juillet 2027'], ['short', '12/07/2027'], ['text', 'Texte libre']], on: v => setEv({ format: v }) })),
      ev.format === 'text' ? h(Field, { label: 'Texte', cls: 'grow' }, h(Text, { value: ev.text, placeholder: 'Du 12 au 14 juillet', on: v => setEv({ text: v }, 'evt') })) : [
        h(Field, { key: 'a', label: 'Début' }, h('input', { type: 'date', value: ev.start, onChange: e => setEv({ start: e.target.value }) })),
        h(Field, { key: 'b', label: 'Fin (facultatif)' }, h('input', { type: 'date', value: ev.end, min: ev.start || null, onChange: e => setEv({ end: e.target.value }) }))],
      h('span', { class: 'result' }, formatDate(ev) || 'Indiquez une date')) : null,

    h('h2', {}, 'Artistes'),
    artists.length ? h('div', { key: 'art' },
      h('p', {}, `${plural(artists.length, 'artiste')} dans votre liste. Ajouter ces informations sur leur badge ?`),
      h('div', { class: 'row' }, h(Check, { label: 'Scène', checked: ev.showStage, on: v => setEv({ showStage: v }) }), h(Check, { label: 'Horaires de passage', checked: ev.showSchedule, on: v => setEv({ showSchedule: v }) })),
      ev.showStage || ev.showSchedule ? h('div', { class: 'row faces-art' }, [['stage', 'Scène', ev.showStage], ['schedule', 'Horaires', ev.showSchedule]].filter(x => x[2]).map(([id, l]) =>
        h(Group, { key: id, label: l + ' : face du badge' }, h(Seg, { label: l, value: faceOf(artistDesigns[0], id), options: [['front', 'Recto'], ['back', 'Verso']], on: v => mutate(q => { for (const d of q.designs) if (hasArtist(d)) moveElSide(q, d, id, v); }) })))) : null,
      ev.showStage || ev.showSchedule ? h('div', { class: 'contacts art' },
        h('div', { class: 'arow chead' }, h('span', {}, 'Artiste'), h('span', {}, 'Scène'), h('span', {}, 'Horaires de passage')),
        artists.map(x => h('div', { class: 'arow', key: x.id }, h('b', {}, fullName(x)),
          [['scene', 'Grande scène'], ['horaires', '21h30 - 22h45']].map(([k, ph]) => h(Text, { key: k, value: x[k], placeholder: ph, 'aria-label': `${k === 'scene' ? 'Scène' : 'Horaires'} de ${fullName(x)}`, disabled: k === 'scene' ? !ev.showStage : !ev.showSchedule, on: v => mutate(q => { q.people.find(y => y.id === x.id)[k] = v; }, 'ar' + x.id + k) }))))) : null)
      : h('p', { class: 'dim' }, 'Aucune personne avec le rôle « Artiste ». Cette option apparaît dès que votre fichier en contient.'));
}

/* ---------- Étape 6 : impression ---------- */
function checks(p, list) {
  const out = [], names = a => a.slice(0, 4).map(fullName).join(', ') + (a.length > 4 ? ` et ${a.length - 4} de plus` : '');
  const noPhoto = list.filter(x => !x.photoId);
  if (noPhoto.length) out.push({ t: `${plural(noPhoto.length, 'badge')} sans photo : ${names(noPhoto)}.`, step: 0 });
  const noRole = list.filter(x => !x.role);
  if (noRole.length) out.push({ t: `${plural(noRole.length, 'personne')} sans rôle : ${names(noRole)}.`, step: 0 });
  const noImg = p.designs.filter(d => !d.front.assetId && list.some(x => designFor(p, x) === d));
  if (noImg.length) out.push({ t: `Pas d’image pour : ${noImg.map(d => d.name).join(', ')}.`, step: 2 });
  if (!p.contacts.length) out.push({ t: 'Aucun contact au dos du badge.', step: 3 });
  const noTel = p.contacts.filter(c => !c.telephone);
  if (noTel.length) out.push({ t: `${plural(noTel.length, 'contact')} sans numéro de téléphone.`, step: 3 });
  if (p.event.showDate && !formatDate(p.event)) out.push({ t: 'La date est activée mais n’est pas renseignée.', step: 3 });
  const art = list.filter(x => isArtist(x.role) && ((p.event.showStage && !x.scene) || (p.event.showSchedule && !x.horaires)));
  if (art.length) out.push({ t: `Scène ou horaires manquants : ${names(art)}.`, step: 3 });
  const avail = new Set([...fontList().custom, ...fontList().system]), miss = new Set();
  for (const d of p.designs) for (const s of ['front', 'back']) for (const e of d.els[s]) if (e.font && e.visible !== false && !avail.has(e.font) && !fontInstalled(e.font)) miss.add(e.font);
  if (miss.size) out.push({ t: `Police absente de cet ordinateur : ${[...miss].join(', ')}. Une police de remplacement sera utilisée.`, step: 4 });
  return out;
}
function currentPrintList() {
  const off = App.ui.roleOff;
  return printList(App.p, off.size ? new Set(rolesOf(App.p).map(r => r.key).filter(k => !off.has(k))) : null);
}
async function makePdf(test) {
  const list = currentPrintList();
  try {
    const blob = await busy(test ? 'Création de la feuille de test' : 'Création du PDF', prog => test ? buildTestPdf(App.p) : buildPdf(App.p, list, prog));
    const name = test ? 'Test_recto-verso.pdf' : `Badges_${safeFileName(App.p.name)}.pdf`;
    downloadBlob(blob, name);
    toast(`« ${name} » (${blob.size > 1e6 ? (blob.size / 1e6).toFixed(1).replace('.', ',') + ' Mo' : Math.ceil(blob.size / 1e3) + ' Ko'}) est dans vos téléchargements.`, 'ok');
  } catch (e) { console.error(e); toast('Le PDF n’a pas pu être créé : ' + e.message, 'error'); }
}
function StepPrint() {
  const p = App.p, s = p.sheet, L = computeSheet(s), list = currentPrintList(), roles = rolesOf(p);
  const set = (o, key) => mutate(q => Object.assign(q.sheet, o), key), warn = checks(p, list);
  const pages = L.per ? Math.ceil(list.length / L.per) : 0, ready = list.length > 0 && L.per > 0;
  return h('div', { class: 'pane narrow', key: 'print' },
    h('h1', {}, ready ? `${plural(list.length, 'badge')} sur ${plural(pages, 'feuille')}` : 'Rien à imprimer'),
    warn.length ? h('ul', { class: 'warns' }, warn.map(w => h('li', { key: w.t }, w.t, ' ', h('button', { type: 'button', class: 'link', onClick: () => go(w.step) }, 'Corriger')))) : ready ? h('p', { class: 'good' }, 'Tout est complet.') : null,
    h('div', { class: 'row' }, h(Btn, { kind: 'primary big', disabled: !ready, onClick: () => makePdf(false) }, 'Créer le PDF')),
    h('h2', {}, 'Badges à imprimer'),
    h('div', { class: 'row' }, roles.map(r => h(Check, { key: r.key, label: `${roleLabel(r.label)} (${r.count})`, checked: !App.ui.roleOff.has(r.key), on: v => { v ? App.ui.roleOff.delete(r.key) : App.ui.roleOff.add(r.key); App.ui.page = 0; redraw(); } }))),
    h(Field, { label: 'Ordre' }, h(Sel, { value: s.order, options: [['role', 'Par rôle'], ['alpha', 'Alphabétique'], ['excel', 'Celui du fichier Excel']], on: v => set({ order: v }) })),
    h('h2', {}, 'Recto-verso'),
    h(Group, { label: 'Retourner la feuille sur' }, h(Seg, { label: 'Retournement', value: s.flip, on: v => set({ flip: v }), options: [['long', 'Bord long'], ['short', 'Bord court']] })),
    h('ol', { class: 'howto' },
      h('li', {}, 'Ouvrez le PDF et lancez l’impression.'),
      h('li', {}, 'Échelle : ', h('b', {}, '« Taille réelle » ou 100 %'), ', jamais « Ajuster à la page ».'),
      h('li', {}, 'Recto verso : ', h('b', {}, s.flip === 'long' ? '« Retourner sur les bords longs »' : '« Retourner sur les bords courts »'), '.')),
    h('h3', {}, 'Décalage de l’imprimante'),
    h('p', { class: 'dim' }, 'Dans le fichier, recto et verso se superposent exactement. Si votre imprimante décale le verso, imprimez la feuille de test, regardez-la par transparence et reportez ici l’écart lu sur la croix graduée.'),
    h('div', { class: 'row end' },
      h(Field, { label: 'Verso vers la droite' }, h(Num, { value: s.dx, min: -10, max: 10, step: 0.1, unit: 'mm', on: v => set({ dx: v }) })),
      h(Field, { label: 'Verso vers le bas' }, h(Num, { value: s.dy, min: -10, max: 10, step: 0.1, unit: 'mm', on: v => set({ dy: v }) })),
      h(Btn, { disabled: !L.per, onClick: () => makePdf(true) }, 'Feuille de test')));
}
function SheetsMat() {
  const p = App.p, L = computeSheet(p.sheet), list = currentPrintList();
  if (!L.per || !list.length) return h('aside', { class: 'mat wide', style: { '--cm': '30px' } }, h('p', { class: 'mat-empty' }, 'Les planches apparaîtront ici.'));
  const pages = Math.ceil(list.length / L.per);
  App.ui.page = clamp(App.ui.page, 0, pages - 1);
  const land = L.pw > L.ph, availW = App.ui.matW - 56, availH = App.ui.matH - 120;
  const k = land ? Math.min(availW / L.pw, availH / (2 * L.ph + 26)) : Math.min((availW - 24) / (2 * L.pw), availH / L.ph), w = Math.max(120, L.pw * k);
  const fig = side => h('figure', {}, h(SheetSvg, { p, people: list, page: App.ui.page, side, width: w, idp: 'sh' + side }), h('figcaption', {}, side === 'front' ? 'Recto' : flipAxis(L, p.sheet.flip) === 'rows' ? 'Verso, tête en bas : c’est voulu, la feuille bascule' : 'Verso'));
  return h('aside', { class: 'mat wide', style: { '--cm': w / L.pw * 10 + 'px' }, ref: watchMat },
    h('div', { class: 'mat-badges' + (land ? ' stack' : '') }, fig('front'), fig('back')),
    h('div', { class: 'mat-foot' }, h('div', { class: 'pnav' },
      h(IconBtn, { n: 'left', label: 'Feuille précédente', disabled: App.ui.page === 0, onClick: () => { App.ui.page--; redraw(); } }),
      h('span', {}, `Feuille ${App.ui.page + 1} sur ${pages}`),
      h(IconBtn, { n: 'right', label: 'Feuille suivante', disabled: App.ui.page >= pages - 1, onClick: () => { App.ui.page++; redraw(); } }))));
}
