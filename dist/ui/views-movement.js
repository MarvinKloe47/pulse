// Training: Heute-Karte, Trainingsübersicht (Kacheln, fortsetzen, Vorlagen, zuletzt, Woche), Physio kurz, Entwurf verwerfen.
// Contract 1.2: SESSION_SAVE, SESSION_STOP, REST, ADD. No XP, minutes or quests are computed here; minutes shown come from snapshots.
import {register} from './registry.js';
import {questTag, movementOn} from './views-core.js';
import {sportArt, SPORT_COLOR} from './art.js';
import {settings, latestTemplates, sessionTitle, recentSessions, startSession, drafts, savingFor, UNIT_KINDS} from './training-shared.js';

const PAIN = [['leftBefore', 'Links vorher'], ['rightBefore', 'Rechts vorher'], ['leftAfter', 'Links nachher'], ['rightAfter', 'Rechts nachher']];
const KIND_LABEL = {gym: 'Krafttraining', football: 'Training oder Spiel', endurance: 'Ausdauer', custom: 'Eigene Sportart'};

// ---------- Heute-Karte ----------
function movementCard(ctx, s) {
  if (!movementOn(s)) return null;
  const {h, f} = ctx;
  const m = settings(s);
  const units = s.day.entries.filter(e => UNIT_KINDS.includes(e.kind));
  const open = drafts(s);
  const isFuture = s.date > s.today;
  return h('section', {class: 'card', 'aria-label': 'Bewegung', style: {'--accent': 'var(--move)'}},
    h('button', {type: 'button', class: 'card-open', 'data-key': 'open-move', 'aria-label': `Bewegung: ${f.num(s.day.minutes ?? 0)} Minuten. Training öffnen`,
      onClick: () => ctx.go('move')},
      h('div', {class: 'card-head'}, h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: 'var(--move)'}}), 'Bewegung'),
        questTag(ctx, s, 'movement')),
      h('div', {class: 'big-num', style: {marginTop: '8px'}}, `${f.num(s.day.minutes ?? 0)} Min.`),
      h('div', {class: 'muted'}, units.length ? units.map(e => `${sessionTitle(e)} · ${e.amount} Min.`).join(' · ') : s.day.rest ? 'Heute Pause' : 'Noch keine Einheit')),
    !isFuture && h('div', {class: 'stack', style: {marginTop: '10px'}},
      open.map(d => ctx.btn([ctx.ico.play(18), `Fortsetzen: ${d.title || 'Ohne Titel'}`], () => ctx.go('session', {id: d.id}),
        {class: 'move-btn full', 'data-key': `resume-${d.id}`})),
      h('div', {class: 'grid2'},
        m.sports.length > 0 && ctx.btn('Training starten', () => ctx.go('move'), {class: 'move-btn', 'data-key': 'move-start'}),
        m.physioEnabled && ctx.btn('Physio', () => ctx.openSheet('physio', {}, 'move-physio'), {class: 'water-btn', 'data-key': 'move-physio'}))));
}

// ---------- Trainingsübersicht ----------
function tile(ctx, {key, kind, title, sub, onClick, color, disabled, pressed}) {
  const {h} = ctx;
  return h('button', {type: 'button', class: 'tile', 'data-key': key, disabled, 'aria-pressed': pressed == null ? null : String(!!pressed),
    style: {'--tile': color ?? SPORT_COLOR[kind] ?? 'var(--card2)'}, onClick},
    sportArt(kind),
    h('span', {class: 'tile-text'}, h('span', {class: 'tile-title'}, title), sub && h('span', {class: 'tile-sub'}, sub)));
}

function moveView(ctx, s) {
  const {h, f} = ctx;
  const m = settings(s);
  const templates = latestTemplates(s);
  const open = drafts(s);
  const recent = recentSessions(ctx, s.date, 21).filter(r => r.entry.details.physio ? m.physioEnabled : m.sports.some(sp => sp.id === r.entry.details.sportId));
  const units = s.day.entries.filter(e => UNIT_KINDS.includes(e.kind));
  const isFuture = s.date > s.today;
  const nothing = !m.sports.length && !m.physioEnabled;
  const blocked = ctx.busy('session-start') || s.day.rest;
  return h('div', {class: 'stack training'},
    ctx.header('Training', {backTo: ctx.ui.history.length > 0, sub: f.relativeDayLabel(s.date, s.today)}),
    ctx.dateBanner(s),
    ctx.errorFor('session-start'), ctx.errorFor('rest'),

    open.length > 0 && h('section', {class: 'stack', 'aria-label': 'Training fortsetzen'}, open.map(d => resumeCard(ctx, s, d))),

    isFuture ? h('p', {class: 'empty'}, 'Zukünftige Tage können nicht protokolliert werden.') : h('section', {'aria-labelledby': 'h-start'},
      h('h2', {id: 'h-start'}, 'Was steht heute an?'),
      nothing && h('p', {class: 'muted'}, 'Wähle zuerst deine Sportarten. Das dauert nur einen Moment.'),
      h('div', {class: 'tiles'},
        m.sports.map(sp => tile(ctx, {key: `new-${sp.id}`, kind: sp.kind, title: sp.name, sub: KIND_LABEL[sp.kind],
          disabled: blocked, onClick: () => startSession(ctx, s, {sport: sp})})),
        m.physioEnabled && tile(ctx, {key: 'new-physio', kind: 'physio', title: 'Physio', sub: 'Übungen und Beschwerden',
          disabled: blocked, onClick: () => startSession(ctx, s, {physio: true})}),
        !units.length && tile(ctx, {key: s.day.rest ? 'rest-off' : 'rest-on', kind: 'rest', title: s.day.rest ? 'Ruhetag aktiv' : 'Ruhetag',
          sub: s.day.rest ? 'Tippen zum Aufheben' : 'Pause zählt auch', pressed: !!s.day.rest, disabled: ctx.busy('rest'),
          onClick: () => ctx.run('rest', 'REST', {rest: !s.day.rest}, {label: s.day.rest ? 'Pause aufgehoben' : 'Pause eingetragen', toastOnError: true})}),
        tile(ctx, {key: 'add-sport', kind: 'add', title: nothing ? 'Sport wählen' : 'Sportart', sub: nothing ? 'Fitness, Fußball …' : 'hinzufügen', color: 'var(--card)',
          onClick: () => ctx.go('modules')})),
      s.day.rest && h('p', {class: 'hint'}, 'Heute ist Ruhetag. Hebe die Pause auf, um ein Training zu starten.'),
      h('div', {class: 'chips', style: {marginTop: '10px'}},
        m.physioEnabled && ctx.btn('Physio kurz notieren', () => ctx.openSheet('physio', {}, 'physio-quick'), {class: 'chip', 'data-key': 'physio-quick'}),
        !nothing && ctx.btn('Nur Dauer erfassen', () => ctx.openSheet('duration', {}, 'move-duration'), {class: 'chip', 'data-key': 'move-duration'}))),

    templates.length > 0 && h('section', {'aria-labelledby': 'h-tpl'},
      h('h2', {id: 'h-tpl'}, 'Meine Trainingsvorlagen'),
      h('div', {class: 'hscroll', role: 'list'}, templates.map(t => {
        const kind = t.physio ? 'physio' : m.sports.find(x => x.id === t.sportId)?.kind ?? 'custom';
        return h('div', {role: 'listitem', class: 'tpl', style: {'--tile': SPORT_COLOR[kind]}},
          h('span', {class: 'tpl-bar', 'aria-hidden': 'true'}),
          h('strong', {}, t.title),
          h('span', {class: 'muted'}, `${t.blocks.length} ${t.blocks.length === 1 ? 'Übung' : 'Übungen'}`),
          h('span', {class: 'tpl-list'}, t.blocks.slice(0, 3).map(b => b.exercise?.name).filter(Boolean).join(' · ') || 'Ohne Übungen'),
          ctx.btn([ctx.ico.play(18), 'Starten'], () => startSession(ctx, s, {template: t}),
            {class: 'move-btn', 'data-key': `tpl-${t.id}`, 'aria-label': `${t.title} starten`, disabled: isFuture || blocked}));
      }))),

    recent.length > 0 && h('section', {'aria-labelledby': 'h-recent'},
      h('h2', {id: 'h-recent'}, 'Zuletzt trainiert'),
      h('ul', {class: 'list recent'}, recent.slice(0, 5).map(r => {
        const d = r.entry.details;
        const kind = d.physio ? 'physio' : m.sports.find(x => x.id === d.sportId)?.kind ?? 'custom';
        return h('li', {},
          h('span', {class: 'mini-art', style: {'--tile': SPORT_COLOR[kind]}}, sportArt(kind)),
          h('div', {class: 'grow'}, h('strong', {}, sessionTitle(r.entry)),
            h('div', {class: 'muted'}, [f.relativeDayLabel(r.date, s.today), `${r.entry.amount} Min.`, d.blocks.length ? `${d.blocks.length} ${d.blocks.length === 1 ? 'Übung' : 'Übungen'}` : null].filter(Boolean).join(' · '))),
          !isFuture && ctx.btn('Wiederholen', () => startSession(ctx, s, {from: r.entry}),
            {class: 'ghost small', 'data-key': `again-${r.entry.id}`, 'aria-label': `${sessionTitle(r.entry)} wiederholen`, disabled: blocked}));
      }))),

    weekStrip(ctx, s),

    h('section', {'aria-labelledby': 'h-done'},
      h('h2', {id: 'h-done'}, s.date === s.today ? 'Heute erfasst' : 'An diesem Tag erfasst'),
      units.length ? h('ul', {class: 'list'}, units.map(e => h('li', {},
        h('div', {class: 'grow'}, h('strong', {}, sessionTitle(e)), ' ', h('span', {class: 'muted'}, `${e.amount} Min.${e.time ? ' · ' + e.time : ''}`),
          e.details?.blocks?.length > 0 && h('div', {class: 'muted'}, e.details.blocks.map(b => `${b.exercise?.name ?? 'Übung'} · ${b.sets.length} ${b.sets.length === 1 ? 'Satz' : 'Sätze'}`).join(', ')),
          e.physio && h('div', {class: 'muted'}, painText(e.physio))),
        h('div', {class: 'row'},
          ctx.btn('Bearbeiten', () => ctx.openSheet('edit', {entryId: e.id}, `edit-${e.id}`), {class: 'small', 'data-key': `edit-${e.id}`, 'aria-label': `${sessionTitle(e)} bearbeiten`}),
          ctx.btn('Löschen', () => ctx.run(`del-${e.id}`, 'DELETE', {entryId: e.id}, {label: 'Gelöscht', toastOnError: true}),
            {class: 'danger small', 'data-key': `del-${e.id}`, 'aria-label': `${sessionTitle(e)} löschen`})))))
        : h('p', {class: 'empty'}, s.day.rest ? 'Heute Pause.' : 'Noch nichts erfasst.')));
}

function resumeCard(ctx, s, d) {
  const {h} = ctx;
  const sets = d.blocks.reduce((a, b) => a + b.sets.length, 0);
  const done = d.blocks.reduce((a, b) => a + b.sets.filter(x => x.done).length, 0);
  const kind = d.physio ? 'physio' : settings(s).sports.find(x => x.id === d.sportId)?.kind ?? 'custom';
  return h('div', {class: 'resume', style: {'--tile': SPORT_COLOR[kind]}},
    h('span', {class: 'mini-art'}, sportArt(kind)),
    h('div', {class: 'grow'},
      h('span', {class: 'eyebrow'}, 'Training fortsetzen'),
      h('strong', {}, d.title || 'Ohne Titel'),
      h('div', {class: 'muted'}, `${d.blocks.length} ${d.blocks.length === 1 ? 'Übung' : 'Übungen'} · ${done}/${sets} Sätze`),
      h('div', {class: 'bar', 'aria-hidden': 'true'}, h('span', {style: {width: `${sets ? (done / sets) * 100 : 0}%`}}))),
    ctx.btn([ctx.ico.play(18), 'Weiter'], () => ctx.go('session', {id: d.id}), {class: 'primary', 'data-key': `resume-${d.id}`, 'aria-label': `${d.title || 'Training'} fortsetzen`}));
}

/** Seven days Monday–Sunday with the minutes the snapshots report (display only). */
function weekStrip(ctx, s) {
  const {h, f} = ctx;
  const monday = f.mondayOf(s.date);
  let days = [];
  try { days = ctx.store.week(monday) ?? []; } catch { days = []; }
  const items = Array.from({length: 7}, (_, i) => {
    const iso = f.addDays(monday, i);
    const d = days[i] && !days[i].plannedOnly && iso <= s.today ? days[i] : null;
    return {iso, minutes: d ? d.day.minutes ?? 0 : null, rest: !!d?.day?.rest, future: iso > s.today};
  });
  const max = Math.max(30, ...items.map(x => x.minutes ?? 0));
  const total = items.reduce((a, x) => a + (x.minutes ?? 0), 0);
  const active = items.filter(x => x.minutes > 0).length;
  return h('section', {'aria-labelledby': 'h-week'},
    h('div', {class: 'row', style: {justifyContent: 'space-between'}},
      h('h2', {id: 'h-week'}, 'Wochenübersicht'),
      ctx.btn('Details', () => ctx.go('week'), {class: 'link', 'data-key': 'move-week'})),
    h('div', {class: 'card week-strip'},
      h('div', {class: 'row', style: {justifyContent: 'space-between'}},
        h('span', {}, h('b', {class: 'big-num', style: {fontSize: '1.6rem'}}, f.num(total)), ' Min. Bewegung'),
        h('span', {class: 'muted'}, `${active} ${active === 1 ? 'aktiver Tag' : 'aktive Tage'}`)),
      // Display only: seven columns are too narrow for 44 px touch targets on small phones; "Details" opens the week.
      h('div', {class: 'wk', role: 'list', 'aria-label': 'Bewegung pro Tag'}, items.map((x, i) => h('div', {role: 'listitem', class: 'wk-day' + (x.future ? ' future' : ''), 'data-key': `wk-${x.iso}`,
        'aria-current': x.iso === s.date ? 'date' : null,
        'aria-label': `${f.weekdayLong(i + 1)}: ${x.future ? 'noch nicht erreicht' : x.rest ? 'Ruhetag' : `${f.num(x.minutes ?? 0)} Minuten`}`},
        h('span', {class: 'wk-col', 'aria-hidden': 'true'},
          x.rest ? h('span', {class: 'wk-rest'}) : h('span', {class: 'wk-fill', style: {height: `${x.minutes ? Math.max(10, (x.minutes / max) * 100) : 0}%`}})),
        h('span', {class: 'wk-label', 'aria-hidden': 'true'}, f.weekdayShort(i + 1)))))));
}

export function painText(p) {
  if (!p) return '';
  const v = x => x == null ? '–' : String(x);
  const parts = [];
  if (p.sets != null || p.reps != null) parts.push(`${p.sets ?? '–'} × ${p.reps ?? '–'}`);
  parts.push(`Beschwerden L ${v(p.leftBefore)}→${v(p.leftAfter)}, R ${v(p.rightBefore)}→${v(p.rightAfter)}`);
  return parts.join(' · ');
}

// ---------- Entwurf verwerfen (sheet) ----------
function discardSheet(ctx, {sessionId}) {
  const {h} = ctx;
  return h('div', {class: 'stack'},
    h('h2', {id: 'sheet-title'}, 'Training verwerfen?'),
    h('p', {}, 'Die Einheit wird nicht gespeichert und bringt keine XP. Abgeschlossene Einheiten bleiben unverändert.'),
    ctx.errorFor('discard'),
    ctx.btn('Verwerfen', async () => {
      clearTimeout(savingFor(ctx).get(sessionId)?.timer);
      const r = await ctx.run('discard', 'SESSION_STOP', {sessionId, status: 'discarded'}, {label: 'Entwurf verworfen'});
      if (r.ok) { delete ctx.ui.forms[`session-${sessionId}`]; ctx.ui.sheet = null; ctx.ui.history = []; ctx.go('move', {}, {replace: true}); }
    }, {class: 'danger full', 'data-key': 'discard-yes'}),
    ctx.btn('Weiter trainieren', () => ctx.closeSheet(), {class: 'primary full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}

// ---------- Physio kurz notieren (sheet) ----------
function physioSheet(ctx) {
  const {h, f} = ctx;
  const formId = 'physio';
  ctx.sheetForm(formId);
  const isToday = ctx.selectedDate() === ctx.today();
  const fm = ctx.form(formId, () => ({minutes: '', name: '', sets: '', reps: '', leftBefore: '', rightBefore: '', leftAfter: '', rightAfter: '',
    time: isToday ? f.nowTime() : '', entryId: f.uuid()}));
  const busy = ctx.busy(formId) || ctx.busy(`${formId}-rest`);
  const submit = async e => {
    e.preventDefault();
    for (const k of ['minutes', 'sets', 'reps', ...PAIN.map(p => p[0])]) delete ctx.ui.errors[`${formId}.${k}`];
    let ok = true;
    const minutes = f.parsePositiveInt(fm.minutes, 1440);
    if (minutes == null) { ctx.fieldError(`${formId}.minutes`, 'Ganze Minuten von 1 bis 1440.'); ok = false; }
    const opt = k => { if (!fm[k].trim()) return null; const n = f.parsePositiveInt(fm[k], 999); if (n == null) { ctx.fieldError(`${formId}.${k}`, 'Ganze Zahl über 0 oder leer.'); ok = false; } return n; };
    const sets = opt('sets'), reps = opt('reps');
    const pain = {};
    for (const [k] of PAIN) { const r = f.parsePain(fm[k]); if (!r.ok) { ctx.fieldError(`${formId}.${k}`, '0 bis 10 oder leer lassen.'); ok = false; } else pain[k] = r.value; }
    if (!ok) { ctx.render(); return; }
    const date = ctx.confirmDate(formId); if (!date) return;
    const day = ctx.store.read(date);
    if (day.day.rest) {
      if (!fm.liftRest) { fm.askRest = true; ctx.render(); return; }
      const r = await ctx.run(`${formId}-rest`, 'REST', {rest: false}, {date, quiet: true});
      if (!r.ok) return;
    }
    const entry = {id: fm.entryId, kind: 'physio', amount: minutes, time: fm.time || null, note: fm.name.trim().slice(0, 500),
      physio: {sets, reps, ...pain}};
    ctx.run(formId, 'ADD', {entry}, {date, label: 'Eingetragen', onOk: () => ctx.closeSheet()});
  };
  return h('form', {class: 'stack', onSubmit: submit, novalidate: true},
    h('h2', {id: 'sheet-title'}, 'Physio notieren'),
    ctx.dateChoice(formId),
    ctx.labeled('Minuten', ctx.input(formId, 'minutes', {inputmode: 'numeric', 'data-autofocus': ''}), null, `${formId}.minutes`),
    ctx.labeled('Übung', ctx.input(formId, 'name', {maxlength: 80}), 'Optional'),
    h('div', {class: 'grid2'},
      ctx.labeled('Sätze', ctx.input(formId, 'sets', {inputmode: 'numeric'}), 'Optional', `${formId}.sets`),
      ctx.labeled('Wiederholungen', ctx.input(formId, 'reps', {inputmode: 'numeric'}), 'Optional', `${formId}.reps`)),
    h('fieldset', {class: 'stack', style: {border: 0, padding: 0, margin: 0}},
      h('legend', {style: {fontWeight: 700}}, 'Beschwerden 0–10 (freiwillig)'),
      h('p', {class: 'hint'}, 'Leer bedeutet unbekannt, 0 bedeutet keine Beschwerden. Pulse bewertet keine Schmerzen.'),
      h('div', {class: 'grid2'}, PAIN.map(([k, l]) => ctx.labeled(l, ctx.input(formId, k, {inputmode: 'numeric', maxlength: 2}), null, `${formId}.${k}`)))),
    ctx.labeled('Uhrzeit', ctx.input(formId, 'time', {type: 'time'})),
    fm.askRest && h('div', {class: 'banner past', role: 'alert'},
      h('span', {}, 'Dieser Tag ist als Pause markiert. Pause aufheben und Physio speichern?'),
      ctx.btn('Pause aufheben', () => { fm.liftRest = true; fm.askRest = false; ctx.render(); }, {'data-key': 'lift-rest'})),
    ctx.errorFor(`${formId}-rest`), ctx.errorFor(formId),
    h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'sheet-save'}, busy ? 'Wird gespeichert …' : 'Speichern'),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

register({
  views: {move: moveView},
  sheets: {discard: discardSheet, physio: physioSheet},
  cards: {movement: movementCard}
});
