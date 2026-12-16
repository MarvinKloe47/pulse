// Bewegung: Sport-Einheiten mit eigenen Übungen und Sätzen, optionale Physio, Vorlagen, Ruhetag.
// Contract 1.2: EXERCISE_SAVE, SESSION_SAVE, SESSION_FINISH (mode diary). No XP or minutes are computed here.
import {register} from './registry.js';
import {questTag, movementOn, restControls} from './views-core.js';
import {uuid as uid} from './format.js';

const METRICS = {
  kgReps: {label: 'Gewicht und Wiederholungen', fields: ['kg', 'reps']},
  reps: {label: 'Nur Wiederholungen', fields: ['reps']},
  holdSec: {label: 'Haltezeit in Sekunden', fields: ['seconds']},
  durationSec: {label: 'Dauer in Sekunden', fields: ['seconds']},
  distanceTime: {label: 'Distanz und Zeit', fields: ['metres', 'seconds']}
};
const FIELD = {kg: {label: 'kg', mode: 'decimal'}, reps: {label: 'Wdh.', mode: 'numeric'}, seconds: {label: 'Sek.', mode: 'numeric'}, metres: {label: 'Meter', mode: 'numeric'}};
const SIDES = [{v: '', l: 'Keine Seite'}, {v: 'left', l: 'Links'}, {v: 'right', l: 'Rechts'}, {v: 'both', l: 'Beide'}];
const PAIN = [['leftBefore', 'Links vorher'], ['rightBefore', 'Rechts vorher'], ['leftAfter', 'Links nachher'], ['rightAfter', 'Rechts nachher']];
const UNIT_KINDS = ['training', 'sport', 'physio'];

// ---------- helpers ----------
function settings(s) { return s.movement?.settings ?? {sports: [], physioEnabled: false, mode: 'diary'}; }
function latestTemplates(s) {
  const by = new Map();
  for (const t of s.movement?.templates ?? []) if (!by.has(t.id) || by.get(t.id).version < t.version) by.set(t.id, t);
  const m = settings(s);
  return [...by.values()].filter(t => t.physio ? m.physioEnabled : m.sports.some(sp => sp.id === t.sportId));
}
function sessionTitle(e) { return e.details?.title || e.note || ({training: 'Training', sport: 'Sport', physio: 'Physio'})[e.kind]; }
function emptySet(kind = 'work') { return {id: uid(), kind, done: false, kg: null, reps: null, seconds: null, metres: null}; }

/** Finished sessions of the last `days` days before and including `date`, newest first. Read-only. */
function recentSessions(ctx, date, days = 14) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const iso = ctx.f.addDays(date, -i);
    let s; try { s = ctx.store.read(iso); } catch { continue; }
    for (const e of s.day.entries) if (UNIT_KINDS.includes(e.kind) && e.details?.blocks) out.push({date: iso, entry: e});
  }
  return out;
}
/** Last completed values for an exercise before `date` (same exercise id), by set position. */
function lastValues(ctx, exerciseId, date, excludeId) {
  for (const {entry, date: d} of recentSessions(ctx, date, 60)) {
    if (entry.id === excludeId) continue;
    const b = entry.details.blocks.find(x => x.exerciseId === exerciseId);
    if (b) return {date: d, sets: b.sets.filter(x => x.done !== false)};
  }
  return null;
}
function setText(ctx, set, metric) {
  const f = ctx.f;
  const parts = [];
  if (set.kg != null) parts.push(`${f.num(set.kg)} kg`);
  if (set.reps != null) parts.push(`${set.reps} Wdh.`);
  if (set.metres != null) parts.push(`${f.num(set.metres)} m`);
  if (set.seconds != null) parts.push(`${set.seconds} Sek.`);
  return parts.join(' × ') || '—';
}

// ---------- Heute-Karte ----------
function movementCard(ctx, s) {
  if (!movementOn(s)) return null;
  const {h, f} = ctx;
  const m = settings(s);
  const units = s.day.entries.filter(e => UNIT_KINDS.includes(e.kind));
  const drafts = (s.movement?.drafts ?? []).filter(d => !d.date || d.date === s.date);
  const isFuture = s.date > s.today;
  return h('section', {class: 'card', 'aria-label': 'Bewegung', style: {'--accent': 'var(--move)'}},
    h('button', {type: 'button', class: 'card-open', 'data-key': 'open-move', 'aria-label': `Bewegung: ${f.num(s.day.minutes ?? 0)} Minuten. Details öffnen`,
      onClick: () => ctx.go('move')},
      h('div', {class: 'card-head'}, h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: 'var(--move)'}}), 'Bewegung'),
        questTag(ctx, s, 'movement')),
      h('div', {class: 'big-num', style: {marginTop: '8px'}}, `${f.num(s.day.minutes ?? 0)} Min.`),
      h('div', {class: 'muted'}, units.length ? units.map(e => `${sessionTitle(e)} · ${e.amount} Min.`).join(' · ') : s.day.rest ? 'Heute Pause' : 'Noch keine Einheit')),
    !isFuture && h('div', {class: 'stack', style: {marginTop: '10px'}},
      drafts.map(d => ctx.btn(`${d.physio ? 'Physio' : 'Training'} fortsetzen: ${d.title || 'Ohne Titel'}`, () => ctx.go('session', {id: d.id}),
        {class: 'move-btn full', 'data-key': `resume-${d.id}`})),
      h('div', {class: 'grid2'},
        m.sports.length > 0 && ctx.btn('Training starten', () => ctx.go('move'), {class: 'move-btn', 'data-key': 'move-start'}),
        m.physioEnabled && ctx.btn('Physio', () => ctx.openSheet('physio', {}, 'move-physio'), {class: 'water-btn', 'data-key': 'move-physio'})),
      restControls(ctx, s)));
}

// ---------- Was steht heute an? ----------
function moveView(ctx, s) {
  const {h, f} = ctx;
  const m = settings(s);
  const templates = latestTemplates(s);
  const drafts = (s.movement?.drafts ?? []).filter(d => !d.date || d.date === s.date);
  const recent = recentSessions(ctx, s.date, 8).filter(r => r.entry.details.physio ? m.physioEnabled : m.sports.some(sp => sp.id === r.entry.details.sportId));
  const units = s.day.entries.filter(e => UNIT_KINDS.includes(e.kind));
  return h('div', {class: 'stack'},
    ctx.header('Was steht heute an?', {sub: f.relativeDayLabel(s.date, s.today)}),
    ctx.dateBanner(s),
    drafts.length > 0 && h('section', {class: 'stack'}, h('h2', {}, 'Angefangen'),
      drafts.map(d => ctx.btn(`Fortsetzen: ${d.title || 'Ohne Titel'}`, () => ctx.go('session', {id: d.id}), {class: 'move-btn full', 'data-key': `resume-${d.id}`}))),
    templates.length > 0 && h('section', {class: 'stack'}, h('h2', {}, 'Vorlagen'),
      templates.map(t => ctx.btn(`${t.title} starten`, () => startSession(ctx, s, {template: t}), {class: 'move-btn full', 'data-key': `tpl-${t.id}`}))),
    recent.length > 0 && h('section', {class: 'stack'}, h('h2', {}, 'Zuletzt'),
      h('p', {class: 'hint'}, 'Startet eine neue Einheit mit denselben Übungen. Werte und Haken sind leer.'),
      recent.slice(0, 6).map(r => ctx.btn(`${sessionTitle(r.entry)} · ${f.relativeDayLabel(r.date, s.today)} wiederholen`,
        () => startSession(ctx, s, {from: r.entry}), {class: 'full', 'data-key': `again-${r.entry.id}`}))),
    h('section', {class: 'stack'}, h('h2', {}, 'Training starten'),
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(128px,100%),1fr))',gap:'10px'}},
      m.sports.map(sp => ctx.btn(sp.name, () => startSession(ctx, s, {sport: sp}), {class:'full',style:{background:'#ffad82',color:'#17171d',minHeight:'68px',overflowWrap:'anywhere'},'data-key': `new-${sp.id}`})),
      m.physioEnabled && ctx.btn('Physio mit Übungen', () => startSession(ctx, s, {physio: true}), {class:'full',style:{background:'#84daff',color:'#17171d',minHeight:'68px'},'data-key':'new-physio'})),
      h('h3',{},'Kurz erfassen'),
      m.physioEnabled && ctx.btn('Physio kurz notieren', () => ctx.openSheet('physio', {}, 'physio-quick'), {class: 'full', 'data-key': 'physio-quick'}),
      ctx.btn('Nur Dauer erfassen', () => ctx.openSheet('duration', {}, 'move-duration'), {class: 'full', 'data-key': 'move-duration'}),
      restControls(ctx, s)),
    ctx.errorFor('session-start'),
    h('h2', {}, 'Heute erfasst'),
    units.length ? h('ul', {class: 'list'}, units.map(e => h('li', {},
      h('div', {class: 'grow'}, h('strong', {}, sessionTitle(e)), ' ', h('span', {class: 'muted'}, `${e.amount} Min.${e.time ? ' · ' + e.time : ''}`),
        e.details?.blocks?.length > 0 && h('div', {class: 'muted'}, e.details.blocks.map(b => `${b.exercise?.name ?? 'Übung'} · ${b.sets.length} Sätze`).join(', ')),
        e.physio && h('div', {class: 'muted'}, painText(e.physio))),
      h('div', {class: 'row'},
        ctx.btn('Bearbeiten', () => ctx.openSheet('edit', {entryId: e.id}, `edit-${e.id}`), {'data-key': `edit-${e.id}`, 'aria-label': `${sessionTitle(e)} bearbeiten`}),
        ctx.btn('Löschen', () => ctx.run(`del-${e.id}`, 'DELETE', {entryId: e.id}, {label: 'Gelöscht', toastOnError: true}),
          {class: 'danger', 'data-key': `del-${e.id}`, 'aria-label': `${sessionTitle(e)} löschen`}))))) : h('p', {class: 'empty'}, s.day.rest ? 'Heute Pause.' : 'Noch nichts erfasst.'));
}

function painText(p) {
  if (!p) return '';
  const v = x => x == null ? '–' : String(x);
  const parts = [];
  if (p.sets != null || p.reps != null) parts.push(`${p.sets ?? '–'} × ${p.reps ?? '–'}`);
  parts.push(`Beschwerden L ${v(p.leftBefore)}→${v(p.leftAfter)}, R ${v(p.rightBefore)}→${v(p.rightAfter)}`);
  return parts.join(' · ');
}
export {painText};

async function startSession(ctx, s, {template, from, sport, physio}) {
  const m = settings(s);
  const base = template ?? from?.details ?? null;
  const isPhysio = !!(physio || base?.physio);
  const sportId = isPhysio ? null : (sport?.id ?? base?.sportId ?? m.sports[0]?.id ?? null);
  const blocks = (base?.blocks ?? []).map(b => ({
    id: uid(), exerciseId: b.exerciseId, exercise: b.exercise, side: b.side ?? null,
    sets: Array.from({length: Math.max(1, typeof b.sets === 'number' ? b.sets : b.sets?.length ?? 1)}, () => emptySet())
  }));
  const sp = m.sports.find(x => x.id === sportId);
  const session = {
    id: uid(), date: s.date, templateRef: template ? {id: template.id, version: template.version} : (from?.details?.templateRef ?? null),
    occurrenceId: null, sportId, physio: isPhysio, title: base?.title ?? (isPhysio ? 'Meine Physio' : sp?.kind === 'gym' ? '' : sp?.name ?? ''),
    type: isPhysio ? 'therapy' : sp?.kind === 'football' ? 'practice' : sp?.kind === 'gym' ? 'workout' : 'individual',
    startedAt: new Date().toISOString(), minutes: null, blocks,
    pain: isPhysio ? {leftBefore: null, rightBefore: null, leftAfter: null, rightAfter: null} : null, note: ''
  };
  const res = await ctx.run('session-start', 'SESSION_SAVE', {session}, {quiet: true, date: s.date});
  if (res.ok) ctx.go('session', {id: session.id});
}

// ---------- Einheit (Live-Ansicht) ----------
const saving = new Map(); // sessionId -> {timer, again}
function draftOf(ctx, s, id) {
  const key = `session-${id}`;
  if (ctx.ui.forms[key]) return ctx.ui.forms[key];
  const d = (s.movement?.drafts ?? []).find(x => x.id === id);
  if (!d) return null;
  ctx.ui.forms[key] = structuredClone(d);
  return ctx.ui.forms[key];
}
function persist(ctx, session, {now = false} = {}) {
  const st = saving.get(session.id) ?? {};
  saving.set(session.id, st);
  clearTimeout(st.timer);
  session._dirty = true;
  const go = async () => {
    if (ctx.busy(`draft-${session.id}`)) { st.again = true; return; }
    const res = await ctx.run(`draft-${session.id}`, 'SESSION_SAVE', {session: cleanSession(session)}, {quiet: true, date: session.date});
    if (res.ok && !st.again) session._dirty = false;
    if (st.again) { st.again = false; go(); }
  };
  if (now) go(); else st.timer = setTimeout(go, 700);
}

/** Strip UI-only helper fields (raw input text, flags) before sending a session to the store. */
function cleanSession(ses) {
  const out = {};
  for (const [k, v] of Object.entries(ses)) if (!k.startsWith('_')) out[k] = v;
  out.blocks = (ses.blocks ?? []).map(b => ({...b, sets: b.sets.map(({_raw, ...x}) => x)}));
  return structuredClone(out);
}

function sessionView(ctx, s, {id}) {
  const {h, f} = ctx;
  const ses = draftOf(ctx, s, id);
  if (!ses) {
    const done = s.day.entries.find(e => e.id === id);
    return h('div', {class: 'stack'}, ctx.header(done ? 'Einheit abgeschlossen' : 'Einheit nicht gefunden'),
      h('p', {}, done ? `${sessionTitle(done)} · ${done.amount} Min. ist gespeichert.` : 'Dieser Entwurf existiert nicht mehr.'),
      ctx.btn('Zu Heute', () => { ctx.ui.history = []; ctx.go('today', {}, {replace: true}); }, {class: 'primary full', 'data-key': 'to-today'}));
  }
  const m = settings(s);
  const sport = m.sports.find(x => x.id === ses.sportId);
  const change = (mutator, now = false) => { mutator(); persist(ctx, ses, {now}); ctx.render(); };
  const typing = (mutator) => { mutator(); persist(ctx, ses); };
  const savingNow = ctx.busy(`draft-${ses.id}`) || ses._dirty;
  const elapsed = Math.max(1, Math.round((Date.now() - Date.parse(ses.startedAt)) / 60000));
  return h('div', {class: 'stack'},
    ctx.header(ses.physio ? 'Physio' : sport?.name ?? 'Einheit', {sub: `${f.relativeDayLabel(ses.date ?? s.date, s.today)} · ${savingNow ? 'Entwurf wird gesichert …' : 'Entwurf gesichert'}`}),
    ctx.errorFor(`draft-${ses.id}`),
    ctx.labeled('Titel', h('input', {type: 'text', value: ses.title ?? '', maxlength: 60, 'data-key': `ses-title`, placeholder: ses.physio ? 'Zum Beispiel Schienbein-Routine' : 'Zum Beispiel Brusttraining',
      onInput: e => typing(() => { ses.title = e.target.value; })})),
    !ses.physio && m.sports.length > 1 && ctx.labeled('Sportart', h('select', {'data-key': 'ses-sport',
      onChange: e => change(() => { ses.sportId = e.target.value; })}, m.sports.map(sp => h('option', {value: sp.id, selected: sp.id === ses.sportId}, sp.name)))),
    ses.physio && painFields(ctx, ses, ['leftBefore', 'rightBefore'], 'Beschwerden vorher (0–10, leer = unbekannt)', typing),
    ses.blocks.length === 0 && h('p', {class: 'empty'}, 'Noch keine Übung. Füge eine eigene Übung hinzu oder trage nur die Dauer ein.'),
    ses.blocks.map((b, bi) => blockCard(ctx, s, ses, b, bi, change, typing)),
    ctx.btn('+ Übung hinzufügen', () => ctx.openSheet('exercise', {sessionId: ses.id}, 'ses-add-ex'), {class: 'full', 'data-key': 'ses-add-ex'}),
    ses.physio && painFields(ctx, ses, ['leftAfter', 'rightAfter'], 'Beschwerden nachher (0–10, leer = unbekannt)', typing),
    ctx.labeled('Notiz', (() => { const t = h('textarea', {'data-key': 'ses-note', maxlength: 500, onInput: e => typing(() => { ses.note = e.target.value; })}); t.value = ses.note ?? ''; return t; })(), 'Optional'),
    h('section', {class: 'card stack'},
      h('h2', {style: {marginTop: 0}}, 'Abschluss'),
      h('p', {class: 'muted'}, summary(ses)),
      ctx.labeled('Dauer in Minuten', h('input', {type: 'text', inputmode: 'numeric', 'data-key': 'ses-minutes', value: ses.minutes ?? '', placeholder: String(Math.min(elapsed, 1440)),
        'aria-invalid': ctx.ui.errors['ses-minutes'] ? 'true' : null, onInput: e => typing(() => { ses.minutes = e.target.value; })}),
        `Seit Start ${Math.min(elapsed, 1440)} Min. Bitte tatsächliche Dauer bestätigen.`, 'ses-minutes'),
      h('label', {class: 'check'}, h('input', {type: 'checkbox', 'data-key': 'ses-template', checked: !!ses._saveTemplate, onChange: e => { ses._saveTemplate = e.target.checked; }}),
        ses.templateRef ? 'Änderungen für nächste Einheiten übernehmen' : 'Als Vorlage sichern'),
      h('p', {class: 'hint'}, 'Eine Vorlage übernimmt Übungen, Reihenfolge und Messart, keine Werte oder Haken.'),
      ctx.errorFor(`finish-${ses.id}`),
      h('button', {type: 'button', class: 'primary full', 'data-key': 'ses-finish', disabled: ctx.busy(`finish-${ses.id}`), onClick: () => finish(ctx, s, ses, elapsed)}, 'Einheit abschließen'),
      ctx.btn('Später fortsetzen', () => { persist(ctx, ses, {now: true}); ctx.ui.history = []; ctx.go('today', {}, {replace: true}); }, {class: 'ghost full', 'data-key': 'ses-later'}),
      ctx.btn('Entwurf verwerfen', () => ctx.openSheet('discard', {sessionId: ses.id}, 'ses-discard'), {class: 'danger full', 'data-key': 'ses-discard'})));
}

function summary(ses) {
  const work = ses.blocks.reduce((a, b) => a + b.sets.filter(x => x.done && x.kind === 'work').length, 0);
  return `${ses.blocks.length} ${ses.blocks.length === 1 ? 'Übung' : 'Übungen'} · ${work} erledigte Arbeitssätze`;
}

function painFields(ctx, ses, keys, title, typing) {
  const {h, f} = ctx;
  return h('fieldset', {class: 'card stack', style: {border: 0, margin: 0}},
    h('legend', {class: 'sr'}, title), h('strong', {}, title),
    h('div', {class: 'grid2'}, keys.map(k => {
      const label = PAIN.find(p => p[0] === k)[1];
      const errKey = `pain-${k}`;
      return ctx.labeled(label, h('input', {type: 'text', inputmode: 'numeric', maxlength: 2, 'data-key': `pain-${k}`, value: ses._painRaw?.[k] ?? ses.pain?.[k] ?? '',
        'aria-invalid': ctx.ui.errors[errKey] ? 'true' : null,
        onInput: e => typing(() => {
          ses._painRaw = {...(ses._painRaw ?? {}), [k]: e.target.value};
          const r = f.parsePain(e.target.value);
          if (r.ok) { ses.pain[k] = r.value; delete ctx.ui.errors[errKey]; } else ctx.ui.errors[errKey] = '0 bis 10 oder leer';
        }),
        onBlur: () => ctx.render()}), null, errKey);
    })));
}

function blockCard(ctx, s, ses, b, bi, change, typing) {
  const {h, f} = ctx;
  const metric = METRICS[b.exercise?.metric] ? b.exercise.metric : 'reps';
  const fields = METRICS[metric].fields;
  const last = b.exerciseId ? lastValues(ctx, b.exerciseId, ses.date ?? s.date, ses.id) : null;
  const name = b.exercise?.name ?? 'Übung';
  return h('section', {class: 'card stack', 'aria-label': name},
    h('div', {class: 'card-head'},
      h('div', {}, h('h3', {}, `${bi + 1}. ${name}`),
        h('small', {}, [b.exercise?.equipment, METRICS[metric].label].filter(Boolean).join(' · '))),
      ses.blocks.length > 1 && h('div', {class: 'reorder'},
        ctx.btn('↑', () => change(() => { ses.blocks.splice(bi - 1, 0, ses.blocks.splice(bi, 1)[0]); ctx.ui.focusKey = `blk-${bi - 1 === 0 ? 'down' : 'up'}-${b.id}`; }), {'aria-label': `${name} nach oben`, disabled: bi === 0, 'data-key': `blk-up-${b.id}`}),
        ctx.btn('↓', () => change(() => { ses.blocks.splice(bi + 1, 0, ses.blocks.splice(bi, 1)[0]); ctx.ui.focusKey = `blk-${bi + 1 === ses.blocks.length - 1 ? 'up' : 'down'}-${b.id}`; }), {'aria-label': `${name} nach unten`, disabled: bi === ses.blocks.length - 1, 'data-key': `blk-down-${b.id}`}))),
    ses.physio && ctx.labeled('Seite', h('select', {'data-key': `side-${b.id}`, onChange: e => change(() => { b.side = e.target.value || null; })},
      SIDES.map(o => h('option', {value: o.v, selected: (b.side ?? '') === o.v}, o.l)))),
    last && h('p', {class: 'hint'}, `Letztes Mal (${f.formatDay(last.date, {weekday: false})}): ${last.sets.map(x => setText(ctx, x, metric)).join(' · ') || '—'}`),
    b.sets.map((set, si) => {
      const prev = last?.sets[si];
      const errKey = `set-${set.id}`;
      return h('div', {class: 'stack', style: {gap: '4px'}},
        h('div', {class: 'set-row' + (fields.length === 1 ? ' single' : ''), role: 'group', 'aria-label': `Satz ${si + 1}`},
          h('span', {class: 'n'}, set.kind === 'warmup' ? 'W' : String(si + 1)),
          fields.map(k => h('input', {type: 'text', inputmode: FIELD[k].mode, 'aria-label': `Satz ${si + 1} ${FIELD[k].label}`, placeholder: prev?.[k] != null ? String(prev[k]).replace('.', ',') : FIELD[k].label,
            value: set._raw?.[k] ?? (set[k] == null ? '' : String(set[k]).replace('.', ',')), 'data-key': `set-${set.id}-${k}`,
            onInput: e => typing(() => { set._raw = {...(set._raw ?? {}), [k]: e.target.value}; set[k] = parseField(f, k, e.target.value); if (set.done && !complete(set, fields)) set.done = false; })})),
          h('button', {type: 'button', class: 'set-done', 'aria-pressed': set.done ? 'true' : 'false', 'aria-label': `Satz ${si + 1} erledigt`, 'data-key': `done-${set.id}`,
            onClick: () => {
              if (!set.done && !complete(set, fields)) { ctx.ui.errors[errKey] = 'Bitte alle Werte gültig eintragen (kg ≥ 0, ganze Zahlen > 0).'; ctx.render(); return; }
              delete ctx.ui.errors[errKey];
              change(() => { set.done = !set.done; }, true);
            }}, ctx.icon.check())),
        ctx.ui.errors[errKey] && h('p', {class: 'err'}, ctx.ui.errors[errKey]),
        h('details', {}, h('summary',{style:{cursor:'pointer',minHeight:'44px',display:'flex',alignItems:'center',color:'#b4b4c2'}},set.kind==='warmup'?'Aufwärmsatz · Optionen ›':'Satzoptionen ›'),
          ctx.btn(set.kind === 'warmup' ? 'Arbeitssatz' : 'Aufwärmen', () => change(() => { set.kind = set.kind === 'warmup' ? 'work' : 'warmup'; }),
            {class: 'link', 'data-key': `kind-${set.id}`, 'aria-label': `Satz ${si + 1} ${set.kind === 'warmup' ? 'als Arbeitssatz' : 'als Aufwärmsatz'} markieren`}),
          ctx.btn('Löschen', () => change(() => { b.sets.splice(si, 1); }, true), {class: 'link', 'data-key': `del-set-${set.id}`, 'aria-label': `Satz ${si + 1} löschen`})));
    }),
    h('div', {style: {display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px'}},
      ctx.btn('+ Satz', () => change(() => { b.sets.push(emptySet()); }), {'data-key': `add-set-${b.id}`}),
      ctx.btn('Satz kopieren', () => change(() => {
        const src = b.sets[b.sets.length - 1];
        const n = emptySet(); if (src) for (const k of fields) n[k] = src[k];
        b.sets.push(n);
      }), {'data-key': `copy-set-${b.id}`})),
    ctx.btn('Übung entfernen', () => change(() => { ses.blocks.splice(bi, 1); }, true), {class: 'link', 'data-key': `rm-blk-${b.id}`, 'aria-label': `${name} aus der Einheit entfernen`}));
}

function parseField(f, k, text) {
  if (String(text).trim() === '') return null;
  if (k === 'kg') return f.parseDecimal(text, {allowZero: true, max: 9999});
  return f.parsePositiveInt(text, 99999);
}
function complete(set, fields) { return fields.every(k => set[k] != null); }

async function finish(ctx, s, ses, elapsed) {
  const key = `finish-${ses.id}`;
  if (Object.keys(ctx.ui.errors).some(k => k.startsWith('pain-') && ctx.ui.errors[k])) { ctx.ui.errors[key] = 'Bitte Beschwerden als 0 bis 10 eintragen oder leer lassen.'; ctx.render(); return; }
  const raw = ses.minutes == null || String(ses.minutes).trim() === '' ? String(Math.min(elapsed, 1440)) : String(ses.minutes);
  const minutes = ctx.f.parsePositiveInt(raw, 1440);
  delete ctx.ui.errors['ses-minutes'];
  if (minutes == null) { ctx.ui.errors['ses-minutes'] = 'Ganze Minuten von 1 bis 1440.'; ctx.render(); return; }
  const open = ses.blocks.some(b => b.sets.some(x => !x.done && Object.values(x._raw ?? {}).some(v => String(v).trim())));
  if (open && !ses._confirmOpen) { ses._confirmOpen = true; ctx.ui.errors[key] = 'Einige Sätze sind ausgefüllt, aber nicht abgehakt. Sie zählen nicht als ausgeführt. Nochmal tippen zum Abschließen.'; ctx.render(); return; }
  const day = ctx.store.read(ses.date ?? s.date);
  if (day.day.rest && !ses._liftRest) {
    ses._liftRest = true;
    ctx.ui.errors[key] = 'Dieser Tag ist als Pause markiert. Nochmal tippen hebt die Pause auf und speichert die Einheit.'; ctx.render(); return;
  }
  // flush the latest draft first so the core finishes exactly what is on screen
  clearTimeout(saving.get(ses.id)?.timer);
  const clean = {...cleanSession(ses), minutes};
  const saveTemplate = !!ses._saveTemplate;
  const r0 = await ctx.run(`draft-${ses.id}`, 'SESSION_SAVE', {session: clean}, {quiet: true, date: ses.date});
  if (!r0.ok) return;
  if (day.day.rest) { const r = await ctx.run(key, 'REST', {rest: false}, {quiet: true, date: ses.date}); if (!r.ok) return; }
  const res = await ctx.run(key, 'SESSION_FINISH', {sessionId: ses.id, minutes, saveTemplate},
    {date: ses.date, label: 'Einheit gespeichert'});
  if (res.ok) {
    delete ctx.ui.forms[`session-${ses.id}`];
    saving.delete(ses.id);
    ctx.ui.history = []; ctx.go('today', {}, {replace: true});
  }
}

// ---------- Übung hinzufügen (sheet) ----------
// Pulse starter library. No network request or health data transfer.
const catalog = [];
function group(area, lines) {
  for (const line of lines.trim().split('\n')) {
    const [name,equipment,aliases,metric='kgReps'] = line.split('|');
    catalog.push({name,area,equipment,aliases,metric});
  }
}
group('Brust', `
Butterfly|Maschine|pec deck chest fly fliegende
Bankdrücken|Langhantel|bench press
Bankdrücken|Kurzhanteln|dumbbell bench press
Schrägbankdrücken|Kurzhanteln|incline bench press
Schrägbankdrücken|Langhantel|incline bench press
Brustpresse|Maschine|chest press
Fliegende|Kurzhanteln|chest fly butterfly
Kabelzug-Flys|Kabelzug|crossover cable fly butterfly
Liegestütze|Körpergewicht|push ups pushups|reps
Dips|Barren|chest dips|reps`);
group('Beine', `
Beinpresse|Maschine|leg press
Beinstrecker|Maschine|leg extension
Beinbeuger sitzend|Maschine|leg curl
Beinbeuger liegend|Maschine|leg curl
Kniebeugen|Langhantel|back squat
Kniebeugen|Körpergewicht|squat|reps
Hackenschmidt-Kniebeuge|Maschine|hack squat
Frontkniebeuge|Langhantel|front squat
Goblet Squat|Kurzhantel|kniebeuge
Bulgarian Split Squat|Kurzhanteln|ausfallschritt
Ausfallschritte|Kurzhanteln|lunges
Hip Thrust|Langhantel|hüftheben gesäß po
Rumänisches Kreuzheben|Langhantel|rdl romanian deadlift
Wadenheben|Maschine|calf raise
Abduktion|Maschine|abduktoren
Adduktion|Maschine|adduktoren`);
group('Rücken', `
Latzug|Kabelzug|latziehen lat pulldown
Latzug eng|Kabelzug|lat pulldown
Klimmzüge|Klimmzugstange|pull ups pullups|reps
Rudern sitzend|Kabelzug|seated cable row
Rudern|Maschine|machine row
Rudern vorgebeugt|Langhantel|bent over row
Rudern einarmig|Kurzhantel|dumbbell row
T-Bar-Rudern|Maschine|t bar row
Kreuzheben|Langhantel|deadlift
Rückenstrecken|Bank|hyperextensions|reps
Überzüge|Kabelzug|pullover`);
group('Schultern', `
Schulterdrücken|Maschine|shoulder press
Schulterdrücken|Kurzhanteln|shoulder press
Military Press|Langhantel|overhead press
Seitheben|Kurzhanteln|lateral raise
Seitheben|Kabelzug|lateral raise
Frontheben|Kurzhanteln|front raise
Reverse Butterfly|Maschine|reverse pec deck rear delt
Face Pulls|Kabelzug|hintere schulter
Shrugs|Kurzhanteln|nackenheben`);
group('Arme', `
Bizepscurls|Kurzhanteln|biceps curls
Bizepscurls|SZ-Stange|ez curls
Hammercurls|Kurzhanteln|hammer curls bizeps
Preacher Curls|Maschine|scott curls bizeps
Trizepsdrücken|Kabelzug|pushdown triceps
Trizepsstrecken über Kopf|Kabelzug|overhead triceps extension
French Press|SZ-Stange|skull crusher trizeps
Trizeps-Kickbacks|Kurzhanteln|kick backs`);
group('Bauch', `
Unterarmstütz|Körpergewicht|plank core|holdSec
Seitstütz|Körpergewicht|side plank core|holdSec
Crunches|Matte|crunch|reps
Beinheben|Klimmzugstange|leg raise|reps
Bauchpresse|Maschine|ab crunch
Cable Crunch|Kabelzug|bauch
Russian Twist|Matte|rotation|reps
Sit-ups|Matte|situps|reps`);
const normalize = value => String(value??'').toLowerCase().replace(/ß/g,'ss').replace(/([aou])e/g,'$1').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[- ]/g,'');
const identity = x => [x.name,x.equipment,x.metric].map(normalize).join('|');
function choices(lib,area,query,physio) {
  const term = normalize(query);
  const muscle = catalog.find(x=>normalize(x.area)===term)?.area;
  const match = x => muscle ? normalize(x.area)===term : [x.name,x.area,x.equipment,x.aliases].some(v=>normalize(v).includes(term));
  const owned = new Map(lib.map(x=>[identity(x),x]));
  const results = lib.filter(x => (!area || area==='Meine' || x.area===area) && match(x));
  if(!physio && area!=='Meine') for(const x of catalog) {
    if((!area || x.area===area) && match(x)){
      const ex=owned.get(identity(x)) || x;
      if(!results.includes(ex))results.push(ex);
    }
  }
  return results;
}

function exerciseSheet(ctx, {sessionId}) {
  const {h, f} = ctx;
  const s = ctx.snap();
  const ses = draftOf(ctx, s, sessionId);
  const formId = 'exercise';
  ctx.sheetForm(formId);
  const fm = ctx.form(formId, () => ({q: '', name: '', equipment: '', area: '', metric: ses?.physio ? 'reps' : 'kgReps', exId: f.uuid()}));
  const lib = (s.movement?.exercises ?? []).filter(x => !x.archived);
  const list = choices(lib,fm.areaFilter,fm.q,ses?.physio);
  const limit = fm.limit || 8;
  const add = ex => {
    ses.blocks.push({id: uid(), exerciseId: ex.id, exercise: {name: ex.name, equipment: ex.equipment ?? '', metric: ex.metric, area: ex.area ?? ''}, side: null, sets: [emptySet()]});
    persist(ctx, ses, {now: true});
    ctx.closeSheet();
  };
  const create = async e => {
    e.preventDefault();
    delete ctx.ui.errors[`${formId}.name`];
    const name = fm.name.trim();
    if (!name) { ctx.fieldError(`${formId}.name`, 'Bitte einen Namen eingeben.'); ctx.render(); return; }
    const same = lib.find(x => x.name.toLowerCase() === name.toLowerCase() && (x.equipment ?? '').toLowerCase() === fm.equipment.trim().toLowerCase());
    if (same && !fm._forceNew) { fm._offer = same.id; ctx.render(); return; }
    const ex = {id: fm.exId, name, area: fm.area.trim(), equipment: fm.equipment.trim(), metric: fm.metric, archived: false};
    const res = await ctx.run(formId, 'EXERCISE_SAVE', ex, {quiet: true, date: ctx.today()});
    if (res.ok) add(ex);
  };
  const offer = fm._offer && lib.find(x => x.id === fm._offer);
  return h('div', {class: 'stack'},
    h('h2', {id: 'sheet-title'}, 'Übung hinzufügen'),
    ctx.btn(fm.custom ? 'Zurück zur Auswahl' : '+ Eigene Übung', () => {
      fm.custom = !fm.custom;
      if(fm.custom && !fm.name) fm.name = fm.q.trim().slice(0,50);
      ctx.ui.focusKey = fm.custom ? 'exercise.name' : 'exercise.q';ctx.render();
    },{class:'full', disabled:ctx.busy(formId)}),
    !fm.custom && [
      ctx.input(formId,'q',{type:'search',placeholder:'Übung oder Gerät suchen','aria-label':'Übung suchen', 'data-autofocus':'',onInput:()=>{fm.limit=8;ctx.ui.focusKey='exercise.q';ctx.render();}}),
      !ses.physio && h('div',{style:{display:'flex',gap:'6px',overflowX:'auto',padding:'3px'}},
        ['','Meine',...new Set(catalog.map(x=>x.area))].map(area=>ctx.btn(area||'Alle',()=>{
          fm.areaFilter=area;fm.limit=8;ctx.ui.focusKey='group-'+area;ctx.render();
        },{class:(fm.areaFilter||'')===area?'primary':'','aria-pressed':String((fm.areaFilter||'')===area),'data-key':'group-'+area,style:{flex:'none',minHeight:'44px'}}))),
      ctx.errorFor(formId),
      list.length ? list.slice(0,limit).map(x=>ctx.btn(
        h('span',{style:{display:'block',textAlign:'left'}},h('strong',{},x.name),
          h('span',{style:{display:'block',fontSize:'13px',fontWeight:'400'}},[x.area,x.equipment,METRICS[x.metric]?.label].filter(Boolean).join(' · '))),
        async ()=>{
          if(ctx.busy(formId))return;
          if(x.id)return add(x);
          const {name,area,equipment,metric}=x;
          fm.ids ??= {};
          const ex={name,area,equipment,metric,id:fm.ids[identity(x)]??=uid(),archived:false};
          const res=await ctx.run(formId,'EXERCISE_SAVE',ex,{quiet:true,date:ctx.today()});
          if(res.ok && ctx.ui.sheet?.params?.sessionId===sessionId)add(ex);
        },{class:'full',disabled:ctx.busy(formId),'data-key':'pick-'+(x.id||identity(x).replaceAll('|','-')),'aria-label':[x.name,x.equipment,'hinzufügen'].join(' ')}))
        : h('p',{class:'muted'},'Keine Treffer. Du kannst oben eine eigene Übung anlegen.'),
      list.length>limit && ctx.btn('Mehr anzeigen',()=>{fm.limit=limit+10;ctx.render();},{class:'full'})],
    fm.custom && [
    h('h3', {style: {marginTop: '8px'}}, 'Eigene Übung anlegen'),
    h('form', {class: 'stack', onSubmit: create, novalidate: true},
      ctx.labeled('Name', ctx.input(formId, 'name', {maxlength: 50, placeholder: ses?.physio ? 'Eigene Übung' : 'Zum Beispiel Butterfly', 'data-autofocus': lib.length ? null : ''}), null, `${formId}.name`),
      ctx.labeled('Gerät', ctx.input(formId, 'equipment', {maxlength: 40, placeholder: 'Optional, zum Beispiel Maschine 04'})),
      ctx.labeled('Muskelgruppe oder Bereich', ctx.input(formId, 'area', {maxlength: 40, placeholder: 'Optional'})),
      ctx.labeled('Messart', h('select', {'data-key': `${formId}.metric`, onChange: e => { fm.metric = e.target.value; }},
        Object.entries(METRICS).map(([k, v]) => h('option', {value: k, selected: fm.metric === k}, v.label)))),
      offer && h('div', {class: 'banner info', role: 'alert'}, h('span', {}, `„${offer.name}“ mit diesem Gerät gibt es schon.`),
        h('div', {class: 'row'}, ctx.btn('Vorhandene nehmen', () => add(offer), {'data-key': 'use-existing'}),
          ctx.btn('Trotzdem neu', () => { fm._forceNew = true; fm._offer = null; ctx.render(); }, {class: 'ghost', 'data-key': 'force-new'}))),
      ctx.errorFor(formId),
      h('button', {type: 'submit', class: 'primary full', 'data-key': 'ex-create', disabled: ctx.busy(formId)}, 'Anlegen und hinzufügen'),
      ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}))]);
}

function discardSheet(ctx, {sessionId}) {
  const {h} = ctx;
  return h('div', {class: 'stack'},
    h('h2', {id: 'sheet-title'}, 'Entwurf verwerfen?'),
    h('p', {}, 'Die Einheit wird nicht gespeichert und bringt keine XP. Abgeschlossene Einheiten bleiben unverändert.'),
    ctx.errorFor('discard'),
    ctx.btn('Verwerfen', async () => {
      clearTimeout(saving.get(sessionId)?.timer);
      const r = await ctx.run('discard', 'SESSION_STOP', {sessionId, status: 'discarded'}, {label: 'Entwurf verworfen'});
      if (r.ok) { delete ctx.ui.forms[`session-${sessionId}`]; ctx.ui.sheet = null; ctx.ui.history = []; ctx.go('today', {}, {replace: true}); }
    }, {class: 'danger full', 'data-key': 'discard-yes'}),
    ctx.btn('Weiter trainieren', () => ctx.closeSheet(), {class: 'primary full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}

// ---------- Physio kurz notieren (sheet) ----------
function physioSheet(ctx) {
  const {h, f} = ctx;
  const s = ctx.snap();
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
  views: {move: moveView, session: sessionView},
  sheets: {exercise: exerciseSheet, discard: discardSheet, physio: physioSheet},
  cards: {movement: movementCard}
});
