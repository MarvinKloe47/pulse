// Training: Heute-Karte, Trainingsübersicht (Kacheln, fortsetzen, Vorlagen, zuletzt, Woche), Physio kurz, Entwurf verwerfen.
// Contract 1.2: SESSION_SAVE, SESSION_STOP, REST, ADD. No XP, minutes or quests are computed here; minutes shown come from snapshots.
import {register} from './registry.js';
import {questTag, movementOn} from './views-core.js';
import {sportArt, SPORT_COLOR} from './art.js';
import {settings, latestTemplates, sessionTitle, recentSessions, startSession, drafts, savingFor, engineOf, UNIT_KINDS} from './training-shared.js';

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
const kindOf = (m, x) => x.physio ? 'physio' : m.sports.find(sp => sp.id === x.sportId)?.kind ?? 'custom';
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Order of the page (concept): open draft → today's plan → repeat last / compose → templates, sports, quick log. */
function moveView(ctx, s) {
  const {h, f} = ctx;
  const e = engineOf(ctx);
  const m = settings(s);
  const templates = latestTemplates(ctx, s);
  const open = [...drafts(s)].sort((a, b) => String(b.updatedAt ?? b.startedAt ?? '').localeCompare(String(a.updatedAt ?? a.startedAt ?? '')));
  const recent = recentSessions(ctx, s.date, 21).filter(r => r.entry.details.physio ? m.physioEnabled : m.sports.some(sp => sp.id === r.entry.details.sportId));
  const units = s.day.entries.filter(x => UNIT_KINDS.includes(x.kind));
  const isFuture = s.date > s.today;
  const nothing = !m.sports.length && !m.physioEnabled;
  const blocked = ctx.busy('session-start') || s.day.rest;
  const gym = m.sports.find(sp => sp.kind === 'gym');
  let planned = [];
  // Sessions carry no occurrence link (core rejects occurrenceId in drafts): a planned unit counts as started when a unit
  // or draft with the same title exists today. Documented as interface gap in tests/ui/TRAINING-V2.md.
  const sameTitle = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
  try { planned = (e?.weekPlan(s.date)?.occurrences ?? []).filter(o => o.date === s.date && o.kind !== 'rest'
    && !units.some(u => sameTitle(u.details?.title ?? u.note, o.title)) && !open.some(d => sameTitle(d.title, o.title))); } catch { planned = []; }
  const last = recent.find(r => !r.entry.details.physio);
  // Gym tile = empty workout (title first, exercises via the library); "Training zusammenstellen" picks exercises first.
  const startSport = sp => sp.kind === 'gym' ? startSession(ctx, s, {sport: sp})
    : ctx.openSheet('sportQuick', {sportId: sp.id}, `new-${sp.id}`);

  return h('div', {class: 'stack training'},
    ctx.header('Training', {backTo: ctx.ui.history.length > 0, sub: f.relativeDayLabel(s.date, s.today)}),
    ctx.dateBanner(s),
    ctx.errorFor('session-start'), ctx.errorFor('rest'),

    // 1. open drafts: the latest highlighted, others listed
    open.length > 0 && h('section', {class: 'stack', 'aria-label': 'Offenes Training'},
      resumeCard(ctx, s, open[0]),
      open.length > 1 && h('ul', {class: 'list'}, open.slice(1).map(d => h('li', {},
        h('div', {class: 'grow'}, h('strong', {}, d.title || 'Ohne Titel'), h('div', {class: 'muted'}, count(d.blocks.length, 'Übung', 'Übungen'))),
        ctx.btn('Fortsetzen', () => ctx.go('session', {id: d.id}), {class: 'small', 'data-key': `resume-${d.id}`, 'aria-label': `${d.title || 'Training'} fortsetzen`}))))),

    isFuture ? h('p', {class: 'empty'}, 'Zukünftige Tage können nicht protokolliert werden.') : [
      // 2. today's planned unit
      planned.length > 0 && h('section', {'aria-labelledby': 'h-plan', class: 'stack'},
        h('h2', {id: 'h-plan'}, 'Heute geplant'),
        planned.map(o => h('div', {class: 'card plan-card', style: {'--tile': SPORT_COLOR[kindOf(m, o)]}},
          h('div', {class: 'row'}, h('span', {class: 'mini-art'}, sportArt(kindOf(m, o))),
            h('div', {class: 'grow'}, h('strong', {}, o.title), h('div', {class: 'muted'}, o.blocks?.length ? o.blocks.slice(0, 3).map(b => b.exercise?.name).filter(Boolean).join(' · ') : 'Ohne Übungsliste'))),
          h('div', {class: 'grid2'},
            ctx.btn([ctx.ico.play(18), 'Starten'], () => startSession(ctx, s, {planned: o}), {class: 'primary', disabled: blocked, 'data-key': `plan-start-${o.occurrenceId}`, 'aria-label': `${o.title} starten`}),
            ctx.btn('Ansehen', () => ctx.openSheet('planItem', {occurrenceId: o.occurrenceId}, `plan-view-${o.occurrenceId}`), {'data-key': `plan-view-${o.occurrenceId}`, 'aria-label': `${o.title} ansehen`}))))),

      // 3. repeat the last training, or compose the first one
      !open.length && h('section', {'aria-labelledby': 'h-start', class: 'stack'},
        h('h2', {id: 'h-start'}, last ? 'Weitermachen' : 'Was steht heute an?'),
        nothing && h('p', {class: 'muted'}, 'Wähle zuerst deine Sportarten. Das dauert nur einen Moment.'),
        last ? h('div', {class: 'card hero-card', style: {'--tile': SPORT_COLOR[kindOf(m, last.entry.details)]}},
          h('span', {class: 'eyebrow'}, `Letztes Training · ${f.relativeDayLabel(last.date, s.today)}`),
          h('strong', {class: 'hero-title'}, sessionTitle(last.entry)),
          h('span', {class: 'muted'}, last.entry.details.blocks.map(b => b.exercise?.name).filter(Boolean).slice(0, 4).join(' · ')),
          h('button', {type: 'button', class: 'primary full', 'data-key': 'repeat-last', disabled: blocked, onClick: () => startSession(ctx, s, {from: last.entry})},
            ctx.ico.play(18), 'Letztes Training wiederholen'),
          gym && h('button', {type: 'button', class: 'ghost full', 'data-key': 'compose', disabled: blocked,
            onClick: () => ctx.openSheet('exercise', {sportId: gym.id}, 'compose')}, ctx.ico.plus(18), 'Neu zusammenstellen'))
          : gym && h('button', {type: 'button', class: 'primary full hero-btn', 'data-key': 'compose', disabled: blocked,
            onClick: () => ctx.openSheet('exercise', {sportId: gym.id}, 'compose')}, ctx.ico.plus(20), 'Training zusammenstellen')),

      weekCards(ctx, s),

      // 4. templates, sports and quick log
      templates.length > 0 && h('section', {'aria-labelledby': 'h-tpl'},
        h('h2', {id: 'h-tpl'}, 'Meine Vorlagen'),
        h('div', {class: 'hscroll', role: 'list'}, templates.map(t => {
          const kind = kindOf(m, t);
          return h('div', {role: 'listitem', class: 'tpl', style: {'--tile': SPORT_COLOR[kind]}},
            h('span', {class: 'tpl-bar', 'aria-hidden': 'true'}),
            h('strong', {}, t.title),
            h('span', {class: 'muted'}, count(t.blocks.length, 'Übung', 'Übungen')),
            h('span', {class: 'tpl-list'}, t.blocks.slice(0, 3).map(b => b.exercise?.name).filter(Boolean).join(' · ') || 'Ohne Übungen'),
            ctx.btn([ctx.ico.play(18), 'Starten'], () => startSession(ctx, s, {template: t}),
              {class: 'move-btn', 'data-key': `tpl-${t.id}`, 'aria-label': `${t.title} starten`, disabled: blocked}));
        }))),

      h('section', {'aria-labelledby': 'h-sports'},
        h('h2', {id: 'h-sports'}, 'Neu starten'),
        h('div', {class: 'tiles'},
          m.sports.map(sp => tile(ctx, {key: `new-${sp.id}`, kind: sp.kind, title: sp.name, sub: KIND_LABEL[sp.kind], disabled: blocked, onClick: () => startSport(sp)})),
          m.physioEnabled && tile(ctx, {key: 'new-physio', kind: 'physio', title: 'Physio', sub: 'Eigene Routinen', disabled: blocked,
            onClick: () => ctx.openSheet('exercise', {physio: true}, 'new-physio')}),
          !units.length && tile(ctx, {key: s.day.rest ? 'rest-off' : 'rest-on', kind: 'rest', title: s.day.rest ? 'Pause aktiv' : 'Heute Pause',
            sub: s.day.rest ? 'Tippen zum Aufheben' : 'Pause zählt auch', pressed: !!s.day.rest, disabled: ctx.busy('rest'),
            onClick: () => ctx.run('rest', 'REST', {rest: !s.day.rest}, {label: s.day.rest ? 'Pause aufgehoben' : 'Pause eingetragen', toastOnError: true})}),
          tile(ctx, {key: 'add-sport', kind: 'add', title: nothing ? 'Sport wählen' : 'Sportart', sub: nothing ? 'Fitness, Fußball …' : 'hinzufügen', color: 'var(--card)',
            onClick: () => ctx.go('modules')})),
        s.day.rest && h('p', {class: 'hint'}, 'Heute ist Pause. Hebe sie auf, um ein Training zu starten.'),
        h('div', {class: 'chips', style: {marginTop: '10px'}},
          m.physioEnabled && ctx.btn('Physio kurz notieren', () => ctx.openSheet('physio', {}, 'physio-quick'), {class: 'chip', 'data-key': 'physio-quick'}),
          !nothing && ctx.btn('Nur Dauer erfassen', () => ctx.openSheet('duration', {}, 'move-duration'), {class: 'chip', 'data-key': 'move-duration'})))],

    recent.length > 1 && h('section', {'aria-labelledby': 'h-recent'},
      h('h2', {id: 'h-recent'}, 'Zuletzt trainiert'),
      h('ul', {class: 'list recent'}, recent.slice(0, 5).map(r => {
        const d = r.entry.details;
        const kind = kindOf(m, d);
        return h('li', {},
          h('span', {class: 'mini-art', style: {'--tile': SPORT_COLOR[kind]}}, sportArt(kind)),
          h('div', {class: 'grow'}, h('strong', {}, sessionTitle(r.entry)),
            h('div', {class: 'muted'}, [f.relativeDayLabel(r.date, s.today), `${r.entry.amount} Min.`, d.blocks.length ? count(d.blocks.length, 'Übung', 'Übungen') : null].filter(Boolean).join(' · '))),
          !isFuture && ctx.btn('Wiederholen', () => startSession(ctx, s, {from: r.entry}),
            {class: 'ghost small', 'data-key': `again-${r.entry.id}`, 'aria-label': `${sessionTitle(r.entry)} wiederholen`, disabled: blocked}));
      }))),

    weekStrip(ctx, s),

    h('section', {'aria-labelledby': 'h-done'},
      h('h2', {id: 'h-done'}, s.date === s.today ? 'Heute erfasst' : 'An diesem Tag erfasst'),
      units.length ? h('ul', {class: 'list'}, units.map(x => h('li', {},
        h('div', {class: 'grow'}, h('strong', {}, sessionTitle(x)), ' ', h('span', {class: 'muted'}, `${x.amount} Min.${x.time ? ' · ' + x.time : ''}`),
          x.details?.blocks?.length > 0 && h('div', {class: 'muted'}, x.details.blocks.map(b => `${b.exercise?.name ?? 'Übung'} · ${count(b.sets.filter(y => y.done).length, 'Satz', 'Sätze')}`).join(', ')),
          x.physio && h('div', {class: 'muted'}, painText(x.physio))),
        h('div', {class: 'row'},
          ctx.btn('Bearbeiten', () => ctx.openSheet('edit', {entryId: x.id}, `edit-${x.id}`), {class: 'small', 'data-key': `edit-${x.id}`, 'aria-label': `${sessionTitle(x)} bearbeiten`}),
          ctx.btn('Löschen', () => ctx.run(`del-${x.id}`, 'DELETE', {entryId: x.id}, {label: 'Gelöscht', toastOnError: true}),
            {class: 'danger small', 'data-key': `del-${x.id}`, 'aria-label': `${sessionTitle(x)} löschen`})))))
        : h('p', {class: 'empty'}, s.day.rest ? 'Heute Pause.' : 'Noch nichts erfasst.')));
}

function resumeCard(ctx, s, d) {
  const {h} = ctx;
  const sets = d.blocks.reduce((a, b) => a + b.sets.length, 0);
  const done = d.blocks.reduce((a, b) => a + b.sets.filter(x => x.done).length, 0);
  const kind = kindOf(settings(s), d);
  const next = d.blocks.find(b => b.sets.some(x => !x.done));
  return h('div', {class: 'resume', style: {'--tile': SPORT_COLOR[kind]}},
    h('span', {class: 'mini-art'}, sportArt(kind)),
    h('div', {class: 'grow'},
      h('span', {class: 'eyebrow'}, 'Training fortsetzen'),
      h('strong', {}, d.title || 'Ohne Titel'),
      h('div', {class: 'muted'}, `${count(d.blocks.length, 'Übung', 'Übungen')} · ${done}/${sets} Sätze${next ? ` · weiter mit ${next.exercise?.name ?? 'Übung'}` : ''}`),
      h('div', {class: 'bar', 'aria-hidden': 'true'}, h('span', {style: {width: `${sets ? (done / sets) * 100 : 0}%`}}))),
    ctx.btn([ctx.ico.play(18), 'Weiter'], () => ctx.go('session', {id: d.id}), {class: 'primary', 'data-key': `resume-${d.id}`, 'aria-label': `${d.title || 'Training'} fortsetzen`}));
}

/**
 * Week: a review after seven calendar days of use is separate from the automatic proposal after seven documented days.
 * Neither activates anything; the plan starts only after confirmation in the proposal sheet.
 */
function weekCards(ctx, s) {
  const {h, f} = ctx;
  const e = engineOf(ctx);
  if (!e || s.date !== s.today) return null;
  let wp, plan;
  try { wp = e.weekProposal(); plan = e.weekPlan(s.date)?.plan; } catch { return null; }
  const dates = wp?.recordedDates ?? [];
  const dismissed = ctx.ui.prefs.weekDismissed;
  // Review after seven calendar days comes from the engine (trainingReview); the proposal needs seven documented days.
  let review = null;
  try { review = typeof e.trainingReview === 'function' ? e.trainingReview() : null; } catch { review = null; }
  const out = [];
  if (review?.eligible && dismissed !== `review-${s.today}`) out.push(h('div', {class: 'card week-review', role: 'note'},
    h('span', {class: 'eyebrow'}, 'Wochenrückblick'),
    h('strong', {}, `${count(review?.sessions?.filter(x => x.date >= f.addDays(s.today, -7)).length ?? 0, 'Training', 'Trainings')} und ${count((review?.recordedDates ?? dates).filter(d => d >= f.addDays(s.today, -7)).length, 'dokumentierter Tag', 'dokumentierte Tage')} in den letzten 7 Tagen`),
    h('div', {class: 'row'}, ctx.btn('Woche ansehen', () => ctx.go('week'), {class: 'small', 'data-key': 'review-week'}),
      ctx.btn('Ausblenden', () => { ctx.ui.prefs.weekDismissed = `review-${s.today}`; ctx.ui.focusKey = 'heading'; ctx.render(); }, {class: 'ghost small', 'data-key': 'review-hide'}))));
  if (wp?.eligible && !plan && dismissed !== `proposal-${s.today}`) out.push(h('div', {class: 'card week-proposal', role: 'note'},
    h('span', {class: 'eyebrow'}, 'Wochenvorschlag'),
    h('strong', {}, 'Sieben Tage dokumentiert. Soll Pulse daraus eine Woche vorschlagen?'),
    h('p', {class: 'hint'}, 'Du prüfst jeden Tag. Nichts wird ohne deine Bestätigung aktiviert.'),
    h('div', {class: 'row'}, ctx.btn('Vorschlag ansehen', () => ctx.openSheet('weekProposal', {}, 'proposal-open'), {class: 'primary small', 'data-key': 'proposal-open'}),
      ctx.btn('Später', () => { ctx.ui.prefs.weekDismissed = `proposal-${s.today}`; ctx.ui.focusKey = 'heading'; ctx.render(); }, {class: 'ghost small', 'data-key': 'proposal-later'}))));
  return out.length ? h('section', {class: 'stack', 'aria-label': 'Woche'}, out) : null;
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
    ctx.btn(ctx.busy('discard') ? 'Wird verworfen …' : 'Verwerfen', async () => {
      if (ctx.busy('discard')) return;
      ctx.ui.pending.discard = {busy: true}; delete ctx.ui.errors.discard; ctx.render();
      const fm = ctx.form(`discard-${sessionId}`, () => ({cmd: ctx.f.uuid()}));
      const r = await engineOf(ctx).discardSession(sessionId, {id: fm.cmd});
      delete ctx.ui.pending.discard;
      if (!r.ok) { ctx.ui.errors.discard = ctx.f.errorText(r.code ?? 'STORAGE'); ctx.render(); return; }
      savingFor(ctx).delete(sessionId);
      delete ctx.ui.forms[`session-${sessionId}`]; ctx.dropForm(`ses-view-${sessionId}`); ctx.dropForm(`discard-${sessionId}`);
      ctx.ui.sheet = null; ctx.ui.history = []; ctx.go('move', {}, {replace: true});
      ctx.feedback(r, 'Entwurf verworfen');
    }, {class: 'danger full', 'data-key': 'discard-yes', disabled: ctx.busy('discard')}),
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

// ---------- Fußball und Ausdauer: schnell erfassen ----------
function sportQuickSheet(ctx, {sportId}) {
  const {h, f} = ctx;
  const s = ctx.snap();
  const sp = settings(s).sports.find(x => x.id === sportId);
  const formId = 'sportQuick';
  ctx.sheetForm(formId);
  const isToday = ctx.selectedDate() === ctx.today();
  const fm = ctx.form(formId, () => ({type: 'Training', minutes: sp?.kind === 'football' ? '90' : '', km: '', note: '', time: isToday ? f.nowTime() : '', entryId: f.uuid()}));
  if (!sp) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Sportart nicht gefunden'), ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  const football = sp.kind === 'football', endurance = sp.kind === 'endurance';
  const busy = ctx.busy(formId) || ctx.busy(`${formId}-rest`);
  const submit = async ev => {
    ev.preventDefault();
    for (const k of ['minutes', 'km']) delete ctx.ui.errors[`${formId}.${k}`];
    const minutes = f.parsePositiveInt(fm.minutes, 1440);
    let ok = true;
    if (minutes == null) { ctx.fieldError(`${formId}.minutes`, 'Ganze Minuten von 1 bis 1440.'); ok = false; }
    const km = fm.km.trim() ? f.parseDecimal(fm.km, {max: 1000}) : null;
    if (fm.km.trim() && km == null) { ctx.fieldError(`${formId}.km`, 'Kilometer mit Komma, zum Beispiel 5,2.'); ok = false; }
    if (!ok) { ctx.ui.focusKey = `${formId}.${minutes == null ? 'minutes' : 'km'}`; ctx.render(); return; }
    const date = ctx.confirmDate(formId); if (!date) return;
    const day = ctx.store.read(date);
    if (day.day.rest) {
      if (!fm.liftRest) { fm.askRest = true; ctx.render(); return; }
      const r = await ctx.run(`${formId}-rest`, 'REST', {rest: false}, {date, quiet: true});
      if (!r.ok) return;
    }
    // The entry contract has no distance or match field yet: both go into the note as plain text (documented gap).
    const note = [sp.name, football ? fm.type : null, km != null ? `${f.num(km)} km` : null, fm.note.trim()].filter(Boolean).join(' · ').slice(0, 500);
    ctx.run(formId, 'ADD', {entry: {id: fm.entryId, kind: 'sport', amount: minutes, time: fm.time || null, note}}, {date, label: 'Eingetragen', onOk: () => ctx.closeSheet()});
  };
  return h('form', {class: 'stack', onSubmit: submit, novalidate: true},
    h('div', {class: 'row'}, h('span', {class: 'mini-art', style: {'--tile': SPORT_COLOR[sp.kind]}}, sportArt(sp.kind)), h('h2', {id: 'sheet-title', class: 'grow', style: {margin: 0}}, sp.name)),
    ctx.dateChoice(formId),
    football && h('fieldset', {class: 'stack plain'}, h('legend', {class: 'field-legend'}, 'Art'),
      h('div', {class: 'seg'}, ['Training', 'Spiel'].map(t => h('button', {type: 'button', 'aria-pressed': String(fm.type === t), 'data-key': `fb-${t}`,
        onClick: () => { fm.type = t; ctx.ui.focusKey = `fb-${t}`; ctx.render(); }}, t)))),
    ctx.labeled('Dauer in Minuten', ctx.input(formId, 'minutes', {inputmode: 'numeric', 'data-autofocus': ''}), null, `${formId}.minutes`),
    endurance && ctx.labeled('Strecke in km', ctx.input(formId, 'km', {inputmode: 'decimal'}), 'Optional', `${formId}.km`),
    ctx.labeled('Uhrzeit', ctx.input(formId, 'time', {type: 'time'})),
    ctx.labeled('Notiz', ctx.input(formId, 'note', {maxlength: 300}), 'Optional'),
    fm.askRest && h('div', {class: 'banner past', role: 'alert'},
      h('span', {}, 'Dieser Tag ist als Pause markiert. Pause aufheben und speichern?'),
      ctx.btn('Pause aufheben', () => { fm.liftRest = true; fm.askRest = false; ctx.render(); }, {'data-key': 'lift-rest'})),
    ctx.errorFor(`${formId}-rest`), ctx.errorFor(formId),
    h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'sheet-save'}, busy ? 'Wird gespeichert …' : 'Speichern'),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

// ---------- Wochenvorschlag: prüfen, auswählen, bestätigen ----------
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
function weekProposalSheet(ctx) {
  const {h, f} = ctx;
  const e = engineOf(ctx);
  const s = ctx.snap();
  const formId = 'weekProposal';
  ctx.sheetForm(formId);
  const fm = ctx.form(formId, () => ({items: null, scope: 'week', cmd: f.uuid(), buildCmd: f.uuid()}));
  const wp = e?.weekProposal();
  const proposal = wp?.proposal;
  if (!wp?.eligible) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Wochenvorschlag'),
    h('p', {}, `Ein Vorschlag entsteht nach sieben dokumentierten Tagen. Bisher: ${wp?.recordedDates?.length ?? 0}.`),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  if (!proposal && !ctx.busy(formId) && !ctx.ui.errors[formId]) {
    queueMicrotask(async () => {
      ctx.ui.pending[formId] = {busy: true}; ctx.render();
      const r = await e.buildWeekProposal({id: fm.buildCmd});
      delete ctx.ui.pending[formId];
      if (!r.ok) ctx.ui.errors[formId] = f.errorText(r.code ?? 'STORAGE');
      ctx.ui.focusKey = 'sheet'; ctx.render();
    });
    return h('div', {class: 'stack', 'aria-busy': 'true'}, h('h2', {id: 'sheet-title'}, 'Wochenvorschlag'), h('p', {class: 'muted'}, 'Wird erstellt …'));
  }
  if (!proposal) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Wochenvorschlag'), ctx.errorFor(formId),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  fm.items ??= proposal.items.map(i => ({...i}));
  const m = settings(s);
  const selected = fm.items.filter(i => i.selected);
  const needsPhysio = selected.some(i => i.physio && !i.physioApproved);
  const hasPlan = !!e.weekPlan(s.today)?.plan;
  const toggle = (i, k) => { i[k] = !i[k]; if (k === 'selected' && !i.selected) i.physioApproved = false; ctx.ui.focusKey = `wp-${k}-${i.id}`; ctx.render(); };
  const activate = async () => {
    delete ctx.ui.errors[formId];
    if (!selected.length) { ctx.ui.errors[formId] = 'Wähle mindestens einen Tag.'; ctx.render(); return; }
    if (needsPhysio) { ctx.ui.errors[formId] = 'Bitte jede ausgewählte Physio-Einheit ausdrücklich freigeben.'; ctx.render(); return; }
    if (fm.scope === 'today') {
      // "Nur heute": nothing is activated; today's selected unit starts once.
      const wd = f.isoWeekday(s.today);
      const item = selected.find(i => i.weekday === wd && i.kind !== 'rest');
      if (!item) { ctx.ui.errors[formId] = `Für heute (${WD[wd - 1]}) ist nichts ausgewählt.`; ctx.render(); return; }
      ctx.ui.sheet = null;
      await startSession(ctx, s, {planned: item});
      return;
    }
    if (hasPlan && !fm.replace) { fm.replace = 'ask'; ctx.ui.focusKey = 'wp-replace'; ctx.render(); return; }
    ctx.ui.pending[formId] = {busy: true}; ctx.render();
    const r = await e.activateWeekPlan({proposalId: proposal.id, items: fm.items, effectiveFrom: s.today, replaceConfirmed: fm.replace === true}, {id: fm.cmd});
    delete ctx.ui.pending[formId];
    if (!r.ok) { ctx.ui.errors[formId] = f.errorText(r.code ?? 'STORAGE'); ctx.render(); return; }
    ctx.dropForm(formId); ctx.ui.sheet = null; ctx.ui.focusKey = 'heading';
    ctx.feedback(r, 'Wochenplan aktiv');
    ctx.render();
  };
  return h('div', {class: 'stack'},
    h('h2', {id: 'sheet-title'}, 'Deine Woche als Plan?'),
    h('p', {class: 'muted'}, 'Aus deinen letzten sieben dokumentierten Tagen. Physio und Spiele sind zunächst abgewählt. Es werden keine Werte erhöht.'),
    h('ul', {class: 'list wp-list'}, fm.items.map(i => h('li', {class: 'wp-item' + (i.selected ? ' on' : '')},
      h('label', {class: 'check grow'}, h('input', {type: 'checkbox', checked: i.selected, 'data-key': `wp-selected-${i.id}`, onChange: () => toggle(i, 'selected')}),
        h('span', {}, h('b', {}, `${WD[i.weekday - 1]} · ${i.title}`),
          h('small', {class: 'muted'}, i.kind === 'rest' ? ' Ruhetag' : i.physio ? ' Physio' : ` ${m.sports.find(x => x.id === i.sportId)?.name ?? ''}${i.blocks?.length ? ` · ${count(i.blocks.length, 'Übung', 'Übungen')}` : ''}`))),
      i.physio && i.selected && h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: !!i.physioApproved, 'data-key': `wp-physioApproved-${i.id}`,
        onChange: () => toggle(i, 'physioApproved')}), 'Physio-Routine so übernehmen')))),
    h('fieldset', {class: 'stack plain'}, h('legend', {class: 'field-legend'}, 'Wie übernehmen?'),
      h('div', {class: 'seg'}, [['today', 'Nur heute'], ['week', 'Ab jetzt jede Woche']].map(([v, l]) => h('button', {type: 'button', 'aria-pressed': String(fm.scope === v), 'data-key': `wp-scope-${v}`,
        onClick: () => { fm.scope = v; ctx.ui.focusKey = `wp-scope-${v}`; ctx.render(); }}, l)))),
    fm.replace === 'ask' && h('div', {class: 'banner past', role: 'alert'}, h('span', {}, 'Es gibt schon einen aktiven Wochenplan. Ersetzen?'),
      h('div', {class: 'row'}, ctx.btn('Ersetzen', () => { fm.replace = true; activate(); }, {class: 'danger', 'data-key': 'wp-replace'}),
        ctx.btn('Behalten', () => { fm.replace = null; ctx.render(); }, {'data-key': 'wp-keep'}))),
    ctx.errorFor(formId),
    h('button', {type: 'button', class: 'primary full', 'data-key': 'wp-confirm', disabled: ctx.busy(formId) || !selected.length, onClick: activate},
      ctx.busy(formId) ? 'Wird gespeichert …' : fm.scope === 'today' ? 'Heute so trainieren' : `Wochenplan aktivieren (${count(selected.length, 'Eintrag', 'Einträge')})`),
    ctx.btn('Nicht jetzt', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}

/** "Ansehen" for a planned unit: the exercises and set counts, without values. */
function planItemSheet(ctx, {occurrenceId}) {
  const {h} = ctx;
  const s = ctx.snap();
  const o = engineOf(ctx)?.weekPlan(s.date)?.occurrences.find(x => x.occurrenceId === occurrenceId);
  if (!o) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Nicht mehr geplant'), ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  return h('div', {class: 'stack'},
    h('h2', {id: 'sheet-title'}, o.title),
    o.blocks?.length ? h('ol', {class: 'plain-list'}, o.blocks.map(b => h('li', {}, `${b.exercise?.name ?? 'Übung'} · ${count(b.setCount ?? 1, 'Satz', 'Sätze')}`)))
      : h('p', {class: 'muted'}, 'Ohne Übungsliste.'),
    h('p', {class: 'hint'}, 'Geplant ist nicht erledigt. Erst ein abgeschlossenes Training zählt.'),
    ctx.btn([ctx.ico.play(18), 'Starten'], () => { ctx.ui.sheet = null; startSession(ctx, s, {planned: o}); }, {class: 'primary full', 'data-key': 'plan-start', disabled: s.day.rest}),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}

register({
  views: {move: moveView},
  sheets: {discard: discardSheet, physio: physioSheet, sportQuick: sportQuickSheet, weekProposal: weekProposalSheet, planItem: planItemSheet},
  cards: {movement: movementCard}
});
