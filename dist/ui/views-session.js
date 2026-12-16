// Active training: compact exercise cards with set rows, animated check, optional automatic rest timer,
// three-dot menus and a finish sheet. Drafts are saved with SESSION_SAVE, finished with SESSION_FINISH.
// The UI never computes XP: the finish summary shows xpDelta from the store's answer.
import {register} from './registry.js';
import {exerciseArt} from './art.js';
import {METRICS, FIELD, DEFAULT_REST, settings, emptySet, lastValues, setText, prevText, draftOf, persist, cleanSession, savingFor, sessionTitle} from './training-shared.js';

const SIDES = [{v: '', l: 'Keine'}, {v: 'left', l: 'Links'}, {v: 'right', l: 'Rechts'}, {v: 'both', l: 'Beide'}];
const PAIN = [['leftBefore', 'Links vorher'], ['rightBefore', 'Rechts vorher'], ['leftAfter', 'Links nachher'], ['rightAfter', 'Rechts nachher']];
const REST_CHOICES = [0, 60, 90, 120, 180];

// ---------- clock and rest timer (DOM-only updates, no re-render per second) ----------
let ticker = null, tickCtx = null;
function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor(sec / 60) % 60, ss = sec % 60;
  return (hh ? `${hh}:${String(mm).padStart(2, '0')}` : String(mm)) + ':' + String(ss).padStart(2, '0');
}
function tick() {
  const ctx = tickCtx;
  if (!ctx || ctx.ui.disposed) { clearInterval(ticker); ticker = null; return; }
  const now = Date.now();
  for (const el of document.querySelectorAll('[data-tick-start]')) el.textContent = clock((now - Date.parse(el.dataset.tickStart)) / 1000);
  const r = ctx.ui.rest;
  if (r) {
    const left = (r.until - now) / 1000;
    if (left <= 0) {
      ctx.ui.rest = null;
      ctx.announce('Pause vorbei. Weiter geht’s.');
      try { navigator.vibrate?.(180); } catch {}
      ctx.render();
    } else {
      const t = document.querySelector('[data-rest-left]'); if (t) t.textContent = clock(Math.ceil(left));
      const b = document.querySelector('[data-rest-bar]'); if (b) b.style.width = `${(left / r.total) * 100}%`;
    }
  }
  if (!r && !document.querySelector('[data-tick-start]')) { clearInterval(ticker); ticker = null; }
}
function ensureTicker(ctx) { tickCtx = ctx; if (!ticker) ticker = setInterval(tick, 1000); queueMicrotask(tick); }
function startRest(ctx, seconds, label) {
  if (!seconds) return;
  ctx.ui.rest = {until: Date.now() + seconds * 1000, total: seconds, label};
  ensureTicker(ctx);
}

function restBar(ctx) {
  const {h} = ctx;
  const r = ctx.ui.rest;
  if (!r) return null;
  const left = Math.max(0, Math.ceil((r.until - Date.now()) / 1000));
  const shift = d => { r.until += d * 1000; r.total = Math.max(r.total + (d > 0 ? d : 0), 1); if (r.until <= Date.now()) ctx.ui.rest = null; ctx.render(); };
  return h('div', {class: 'rest-bar', role: 'timer', 'aria-label': `Pause ${r.label ? 'nach ' + r.label : ''}`},
    h('div', {class: 'rest-track', 'aria-hidden': 'true'}, h('span', {'data-rest-bar': '', style: {width: `${(left / r.total) * 100}%`}})),
    h('div', {class: 'rest-row'},
      h('span', {class: 'rest-time'}, ctx.ico.timer(20), h('b', {'data-rest-left': '', class: 'num'}, clock(left))),
      ctx.btn('−15', () => shift(-15), {class: 'small', 'data-key': 'rest-minus', 'aria-label': 'Pause 15 Sekunden kürzer'}),
      ctx.btn('+15', () => shift(15), {class: 'small', 'data-key': 'rest-plus', 'aria-label': 'Pause 15 Sekunden länger'}),
      ctx.btn('Weiter', () => { ctx.ui.rest = null; ctx.render(); }, {class: 'primary small', 'data-key': 'rest-skip', 'aria-label': 'Pause überspringen'})));
}

// ---------- session view ----------
function stats(ses) {
  const all = ses.blocks.flatMap(b => b.sets);
  const done = all.filter(x => x.done);
  const volume = ses.blocks.reduce((a, b) => a + b.sets.filter(x => x.done && x.kind === 'work' && x.kg != null && x.reps != null).reduce((v, x) => v + Number(x.kg) * x.reps, 0), 0);
  return {sets: all.length, done: done.length, work: done.filter(x => x.kind === 'work').length, volume: Math.round(volume)};
}
function elapsedMin(ses) { return Math.min(1440, Math.max(1, Math.round((Date.now() - Date.parse(ses.startedAt)) / 60000))); }

function sessionView(ctx, s, {id}) {
  const {h, f} = ctx;
  const ses = draftOf(ctx, s, id);
  if (!ses) {
    const done = s.day.entries.find(e => e.id === id);
    return h('div', {class: 'stack'}, ctx.header(done ? 'Training abgeschlossen' : 'Training nicht gefunden'),
      h('p', {}, done ? `${sessionTitle(done)} · ${done.amount} Min. ist gespeichert.` : 'Dieser Entwurf existiert nicht mehr.'),
      ctx.btn('Zum Training', () => { ctx.ui.history = []; ctx.go('move', {}, {replace: true}); }, {class: 'primary full', 'data-key': 'to-move'}));
  }
  const m = settings(s);
  const sport = m.sports.find(x => x.id === ses.sportId);
  // Taps (check, add set, warm-up) save at once; typing is debounced.
  const change = (mutator, now = true) => { mutator(); persist(ctx, ses, {now}); ctx.render(); };
  const typing = mutator => { mutator(); persist(ctx, ses); };
  const saving = ctx.busy(`draft-${ses.id}`) || ses._dirty;
  const st = stats(ses);
  if (ses.startedAt) ensureTicker(ctx);
  const later = () => { persist(ctx, ses, {now: true}); ctx.ui.history = []; ctx.go('move', {}, {replace: true}); };
  return h('div', {class: 'stack session'},
    h('div', {class: 'ses-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Später fortsetzen', 'data-key': 'ses-later', onClick: later}, ctx.icon.back()),
      h('div', {class: 'grow ses-title'},
        h('h1', {class: 'sr', tabindex: '-1', 'data-key': 'heading'}, ses.title || (ses.physio ? 'Physio' : sport?.name ?? 'Training')),
        h('input', {type: 'text', class: 'title-input', value: ses.title ?? '', maxlength: 60, 'data-key': 'ses-title', 'aria-label': 'Titel des Trainings',
          placeholder: ses.physio ? 'Physio benennen' : sport?.kind === 'gym' ? 'Training benennen' : sport?.name ?? 'Titel',
          onInput: e => typing(() => { ses.title = e.target.value; })})),
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Weitere Aktionen für das Training', 'data-key': 'ses-menu',
        onClick: () => ctx.openSheet('sesMenu', {sessionId: ses.id}, 'ses-menu')}, ctx.ico.dots())),
    h('div', {class: 'ses-meta'},
      h('span', {class: 'pill'}, ctx.ico.timer(18), h('span', {class: 'num', 'data-tick-start': ses.startedAt}, ses.startedAt ? clock((Date.now() - Date.parse(ses.startedAt)) / 1000) : '–')),
      h('span', {class: 'pill'}, `${st.done}/${st.sets} Sätze`),
      st.volume > 0 && h('span', {class: 'pill'}, `${f.num(st.volume)} kg`),
      h('span', {class: 'muted save-state', role: 'status'}, saving ? 'Wird gesichert …' : 'Gesichert')),
    h('div', {class: 'bar ses-progress', role: 'progressbar', 'aria-label': 'Erledigte Sätze', 'aria-valuemin': 0, 'aria-valuemax': st.sets, 'aria-valuenow': st.done,
      style: {'--accent': 'var(--level)'}}, h('span', {'data-bar': `ses-${ses.id}`, style: {width: `${st.sets ? (st.done / st.sets) * 100 : 0}%`}})),
    ctx.errorFor(`draft-${ses.id}`),
    ses.physio && painFields(ctx, ses, ['leftBefore', 'rightBefore'], 'Beschwerden vorher', typing),
    ses.blocks.length === 0 && h('div', {class: 'empty-ses'},
      h('span', {class: 'pip-wrap'}, ctx.pip({size: 72})),
      h('strong', {}, 'Los geht’s!'),
      h('p', {class: 'muted'}, 'Füge Übungen aus der Bibliothek hinzu oder lege eigene an.')),
    ses.blocks.map((b, bi) => blockCard(ctx, s, ses, b, bi, change, typing)),
    h('button', {type: 'button', class: 'add-ex', 'data-key': 'ses-add-ex', onClick: () => ctx.openSheet('exercise', {sessionId: ses.id}, 'ses-add-ex')},
      ctx.ico.plus(20), ses.blocks.length ? 'Übungen hinzufügen' : 'Übungen auswählen'),
    ses.physio && painFields(ctx, ses, ['leftAfter', 'rightAfter'], 'Beschwerden nachher', typing),
    h('button', {type: 'button', class: 'primary full finish-btn', 'data-key': 'ses-finish',
      onClick: () => ctx.openSheet('finish', {sessionId: ses.id}, 'ses-finish')}, ctx.ico.check(20), 'Training beenden'),
    restBar(ctx));
}

function painFields(ctx, ses, keys, title, typing) {
  const {h, f} = ctx;
  return h('fieldset', {class: 'card pain'},
    h('legend', {class: 'sr'}, `${title} (0–10, leer = unbekannt)`),
    h('div', {class: 'row', style: {justifyContent: 'space-between'}}, h('strong', {}, title), h('small', {}, '0–10 · leer = unbekannt')),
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
  const collapsed = ctx.form('ses-collapse');
  const open = !collapsed[b.id];
  const done = b.sets.filter(x => x.done).length;
  const allDone = b.sets.length > 0 && done === b.sets.length;
  const sub = last ? `Zuletzt: ${last.sets.slice(0, 3).map(x => setText(f, x)).join(' · ') || '—'}` : [b.exercise?.equipment, METRICS[metric].short].filter(Boolean).join(' · ');
  const rest = b.pause ?? DEFAULT_REST;
  return h('section', {class: 'ex-card' + (allDone ? ' complete' : ''), 'aria-label': name},
    h('div', {class: 'ex-head'},
      h('button', {type: 'button', class: 'ex-toggle', 'aria-expanded': String(open), 'data-key': `blk-toggle-${b.id}`,
        'aria-label': `${name}, ${done} von ${b.sets.length} Sätzen erledigt. ${open ? 'Einklappen' : 'Aufklappen'}`,
        onClick: () => { collapsed[b.id] = open; ctx.render(); }},
        exerciseArt(b.exercise?.area, {size: 44}),
        h('span', {class: 'grow'}, h('span', {class: 'ex-name'}, name),
          h('span', {class: 'ex-sub'}, open ? sub : `${done}/${b.sets.length} Sätze${allDone ? ' · fertig' : ''}`)),
        h('span', {class: 'chev', 'aria-hidden': 'true'}, ctx.ico.chevron())),
      h('button', {type: 'button', class: 'ghost icon-btn', 'data-key': `blk-menu-${b.id}`, 'aria-label': `Weitere Aktionen für ${name}`,
        onClick: () => ctx.openSheet('blockMenu', {sessionId: ses.id, blockId: b.id}, `blk-menu-${b.id}`)}, ctx.ico.dots())),
    open && h('div', {class: 'ex-body'},
      (b.side || rest !== DEFAULT_REST) && h('div', {class: 'chips'},
        b.side && h('span', {class: 'tag'}, `Seite: ${SIDES.find(x => x.v === b.side)?.l}`),
        h('span', {class: 'tag'}, rest ? `Pause ${clock(rest)}` : 'Pausentimer aus')),
      h('div', {class: 'set-grid' + (fields.length === 1 ? ' single' : ''), 'aria-hidden': 'true'},
        h('span', {}, 'Satz'), h('span', {class: 'prev'}, 'Vorher'), fields.map(k => h('span', {}, FIELD[k].label)), h('span', {}, '✓')),
      b.sets.map((set, si) => setRow(ctx, ses, b, set, si, fields, last, change, typing)),
      h('button', {type: 'button', class: 'add-set', 'data-key': `add-set-${b.id}`, onClick: () => change(() => {
        const src = b.sets[b.sets.length - 1];
        const n = emptySet(); if (src) for (const k of fields) n[k] = src[k];
        b.sets.push(n); ctx.ui.focusKey = `set-${n.id}-${fields[0]}`;
      })}, ctx.ico.plus(18), 'Satz')));
}

function setRow(ctx, ses, b, set, si, fields, last, change, typing) {
  const {h, f} = ctx;
  const prev = last?.sets[si];
  const errKey = `set-${set.id}`;
  const work = b.sets.slice(0, si + 1).filter(x => x.kind !== 'warmup').length;
  const label = set.kind === 'warmup' ? 'Aufwärmsatz' : `Satz ${work}`;
  const check = () => {
    if (!set.done) {
      // Empty fields take last time's values, like a tap on the placeholder.
      for (const k of fields) if (set[k] == null && prev?.[k] != null) { set[k] = prev[k]; set._raw = {...(set._raw ?? {}), [k]: String(prev[k]).replace('.', ',')}; }
      if (!fields.every(k => set[k] != null)) { ctx.ui.errors[errKey] = 'Bitte alle Werte gültig eintragen (kg ≥ 0, ganze Zahlen über 0).'; ctx.ui.focusKey = `done-${set.id}`; ctx.render(); return; }
    }
    delete ctx.ui.errors[errKey];
    const nowDone = !set.done;
    change(() => { set.done = nowDone; ctx.ui.focusKey = `done-${set.id}`; ctx.ui.justDone = nowDone ? set.id : null; }, true);
    // the check animation plays for this one render only
    setTimeout(() => { if (ctx.ui.justDone === set.id) ctx.ui.justDone = null; }, 700);
    if (nowDone && set.kind !== 'warmup' && ctx.ui.prefs.restAuto !== false) startRest(ctx, b.pause ?? DEFAULT_REST, b.exercise?.name);
    if (nowDone) ctx.announce(`${label} erledigt`);
  };
  return h('div', {class: 'set-wrap'},
    h('div', {class: 'set-grid row-set' + (fields.length === 1 ? ' single' : '') + (set.done ? ' done' : '') + (ctx.ui.justDone === set.id ? ' just' : ''), role: 'group', 'aria-label': label},
      h('button', {type: 'button', class: 'set-n' + (set.kind === 'warmup' ? ' warm' : ''), 'data-key': `kind-${set.id}`,
        'aria-label': `${label}. Tippen für ${set.kind === 'warmup' ? 'Arbeitssatz' : 'Aufwärmsatz'}`,
        onClick: () => change(() => { set.kind = set.kind === 'warmup' ? 'work' : 'warmup'; ctx.ui.focusKey = `kind-${set.id}`; })}, set.kind === 'warmup' ? 'W' : String(work)),
      h('span', {class: 'prev', 'aria-hidden': 'true'}, prev ? prevText(f, prev) : '—'),
      fields.map(k => h('input', {type: 'text', inputmode: FIELD[k].mode, enterkeyhint: 'next', 'aria-label': `${label} ${FIELD[k].label}`,
        placeholder: prev?.[k] != null ? String(prev[k]).replace('.', ',') : '–', autocomplete: 'off',
        value: set._raw?.[k] ?? (set[k] == null ? '' : String(set[k]).replace('.', ',')), 'data-key': `set-${set.id}-${k}`,
        'aria-invalid': ctx.ui.errors[errKey] && set[k] == null ? 'true' : null,
        onInput: e => typing(() => { set._raw = {...(set._raw ?? {}), [k]: e.target.value}; set[k] = parseField(f, k, e.target.value); if (set.done && !fields.every(x => set[x] != null)) set.done = false; })})),
      h('button', {type: 'button', class: 'set-done', 'aria-pressed': String(set.done), 'aria-label': `${label} erledigt`, 'data-key': `done-${set.id}`, onClick: check},
        ctx.ico.check(20))),
    ctx.ui.errors[errKey] && h('p', {class: 'err', role: 'alert'}, ctx.ui.errors[errKey]));
}

function parseField(f, k, text) {
  if (String(text).trim() === '') return null;
  if (k === 'kg') { const v = f.parseDecimal(text, {allowZero: true, max: 9999}); return v == null ? null : String(v); }
  return f.parsePositiveInt(text, 99999);
}

// ---------- three-dot menus ----------
function blockMenuSheet(ctx, {sessionId, blockId}) {
  const {h} = ctx;
  const s = ctx.snap();
  const ses = draftOf(ctx, s, sessionId);
  const bi = ses?.blocks.findIndex(x => x.id === blockId) ?? -1;
  const b = ses?.blocks[bi];
  if (!b) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Übung nicht gefunden'), ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  const name = b.exercise?.name ?? 'Übung';
  const act = (mutator, {close = true, focus} = {}) => {
    mutator(); persist(ctx, ses, {now: true});
    if (close) { ctx.closeSheet(); if (focus) { ctx.ui.focusKey = focus; ctx.render(); } } else ctx.render();
  };
  const rest = b.pause ?? DEFAULT_REST;
  return h('div', {class: 'stack menu'},
    h('div', {class: 'row'}, exerciseArt(b.exercise?.area, {size: 44}), h('h2', {id: 'sheet-title', class: 'grow', style: {margin: 0}}, name)),
    h('div', {class: 'grid2'},
      ctx.btn('Nach oben', () => act(() => { ses.blocks.splice(bi - 1, 0, ses.blocks.splice(bi, 1)[0]); }, {focus: `blk-menu-${b.id}`}),
        {disabled: bi === 0, 'data-key': `blk-up-${b.id}`, 'data-autofocus': bi > 0 ? '' : null}),
      ctx.btn('Nach unten', () => act(() => { ses.blocks.splice(bi + 1, 0, ses.blocks.splice(bi, 1)[0]); }, {focus: `blk-menu-${b.id}`}),
        {disabled: bi === ses.blocks.length - 1, 'data-key': `blk-down-${b.id}`, 'data-autofocus': bi === 0 ? '' : null})),
    h('fieldset', {class: 'stack plain'},
      h('legend', {class: 'field-legend'}, 'Pause nach jedem Arbeitssatz'),
      h('div', {class: 'seg'}, REST_CHOICES.map(sec => h('button', {type: 'button', 'aria-pressed': String(rest === sec), 'data-key': `rest-${sec}`,
        onClick: () => act(() => { b.pause = sec; }, {close: false})}, sec ? clock(sec) : 'Aus')))),
    ses.physio && h('fieldset', {class: 'stack plain'},
      h('legend', {class: 'field-legend'}, 'Seite'),
      h('div', {class: 'seg'}, SIDES.map(o => h('button', {type: 'button', 'aria-pressed': String((b.side ?? '') === o.v), 'data-key': `side-${b.id}-${o.v || 'none'}`,
        onClick: () => act(() => { b.side = o.v || null; }, {close: false})}, o.l)))),
    ctx.btn('Letzten Satz löschen', () => act(() => { b.sets.pop(); }, {close: false}), {class: 'full', disabled: !b.sets.length, 'data-key': `del-last-set-${b.id}`}),
    ctx.btn('Übung entfernen', () => act(() => { ses.blocks.splice(bi, 1); }, {focus: 'ses-add-ex'}), {class: 'danger full', 'data-key': `rm-blk-${b.id}`}),
    ctx.btn('Fertig', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

function sessionMenuSheet(ctx, {sessionId}) {
  const {h} = ctx;
  const s = ctx.snap();
  const ses = draftOf(ctx, s, sessionId);
  if (!ses) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Training nicht gefunden'), ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  const m = settings(s);
  const note = h('textarea', {'data-key': 'ses-note', maxlength: 500, onInput: e => { ses.note = e.target.value; persist(ctx, ses); }});
  note.value = ses.note ?? '';
  return h('div', {class: 'stack menu'},
    h('h2', {id: 'sheet-title'}, 'Training'),
    !ses.physio && m.sports.length > 1 && ctx.labeled('Sportart', h('select', {'data-key': 'ses-sport',
      onChange: e => { ses.sportId = e.target.value; persist(ctx, ses, {now: true}); ctx.render(); }}, m.sports.map(sp => h('option', {value: sp.id, selected: sp.id === ses.sportId}, sp.name)))),
    ctx.labeled('Notiz', note, 'Optional'),
    h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: ctx.ui.prefs.restAuto !== false, 'data-key': 'rest-auto',
      onChange: e => { ctx.ui.prefs.restAuto = e.target.checked; if (!e.target.checked) ctx.ui.rest = null; ctx.render(); }}), 'Pausentimer automatisch starten'),
    ctx.btn('Später fortsetzen', () => { persist(ctx, ses, {now: true}); ctx.ui.sheet = null; ctx.ui.history = []; ctx.go('move', {}, {replace: true}); }, {class: 'full', 'data-key': 'ses-later-menu'}),
    ctx.btn('Training verwerfen', () => ctx.openSheet('discard', {sessionId: ses.id}, 'ses-menu'), {class: 'danger full', 'data-key': 'ses-discard'}),
    ctx.btn('Fertig', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}

// ---------- finish ----------
function finishSheet(ctx, {sessionId}) {
  const {h, f} = ctx;
  const s = ctx.snap();
  const ses = draftOf(ctx, s, sessionId);
  if (!ses) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Training nicht gefunden'), ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
  const m = settings(s);
  const sport = m.sports.find(x => x.id === ses.sportId);
  const st = stats(ses);
  const key = `finish-${ses.id}`;
  const elapsed = elapsedMin(ses);
  if (ses._finishMinutes == null) ses._finishMinutes = String(ses.minutes ?? elapsed);
  if (ses._finishTitle == null) ses._finishTitle = ses.title || (ses.physio ? 'Physio' : sport?.name ?? '');
  return h('div', {class: 'stack finish'},
    h('div', {class: 'row'}, ctx.pip({size: 56}), h('div', {class: 'grow'}, h('h2', {id: 'sheet-title', style: {margin: 0}}, 'Training beenden?'),
      h('p', {class: 'muted', style: {margin: 0}}, 'Prüfe kurz die Dauer, dann speichern.'))),
    h('div', {class: 'stat-row'},
      [[`${ses.blocks.length}`, ses.blocks.length === 1 ? 'Übung' : 'Übungen'], [`${st.done}/${st.sets}`, 'Sätze'], st.volume > 0 ? [f.num(st.volume), 'kg Volumen'] : null]
        .filter(Boolean).map(([v, l]) => h('span', {class: 'stat'}, h('b', {class: 'num'}, v), h('small', {}, l)))),
    ctx.labeled('Titel', h('input', {type: 'text', maxlength: 60, value: ses._finishTitle, 'data-key': 'ses-finish-title', onInput: e => { ses._finishTitle = e.target.value; }})),
    ctx.labeled('Dauer in Minuten', h('input', {type: 'text', inputmode: 'numeric', 'data-key': 'ses-minutes', value: ses._finishMinutes,
      'aria-invalid': ctx.ui.errors['ses-minutes'] ? 'true' : null, onInput: e => { ses._finishMinutes = e.target.value; }}),
      `Seit Start ${elapsed} Min. Bitte tatsächliche Dauer bestätigen.`, 'ses-minutes'),
    h('label', {class: 'check'}, h('input', {type: 'checkbox', 'data-key': 'ses-template', checked: !!ses._saveTemplate, onChange: e => { ses._saveTemplate = e.target.checked; }}),
      ses.templateRef ? 'Änderungen für nächste Einheiten übernehmen' : 'Als Vorlage sichern'),
    h('p', {class: 'hint'}, 'Eine Vorlage übernimmt Übungen, Reihenfolge, Pausen und Messart, keine Werte oder Haken.'),
    ctx.errorFor(key),
    h('button', {type: 'button', class: 'primary full', 'data-key': 'ses-finish-confirm', 'data-autofocus': '', disabled: ctx.busy(key) || ctx.busy(`draft-${ses.id}`),
      onClick: () => finish(ctx, s, ses, elapsed)}, ctx.busy(key) ? 'Wird gespeichert …' : 'Training speichern'),
    ctx.btn('Weiter trainieren', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

async function finish(ctx, s, ses, elapsed) {
  const key = `finish-${ses.id}`;
  const f = ctx.f;
  if (Object.keys(ctx.ui.errors).some(k => k.startsWith('pain-') && ctx.ui.errors[k])) { ctx.ui.errors[key] = 'Bitte Beschwerden als 0 bis 10 eintragen oder leer lassen.'; ctx.render(); return; }
  const minutes = f.parsePositiveInt(String(ses._finishMinutes ?? '').trim() || String(elapsed), 1440);
  delete ctx.ui.errors['ses-minutes']; delete ctx.ui.errors[key];
  if (minutes == null) { ctx.ui.errors['ses-minutes'] = 'Ganze Minuten von 1 bis 1440.'; ctx.render(); return; }
  const title = String(ses._finishTitle ?? '').trim();
  if (!title) { ctx.ui.errors[key] = 'Bitte einen Titel eingeben.'; ctx.render(); return; }
  const open = ses.blocks.some(b => b.sets.some(x => !x.done && (['kg', 'reps', 'seconds', 'metres'].some(k => x[k] != null) || Object.values(x._raw ?? {}).some(v => String(v).trim()))));
  if (open && !ses._confirmOpen) { ses._confirmOpen = true; ctx.ui.errors[key] = 'Einige Sätze sind ausgefüllt, aber nicht abgehakt. Sie zählen nicht als ausgeführt. Nochmal tippen zum Speichern.'; ctx.render(); return; }
  const day = ctx.store.read(ses.date ?? s.date);
  if (day.day.rest && !ses._liftRest) { ses._liftRest = true; ctx.ui.errors[key] = 'Dieser Tag ist als Pause markiert. Nochmal tippen hebt die Pause auf und speichert das Training.'; ctx.render(); return; }
  clearTimeout(savingFor(ctx).get(ses.id)?.timer);
  ses.title = title;
  const clean = {...cleanSession(ses), minutes};
  const ref = ses.templateRef;
  const versions = (ctx.todaySnap().movement.templates ?? []).filter(t => t.id === ref?.id);
  const saveTemplate = ses._saveTemplate ? {id: ref?.id ?? f.uuid(), version: Math.max(0, ...versions.map(t => t.version)) + 1, title, sportId: ses.sportId, physio: ses.physio, confirmedPhysio: ses.physio} : null;
  const r0 = await ctx.run(`draft-${ses.id}`, 'SESSION_SAVE', {session: clean}, {quiet: true, date: ses.date});
  if (!r0.ok) { ctx.ui.errors[key] = ctx.ui.errors[`draft-${ses.id}`]; ctx.render(); return; }
  if (day.day.rest) { const r = await ctx.run(key, 'REST', {rest: false}, {quiet: true, date: ses.date}); if (!r.ok) return; }
  const st = stats(ses);
  const res = await ctx.run(key, 'SESSION_FINISH', {sessionId: ses.id, minutes, saveTemplate}, {date: ses.date, label: 'Training gespeichert',
    celebrate: {title: 'Training geschafft!', stats: [[`${minutes}`, minutes === 1 ? 'Minute' : 'Minuten'], [`${st.done}`, st.done === 1 ? 'Satz' : 'Sätze'],
      st.volume > 0 ? [f.num(st.volume), 'kg Volumen'] : [`${ses.blocks.length}`, ses.blocks.length === 1 ? 'Übung' : 'Übungen']]}});
  if (res.ok) {
    delete ctx.ui.forms[`session-${ses.id}`];
    savingFor(ctx).delete(ses.id);
    ctx.ui.rest = null; ctx.ui.sheet = null;
    ctx.ui.history = []; ctx.go('today', {}, {replace: true});
  }
}

register({
  views: {session: sessionView},
  sheets: {blockMenu: blockMenuSheet, sesMenu: sessionMenuSheet, finish: finishSheet}
});
