// Running training. Focus view (one exercise, its sets, "Letztes Mal", Kopieren, + Satz) and overview (all exercises
// with status, order, later, swap, skip). A compact session bar replaces the main navigation. Everything is stored through
// the engine: scheduleDraft/flushDraft, startRestTimer/stopRestTimer/restTimer, replaceOpenSets, finishSession.
// The UI never computes XP, volume or bests; it counts sets on screen only to label them.
import {register} from './registry.js';
import {thumb, exerciseDetail} from './views-exercise.js';
import {FIELD, REST_CHOICES, settings, engineOf, emptySet, lastValues, setText, prevText, fieldsOf, deviceOf, draftOf, persist, flushSession,
  reloadDraft, saveCode, keepMine, takeStored, storedDraft, sessionTitle, savingFor, alternativesOf, othersTitle} from './training-shared.js';
import {isOwn} from './views-library.js';

/** The user's own exercises (physio swaps are manual and limited to these). */
function ownExercises(e) {
  const out = [];
  for (let offset = 0; offset < 1000; offset += 100) { const p = e.search({limit: 100, offset}); out.push(...p.items.filter(isOwn)); if (offset + 100 >= p.total) break; }
  return out;
}

const SIDES = [{v: '', l: 'Keine'}, {v: 'left', l: 'Links'}, {v: 'right', l: 'Rechts'}, {v: 'both', l: 'Beide'}];
const PAIN = [['leftBefore', 'Links vorher'], ['rightBefore', 'Rechts vorher'], ['leftAfter', 'Links nachher'], ['rightAfter', 'Rechts nachher']];

// ---------- clock and rest timer: DOM-only updates once per second, the timer itself lives in the engine ----------
let ticker = null, tickCtx = null;
export function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor(sec / 60) % 60, ss = sec % 60;
  return (hh ? `${hh}:${String(mm).padStart(2, '0')}` : String(mm)) + ':' + String(ss).padStart(2, '0');
}
function tick() {
  const ctx = tickCtx;
  if (!ctx || ctx.ui.disposed) { clearInterval(ticker); ticker = null; return; }
  const now = Date.now();
  for (const el of document.querySelectorAll('[data-tick-start]')) el.textContent = clock((now - Date.parse(el.dataset.tickStart)) / 1000);
  for (const el of document.querySelectorAll('[data-rest-end]')) {
    const left = (Date.parse(el.dataset.restEnd) - now) / 1000;
    if (left <= 0) {
      if (ctx.ui.restDone !== el.dataset.restEnd) {
        ctx.ui.restDone = el.dataset.restEnd;
        ctx.announce('Pause vorbei. Nächster Satz, wenn du bereit bist.');
        try { navigator.vibrate?.(180); } catch {}
        queueMicrotask(() => ctx.render());
      }
    } else {
      const t = el.querySelector('[data-rest-left]'); if (t) t.textContent = clock(Math.ceil(left));
      const b = el.querySelector('[data-rest-bar]'); if (b) b.style.width = `${Math.min(100, (left / Number(el.dataset.restTotal)) * 100)}%`;
    }
  }
  if (!document.querySelector('[data-tick-start],[data-rest-end]')) { clearInterval(ticker); ticker = null; }
}
function ensureTicker(ctx) { tickCtx = ctx; if (!ticker) ticker = setInterval(tick, 1000); }

/** Rest timer from the engine's end time (survives reload and background); no automatic check when it ends. */
function restBar(ctx, ses) {
  const {h} = ctx;
  const e = engineOf(ctx);
  const t = e?.restTimer(ses.id);
  if (!t?.running) return null;
  const total = storedDraft(ctx, ses.id)?.restTimer?.seconds ?? t.remainingSeconds;
  ensureTicker(ctx);
  const act = async (fn, focus) => {
    const key = 'rest-timer';
    ctx.ui.pending[key] = {busy: true}; ctx.render();
    const f = await flushSession(ctx, ses);
    const r = f.ok ? await fn() : f;
    delete ctx.ui.pending[key];
    if (!r.ok) ctx.errorToast(r.code ?? 'STORAGE'); else reloadDraftKeep(ctx, ses);
    ctx.ui.focusKey = focus; ctx.render();
  };
  return h('div', {class: 'rest-bar', role: 'timer', 'aria-label': 'Pause', 'data-rest-end': t.endsAt, 'data-rest-total': total},
    h('div', {class: 'rest-track', 'aria-hidden': 'true'}, h('span', {'data-rest-bar': '', style: {width: `${Math.min(100, (t.remainingSeconds / total) * 100)}%`}})),
    h('div', {class: 'rest-row'},
      h('span', {class: 'rest-time'}, ctx.ico.timer(20), h('span', {class: 'sr'}, 'Pause noch '), h('b', {'data-rest-left': '', class: 'num'}, clock(t.remainingSeconds))),
      ctx.btn('+15 s', () => act(() => e.startRestTimer(ses.id, Math.min(3600, (engineOf(ctx).restTimer(ses.id)?.remainingSeconds ?? 0) + 15)), 'rest-plus'),
        {class: 'small', 'data-key': 'rest-plus', 'aria-label': 'Pause 15 Sekunden länger', disabled: ctx.busy('rest-timer')}),
      ctx.btn('Überspringen', () => act(() => e.stopRestTimer(ses.id), 'heading'),
        {class: 'primary small', 'data-key': 'rest-skip', 'aria-label': 'Pause überspringen', disabled: ctx.busy('rest-timer')})));
}
/** After an engine command changed the stored draft (timer field), keep the values on screen and take the stored rest. */
function reloadDraftKeep(ctx, ses) { const st = storedDraft(ctx, ses.id); if (st) ses.restTimer = st.restTimer ?? null; }

// ---------- helpers ----------
const openSets = b => b.sets.filter(x => !x.done);
const complete = (set, fields) => fields.every(k => set[k] != null);
function viewState(ctx, ses) {
  const vs = ctx.form(`ses-view-${ses.id}`, () => ({}));
  if (vs.mode == null) vs.mode = ses.blocks.length ? 'focus' : 'overview';
  if (vs.idx == null) { const i = ses.blocks.findIndex(b => openSets(b).length); vs.idx = i < 0 ? 0 : i; }
  vs.idx = Math.max(0, Math.min(vs.idx, Math.max(0, ses.blocks.length - 1)));
  vs.skipped ??= {};
  return vs;
}
/** Guard against double taps: the same action within 450 ms runs once. */
function once(ctx, key) { const t = Date.now(), last = ctx.ui.lastTap?.[key] ?? 0; ctx.ui.lastTap = {...(ctx.ui.lastTap ?? {}), [key]: t}; return t - last > 450; }

async function leave(ctx, ses, {force = false} = {}) {
  const vs = viewState(ctx, ses);
  vs.leaving = true; ctx.render();
  const r = await flushSession(ctx, ses);
  vs.leaving = false;
  if (!r.ok && !force) { vs.leaveError = r.code; ctx.ui.focusKey = 'leave-anyway'; ctx.render(); return; }
  vs.leaveError = null;
  ctx.ui.history = []; ctx.go('today', {}, {replace: true});
  ctx.announce(r.ok ? 'Training minimiert. Gesichert.' : 'Training minimiert. Noch nicht gesichert.');
}

// ---------- session view ----------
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
  const vs = viewState(ctx, ses);
  const code = saveCode(ctx, ses.id);
  const saving = !code && (ses._dirty || savingFor(ctx).get(ses.id)?.inflight);
  if (ses.startedAt) ensureTicker(ctx);
  const typing = mutator => { mutator(); persist(ctx, ses); };
  const change = mutator => { mutator(); persist(ctx, ses, {now: true}); ctx.render(); };
  const env = {ctx, s, ses, vs, change, typing};
  const saveText = code === 'CONFLICT' ? 'Konflikt' : code ? 'Nicht gesichert' : saving ? 'Wird gesichert …' : 'Gesichert';

  return h('div', {class: 'session' + (vs.mode === 'focus' ? ' focus-mode' : ''), 'data-key': 'session'},
    h('div', {class: 'ses-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Minimieren', 'data-key': 'ses-minimize', disabled: vs.leaving, onClick: () => leave(ctx, ses)}, ctx.ico.chevron()),
      h('div', {class: 'grow ses-title'},
        h('h1', {class: 'sr', tabindex: '-1', 'data-key': 'heading'}, ses.title || (ses.physio ? 'Physio' : sport?.name ?? 'Training')),
        h('input', {type: 'text', class: 'title-input', value: ses.title ?? '', maxlength: 100, 'data-key': 'ses-title', 'aria-label': 'Titel des Trainings',
          placeholder: ses.physio ? 'Physio benennen' : 'Training benennen', onInput: ev => typing(() => { ses.title = ev.target.value; })}),
        h('span', {class: 'ses-meta muted'},
          h('span', {class: 'num', 'data-tick-start': ses.startedAt ?? ''}, ses.startedAt ? clock((Date.now() - Date.parse(ses.startedAt)) / 1000) : '–'),
          ' · ', h('span', {class: 'save-state' + (code ? ' bad' : ''), role: 'status', 'data-key': 'save-state'}, saveText))),
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Weitere Aktionen für das Training', 'data-key': 'ses-menu',
        onClick: () => ctx.openSheet('sesMenu', {sessionId: ses.id}, 'ses-menu')}, ctx.ico.dots())),
    code && savePanel(ctx, ses, code),
    vs.leaveError && h('div', {class: 'banner error', role: 'alert'},
      h('span', {}, `Noch nicht gesichert: ${f.errorText(vs.leaveError)} Deine Eingaben bleiben auf diesem Gerät geöffnet.`),
      h('div', {class: 'row'}, ctx.btn('Erneut versuchen', () => leave(ctx, ses), {'data-key': 'leave-retry'}),
        ctx.btn('Trotzdem minimieren', () => leave(ctx, ses, {force: true}), {class: 'ghost', 'data-key': 'leave-anyway'}))),
    ctx.errorFor(`swap-${ses.id}`),
    vs.mode === 'focus' && ses.blocks.length ? focusView(env) : overview(env),
    h('div', {class: 'ses-dock'},
      restBar(ctx, ses),
      h('nav', {class: 'ses-bar', 'aria-label': 'Training'},
        ses.blocks.length > 0 && h('button', {type: 'button', class: 'ses-bar-btn', 'data-key': 'ses-toggle-view', 'aria-pressed': String(vs.mode === 'overview'),
          onClick: () => { vs.mode = vs.mode === 'focus' ? 'overview' : 'focus'; ctx.ui.focusKey = vs.mode === 'focus' ? 'focus-title' : 'ov-title'; ctx.render(); scrollTo?.(0, 0); }},
          vs.mode === 'focus' ? [listIcon(ctx), 'Übersicht'] : [ctx.ico.training(20), 'Aktuelle Übung']),
        h('button', {type: 'button', class: 'ses-bar-btn primary', 'data-key': 'ses-finish',
          onClick: () => ctx.openSheet('finish', {sessionId: ses.id}, 'ses-finish')}, ctx.ico.check(20), 'Abschließen'))));
}
function listIcon(ctx) { return ctx.h('span', {'aria-hidden': 'true', class: 'list-ico'}, '☰'); }

/** Save problems stay visible and are solved explicitly; the form on screen is never emptied silently. */
function savePanel(ctx, ses, code) {
  const {h, f} = ctx;
  if (code === 'CONFLICT') {
    const stored = storedDraft(ctx, ses.id);
    const count = x => x ? x.blocks.reduce((a, b) => a + b.sets.filter(y => y.done).length, 0) : 0;
    return h('div', {class: 'banner error stack', role: 'alert', 'data-key': 'conflict-panel'},
      h('strong', {}, 'Dieses Training wurde an anderer Stelle geändert.'),
      h('span', {}, stored ? `Gespeichert: ${stored.blocks.length} Übungen, ${count(stored)} erledigte Sätze. Hier: ${ses.blocks.length} Übungen, ${count(ses)} erledigte Sätze.`
        : 'Der gespeicherte Entwurf ist nicht mehr vorhanden.'),
      h('div', {class: 'row wrap'},
        ctx.btn('Meine Eingaben speichern', () => keepMine(ctx, ses), {class: 'primary', 'data-key': 'conflict-mine'}),
        stored && ctx.btn('Gespeicherten Stand laden', () => takeStored(ctx, ses), {'data-key': 'conflict-theirs'})));
  }
  return h('div', {class: 'banner error', role: 'alert', 'data-key': 'save-error'},
    h('span', {}, `${f.errorText(code)} Deine Eingaben bleiben erhalten.`),
    ctx.btn('Erneut speichern', () => { savingFor(ctx).get(ses.id).code = null; persist(ctx, ses, {now: true}); ctx.render(); }, {'data-key': 'save-retry'}));
}

// ---------- focus view: one exercise ----------
function focusView(env) {
  const {ctx, s, ses, vs} = env;
  const {h, f} = ctx;
  const b = ses.blocks[vs.idx];
  const fields = fieldsOf(b.exercise?.metric);
  const last = lastValues(ctx, b, ses.id);
  const ex = engineOf(ctx)?.getExercise(b.exerciseId) ?? b.exercise;
  const open = openSets(b);
  const active = b.sets.find(x => !x.done)?.id;
  const done = b.sets.length - open.length;
  const lastComplete = [...b.sets].reverse().find(x => x.done && complete(x, fields)) ?? [...b.sets].reverse().find(x => complete(x, fields));
  const go = i => { vs.idx = i; ctx.ui.focusKey = 'focus-title'; ctx.render(); };
  const nextOpen = ses.blocks.findIndex((x, i) => i > vs.idx && openSets(x).length);
  const swipe = {};
  return h('section', {class: 'focus', 'aria-labelledby': 'focus-title',
    onTouchstart: ev => { if (ev.target.closest('input,button')) return; swipe.x = ev.touches[0].clientX; swipe.y = ev.touches[0].clientY; },
    onTouchend: ev => {
      if (swipe.x == null || document.activeElement?.tagName === 'INPUT') return;
      const dx = ev.changedTouches[0].clientX - swipe.x, dy = ev.changedTouches[0].clientY - swipe.y; swipe.x = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { const i = vs.idx + (dx < 0 ? 1 : -1); if (i >= 0 && i < ses.blocks.length) go(i); }
    }},
    h('div', {class: 'focus-head'},
      h('button', {type: 'button', class: 'focus-media', 'data-key': 'focus-media', 'aria-label': `Details und Abbildung zu ${b.exercise?.name ?? 'Übung'}`,
        onClick: () => ctx.openSheet('exInfo', {sessionId: ses.id, blockId: b.id}, 'focus-media')}, thumb(ctx, ex, 64)),
      h('div', {class: 'grow'},
        h('span', {class: 'eyebrow'}, `Übung ${vs.idx + 1} von ${ses.blocks.length}`, vs.skipped[b.id] ? ' · übersprungen' : ''),
        h('h2', {id: 'focus-title', tabindex: '-1', 'data-key': 'focus-title', class: 'focus-name'}, b.exercise?.name ?? 'Übung'),
        h('span', {class: 'muted'}, [deviceOf(b), `${done} von ${b.sets.length} ${b.sets.length === 1 ? 'Satz' : 'Sätzen'} erledigt`].filter(Boolean).join(' · '))),
      h('div', {class: 'focus-nav'},
        ctx.btn(ctx.icon.back(), () => go(vs.idx - 1), {class: 'ghost icon-btn', disabled: vs.idx === 0, 'data-key': 'focus-prev', 'aria-label': 'Vorherige Übung'}),
        ctx.btn(h('span', {class: 'flip'}, ctx.icon.back()), () => go(vs.idx + 1), {class: 'ghost icon-btn', disabled: vs.idx >= ses.blocks.length - 1, 'data-key': 'focus-next', 'aria-label': 'Nächste Übung'}))),
    h('div', {class: 'set-table', role: 'table', 'aria-label': `Sätze ${b.exercise?.name ?? ''}`},
      h('div', {class: 'set-grid head', role: 'row', style: {'--cols': fields.length}},
        h('span', {role: 'columnheader'}, 'Satz'), h('span', {role: 'columnheader', class: 'last-h'}, 'Letztes Mal'),
        fields.map(k => h('span', {role: 'columnheader'}, `${FIELD[k].label} heute`)), h('span', {role: 'columnheader'}, h('span', {class: 'sr'}, 'Status'), '✓')),
      b.sets.map((set, si) => setRow(env, b, set, si, fields, last, set.id === active))),
    h('div', {class: 'set-actions'},
      h('button', {type: 'button', class: 'add-set', 'data-key': `add-set-${b.id}`, onClick: () => {
        if (!once(ctx, `add-${b.id}`)) return;
        env.change(() => { const n = emptySet(); b.sets.push(n); ctx.ui.focusKey = `set-${n.id}-${fields[0]}`; });
        ctx.announce('Satz hinzugefügt');
      }}, ctx.ico.plus(18), 'Satz'),
      h('button', {type: 'button', class: 'add-set', 'data-key': `copy-set-${b.id}`, disabled: !lastComplete || !open.length,
        'aria-label': lastComplete ? `Kopieren: ${setText(f, lastComplete)} in den nächsten offenen Satz` : 'Kopieren, noch kein vollständiger Satz',
        onClick: () => {
          const target = open[0]; if (!target || !lastComplete) return;
          env.change(() => { for (const k of fields) { target[k] = lastComplete[k]; target._raw = {...(target._raw ?? {}), [k]: rawOf(lastComplete[k])}; } ctx.ui.focusKey = `done-${target.id}`; });
          ctx.announce(`${setText(f, lastComplete)} übernommen, noch nicht abgehakt`);
        }}, copyIcon(ctx), 'Kopieren')),
    !open.length && h('div', {class: 'next-step'},
      nextOpen >= 0 ? ctx.btn(['Weiter: ', ses.blocks[nextOpen].exercise?.name ?? 'Nächste Übung'], () => go(nextOpen), {class: 'primary full', 'data-key': 'focus-continue'})
        : ctx.btn('Alle Übungen erledigt · Abschließen', () => ctx.openSheet('finish', {sessionId: ses.id}, 'focus-continue'), {class: 'primary full', 'data-key': 'focus-continue'})),
    open.length > 0 && ctx.btn('Gerät besetzt? Ändern', () => ctx.openSheet('swap', {sessionId: ses.id, blockId: b.id}, 'focus-swap'),
      {class: 'ghost full', 'data-key': 'focus-swap'}));
}
function copyIcon(ctx) {
  return ctx.h('span', {'aria-hidden': 'true', class: 'copy-ico'}, '⧉');
}
const rawOf = v => v == null ? '' : String(v).replace('.', ',');

function setRow(env, b, set, si, fields, last, active) {
  const {ctx, ses} = env;
  const {h, f} = ctx;
  const prev = last?.sets.filter(x => x.kind !== 'warmup')[b.sets.slice(0, si + 1).filter(x => x.kind !== 'warmup').length - 1];
  const prevSame = set.kind === 'warmup' ? last?.sets.filter(x => x.kind === 'warmup')[b.sets.slice(0, si + 1).filter(x => x.kind === 'warmup').length - 1] : prev;
  const errKey = `set-${set.id}`;
  const work = b.sets.slice(0, si + 1).filter(x => x.kind !== 'warmup').length;
  const label = set.kind === 'warmup' ? 'Aufwärmsatz' : `Satz ${work}`;
  const check = async () => {
    if (!once(ctx, `done-${set.id}`)) return;
    if (!set.done && !complete(set, fields)) {
      ctx.ui.errors[errKey] = prevSame ? 'Bitte Werte eintragen oder „Letztes Mal“ antippen.' : 'Bitte alle Werte eintragen.';
      ctx.ui.focusKey = `set-${set.id}-${fields.find(k => set[k] == null)}`; ctx.render(); return;
    }
    delete ctx.ui.errors[errKey];
    const nowDone = !set.done;
    set.done = nowDone; ctx.ui.focusKey = `done-${set.id}`; ctx.ui.justDone = nowDone ? set.id : null;
    const saved = persist(ctx, ses, {now: true});
    ctx.render();
    setTimeout(() => { if (ctx.ui.justDone === set.id) ctx.ui.justDone = null; }, 700);
    if (!nowDone) { ctx.announce(`${label} wieder offen`); return; }
    ctx.announce(`${label} erledigt`);
    const next = b.sets.find(x => !x.done);
    if (next) requestAnimationFrame(() => document.querySelector(`[data-key="done-${CSS.escape(next.id)}"]`)?.closest('.set-wrap')?.scrollIntoView?.({block: 'nearest', behavior: ctx.reduced() ? 'auto' : 'smooth'}));
    // Optional rest timer: starts only after the set is stored, never ticks a set by itself.
    if (set.kind !== 'warmup' && b.pause > 0) {
      const r = await saved;
      if (r?.ok) {
        const f2 = await flushSession(ctx, ses);
        const t = f2.ok ? await engineOf(ctx).startRestTimer(ses.id, Math.min(3600, b.pause)) : f2;
        if (!t.ok) ctx.errorToast(t.code ?? 'STORAGE'); else reloadDraftKeep(ctx, ses);
        ctx.render();
      }
    }
  };
  const fillLast = () => {
    if (!prevSame) return;
    env.change(() => { for (const k of fields) if (prevSame[k] != null) { set[k] = prevSame[k]; set._raw = {...(set._raw ?? {}), [k]: rawOf(prevSame[k])}; } ctx.ui.focusKey = `done-${set.id}`; });
    delete ctx.ui.errors[errKey];
    ctx.announce(`${setText(f, prevSame)} übernommen, noch nicht abgehakt`);
  };
  return h('div', {class: 'set-wrap'},
    h('div', {class: 'set-grid row-set' + (set.done ? ' done' : '') + (active ? ' active' : '') + (ctx.ui.justDone === set.id ? ' just' : ''),
      role: 'row', 'aria-label': `${label}${set.done ? ', erledigt' : active ? ', aktiv' : ''}`, style: {'--cols': fields.length}},
      h('button', {type: 'button', class: 'set-n' + (set.kind === 'warmup' ? ' warm' : ''), role: 'cell', 'data-key': `set-menu-${set.id}`,
        'aria-label': `${label}: Optionen`, onClick: () => ctx.openSheet('setMenu', {sessionId: ses.id, blockId: b.id, setId: set.id}, `set-menu-${set.id}`)},
        set.kind === 'warmup' ? 'W' : String(work)),
      prevSame ? h('button', {type: 'button', class: 'last-cell', role: 'cell', 'data-key': `last-${set.id}`, 'aria-label': `Letztes Mal ${setText(f, prevSame)} übernehmen`, onClick: fillLast},
        prevText(f, prevSame))
        : h('span', {class: 'last-cell none', role: 'cell', 'aria-label': 'Kein Vergleich'}, '–'),
      fields.map(k => h('input', {type: 'text', inputmode: FIELD[k].mode, enterkeyhint: 'done', 'aria-label': `${label} ${FIELD[k].label} heute`, role: 'cell',
        placeholder: '–', autocomplete: 'off', value: set._raw?.[k] ?? rawOf(set[k]), 'data-key': `set-${set.id}-${k}`,
        'aria-invalid': (set._bad ?? {})[k] || (ctx.ui.errors[errKey] && set[k] == null) ? 'true' : null,
        onFocus: ev => keepVisible(ev.target),
        onInput: ev => env.typing(() => {
          set._raw = {...(set._raw ?? {}), [k]: ev.target.value};
          const v = parseField(f, k, ev.target.value);
          set._bad = {...(set._bad ?? {}), [k]: v === undefined};
          set[k] = v === undefined ? null : v;
          if (set.done && !complete(set, fields)) set.done = false;
        }),
        onBlur: () => { if (Object.values(set._bad ?? {}).some(Boolean)) { ctx.ui.errors[errKey] = 'Ungültiger Wert: kg mit Komma, sonst ganze Zahlen über 0.'; ctx.render(); } }})),
      h('button', {type: 'button', class: 'set-done', role: 'cell', 'aria-pressed': String(set.done), 'aria-label': `${label} ${set.done ? 'erledigt, Haken entfernen' : 'abhaken'}`,
        'data-key': `done-${set.id}`, onClick: check}, ctx.ico.check(20))),
    ctx.ui.errors[errKey] && h('p', {class: 'err', role: 'alert'}, ctx.ui.errors[errKey]));
}
/** Keep the active row above the on-screen keyboard (iOS resizes the visual viewport, not the layout). */
function keepVisible(el) {
  setTimeout(() => el.closest('.set-wrap')?.scrollIntoView?.({block: 'center'}), 280);
}
/** null = empty, undefined = invalid (stays visible for correction). */
function parseField(f, k, text) {
  if (String(text).trim() === '') return null;
  if (k === 'kg') { const v = f.parseDecimal(text, {allowZero: true, max: 9999}); return v == null ? undefined : String(v); }
  return f.parsePositiveInt(text, 99999) ?? undefined;
}

// ---------- overview: all exercises ----------
function overview(env) {
  const {ctx, ses, vs} = env;
  const {h} = ctx;
  const total = ses.blocks.reduce((a, b) => a + b.sets.length, 0), done = ses.blocks.reduce((a, b) => a + b.sets.filter(x => x.done).length, 0);
  return h('section', {class: 'overview stack', 'aria-labelledby': 'ov-title'},
    h('div', {class: 'row', style: {justifyContent: 'space-between'}},
      h('h2', {id: 'ov-title', tabindex: '-1', 'data-key': 'ov-title'}, 'Übersicht'),
      h('span', {class: 'muted'}, `${done} von ${total} Sätzen`)),
    h('div', {class: 'bar ses-progress', role: 'progressbar', 'aria-label': 'Erledigte Sätze', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done},
      h('span', {'data-bar': `ses-${ses.id}`, style: {width: `${total ? (done / total) * 100 : 0}%`}})),
    ses.physio && painFields(ctx, ses, ['leftBefore', 'rightBefore'], 'Beschwerden vorher', env.typing),
    ses.blocks.length === 0 && h('div', {class: 'empty-ses'},
      h('span', {class: 'pip-wrap'}, ctx.pip({size: 72})),
      h('strong', {}, 'Los geht’s!'),
      h('p', {class: 'muted'}, ses.physio ? 'Füge deine eigenen Physio-Übungen hinzu.' : 'Wähle Übungen aus der Bibliothek.')),
    h('ol', {class: 'ov-list'}, ses.blocks.map((b, i) => {
      const d = b.sets.filter(x => x.done).length;
      const state = vs.skipped[b.id] ? 'Übersprungen' : d === b.sets.length && b.sets.length ? 'Erledigt' : i === vs.idx ? 'Aktuell' : d ? 'Begonnen' : 'Offen';
      return h('li', {class: 'ov-item' + (i === vs.idx ? ' current' : '') + (state === 'Erledigt' ? ' complete' : '')},
        h('button', {type: 'button', class: 'ov-open', 'data-key': `ov-open-${b.id}`, 'aria-label': `${b.exercise?.name ?? 'Übung'}: ${d} von ${b.sets.length} Sätzen, ${state}. Öffnen`,
          onClick: () => { vs.idx = i; vs.mode = 'focus'; ctx.ui.focusKey = 'focus-title'; ctx.render(); scrollTo?.(0, 0); }},
          thumb(ctx, b.exercise, 44),
          h('span', {class: 'grow'}, h('strong', {class: 'ex-name'}, b.exercise?.name ?? 'Übung'),
            h('span', {class: 'muted ex-sub'}, `${d}/${b.sets.length} Sätze · ${state}`),
            h('span', {class: 'bar mini', 'aria-hidden': 'true'}, h('span', {style: {width: `${b.sets.length ? (d / b.sets.length) * 100 : 0}%`}})))),
        h('button', {type: 'button', class: 'ghost icon-btn', 'data-key': `blk-menu-${b.id}`, 'aria-label': `Optionen für ${b.exercise?.name ?? 'Übung'}`,
          onClick: () => ctx.openSheet('blockMenu', {sessionId: ses.id, blockId: b.id}, `blk-menu-${b.id}`)}, ctx.ico.dots()));
    })),
    h('button', {type: 'button', class: 'add-ex', 'data-key': 'ses-add-ex', onClick: () => ctx.openSheet('exercise', {sessionId: ses.id}, 'ses-add-ex')},
      ctx.ico.plus(20), ses.blocks.length ? 'Übungen hinzufügen' : 'Übungen auswählen'));
}

function painFields(ctx, ses, keys, title, typing) {
  const {h, f} = ctx;
  return h('fieldset', {class: 'card pain'},
    h('legend', {class: 'sr'}, `${title} (0–10, leer = unbekannt)`),
    h('div', {class: 'row', style: {justifyContent: 'space-between'}}, h('strong', {}, title), h('small', {}, '0 = keine · leer = unbekannt')),
    h('div', {class: 'grid2'}, keys.map(k => {
      const label = PAIN.find(p => p[0] === k)[1];
      const errKey = `pain-${k}`;
      return ctx.labeled(label, h('input', {type: 'text', inputmode: 'numeric', maxlength: 2, 'data-key': `pain-${k}`, value: ses._painRaw?.[k] ?? ses.pain?.[k] ?? '',
        'aria-invalid': ctx.ui.errors[errKey] ? 'true' : null,
        onInput: ev => typing(() => {
          ses._painRaw = {...(ses._painRaw ?? {}), [k]: ev.target.value};
          const r = f.parsePain(ev.target.value);
          if (r.ok) { ses.pain[k] = r.value; delete ctx.ui.errors[errKey]; } else ctx.ui.errors[errKey] = '0 bis 10 oder leer';
        }),
        onBlur: () => ctx.render()}), null, errKey);
    })));
}

// ---------- sheets ----------
function missing(ctx, title = 'Nicht gefunden') {
  return ctx.h('div', {class: 'stack'}, ctx.h('h2', {id: 'sheet-title'}, title),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}
function blockFrom(ctx, sessionId, blockId) {
  const ses = draftOf(ctx, ctx.snap(), sessionId);
  const bi = ses?.blocks.findIndex(x => x.id === blockId) ?? -1;
  return {ses, bi, b: ses?.blocks[bi]};
}
const moveToEnd = (ses, bi) => ses.blocks.push(ses.blocks.splice(bi, 1)[0]);

/** Set number menu: labelled actions instead of buttons under every set. Delete offers undo. */
function setMenuSheet(ctx, {sessionId, blockId, setId}) {
  const {h} = ctx;
  const {ses, b} = blockFrom(ctx, sessionId, blockId);
  const si = b?.sets.findIndex(x => x.id === setId) ?? -1;
  const set = b?.sets[si];
  if (!set) return missing(ctx, 'Satz nicht gefunden');
  const work = b.sets.slice(0, si + 1).filter(x => x.kind !== 'warmup').length;
  const label = set.kind === 'warmup' ? 'Aufwärmsatz' : `Satz ${work}`;
  const save = () => persist(ctx, ses, {now: true});
  return h('div', {class: 'stack menu'},
    h('h2', {id: 'sheet-title'}, `${label} · ${b.exercise?.name ?? 'Übung'}`),
    ctx.btn(set.kind === 'warmup' ? 'Als Arbeitssatz zählen' : 'Als Aufwärmsatz markieren', () => {
      set.kind = set.kind === 'warmup' ? 'work' : 'warmup'; save(); ctx.closeSheet(); ctx.announce(set.kind === 'warmup' ? 'Aufwärmsatz' : 'Arbeitssatz');
    }, {class: 'full', 'data-key': `kind-${set.id}`, 'data-autofocus': ''}),
    h('p', {class: 'hint'}, 'Aufwärmsätze zählen nicht als Arbeitssätze.'),
    ctx.btn('Satz löschen', () => {
      const removed = b.sets.splice(si, 1)[0]; save();
      ctx.closeSheet();
      ctx.actionToast(`${label} gelöscht`, 'Rückgängig', () => { b.sets.splice(si, 0, removed); persist(ctx, ses, {now: true}); ctx.render(); ctx.announce('Satz wiederhergestellt'); });
    }, {class: 'danger full', 'data-key': `del-set-${set.id}`, disabled: b.sets.length <= 1 && !set.done && !complete(set, fieldsOf(b.exercise?.metric))}),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

/** Exercise options from the overview. Later, swap and skip are separate, labelled decisions. */
function blockMenuSheet(ctx, {sessionId, blockId}) {
  const {h} = ctx;
  const {ses, bi, b} = blockFrom(ctx, sessionId, blockId);
  if (!b) return missing(ctx, 'Übung nicht gefunden');
  const vs = viewState(ctx, ses);
  const name = b.exercise?.name ?? 'Übung';
  const act = (mutator, {close = true, focus} = {}) => {
    mutator(); persist(ctx, ses, {now: true});
    if (close) { ctx.closeSheet(); if (focus) { ctx.ui.focusKey = focus; ctx.render(); } } else ctx.render();
  };
  return h('div', {class: 'stack menu'},
    h('div', {class: 'row'}, thumb(ctx, b.exercise, 44), h('h2', {id: 'sheet-title', class: 'grow', style: {margin: 0}}, name)),
    decisions(ctx, ses, bi, b, vs),
    ses.blocks.length >= 2 && h('fieldset', {class: 'stack plain'}, h('legend', {class: 'field-legend'}, 'Reihenfolge'),
      h('div', {class: 'grid2'},
        ctx.btn('Nach oben', () => act(() => { ses.blocks.splice(bi - 1, 0, ses.blocks.splice(bi, 1)[0]); if (vs.idx === bi) vs.idx--; }, {focus: `blk-menu-${b.id}`}),
          {disabled: bi === 0, 'data-key': `blk-up-${b.id}`}),
        ctx.btn('Nach unten', () => act(() => { ses.blocks.splice(bi + 1, 0, ses.blocks.splice(bi, 1)[0]); if (vs.idx === bi) vs.idx++; }, {focus: `blk-menu-${b.id}`}),
          {disabled: bi === ses.blocks.length - 1, 'data-key': `blk-down-${b.id}`}))),
    h('fieldset', {class: 'stack plain'},
      h('legend', {class: 'field-legend'}, 'Pausentimer nach jedem Arbeitssatz'),
      h('div', {class: 'seg'}, [0, ...REST_CHOICES].map(sec => h('button', {type: 'button', 'aria-pressed': String((b.pause ?? 0) === sec), 'data-key': `rest-${sec}`,
        onClick: () => act(() => { if (sec) b.pause = sec; else delete b.pause; }, {close: false})}, sec ? clock(sec) : 'Aus')))),
    ses.physio && h('fieldset', {class: 'stack plain'},
      h('legend', {class: 'field-legend'}, 'Seite'),
      h('div', {class: 'seg'}, SIDES.map(o => h('button', {type: 'button', 'aria-pressed': String((b.side ?? '') === o.v), 'data-key': `side-${b.id}-${o.v || 'none'}`,
        onClick: () => act(() => { b.side = o.v || null; }, {close: false})}, o.l)))),
    ctx.btn('Übung entfernen', () => act(() => { ses.blocks.splice(bi, 1); }, {focus: 'ses-add-ex'}), {class: 'danger full', 'data-key': `rm-blk-${b.id}`}),
    ctx.btn('Fertig', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}

/** Later · Für heute tauschen · Überspringen, each with its effect today. The template never changes here. */
function decisions(ctx, ses, bi, b, vs) {
  const {h} = ctx;
  const open = openSets(b).length;
  if (!open) return h('p', {class: 'hint'}, 'Alle Sätze dieser Übung sind erledigt.');
  return h('fieldset', {class: 'stack plain decisions'},
    h('legend', {class: 'field-legend'}, 'Für heute'),
    h('button', {type: 'button', class: 'decision', 'data-key': `later-${b.id}`, disabled: bi === ses.blocks.length - 1,
      onClick: () => { moveToEnd(ses, bi); vs.idx = Math.min(bi, ses.blocks.length - 1); persist(ctx, ses, {now: true}); ctx.closeSheet(); ctx.announce(`${b.exercise?.name} ans Ende verschoben`); }},
      h('strong', {}, 'Später machen'), h('span', {}, `${b.exercise?.name ?? 'Übung'} ans Ende verschieben`)),
    h('button', {type: 'button', class: 'decision', 'data-key': `swap-${b.id}`,
      onClick: () => ctx.openSheet('swap', {sessionId: ses.id, blockId: b.id}, `blk-menu-${b.id}`)},
      h('strong', {}, 'Für heute tauschen'), h('span', {}, `${open} offene ${open === 1 ? 'Satz wechselt' : 'Sätze wechseln'} zu einer anderen Übung`)),
    h('button', {type: 'button', class: 'decision', 'data-key': `skip-${b.id}`, 'aria-pressed': String(!!vs.skipped[b.id]),
      onClick: () => { vs.skipped[b.id] = !vs.skipped[b.id]; ctx.closeSheet(); ctx.announce(vs.skipped[b.id] ? 'Als übersprungen markiert' : 'Markierung entfernt'); }},
      h('strong', {}, vs.skipped[b.id] ? 'Nicht mehr überspringen' : 'Überspringen'), h('span', {}, 'Offene Sätze bleiben leer, es werden keine Sätze erfunden')),
    h('p', {class: 'hint'}, 'Deine Vorlage bleibt in allen drei Fällen unverändert.'));
}

/** "Gerät besetzt?": later, swap open sets for today, or skip. Swapping needs the engine's replaceOpenSets(). */
function swapSheet(ctx, {sessionId, blockId, pick}) {
  const {h, f} = ctx;
  const e = engineOf(ctx);
  const {ses, bi, b} = blockFrom(ctx, sessionId, blockId);
  if (!b) return missing(ctx, 'Übung nicht gefunden');
  const vs = viewState(ctx, ses);
  const fm = ctx.form(`swap-${blockId}`, () => ({pick: pick ?? null}));
  const open = openSets(b), doneCount = b.sets.length - open.length;
  const name = b.exercise?.name ?? 'Übung';
  const canSwap = typeof e?.replaceOpenSets === 'function';
  // Physio: no automatic suggestions; a manual choice among the user's own exercises is allowed (contract v2).
  const alts = alternativesOf(ctx, e?.getExercise(b.exerciseId) ?? b.exercise, {physio: ses.physio, limit: 6});
  const variants = alts.variants, others = alts.others;
  const ownChoices = ses.physio && e ? ownExercises(e).filter(x => x.id !== b.exerciseId).map(x => ({exercise: x, reason: x.equipment || x.muscleGroup || 'Eigene Übung'})) : [];
  const chosen = fm.pick && (e.getExercise(fm.pick) ?? null);
  const typed = open.filter(x => fieldsOf(b.exercise?.metric).some(k => x[k] != null));
  const chosenLast = chosen ? e.lastValues(chosen.id, {equipment: chosen.equipment, metric: chosen.metric}) : null;
  const option = ({exercise: a, reason}) => h('li', {},
    h('button', {type: 'button', class: 'swap-opt' + (fm.pick === a.id ? ' on' : ''), 'aria-pressed': String(fm.pick === a.id), 'data-key': `swap-pick-${a.id}`,
      onClick: () => { fm.pick = a.id; fm.confirm = false; ctx.ui.focusKey = 'swap-confirm'; ctx.render(); }},
      thumb(ctx, a, 40), h('span', {class: 'grow ex-text'}, h('strong', {}, a.name), h('span', {class: 'muted ex-meta'}, String(reason ?? '').replace(/ · keine zugesicherte Gleichwertigkeit$/, '') || a.equipment))));
  const doSwap = async () => {
    if (!chosen || !canSwap) return;
    if (typed.length && !fm.confirm) { fm.confirm = true; ctx.ui.focusKey = 'swap-confirm'; ctx.render(); return; }
    if (fm.cmdFor !== `${chosen.id}:${!!fm.confirm}`) { fm.cmd = ctx.f.uuid(); fm.cmdFor = `${chosen.id}:${!!fm.confirm}`; }
    const key = `swap-${ses.id}`;
    ctx.ui.pending[key] = {busy: true}; delete ctx.ui.errors[key]; ctx.render();
    const flushed = await flushSession(ctx, ses);
    const res = flushed.ok ? await e.replaceOpenSets(ses.id, b.id, chosen.id, {id: fm.cmd, confirmDiscardValues: !!fm.confirm}) : flushed;
    delete ctx.ui.pending[key];
    if (!res.ok && res.reason === 'OPEN_VALUES') { fm.confirm = true; fm.cmdFor = null; ctx.ui.focusKey = 'swap-confirm'; ctx.render(); return; }
    if (!res.ok) { ctx.ui.errors[key] = f.errorText(res.code ?? 'STORAGE'); ctx.render(); return; }
    if (res.unchanged) { ctx.dropForm(`swap-${blockId}`); ctx.closeSheet(); ctx.announce('Keine offenen Sätze, nichts getauscht'); return; }
    reloadDraft(ctx, ses.id);
    const fresh = draftOf(ctx, ctx.snap(), ses.id);
    const ni = fresh?.blocks.findIndex(x => x.id === res.replacementBlock?.id) ?? -1;
    const view = ctx.form(`ses-view-${ses.id}`, {});
    view.idx = ni >= 0 ? ni : bi; view.mode = 'focus';
    ctx.dropForm(`swap-${blockId}`);
    ctx.ui.sheet = null;
    ctx.ui.focusKey = 'focus-title';
    ctx.showUndo(res, `${open.length} ${open.length === 1 ? 'Satz' : 'Sätze'} zu ${chosen.name} getauscht`);
    ctx.render();
    try { scrollTo(0, 0); } catch {}
  };
  return h('div', {class: 'stack menu swap'},
    h('div', {}, h('span', {class: 'eyebrow'}, 'Für heute ändern'), h('h2', {id: 'sheet-title', style: {margin: 0}}, 'Gerät besetzt?'),
      h('p', {class: 'muted', style: {margin: 0}}, `${name} · ${doneCount} von ${b.sets.length} Sätzen erledigt`)),
    h('button', {type: 'button', class: 'decision', 'data-key': `swap-later-${b.id}`, disabled: bi === ses.blocks.length - 1 || !open.length, 'data-autofocus': '',
      onClick: () => { moveToEnd(ses, bi); vs.idx = Math.min(bi, ses.blocks.length - 1); persist(ctx, ses, {now: true}); ctx.dropForm(`swap-${blockId}`); ctx.closeSheet(); ctx.announce(`${name} ans Ende verschoben`); }},
      h('strong', {}, 'Später weitermachen'), h('span', {}, bi === ses.blocks.length - 1 ? 'Ist bereits die letzte Übung' : `${name} ans Ende verschieben`)),
    ses.physio ? [h('p', {class: 'hint'}, 'In Physio gibt es keine automatischen Tauschvorschläge. Wähle bei Bedarf selbst eine eigene Übung.'),
      ownChoices.length > 0 && h('section', {'aria-labelledby': 'swap-own'}, h('h3', {id: 'swap-own'}, 'Eigene Übungen'),
        h('ul', {class: 'swap-list'}, ownChoices.map(option)))] : [
      variants.length > 0 && h('section', {'aria-labelledby': 'swap-var'}, h('h3', {id: 'swap-var'}, 'Gleiche Bewegung'),
        h('ul', {class: 'swap-list'}, variants.map(option))),
      others.length > 0 && h('section', {'aria-labelledby': 'swap-other'}, h('h3', {id: 'swap-other'}, othersTitle(b.exercise?.muscleGroup || b.exercise?.area)),
        h('p', {class: 'hint'}, 'Gleiche Muskelgruppe, nicht automatisch gleichwertig.'),
        h('ul', {class: 'swap-list'}, others.map(option))),
      !variants.length && !others.length && h('p', {class: 'muted'}, 'Keine passenden Alternativen gefunden.')],
    chosen && h('div', {class: 'swap-summary card', role: 'status'},
      h('p', {}, doneCount ? `${doneCount === 1 ? 'Dein erster Satz bleibt' : `Deine ${doneCount} erledigten Sätze bleiben`} bei ${name}. ` : '',
        `${open.length === 1 ? 'Der offene Satz wechselt' : `Die ${open.length} offenen Sätze wechseln`} zu ${chosen.name}. Vorlage bleibt unverändert.`),
      h('p', {class: 'muted'}, chosenLast ? `Zuletzt ${chosen.name}${chosen.equipment ? ` (${chosen.equipment})` : ''}: ${chosenLast.sets.filter(x => x.kind !== 'warmup').map(x => setText(f, x)).join(' · ')}`
        : `${chosen.name}: noch kein Verlauf. Keine Werte werden übernommen.`),
      fm.confirm && typed.length > 0 && h('p', {class: 'err', role: 'alert'}, `In ${typed.length === 1 ? 'einem offenen Satz' : `${typed.length} offenen Sätzen`} stehen schon Werte. Sie werden nicht übernommen. Nochmal tippen zum Tauschen.`)),
    !canSwap && h('p', {class: 'hint', 'data-key': 'swap-unavailable'}, 'Tauschen ist mit diesem App-Stand noch nicht verfügbar. „Später“ und „Überspringen“ funktionieren.'),
    ctx.errorFor(`swap-${ses.id}`),
    (!ses.physio || ownChoices.length > 0) && h('button', {type: 'button', class: 'primary full', 'data-key': 'swap-confirm', disabled: !chosen || !canSwap || !open.length || ctx.busy(`swap-${ses.id}`), onClick: doSwap},
      ctx.busy(`swap-${ses.id}`) ? 'Wird getauscht …' : chosen ? `${open.length} ${open.length === 1 ? 'offenen Satz' : 'offene Sätze'} tauschen` : 'Ersatz auswählen'),
    h('button', {type: 'button', class: 'decision', 'data-key': `swap-skip-${b.id}`, disabled: !open.length,
      onClick: () => { vs.skipped[b.id] = true; ctx.dropForm(`swap-${blockId}`); ctx.closeSheet(); ctx.announce(`${name} übersprungen`); }},
      h('strong', {}, 'Überspringen'), h('span', {}, 'Offene Sätze bleiben leer')),
    ctx.btn('Abbrechen', () => { ctx.dropForm(`swap-${blockId}`); ctx.closeSheet(); }, {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

/** Details for the exercise of a running session; values typed so far stay in the session form. */
function exInfoSheet(ctx, {sessionId, blockId}) {
  const {ses, b} = blockFrom(ctx, sessionId, blockId);
  if (!b) return missing(ctx, 'Übung nicht gefunden');
  const e = engineOf(ctx);
  const ex = e?.getExercise(b.exerciseId) ?? {...b.exercise, images: [], licenses: [], secondaryMuscles: []};
  return exerciseDetail(ctx, {...ex, equipment: deviceOf(b) || ex.equipment}, {back: () => ctx.closeSheet(), backKey: 'detail-back', sessionId: ses.id, noAlternatives: ses.physio,
    onSwap: openSets(b).length ? alt => ctx.openSheet('swap', {sessionId: ses.id, blockId: b.id, pick: alt.id}, 'focus-media') : null});
}
exInfoSheet.full = true;

function sessionMenuSheet(ctx, {sessionId}) {
  const {h} = ctx;
  const s = ctx.snap();
  const ses = draftOf(ctx, s, sessionId);
  if (!ses) return missing(ctx, 'Training nicht gefunden');
  const m = settings(s);
  const note = h('textarea', {'data-key': 'ses-note', maxlength: 500, onInput: ev => { ses.note = ev.target.value; persist(ctx, ses); }});
  note.value = ses.note ?? '';
  const pauses = [...new Set(ses.blocks.map(b => b.pause ?? 0))];
  const current = pauses.length === 1 ? pauses[0] : null;
  return h('div', {class: 'stack menu'},
    h('h2', {id: 'sheet-title'}, 'Training'),
    !ses.physio && m.sports.length > 1 && ctx.labeled('Sportart', h('select', {'data-key': 'ses-sport',
      onChange: ev => { ses.sportId = ev.target.value; persist(ctx, ses, {now: true}); ctx.render(); }}, m.sports.map(sp => h('option', {value: sp.id, selected: sp.id === ses.sportId}, sp.name)))),
    ses.blocks.length > 0 && h('fieldset', {class: 'stack plain'},
      h('legend', {class: 'field-legend'}, 'Pausentimer für alle Übungen'),
      h('div', {class: 'seg'}, [0, ...REST_CHOICES].map(sec => h('button', {type: 'button', 'aria-pressed': String(current === sec), 'data-key': `rest-all-${sec}`,
        onClick: () => { for (const b of ses.blocks) { if (sec) b.pause = sec; else delete b.pause; } persist(ctx, ses, {now: true}); ctx.ui.focusKey = `rest-all-${sec}`; ctx.render(); }},
        sec ? clock(sec) : 'Aus'))),
      h('p', {class: 'hint'}, 'Startet nach jedem abgehakten Arbeitssatz. Ohne Benachrichtigung im Hintergrund, es wird nie automatisch abgehakt.')),
    ctx.labeled('Notiz', note, 'Optional'),
    ctx.btn('Minimieren', () => { ctx.ui.sheet = null; leave(ctx, ses); }, {class: 'full', 'data-key': 'ses-later-menu'}),
    ctx.btn('Training verwerfen', () => ctx.openSheet('discard', {sessionId: ses.id}, 'ses-menu'), {class: 'danger full', 'data-key': 'ses-discard'}),
    ctx.btn('Fertig', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel', 'data-autofocus': ''}));
}

// ---------- finish ----------
function templateChanges(ctx, ses) {
  const t = ses.templateRef ? engineOf(ctx)?.templates().find(x => x.id === ses.templateRef.id) : null;
  if (!t) return null;
  const was = t.blocks.map(b => ({id: b.exerciseId, name: b.exercise?.name, n: b.setCount ?? (typeof b.sets === 'number' ? b.sets : 1)}));
  const now = ses.blocks.map(b => ({id: b.exerciseId, name: b.exercise?.name, n: b.sets.length}));
  const out = [];
  for (const x of now) { const old = was.find(y => y.id === x.id); if (!old) out.push(`${x.name} neu`); else if (old.n !== x.n) out.push(`${x.name}: ${old.n} → ${x.n} Sätze`); }
  for (const y of was) if (!now.some(x => x.id === y.id)) out.push(`${y.name} entfernt`);
  if (!out.length && now.map(x => x.id).join() !== was.map(y => y.id).join()) out.push('Reihenfolge geändert');
  return {template: t, changes: out};
}

function finishSheet(ctx, {sessionId}) {
  const {h, f} = ctx;
  const s = ctx.snap();
  const ses = draftOf(ctx, s, sessionId);
  if (!ses) return missing(ctx, 'Training nicht gefunden');
  const e = engineOf(ctx);
  const m = settings(s);
  const sport = m.sports.find(x => x.id === ses.sportId);
  const key = `finish-${ses.id}`;
  const dur = e?.duration(ses.id);
  const suggested = dur?.suggestedMinutes ?? 1;
  if (ses._finishMinutes == null) ses._finishMinutes = String(ses.minutes ?? suggested);
  if (ses._finishTitle == null) ses._finishTitle = ses.title || (ses.physio ? 'Physio' : sport?.name ?? '');
  const opens = ses.blocks.map(b => ({b, n: openSets(b).length})).filter(x => x.n);
  const workDone = ses.blocks.reduce((a, b) => a + b.sets.filter(x => x.done && x.kind !== 'warmup').length, 0);
  const tpl = templateChanges(ctx, ses);
  return h('div', {class: 'stack finish'},
    h('div', {class: 'row'}, ctx.pip({size: 56}), h('div', {class: 'grow'}, h('h2', {id: 'sheet-title', style: {margin: 0}}, 'Training abschließen'),
      h('p', {class: 'muted', style: {margin: 0}}, 'Kurz prüfen, dann speichern.'))),
    h('div', {class: 'stat-row'},
      [[`${ses.blocks.length}`, ses.blocks.length === 1 ? 'Übung' : 'Übungen'], [`${workDone}`, workDone === 1 ? 'Arbeitssatz' : 'Arbeitssätze']]
        .map(([v, l]) => h('span', {class: 'stat'}, h('b', {class: 'num'}, v), h('small', {}, l)))),
    opens.length > 0 && h('div', {class: 'banner past stack', role: 'note', 'data-key': 'finish-open'},
      h('strong', {}, `Noch offen: ${opens.reduce((a, x) => a + x.n, 0)} ${opens.reduce((a, x) => a + x.n, 0) === 1 ? 'Satz' : 'Sätze'}`),
      h('span', {}, opens.map(x => `${x.b.exercise?.name ?? 'Übung'} · ${x.n}`).join(', ')),
      h('span', {class: 'hint'}, 'Offene Sätze werden nicht als ausgeführt gespeichert.')),
    ctx.labeled('Titel', h('input', {type: 'text', maxlength: 100, value: ses._finishTitle, 'data-key': 'ses-finish-title', onInput: ev => { ses._finishTitle = ev.target.value; }})),
    ctx.labeled('Dauer in Minuten', h('input', {type: 'text', inputmode: 'numeric', 'data-key': 'ses-minutes', value: ses._finishMinutes,
      'aria-invalid': ctx.ui.errors['ses-minutes'] ? 'true' : null, onInput: ev => { ses._finishMinutes = ev.target.value; }}),
      `Seit Start ${suggested} Min. Bitte die tatsächliche Dauer bestätigen.`, 'ses-minutes'),
    ses.physio && painFields(ctx, ses, ['leftAfter', 'rightAfter'], 'Beschwerden nachher', mut => { mut(); persist(ctx, ses); }),
    tpl ? h('fieldset', {class: 'stack plain'},
      h('legend', {class: 'field-legend'}, `Vorlage „${tpl.template.title}“`),
      tpl.changes.length ? [h('ul', {class: 'plain-list', 'data-key': 'tpl-changes'}, tpl.changes.map(c => h('li', {}, c))),
        h('label', {class: 'check'}, h('input', {type: 'checkbox', 'data-key': 'ses-template', checked: !!ses._saveTemplate, onChange: ev => { ses._saveTemplate = ev.target.checked; }}),
          'Diese Änderungen in die Vorlage übernehmen')]
        : h('p', {class: 'hint'}, 'Keine Änderungen an der Vorlage.'))
      : h('label', {class: 'check'}, h('input', {type: 'checkbox', 'data-key': 'ses-template', checked: !!ses._saveTemplate, onChange: ev => { ses._saveTemplate = ev.target.checked; }}),
        'Als Vorlage sichern'),
    h('p', {class: 'hint'}, 'Eine Vorlage übernimmt Übungen, Reihenfolge und Satzzahl, keine Werte, Haken oder Beschwerden.'),
    ctx.errorFor(key),
    h('button', {type: 'button', class: 'primary full', 'data-key': 'ses-finish-confirm', 'data-autofocus': '', disabled: ctx.busy(key),
      onClick: () => finish(ctx, s, ses, suggested)}, ctx.busy(key) ? 'Wird gespeichert …' : opens.length ? 'Nur erledigte Sätze speichern' : 'Training speichern'),
    ctx.btn('Weitertrainieren', () => ctx.closeSheet(), {class: opens.length ? 'full' : 'ghost full', 'data-key': 'sheet-cancel'}));
}

async function finish(ctx, s, ses, suggested) {
  const key = `finish-${ses.id}`;
  const f = ctx.f, e = engineOf(ctx);
  if (ctx.busy(key)) return;
  if (Object.keys(ctx.ui.errors).some(k => k.startsWith('pain-') && ctx.ui.errors[k])) { ctx.ui.errors[key] = 'Bitte Beschwerden als 0 bis 10 eintragen oder leer lassen.'; ctx.render(); return; }
  const minutes = f.parsePositiveInt(String(ses._finishMinutes ?? '').trim() || String(suggested), 1440);
  delete ctx.ui.errors['ses-minutes']; delete ctx.ui.errors[key];
  if (minutes == null) { ctx.ui.errors['ses-minutes'] = 'Ganze Minuten von 1 bis 1440.'; ctx.ui.focusKey = 'ses-minutes'; ctx.render(); return; }
  const title = String(ses._finishTitle ?? '').trim();
  if (!title) { ctx.ui.errors[key] = 'Bitte einen Titel eingeben.'; ctx.ui.focusKey = 'ses-finish-title'; ctx.render(); return; }
  const day = ctx.store.read(ses.date ?? s.date);
  if (day.day.rest && !ses._liftRest) { ses._liftRest = true; ctx.ui.errors[key] = 'Dieser Tag ist als Pause markiert. Nochmal tippen hebt die Pause auf und speichert das Training.'; ctx.render(); return; }
  ctx.ui.pending[key] = {busy: true}; ctx.render();
  const done = r => { delete ctx.ui.pending[key]; if (!r.ok) { ctx.ui.errors[key] = f.errorText(r.code ?? 'STORAGE'); ctx.render(); } return r; };
  if (ses.title !== title) { ses.title = title; ses._dirty = true; }
  const saved = await flushSession(ctx, ses);
  if (!saved.ok) return done(saved);
  if (day.day.rest) { delete ctx.ui.pending[key]; const r = await ctx.run(`${key}-rest`, 'REST', {rest: false}, {quiet: true, date: ses.date}); if (!r.ok) return done(r); ctx.ui.pending[key] = {busy: true}; }
  const tpl = templateChanges(ctx, ses);
  const versions = e.templates().filter(t => t.id === ses.templateRef?.id);
  const saveTemplate = ses._saveTemplate ? {id: ses.templateRef?.id ?? f.uuid(), version: Math.max(0, ...versions.map(t => t.version)) + 1,
    title: tpl?.template.title ?? title, sportId: ses.physio ? null : ses.sportId, physio: ses.physio, ...(ses.physio ? {confirmedPhysio: true} : {})} : null;
  // One command id per finish attempt: a retry after a timeout is applied once (T12).
  ses._finishCmd ??= f.uuid();
  const res = done(await e.finishSession(ses.id, {minutes, saveTemplate}, {id: ses._finishCmd}));
  if (!res.ok) return;
  const vol = e.volume({sessionId: ses.id});
  delete ctx.ui.forms[`session-${ses.id}`];
  ctx.dropForm(`ses-view-${ses.id}`);
  savingFor(ctx).delete(ses.id);
  ctx.ui.sheet = null; ctx.ui.history = [];
  ctx.go('today', {}, {replace: true});
  ctx.feedback(res, 'Training gespeichert', {title: 'Training geschafft!', stats: [[`${minutes}`, minutes === 1 ? 'Minute' : 'Minuten'],
    [`${vol.workSets}`, vol.workSets === 1 ? 'Arbeitssatz' : 'Arbeitssätze'], vol.volumeKgReps != null ? [f.num(vol.volumeKgReps), 'kg Volumen'] : null].filter(Boolean)});
  ctx.render();
}

register({
  views: {session: sessionView},
  sheets: {setMenu: setMenuSheet, blockMenu: blockMenuSheet, sesMenu: sessionMenuSheet, finish: finishSheet, swap: swapSheet, exInfo: exInfoSheet}
});
