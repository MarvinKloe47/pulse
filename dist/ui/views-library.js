// Exercise library (fullscreen sheet): live search, muscle groups, equipment filter, favourites, recently used,
// multi-select with a fixed "N Übungen hinzufügen" button, and own exercises (EXERCISE_SAVE).
// Suggestions from the built-in catalog are written to the library only when the user adds them.
import {register} from './registry.js';
import {exerciseArt, GROUPS, groupOf} from './art.js';
import {CATALOG, EQUIPMENT} from './exercise-catalog.js';
import {METRICS, emptySet, draftOf, persist, recentExerciseIds} from './training-shared.js';
import {uuid as uid} from './format.js';

const norm = v => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const sameExercise = (a, b) => norm(a.name) === norm(b.name) && norm(a.equipment) === norm(b.equipment);

/** Favourites live in UI memory per account until the store offers a place for them (see tests/ui/README.md). */
export function favourites(ctx) { return ctx.ui.prefs.favourites ??= new Set(); }

function allExercises(s) {
  const lib = (s.movement?.exercises ?? []).filter(x => !x.archived);
  const out = lib.map(ex => ({ex, own: true}));
  for (const c of CATALOG) if (!lib.some(x => x.id === c.id || sameExercise(x, c))) out.push({ex: c, own: false});
  return out.sort((a, b) => a.ex.name.localeCompare(b.ex.name, 'de'));
}

function librarySheet(ctx, {sessionId}) {
  const {h, f} = ctx;
  const s = ctx.snap();
  const ses = draftOf(ctx, s, sessionId);
  const formId = 'exercise';
  ctx.sheetForm(formId);
  const fm = ctx.form(formId, () => ({q: '', group: 'all', equip: '', sel: [], mode: 'browse',
    name: '', equipment: '', area: '', metric: ses?.physio ? 'reps' : 'kgReps', exId: f.uuid()}));
  if (!ses) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Training nicht gefunden'),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'primary full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  if (fm.mode === 'create') return createForm(ctx, s, ses, fm, formId);

  const fav = favourites(ctx);
  const recentIds = recentExerciseIds(ctx, s.date);
  const items = allExercises(s);
  const inSession = new Set(ses.blocks.map(b => b.exerciseId));
  const q = norm(fm.q.trim());
  const matches = ({ex}) =>
    (!q || [ex.name, ex.area, ex.equipment].some(v => norm(v).includes(q))) &&
    (!fm.equip || norm(ex.equipment).includes(norm(fm.equip))) &&
    (fm.group === 'all' || (fm.group === 'fav' ? fav.has(ex.id) : fm.group === 'recent' ? recentIds.includes(ex.id) : groupOf(ex.area) === fm.group));
  const shown = items.filter(matches);
  const browsing = !q && !fm.equip && fm.group === 'all';
  const byId = id => items.find(x => x.ex.id === id);
  const toggle = id => { fm.sel = fm.sel.includes(id) ? fm.sel.filter(x => x !== id) : [...fm.sel, id]; ctx.ui.focusKey = `pick-${id}`; ctx.render(); };
  const star = id => { fav.has(id) ? fav.delete(id) : fav.add(id); ctx.ui.focusKey = `fav-${id}`; ctx.announce(fav.has(id) ? 'Als Favorit markiert' : 'Favorit entfernt'); ctx.render(); };

  const row = ({ex, own}, prefix = '') => {
    const checked = fm.sel.includes(ex.id);
    const id = `ex-${prefix}${ex.id}`.replace(/[^\w-]/g, '-');
    return h('li', {class: 'ex-row' + (checked ? ' on' : '')},
      h('input', {type: 'checkbox', id, class: 'ex-check', checked, 'data-key': `${prefix}pick-${ex.id}`, onChange: () => toggle(ex.id)}),
      h('label', {for: id, class: 'ex-label'},
        exerciseArt(ex.area),
        h('span', {class: 'grow'}, h('strong', {}, ex.name),
          h('span', {class: 'muted ex-meta'}, [ex.area, ex.equipment].filter(Boolean).join(' · ') || METRICS[ex.metric]?.short,
            inSession.has(ex.id) ? h('span', {class: 'tag'}, 'Im Training') : null, own && !ex.id.startsWith('cat-') ? h('span', {class: 'tag'}, 'Eigene') : null)),
        h('span', {class: 'tick', 'aria-hidden': 'true'}, ctx.ico.check(18))),
      h('button', {type: 'button', class: 'star' + (fav.has(ex.id) ? ' on' : ''), 'data-key': `${prefix}fav-${ex.id}`, 'aria-pressed': String(fav.has(ex.id)),
        'aria-label': `${ex.name} als Favorit`, onClick: () => star(ex.id)}, ctx.ico.star(22, fav.has(ex.id))));
  };
  const section = (title, list, prefix) => list.length > 0 && h('section', {'aria-label': title},
    h('h3', {class: 'lib-h'}, title), h('ul', {class: 'ex-list'}, list.map(x => row(x, prefix))));

  // Each chip row is one tab stop (the active chip); arrow keys move within the row.
  const chip = (key, label, on, onClick) => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(on), 'data-key': key, tabindex: on ? '0' : '-1',
    onClick: () => { ctx.ui.focusKey = key; onClick(); }, onKeydown: roving});
  const n = fm.sel.length;
  return h('div', {class: 'lib'},
    h('div', {class: 'lib-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Schließen', 'data-key': 'sheet-cancel', onClick: () => ctx.closeSheet()}, ctx.ico.close()),
      h('h2', {id: 'sheet-title', class: 'grow'}, 'Übungen'),
      ctx.btn([ctx.ico.plus(18), 'Eigene'], () => { fm.mode = 'create'; fm.name = fm.q.trim(); ctx.ui.focusKey = `${formId}.name`; ctx.render(); },
        {class: 'chip strong', 'data-key': 'ex-own'})),
    h('label', {class: 'search'}, h('span', {class: 'sr'}, 'Übung suchen'), ctx.ico.search(),
      ctx.input(formId, 'q', {type: 'search', placeholder: 'Übung suchen', autocomplete: 'off', enterkeyhint: 'search', 'data-autofocus': '',
        onInput: () => { ctx.ui.focusKey = `${formId}.q`; ctx.render(); }})),
    h('div', {class: 'hscroll chips-row', role: 'group', 'aria-label': 'Muskelgruppe'},
      chip('grp-all', 'Alle', fm.group === 'all', () => { fm.group = 'all'; ctx.render(); }),
      chip('grp-fav', [ctx.ico.star(16, true), 'Favoriten'], fm.group === 'fav', () => { fm.group = 'fav'; ctx.render(); }),
      chip('grp-recent', 'Zuletzt', fm.group === 'recent', () => { fm.group = 'recent'; ctx.render(); }),
      GROUPS.map(g => chip(`grp-${g.id}`, g.label, fm.group === g.id, () => { fm.group = fm.group === g.id ? 'all' : g.id; ctx.render(); }))),
    h('div', {class: 'hscroll chips-row', role: 'group', 'aria-label': 'Gerät'},
      chip('eq-all', 'Alle Geräte', !fm.equip, () => { fm.equip = ''; ctx.render(); }),
      EQUIPMENT.map(e => chip(`eq-${norm(e)}`, e, fm.equip === e, () => { fm.equip = fm.equip === e ? '' : e; ctx.render(); }))),
    h('p', {class: 'sr', role: 'status'}, `${shown.length} Übungen`),
    browsing ? [
      section('Favoriten', [...fav].map(byId).filter(Boolean), 'f-'),
      section('Zuletzt verwendet', recentIds.slice(0, 5).map(byId).filter(Boolean), 'r-'),
      section('Alle Übungen', shown, '')
    ] : shown.length ? h('ul', {class: 'ex-list'}, shown.map(x => row(x))) :
      h('div', {class: 'empty stack'}, h('span', {}, fm.group === 'fav' ? 'Noch keine Favoriten. Tippe auf den Stern einer Übung.' : 'Keine passende Übung.'),
        ctx.btn(fm.q.trim() ? `„${fm.q.trim()}“ als eigene Übung anlegen` : 'Eigene Übung anlegen',
          () => { fm.mode = 'create'; fm.name = fm.q.trim(); ctx.ui.focusKey = `${formId}.name`; ctx.render(); }, {class: 'full', 'data-key': 'ex-own-empty'})),
    ctx.errorFor('exercise-add'),
    h('div', {class: 'sheet-foot'},
      h('button', {type: 'button', class: 'primary full', 'data-key': 'ex-add-selected', disabled: !n || ctx.busy('exercise-add'),
        onClick: () => addSelected(ctx, s, ses, fm, items)},
        ctx.busy('exercise-add') ? 'Wird hinzugefügt …' : n === 0 ? 'Übungen auswählen' : n === 1 ? '1 Übung hinzufügen' : `${n} Übungen hinzufügen`)));
}

function roving(e) {
  const dir = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key] ?? (e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0);
  if (!dir) return;
  e.preventDefault();
  const items = [...e.currentTarget.parentElement.querySelectorAll('button')];
  const i = items.indexOf(e.currentTarget);
  const next = items[Math.max(0, Math.min(items.length - 1, Number.isFinite(dir) ? i + dir : dir > 0 ? items.length - 1 : 0))];
  for (const b of items) b.tabIndex = b === next ? 0 : -1;
  next.focus();
  next.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
}

function addBlock(ses, ex) {
  ses.blocks.push({id: uid(), exerciseId: ex.id, exercise: {id: ex.id, name: ex.name, area: ex.area ?? '', equipment: ex.equipment ?? '', metric: ex.metric, archived: false},
    side: null, sets: [emptySet()]});
}

async function addSelected(ctx, s, ses, fm, items) {
  const lib = s.movement?.exercises ?? [];
  for (const id of fm.sel) {
    const item = items.find(x => x.ex.id === id);
    if (!item) continue;
    if (!lib.some(x => x.id === id)) {
      // Store a picked suggestion once; later picks reuse the stored library exercise.
      const res = await ctx.run('exercise-add', 'EXERCISE_SAVE', {...item.ex}, {quiet: true, date: ctx.today()});
      if (!res.ok) return;
    }
  }
  const count = fm.sel.length;
  for (const id of fm.sel) addBlock(ses, items.find(x => x.ex.id === id).ex);
  persist(ctx, ses, {now: true});
  const first = ses.blocks[ses.blocks.length - count]?.id;
  ctx.closeSheet();
  if (first) { ctx.ui.focusKey = `blk-toggle-${first}`; ctx.render(); }
  ctx.announce(count === 1 ? '1 Übung hinzugefügt' : `${count} Übungen hinzugefügt`);
}

function createForm(ctx, s, ses, fm, formId) {
  const {h} = ctx;
  const lib = (s.movement?.exercises ?? []).filter(x => !x.archived);
  const create = async e => {
    e.preventDefault();
    delete ctx.ui.errors[`${formId}.name`];
    const name = fm.name.trim();
    if (!name) { ctx.fieldError(`${formId}.name`, 'Bitte einen Namen eingeben.'); ctx.render(); return; }
    const same = lib.find(x => sameExercise(x, {name, equipment: fm.equipment.trim()}));
    if (same && !fm._forceNew) { fm._offer = same.id; ctx.render(); return; }
    const ex = {id: fm.exId, name, area: fm.area.trim(), equipment: fm.equipment.trim(), metric: fm.metric, archived: false};
    const res = await ctx.run(formId, 'EXERCISE_SAVE', ex, {quiet: true, date: ctx.today()});
    if (res.ok) use(ex);
  };
  const use = ex => { addBlock(ses, ex); persist(ctx, ses, {now: true}); const last = ses.blocks[ses.blocks.length - 1].id; ctx.closeSheet(); ctx.ui.focusKey = `blk-toggle-${last}`; ctx.render(); };
  const offer = fm._offer && lib.find(x => x.id === fm._offer);
  return h('form', {class: 'lib stack', onSubmit: create, novalidate: true},
    h('div', {class: 'lib-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Zurück zur Bibliothek', 'data-key': 'ex-back',
        onClick: () => { fm.mode = 'browse'; ctx.ui.focusKey = 'ex-own'; ctx.render(); }}, ctx.icon.back()),
      h('h2', {id: 'sheet-title', class: 'grow'}, 'Eigene Übung')),
    h('div', {class: 'own-preview'}, exerciseArt(fm.area, {size: 64}),
      h('p', {class: 'hint'}, 'Ohne Foto zeigt Pulse eine Illustration der Muskelgruppe.')),
    ctx.labeled('Name', ctx.input(formId, 'name', {maxlength: 50, placeholder: ses.physio ? 'Eigene Übung' : 'Zum Beispiel Butterfly', 'data-autofocus': ''}), null, `${formId}.name`),
    h('fieldset', {class: 'stack', style: {border: 0, padding: 0, margin: 0}},
      h('legend', {class: 'field-legend'}, 'Muskelgruppe'),
      h('div', {class: 'chips'}, GROUPS.map(g => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(fm.area === g.label), 'data-key': `own-grp-${g.id}`,
        onClick: () => { fm.area = fm.area === g.label ? '' : g.label; ctx.ui.focusKey = `own-grp-${g.id}`; ctx.render(); }}, g.label)))),
    ctx.labeled('Gerät', ctx.input(formId, 'equipment', {maxlength: 40, placeholder: 'Optional, zum Beispiel Maschine 04', list: 'pulse-equipment'})),
    h('datalist', {id: 'pulse-equipment'}, EQUIPMENT.map(e => h('option', {value: e}))),
    ctx.labeled('Messart', h('select', {'data-key': `${formId}.metric`, onChange: e => { fm.metric = e.target.value; }},
      Object.entries(METRICS).map(([k, v]) => h('option', {value: k, selected: fm.metric === k}, v.label)))),
    offer && h('div', {class: 'banner info', role: 'alert'}, h('span', {}, `„${offer.name}“ mit diesem Gerät gibt es schon.`),
      h('div', {class: 'row'}, ctx.btn('Vorhandene nehmen', () => use(offer), {'data-key': 'use-existing'}),
        ctx.btn('Trotzdem neu', () => { fm._forceNew = true; fm._offer = null; ctx.render(); }, {class: 'ghost', 'data-key': 'force-new'}))),
    ctx.errorFor(formId),
    h('div', {class: 'sheet-foot'},
      h('button', {type: 'submit', class: 'primary full', 'data-key': 'ex-create', disabled: ctx.busy(formId)}, 'Anlegen und hinzufügen')));
}
librarySheet.full = true;

register({sheets: {exercise: librarySheet}});
