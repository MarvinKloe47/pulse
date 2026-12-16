// Exercise library (fullscreen sheet). Search, filters, favourites, recent and "add" all come from the Exercise Engine:
// search(), filters(), favorites()/setFavorite(), recent(), selection(), addExercises(), saveExercise().
// The UI keeps only what is on screen: search text, active filters and the ordered selection.
import {register} from './registry.js';
import {exerciseArt, bodyFigure, BODY, LABEL_AT, groupOf, GROUP_COLOR} from './art.js';
import {svg} from './dom.js';
import {METRICS, engineOf, draftOf, flushSession, flushOpenDrafts, reloadDraft, startSession, suggestTitle, settings} from './training-shared.js';
import {exerciseDetail, thumb} from './views-exercise.js';

const PAGE = 30;
const QUICK = [{id: 'all', label: 'Alle'}, {id: 'recent', label: 'Zuletzt'}, {id: 'fav', label: 'Favoriten'}, {id: 'own', label: 'Eigene'}];
const MUSCLE_ORDER = ['Brust', 'Rücken', 'Beine', 'Schultern', 'Arme', 'Bauch', 'Waden', 'Ausdauer'];
const EQUIP_LABEL = {'Cable machine': 'Kabelzug (engl. Eintrag)', 'Resistance band': 'Widerstandsband'};
const norm = v => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const isOwn = ex => ex?.source?.provider === 'user';

/** Equipment chips: the catalog's categories split at "/", without near-duplicates the engine matches anyway (Kurzhantel ⊂ Kurzhanteln). */
function equipmentTokens(e) {
  const raw = [...new Set((e.filters().equipment ?? []).flatMap(x => String(x).split('/').map(t => t.trim())).filter(Boolean))];
  return raw.filter(t => !raw.some(o => o !== t && norm(t).startsWith(norm(o)))).sort((a, b) => a.localeCompare(b, 'de'));
}
function muscleGroups(e) {
  const list = e.filters().muscleGroups ?? [];
  return [...MUSCLE_ORDER.filter(m => list.includes(m)), ...list.filter(m => !MUSCLE_ORDER.includes(m))];
}

function librarySheet(ctx, params) {
  const {h} = ctx;
  const e = engineOf(ctx);
  const s = ctx.snap();
  const formId = 'exercise';
  ctx.sheetForm(formId);
  const ses = params.sessionId ? draftOf(ctx, s, params.sessionId) : null;
  const physio = !!(ses?.physio || params.physio);
  const fm = ctx.form(formId, () => ({q: '', group: '', equip: '', quick: physio ? 'own' : 'all', sel: [], page: 1, mode: 'browse',
    name: '', equipment: '', cGroup: '', metric: physio ? 'reps' : 'kgReps', exId: ctx.f.uuid()}));
  if (!e) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Bibliothek nicht verfügbar'),
    h('p', {}, 'Die Übungsbibliothek wird beim Start der App bereitgestellt. Bitte neu laden.'),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'primary full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  if (params.sessionId && !ses) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Training nicht gefunden'),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'primary full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  const env = {ctx, e, s, ses, fm, formId, physio, params};
  if (fm.mode === 'create') return createForm(env);
  if (fm.mode === 'detail') return detailMode(env);
  if (fm.mode === 'muscles') return musclesMode(env);
  if (fm.mode === 'review') return reviewMode(env);
  return browse(env);
}

function setMode(env, mode, {focus, keepScroll} = {}) {
  const {ctx, fm} = env;
  const panel = ctx.ui.sheet?.el?.panel;
  if (fm.mode === 'browse' && panel) fm.scroll = panel.scrollTop;
  fm.mode = mode;
  ctx.ui.focusKey = focus ?? null;
  ctx.render();
  if (panel) panel.scrollTop = mode === 'browse' && keepScroll ? fm.scroll ?? 0 : 0;
}

function toggle(env, id, focusKey) {
  const {ctx, fm} = env;
  fm.sel = fm.sel.includes(id) ? fm.sel.filter(x => x !== id) : [...fm.sel, id];
  ctx.ui.focusKey = focusKey;
  ctx.announce(fm.sel.includes(id) ? `Ausgewählt, Nummer ${fm.sel.indexOf(id) + 1}` : 'Auswahl entfernt');
  ctx.render();
}

/** Results for the current search and filters, always from the engine. */
function results(env) {
  const {e, fm, physio} = env;
  const base = {query: fm.q.trim(), muscleGroup: fm.group || undefined, equipment: fm.equip || undefined};
  if (fm.quick === 'recent') {
    const recent = e.recent({limit: 50});
    const filtered = base.query || base.muscleGroup || base.equipment
      ? (ids => recent.filter(x => ids.has(x.id)))(new Set(e.search({...base, limit: 100}).items.map(x => x.id))) : recent;
    return {items: filtered, total: filtered.length};
  }
  if (fm.quick === 'own' || physio) {
    const items = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const page = e.search({...base, limit: 100, offset});
      items.push(...page.items.filter(isOwn));
      if (offset + 100 >= page.total) break;
    }
    return {items, total: items.length};
  }
  const limit = PAGE * fm.page, items = [];
  let total = 0;
  for (let offset = 0; offset < limit; offset += 100) {
    const page = e.search({...base, favoritesOnly: fm.quick === 'fav', limit: Math.min(100, limit - offset), offset});
    items.push(...page.items); total = page.total;
    if (offset + 100 >= page.total) break;
  }
  return {items, total};
}

function browse(env) {
  const {ctx, e, s, ses, fm, formId, physio} = env;
  const {h} = ctx;
  const inSession = new Set(ses?.blocks.map(b => b.exerciseId) ?? []);
  const favs = new Set(e.favorites());
  const recent = physio ? [] : e.recent({limit: 5});
  const anyOwn = (s.movement?.exercises ?? []).some(x => !x.archived && !x.catalogId);
  const {items, total} = results(env);
  const filtered = !!(fm.q.trim() || fm.group || fm.equip || fm.quick !== 'all');
  const landing = !filtered && !physio;

  const row = (ex, prefix = '') => {
    const pos = fm.sel.indexOf(ex.id);
    const id = `ex-${prefix}${ex.id}`.replace(/[^\w-]/g, '-');
    return h('li', {class: 'ex-row' + (pos >= 0 ? ' on' : '')},
      h('input', {type: 'checkbox', id, class: 'ex-check', checked: pos >= 0, 'data-key': `${prefix}pick-${ex.id}`,
        'aria-describedby': `${id}-meta`, onChange: () => toggle(env, ex.id, `${prefix}pick-${ex.id}`)}),
      h('label', {for: id, class: 'ex-label'},
        thumb(ctx, ex, 48),
        h('span', {class: 'grow ex-text'}, h('strong', {}, ex.name),
          h('span', {class: 'muted ex-meta', id: `${id}-meta`}, [ex.equipment, ex.muscleGroup].filter(Boolean).join(' · ') || METRICS[ex.metric]?.short,
            inSession.has(ex.id) ? h('span', {class: 'tag'}, 'Bereits dabei') : null,
            isOwn(ex) ? h('span', {class: 'tag'}, 'Eigene') : null,
            favs.has(ex.id) ? h('span', {class: 'tag fav'}, ctx.ico.star(12, true), h('span', {class: 'sr'}, 'Favorit')) : null)),
        h('span', {class: 'pick', 'aria-hidden': 'true'}, pos >= 0 ? String(pos + 1) : '')),
      h('button', {type: 'button', class: 'info-btn', 'data-key': `${prefix}info-${ex.id}`, 'aria-label': `Details zu ${ex.name}${ex.equipment ? ', ' + ex.equipment : ''}`,
        onClick: () => { fm.detailId = ex.id; fm.detailFrom = `${prefix}info-${ex.id}`; setMode(env, 'detail', {focus: 'detail-back'}); }}, infoIcon()));
  };
  const section = (title, list, prefix) => list.length > 0 && h('section', {'aria-label': title},
    h('h3', {class: 'lib-h'}, title), h('ul', {class: 'ex-list'}, list.map(x => row(x, prefix))));

  const chip = (key, label, on, onClick, extra = {}) => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(on), 'data-key': key,
    tabindex: on ? '0' : '-1', ...extra, onClick: () => { ctx.ui.focusKey = key; onClick(); }, onKeydown: roving}, label);
  const set = patch => { Object.assign(fm, patch, {page: 1}); ctx.render(); };
  const quick = QUICK.filter(q => q.id === 'all' || (q.id === 'recent' && recent.length) || (q.id === 'fav' && favs.size) || (q.id === 'own' && anyOwn) || fm.quick === q.id);
  const groups = muscleGroups(e);
  const equip = equipmentTokens(e);
  const active = [
    fm.quick !== 'all' && !physio && {key: 'clear-quick', label: QUICK.find(q => q.id === fm.quick).label, clear: {quick: 'all'}},
    fm.group && {key: 'clear-group', label: fm.group, clear: {group: ''}},
    fm.equip && {key: 'clear-equip', label: EQUIP_LABEL[fm.equip] ?? fm.equip, clear: {equip: ''}}
  ].filter(Boolean);
  const n = fm.sel.length;
  const resetFilters = () => { Object.assign(fm, {q: '', group: '', equip: '', quick: physio ? 'own' : 'all', page: 1}); ctx.ui.focusKey = `${formId}.q`; ctx.render(); };
  // chip rows: the pressed chip is the row's tab stop; with nothing pressed the first chip is
  const rowStops = el => { const b = [...el.querySelectorAll('button.chip:not(.body-chip)')]; if (b.length && !b.some(x => x.tabIndex === 0)) b[0].tabIndex = 0; return el; };

  return h('div', {class: 'lib'},
    h('div', {class: 'lib-head'},
      h('div', {class: 'lib-top'},
        h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Bibliothek schließen', 'data-key': 'sheet-cancel', onClick: () => tryClose(env)}, ctx.ico.close()),
        h('h2', {id: 'sheet-title', class: 'grow'}, physio ? 'Eigene Übungen' : 'Übungen'),
        n > 0 && h('button', {type: 'button', class: 'chip strong sel-count', 'data-key': 'ex-review', 'aria-label': `Auswahl ansehen, ${n} ${n === 1 ? 'Übung' : 'Übungen'}`,
          onClick: () => setMode(env, 'review', {focus: 'review-back'})}, h('b', {class: 'num'}, String(n)), h('span', {class: 'own-label'}, 'Auswahl')),
        ctx.btn([ctx.ico.plus(18), h('span', {class: 'own-label'}, 'Eigene')], () => { fm.name = fm.q.trim(); setMode(env, 'create', {focus: `${formId}.name`}); },
          {class: 'chip', 'data-key': 'ex-own', 'aria-label': 'Eigene Übung erstellen'})),
      h('label', {class: 'search'}, h('span', {class: 'sr'}, physio ? 'Eigene Übung suchen' : 'Übung oder Gerät suchen'), ctx.ico.search(),
        ctx.input(formId, 'q', {type: 'search', placeholder: physio ? 'Eigene Übung suchen' : 'Suche nach Übung oder Gerät', autocomplete: 'off', enterkeyhint: 'search', 'data-autofocus': '',
          onInput: () => { fm.page = 1; ctx.ui.focusKey = `${formId}.q`; ctx.render(); }})),
      active.length > 0 && h('div', {class: 'active-filters', role: 'group', 'aria-label': 'Aktive Filter'},
        active.map(a => h('button', {type: 'button', class: 'chip on removable', 'data-key': a.key, 'aria-label': `Filter ${a.label} entfernen`,
          onClick: () => { ctx.ui.focusKey = `${formId}.q`; set(a.clear); }}, a.label, h('span', {'aria-hidden': 'true', class: 'x'}, '×'))),
        active.length > 1 && ctx.btn('Alle löschen', resetFilters, {class: 'chip ghost', 'data-key': 'clear-all'}))),
    !physio && rowStops(h('div', {class: 'hscroll chips-row', role: 'group', 'aria-label': 'Schnellzugriff'},
      quick.map(q => chip(`quick-${q.id}`, q.id === 'fav' ? [ctx.ico.star(16, true), q.label] : q.label, fm.quick === q.id, () => set({quick: q.id}))))),
    !physio && rowStops(h('div', {class: 'hscroll chips-row', role: 'group', 'aria-label': 'Muskelgruppe'},
      h('button', {type: 'button', class: 'chip body-chip', 'data-key': 'ex-muscles', 'aria-label': 'Muskeln in der Körperansicht wählen',
        onClick: () => setMode(env, 'muscles', {focus: 'muscles-back'})}, bodyFigure(groupOf(fm.group) === 'other' ? '' : groupOf(fm.group), {size: 24}), 'Muskeln'),
      groups.map(g => chip(`grp-${norm(g)}`, g, fm.group === g, () => set({group: fm.group === g ? '' : g}))))),
    !physio && rowStops(h('div', {class: 'hscroll chips-row', role: 'group', 'aria-label': 'Gerät'},
      equip.map(q => chip(`eq-${norm(q).replace(/[^a-z0-9]+/g, '-')}`, EQUIP_LABEL[q] ?? q, fm.equip === q, () => set({equip: fm.equip === q ? '' : q}))))),
    h('p', {class: 'sr', role: 'status', 'aria-live': 'polite'}, `${total} ${total === 1 ? 'Übung' : 'Übungen'} gefunden`),
    landing ? [
      section('Zuletzt verwendet', recent, 'r-'),
      section('Favoriten', e.search({favoritesOnly: true, limit: 10}).items, 'f-'),
      h('h3', {class: 'lib-h'}, 'Alle Übungen'),
      h('ul', {class: 'ex-list'}, items.map(x => row(x)))
    ] : items.length ? h('ul', {class: 'ex-list'}, items.map(x => row(x))) :
      h('div', {class: 'empty stack', 'data-key': 'lib-empty'},
        h('span', {}, physio ? (fm.q.trim() ? 'Keine eigene Übung mit diesem Namen.' : 'Noch keine eigenen Übungen.') : 'Keine passende Übung.'),
        filtered && !physio && ctx.btn('Filter löschen', resetFilters, {class: 'full', 'data-key': 'ex-clear-empty'}),
        ctx.btn(fm.q.trim() ? `„${fm.q.trim()}“ als eigene Übung erstellen` : 'Eigene Übung erstellen',
          () => { fm.name = fm.q.trim(); setMode(env, 'create', {focus: `${formId}.name`}); }, {class: 'primary full', 'data-key': 'ex-own-empty'})),
    items.length < total && fm.quick !== 'recent' && ctx.btn(`Weitere anzeigen (${total - items.length})`, () => { fm.page++; ctx.ui.focusKey = 'ex-more'; ctx.render(); },
      {class: 'full ghost', 'data-key': 'ex-more'}),
    fm.confirmClose && h('div', {class: 'banner past', role: 'alert'},
      h('span', {}, `${n} ${n === 1 ? 'ausgewählte Übung geht' : 'ausgewählte Übungen gehen'} verloren.`),
      h('div', {class: 'row'}, ctx.btn('Verwerfen', () => ctx.closeSheet(), {class: 'danger', 'data-key': 'close-discard'}),
        ctx.btn('Weiter auswählen', () => { fm.confirmClose = false; ctx.ui.focusKey = `${formId}.q`; ctx.render(); }, {'data-key': 'close-keep'}))),
    ctx.errorFor('exercise-add'), ctx.errorFor('session-start'),
    n > 0 && h('div', {class: 'sheet-foot'},
      h('button', {type: 'button', class: 'primary full', 'data-key': 'ex-add-selected', disabled: ctx.busy('exercise-add') || ctx.busy('session-start'),
        onClick: () => addSelected(env)},
        ctx.busy('exercise-add') || ctx.busy('session-start') ? 'Wird hinzugefügt …' : n === 1 ? '1 Übung hinzufügen' : `${n} Übungen hinzufügen`)));
}

function tryClose(env) {
  const {ctx, fm} = env;
  if (fm.sel.length && !fm.confirmClose) { fm.confirmClose = true; ctx.ui.focusKey = 'close-keep'; ctx.render(); return; }
  ctx.closeSheet();
}

function infoIcon() {
  return svg('svg', {viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true', focusable: 'false'},
    svg('circle', {cx: 12, cy: 12, r: 9, stroke: 'currentColor', 'stroke-width': 2, fill: 'none'}),
    svg('path', {d: 'M12 11v6M12 7.5v.5', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round'}));
}

export function roving(e) {
  const dir = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key] ?? (e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0);
  if (!dir) return;
  e.preventDefault();
  const items = [...e.currentTarget.parentElement.querySelectorAll('button.chip:not(.body-chip)')];
  const i = items.indexOf(e.currentTarget);
  const next = items[Math.max(0, Math.min(items.length - 1, Number.isFinite(dir) ? i + dir : dir > 0 ? items.length - 1 : 0))];
  for (const b of items) b.tabIndex = b === next ? 0 : -1;
  next.focus();
  next.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
}

async function addSelected(env) {
  const {ctx, e, s, ses, fm, params} = env;
  const ids = [...fm.sel];
  if (!ids.length) return;
  if (!ses) {
    // First training: the draft is created together with its exercises; cancelling before leaves nothing behind.
    const sport = settings(s).sports.find(x => x.id === params.sportId);
    const res = await startSession(ctx, s, {sport, physio: params.physio, exerciseIds: ids, title: params.physio ? 'Physio' : suggestTitle(e.selection(ids)), open: false});
    if (!res.ok) return;
    ctx.ui.sheet = null; ctx.ui.history = [];
    ctx.go('session', {id: res.sessionId}, {replace: true});
    ctx.announce(ids.length === 1 ? '1 Übung hinzugefügt' : `${ids.length} Übungen hinzugefügt`);
    return;
  }
  const key = 'exercise-add';
  ctx.ui.pending[key] = {busy: true}; delete ctx.ui.errors[key]; ctx.render();
  const flushed = await flushSession(ctx, ses);
  const before = ses.blocks.length;
  const res = flushed.ok ? await e.addExercises(ses.id, ids) : flushed;
  delete ctx.ui.pending[key];
  if (!res.ok) { ctx.ui.errors[key] = ctx.f.errorText(res.code ?? 'STORAGE'); ctx.render(); return res; }
  reloadDraft(ctx, ses.id);
  const view = ctx.form(`ses-view-${ses.id}`, {});
  view.idx = before; view.mode = 'focus';
  ctx.closeSheet();
  ctx.ui.focusKey = 'focus-title'; ctx.render();
  ctx.announce(ids.length === 1 ? '1 Übung hinzugefügt' : `${ids.length} Übungen hinzugefügt`);
}

// ---------- details inside the library: back keeps search text, scroll position and selection ----------
function detailMode(env) {
  const {ctx, e, fm, ses, physio} = env;
  const ex = e.getExercise(fm.detailId);
  const back = () => setMode(env, 'browse', {focus: fm.detailFrom, keepScroll: true});
  if (!ex) { fm.mode = 'browse'; return browse(env); }
  return exerciseDetail(ctx, ex, {back, backKey: 'detail-back', sessionId: ses?.id, noAlternatives: physio,
    selected: fm.sel.includes(ex.id), onToggle: () => toggle(env, ex.id, 'detail-pick'),
    onPickAlternative: alt => { if (!fm.sel.includes(alt.id)) fm.sel = [...fm.sel, alt.id]; ctx.announce(`${alt.name} ausgewählt`); ctx.ui.focusKey = `alt-pick-${alt.id}`; ctx.render(); },
    isPicked: id => fm.sel.includes(id)});
}

// ---------- body view: front and back, region tap sets the same filter as the chip ----------
function musclesMode(env) {
  const {ctx, e, fm} = env;
  const {h} = ctx;
  const groups = muscleGroups(e);
  const selected = fm.group ? groupOf(fm.group) : '';
  const pick = label => { fm.group = fm.group === label ? '' : label; fm.page = 1; ctx.ui.focusKey = `m-${norm(label)}`; ctx.render(); };
  const labelOf = id => groups.find(g => groupOf(g) === id);
  const view = side => {
    const fig = svg('svg', {viewBox: '-14 0 148 240', class: 'body-map', role: 'img', 'aria-label': `${side === 'front' ? 'Vorderseite' : 'Rückseite'}${fm.group ? `, ausgewählt: ${fm.group}` : ', nichts ausgewählt'}`},
      ...BODY[side].map(([d, g]) => {
        const label = g && labelOf(g);
        const p = svg('path', {d, class: 'region' + (label ? ' tap' : '') + (g && g === selected ? ' sel' : '')});
        if (label) p.addEventListener('click', () => pick(label));
        return p;
      }));
    const at = LABEL_AT[side][selected];
    if (at) {
      const [x, y] = at, text = svg('text', {x, y: y + 4, 'text-anchor': 'middle', class: 'map-tag-text'});
      text.textContent = `✓ ${fm.group}`;
      fig.append(svg('rect', {x: x - 30, y: y - 10, width: 60, height: 20, rx: 10, class: 'map-tag'}), text);
    }
    return h('figure', {class: 'body-side'}, fig, h('figcaption', {}, side === 'front' ? 'Vorderseite' : 'Rückseite'));
  };
  const count = fm.group ? e.search({muscleGroup: fm.group, limit: 1}).total : null;
  return h('div', {class: 'lib stack'},
    h('div', {class: 'lib-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Zurück zur Bibliothek', 'data-key': 'muscles-back',
        onClick: () => setMode(env, 'browse', {focus: 'ex-muscles', keepScroll: true})}, ctx.icon.back()),
      h('h2', {id: 'sheet-title', class: 'grow'}, 'Muskeln')),
    h('p', {class: 'muted'}, 'Tippe auf eine Region oder wähle sie in der Liste. Die Ansicht zeigt nur deine Auswahl, keine Belastung.'),
    h('div', {class: 'body-views', style: {color: GROUP_COLOR[selected] ?? 'var(--level)'}}, view('front'), view('back')),
    h('div', {class: 'chips', role: 'group', 'aria-label': 'Muskelgruppe als Liste'},
      groups.map(g => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(fm.group === g), 'data-key': `m-${norm(g)}`, onClick: () => pick(g)},
        fm.group === g ? `✓ ${g}` : g))),
    h('div', {class: 'sheet-foot'},
      ctx.btn(fm.group ? `${count} ${count === 1 ? 'Übung' : 'Übungen'} anzeigen` : 'Alle Übungen anzeigen',
        () => setMode(env, 'browse', {focus: fm.group ? 'clear-group' : `${env.formId}.q`}), {class: 'primary full', 'data-key': 'muscles-apply'})));
}

// ---------- review the selection: remove and reorder before adding ----------
function reviewMode(env) {
  const {ctx, e, fm} = env;
  const {h} = ctx;
  const list = e.selection(fm.sel);
  const move = (i, d) => { const a = [...fm.sel]; a.splice(i + d, 0, a.splice(i, 1)[0]); fm.sel = a; ctx.ui.focusKey = `rev-${d < 0 ? 'up' : 'down'}-${a[i + d]}`; ctx.render(); };
  return h('div', {class: 'lib stack'},
    h('div', {class: 'lib-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Zurück zur Bibliothek', 'data-key': 'review-back',
        onClick: () => setMode(env, 'browse', {focus: fm.sel.length ? 'ex-review' : `${env.formId}.q`, keepScroll: true})}, ctx.icon.back()),
      h('h2', {id: 'sheet-title', class: 'grow'}, 'Deine Auswahl')),
    list.length ? h('ol', {class: 'ex-list review'}, list.map((ex, i) => h('li', {class: 'ex-row on rev-row'},
      h('span', {class: 'pick', 'aria-hidden': 'true'}, String(i + 1)),
      thumb(ctx, ex, 40),
      h('span', {class: 'grow ex-text'}, h('strong', {}, ex.name), h('span', {class: 'muted ex-meta'}, [ex.equipment, ex.muscleGroup].filter(Boolean).join(' · '))),
      h('span', {class: 'row tight'},
        ctx.btn('↑', () => move(i, -1), {class: 'ghost icon-btn', disabled: i === 0, 'data-key': `rev-up-${ex.id}`, 'aria-label': `${ex.name} nach oben`}),
        ctx.btn('↓', () => move(i, 1), {class: 'ghost icon-btn', disabled: i === list.length - 1, 'data-key': `rev-down-${ex.id}`, 'aria-label': `${ex.name} nach unten`}),
        ctx.btn(ctx.ico.close(18), () => { fm.sel = fm.sel.filter(x => x !== ex.id); ctx.ui.focusKey = 'review-back'; ctx.render(); },
          {class: 'ghost icon-btn', 'data-key': `rev-rm-${ex.id}`, 'aria-label': `${ex.name} aus der Auswahl entfernen`})))))
      : h('p', {class: 'empty'}, 'Noch nichts ausgewählt.'),
    ctx.errorFor('exercise-add'), ctx.errorFor('session-start'),
    list.length > 0 && h('div', {class: 'sheet-foot'},
      h('button', {type: 'button', class: 'primary full', 'data-key': 'review-add', disabled: ctx.busy('exercise-add') || ctx.busy('session-start'), onClick: () => addSelected(env)},
        list.length === 1 ? '1 Übung hinzufügen' : `${list.length} Übungen hinzufügen`)));
}

// ---------- own exercise: saved through the engine, then added to the current selection ----------
function createForm(env) {
  const {ctx, e, ses, fm, formId, physio} = env;
  const {h} = ctx;
  const groups = muscleGroups(e).filter(g => g !== 'Ausdauer');
  const equip = equipmentTokens(e);
  const pickAndReturn = (id, name) => {
    // In a running session with nothing else selected, the new exercise goes straight into the workout.
    if (ses && fm.sel.length === 0) {
      fm.sel = [id];
      return addSelected(env).then(r => { if (r && !r.ok) { ctx.ui.errors[formId] = ctx.ui.errors['exercise-add']; setMode(env, 'browse', {focus: 'ex-add-selected'}); } });
    }
    if (!fm.sel.includes(id)) fm.sel = [...fm.sel, id];
    Object.assign(fm, {name: '', equipment: '', cGroup: '', _offer: null, _forceNew: false, exId: ctx.f.uuid(), q: '', group: '', equip: '', quick: physio ? 'own' : 'all'});
    ctx.announce(`${name} ausgewählt`);
    setMode(env, 'browse', {focus: 'ex-add-selected'});
  };
  const create = async ev => {
    ev.preventDefault();
    delete ctx.ui.errors[`${formId}.name`];
    const name = fm.name.trim();
    if (!name) { ctx.fieldError(`${formId}.name`, 'Bitte einen Namen eingeben.'); ctx.ui.focusKey = `${formId}.name`; ctx.render(); return; }
    // Same name and same device is the same exercise; a different device is a variant of its own.
    const same = e.search({query: name, limit: 100}).items.find(x => norm(x.name) === norm(name) && norm(x.equipment) === norm(fm.equipment.trim()));
    if (same && !fm._forceNew) { fm._offer = same.id; ctx.ui.focusKey = 'use-existing'; ctx.render(); return; }
    ctx.ui.pending[formId] = {busy: true}; ctx.render();
    const flushed = await flushOpenDrafts(ctx);
    const res = !flushed.ok ? flushed : await e.saveExercise({id: fm.exId, name, area: fm.cGroup, muscleGroup: fm.cGroup, equipment: fm.equipment.trim(), metric: fm.metric, archived: false});
    delete ctx.ui.pending[formId];
    if (!res.ok) { ctx.ui.errors[formId] = ctx.f.errorText(res.code ?? 'STORAGE'); ctx.render(); return; }
    pickAndReturn(res.exerciseId ?? fm.exId, name);
  };
  const offer = fm._offer && e.getExercise(fm._offer);
  return h('form', {class: 'lib stack', onSubmit: create, novalidate: true},
    h('div', {class: 'lib-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Zurück zur Bibliothek', 'data-key': 'ex-back',
        onClick: () => setMode(env, 'browse', {focus: 'ex-own', keepScroll: true})}, ctx.icon.back()),
      h('h2', {id: 'sheet-title', class: 'grow'}, 'Eigene Übung')),
    fm.sel.length > 0 && h('p', {class: 'hint'}, `Deine Auswahl (${fm.sel.length}) bleibt erhalten.`),
    h('div', {class: 'own-preview'}, exerciseArt(fm.cGroup, {size: 64}),
      h('p', {class: 'hint'}, 'Ohne Foto zeigt Pulse eine eigene Illustration der Muskelgruppe.')),
    ctx.labeled('Name', ctx.input(formId, 'name', {maxlength: 100, placeholder: physio ? 'Zum Beispiel Kniestrecken' : 'Zum Beispiel Butterfly', 'data-autofocus': ''}), null, `${formId}.name`),
    h('fieldset', {class: 'stack plain'},
      h('legend', {class: 'field-legend'}, 'Muskelgruppe'),
      h('div', {class: 'chips'}, groups.map(g => h('button', {type: 'button', class: 'chip', 'aria-pressed': String(fm.cGroup === g), 'data-key': `own-grp-${norm(g)}`,
        onClick: () => { fm.cGroup = fm.cGroup === g ? '' : g; ctx.ui.focusKey = `own-grp-${norm(g)}`; ctx.render(); }}, g)))),
    ctx.labeled('Gerät', ctx.input(formId, 'equipment', {maxlength: 100, placeholder: 'Optional, zum Beispiel Maschine 04', list: 'pulse-equipment'}),
      'Gleicher Name mit anderem Gerät ergibt eine eigene Variante.'),
    h('datalist', {id: 'pulse-equipment'}, equip.map(x => h('option', {value: x}))),
    ctx.labeled('Messart', h('select', {'data-key': `${formId}.metric`, onChange: ev => { fm.metric = ev.target.value; }},
      Object.entries(METRICS).map(([k, v]) => h('option', {value: k, selected: fm.metric === k}, v.label)))),
    offer && h('div', {class: 'banner info', role: 'alert'}, h('span', {}, `„${offer.name}“${offer.equipment ? ` mit ${offer.equipment}` : ''} gibt es schon.`),
      h('div', {class: 'row'}, ctx.btn('Vorhandene wählen', () => pickAndReturn(offer.id, offer.name), {'data-key': 'use-existing'}),
        ctx.btn('Trotzdem neu', () => { fm._forceNew = true; fm._offer = null; ctx.render(); }, {class: 'ghost', 'data-key': 'force-new'}))),
    ctx.errorFor(formId),
    h('div', {class: 'sheet-foot'},
      h('button', {type: 'submit', class: 'primary full', 'data-key': 'ex-create', disabled: ctx.busy(formId)}, ctx.busy(formId) ? 'Wird gespeichert …' : ses && fm.sel.length === 0 ? 'Erstellen und hinzufügen' : 'Erstellen und auswählen')));
}
librarySheet.full = true;

register({sheets: {exercise: librarySheet}});
