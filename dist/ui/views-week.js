// Woche (store.week) und Datenwerkzeuge (exportJSON, inspectImport, IMPORT, RESET).
// Display aggregation only: missing measurements show as "—", future days are never counted.
import {register} from './registry.js';
import {VIEWS_EXTRA} from './views-core.js';
import {painText} from './views-movement.js';

const AREA = {water: 'Wasser', protein: 'Protein', supplement: 'Supplements', movement: 'Bewegung', evening: 'Abend'};
const KIND = {training: 'Training', sport: 'Sport', physio: 'Physio'};

function weekView(ctx, s) {
  const {h, f} = ctx;
  const today = s.today;
  const anchor = ctx.ui.params.week ?? f.mondayOf(s.date);
  const days = ctx.store.week(anchor) ?? [];
  const isos = Array.from({length: 7}, (_, i) => f.addDays(anchor, i));
  const past = days.map((d, i) => ({iso: isos[i], snap: d && !d.plannedOnly && isos[i] <= today ? d : null}));
  const known = past.filter(x => x.snap);
  const setWeek = w => { ctx.ui.params = {...ctx.ui.params, week: w}; ctx.ui.focusKey = 'heading'; ctx.render(); };
  const nextAllowed = f.addDays(anchor, 7) <= today;

  // aggregates from confirmed snapshots
  const docDays = k => known.filter(x => x.snap.day.entries.some(e => e.kind === k));
  const minutesBy = {};
  for (const {snap} of known) for (const e of snap.day.entries) if (KIND[e.kind]) minutesBy[e.kind] = (minutesBy[e.kind] ?? 0) + e.amount;
  const restDays = known.filter(x => x.snap.day.rest).length;
  const physioDays = known.filter(x => x.snap.day.entries.some(e => e.kind === 'physio')).length;
  let checked = 0, planned = 0;
  for (const {iso, snap} of known) {
    const wd = f.isoWeekday(iso);
    const items = [...new Set([...(snap.plan?.slots ?? []).filter(x => snap.plan.active.includes(x.area) && (!x.weekdays || x.weekdays.includes(wd))).map(x => x.id),
      ...(snap.plan?.routines ?? []).filter(r => snap.plan.active.includes('evening') && r.weekdays.includes(wd)).flatMap(r => r.steps.map(x => x.id))])];
    planned += items.length;
    checked += items.filter(id => snap.day.checked.includes(id) || snap.day.intakes?.some(i=>i.slotId===id && i.status==='skipped')).length;
  }
  const pains = known.flatMap(({iso, snap}) => snap.day.entries.filter(e => e.kind === 'physio' && e.physio).map(e => ({iso, e})));

  return h('div', {class: 'stack'},
    ctx.header('Woche', {backTo: false, sub: `${f.formatDay(isos[0], {weekday: false})} – ${f.formatDay(isos[6], {weekday: false})}`}),
    h('div', {class: 'grid2'},
      ctx.btn('Vorherige Woche', () => setWeek(f.addDays(anchor, -7)), {'data-key': 'week-prev'}),
      ctx.btn('Nächste Woche', () => setWeek(f.addDays(anchor, 7)), {'data-key': 'week-next', disabled: !nextAllowed})),
    h('div', {class: 'week'}, isos.map((iso, i) => {
      const d = days[i];
      const future = iso > today;
      const q = d && !d.plannedOnly ? d.quests ?? {} : null;
      const keys = q ? Object.keys(q) : [];
      const done = keys.filter(k => q[k]).length;
      const open = keys.filter(k => !q[k]).map(k => AREA[k]);
      const label = `${f.weekdayShort(i + 1)} ${f.formatDay(iso, {weekday: false})}`;
      return h('button', {type: 'button', class: 'day' + (future ? ' future' : ''), 'data-key': `day-${iso}`, 'aria-current': iso === s.date ? 'date' : null,
        disabled: future, onClick: () => { ctx.setDate(iso); ctx.ui.history = [{view: 'week', params: {week: anchor}}]; ctx.go('today', {}, {replace: true}); },
        'aria-label': future ? `${label}: noch nicht erreicht` : `${label}: ${keys.length ? `${done} von ${keys.length} Quests` : 'frei'}${d?.day?.rest ? ', Pause' : ''}${open.length ? `, offen: ${open.join(', ')}` : ''}. Tag öffnen`},
        h('span', {}, h('strong', {}, label), iso === today && h('span', {class: 'tag', style: {marginLeft: '6px'}}, 'Heute')),
        h('span', {class: 'num', style: {textAlign: 'right', fontWeight: 800}}, future ? '—' : !keys.length ? 'frei' : `${done}/${keys.length}`, d?.day?.rest ? ' · Pause' : ''),
        open.length && !future ? h('span', {class: 'muted', style: {gridColumn: '1 / -1', fontSize: '14px', fontWeight: 500}}, `Offen: ${open.join(', ')}`) : null);
    })),
    h('section', {class: 'card'},
      h('h2', {style: {marginTop: 0}}, 'Auswertung bis heute'),
      h('table', {class: 'sum'}, h('tbody', {},
        row(h, 'Wasser', docDays('water').length ? docDays('water').map(x => `${f.weekdayShort(f.isoWeekday(x.iso))} ${f.litres(x.snap.day.waterMl)}`).join(', ') : '—'),
        row(h, 'Protein', docDays('protein').length ? docDays('protein').map(x => `${f.weekdayShort(f.isoWeekday(x.iso))} ${f.num(x.snap.day.proteinG)} g`).join(', ') : '—'),
        Object.keys(KIND).map(k => row(h, `${KIND[k]} (Min.)`, minutesBy[k] != null ? f.num(minutesBy[k]) : '—')),
        row(h, 'Ruhetage', known.length ? f.num(restDays) : '—'),
        row(h, 'Physiotage', known.length ? f.num(physioDays) : '—'),
        row(h, 'Listen erledigt', planned ? `${checked}/${planned}` : '—')))),
    pains.length > 0 && h('section', {class: 'card stack'}, h('h2', {style: {marginTop: 0}}, 'Physio-Angaben'),
      h('ul', {class: 'list'}, pains.map(({iso, e}) => h('li', {style: {background: 'var(--card2)'}},
        h('div', {class: 'grow'}, h('strong', {}, f.formatDay(iso)), h('div', {class: 'muted'}, [e.note, `${e.amount} Min.`, painText(e.physio)].filter(Boolean).join(' · '))))))),
    h('p', {class: 'hint'}, 'Tippe auf einen Tag, um nachzutragen oder eine Pause zu erfassen. Training aus Vortag oder Vorwoche startest du unter Bewegung → „Zuletzt“.'));
}
function row(h, k, v) { return h('tr', {}, h('th', {scope: 'row'}, k), h('td', {class: 'num'}, v)); }

// ---------- Daten ----------
function dataTools(ctx, {recovery = false} = {}) {
  const {h, f} = ctx;
  const st = ctx.status();
  const fm = ctx.form('import', () => ({}));
  const target = st.email ? `Konto ${st.email}` : 'dieses Gerät';
  const onFile = async e => {
    const file = e.target.files?.[0];
    fm.result = null; fm.json = null; fm.confirm = false; delete ctx.ui.errors.import;
    if (!file) { ctx.render(); return; }
    if (file.size > 5 * 1024 * 1024) { ctx.ui.errors.import = 'Die Datei ist zu groß (über 5 MB).'; ctx.render(); return; }
    const text = await file.text();
    let res;
    try { res = ctx.store.inspectImport(text); } catch (err) { res = {ok: false, code: err?.code ?? 'CORRUPT'}; }
    if (res?.ok) { fm.json = text; fm.result = res; fm.name = file.name; }
    else ctx.ui.errors.import = `Diese Datei kann nicht eingelesen werden (${res?.code ?? 'INVALID'}). Es wurde nichts verändert.`;
    ctx.ui.focusKey = res?.ok ? 'import-confirm' : 'import-file';
    ctx.render();
  };
  const doImport = () => ctx.run('import', 'IMPORT', {json: fm.json, confirm: true, targetAccount: fm.result?.targetAccount ?? ctx.store.importTarget?.().id ?? 'local'}, {date: ctx.today(), label: 'Import abgeschlossen',
    onOk: () => { ctx.dropForm('import'); }});
  const rs = ctx.form('reset', () => ({confirm: false}));
  return h('section', {class: 'card stack'},
    h('h2', {style: {marginTop: 0}}, 'Daten'),
    h('p', {class: 'hint'}, 'Die Sicherung enthält deine persönlichen Einträge, auch Gesundheitsangaben. Bewahre sie privat auf. Sie enthält keine Anmeldedaten.'),
    ctx.btn(recovery ? 'Rohdaten exportieren' : 'Sicherung exportieren (JSON)', () => ctx.downloadExport(), {class: 'full', 'data-key': 'export'}),
    h('label', {class: 'field'}, 'Sicherung einlesen',
      h('input', {type: 'file', accept: 'application/json,.json', 'data-key': 'import-file', onChange: onFile, style: {minHeight: '48px'}})),
    ctx.errorFor('import'),
    fm.result && h('div', {class: 'banner info stack', role: 'region', 'aria-label': 'Importvorschau', style: {display: 'grid'}},
      h('strong', {}, fm.name),
      h('span', {}, `${f.num(fm.result.days)} Tage · ${f.num(fm.result.entries)} Einträge`),
      h('span', {}, `Ziel: ${target}. Die vorhandenen Daten werden vollständig ersetzt. Nichts wird zusammengeführt.`),
      h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: !!fm.confirm, 'data-key': 'import-confirm', onChange: e => { fm.confirm = e.target.checked; ctx.render(); }}),
        `Ja, ${target} ersetzen`),
      h('button', {type: 'button', class: 'primary full', 'data-key': 'import-go', disabled: !fm.confirm || ctx.busy('import'), onClick: doImport}, 'Import bestätigen')),
    h('details', {open:!!rs.open,onToggle:e=>{if(e.target.isConnected)rs.open=e.target.open;}}, h('summary', {style: {minHeight: '44px', padding: '10px 0', cursor: 'pointer', fontWeight: 700}}, 'Alle Daten löschen'),
      h('div', {class: 'stack'},
        h('p', {}, st.mode === 'local' ? 'Löscht alle Pulse-Daten auf diesem Gerät, auch alte Versionen und lokale Sicherungen.' : `Löscht nur die Daten von ${target}.`),
        h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: !!rs.confirm, 'data-key': 'reset-confirm', onChange: e => { rs.confirm = e.target.checked;rs.open=true; ctx.render(); }}),
          'Ich habe eine Sicherung und will wirklich alles löschen'),
        ctx.errorFor('reset'),
        h('button', {type: 'button', class: 'danger full', 'data-key': 'reset-go', disabled: !rs.confirm || ctx.busy('reset'),
          onClick: () => ctx.run('reset', 'RESET', {confirm: true,targetAccount: ctx.store.importTarget?.().id ?? 'local'}, {date: ctx.today(), label: 'Alle Daten gelöscht', onOk: () => { ctx.dropForm('reset');ctx.ui.skipSetup=false;ctx.ui.forms={};ctx.ui.view='today';ctx.ui.history=[]; }})}, 'Endgültig löschen'))));
}
VIEWS_EXTRA.dataTools = dataTools;

register({views: {week: weekView, dataTools}});
