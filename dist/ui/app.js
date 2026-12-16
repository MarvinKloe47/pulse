// Pulse 1.0 mobile UI. Contract: contract/README.md (Releasevertrag 1.0, Vertrag v1, Ergänzungen 1.1/1.2).
// mount(root, store, engine) renders, subscribes and returns an unmount function. The Exercise Engine is created
// and disposed by the entry point (dist/main.js); the UI only subscribes to it.
// The UI never talks to Supabase, never computes XP/levels/quests and never writes demo data.

import {h, pip, icon} from './dom.js';
import {ico} from './art.js';
import * as f from './format.js';

import {VIEWS, SHEETS} from './registry.js';
// Feature modules register their views and sheets on import.
import './views-core.js';
import './views-movement.js';
import './views-library.js';
import './views-session.js';
import './views-supplements.js';
import './views-evening.js';
import './views-week.js';

let cssLoaded = false;
function ensureCss() {
  if (cssLoaded || typeof document === 'undefined') return;
  cssLoaded = true;
  if (document.querySelector('link[data-pulse-ui]')) return;
  document.head.appendChild(h('link', {rel: 'stylesheet', href: new URL('./app.css', import.meta.url).href, 'data-pulse-ui': ''}));
}

const NAV = [
  {view: 'today', label: 'Heute', icon: ico.home},
  {view: 'move', label: 'Training', icon: ico.training, also: ['session']},
  {view: 'week', label: 'Woche', icon: ico.week},
  {view: 'shelf', label: 'Regal', icon: ico.shelf},
  {view: 'profile', label: 'Profil', icon: ico.profile, also: ['modules']}
];

export function mount(root, store, engine) {
  ensureCss();
  const ui = freshUi();
  const timers = new Set();
  let actionQueue = Promise.resolve();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const live = h('div', {class: 'sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true'});
  const view = h('div');
  root.classList.add('pulse');
  if (!root.hasAttribute('lang')) root.setAttribute('lang', 'de');
  root.replaceChildren(view, live);
  const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  function freshUi() {
    return {view: 'today', params: {}, history: [], date: null, sheet: null, toast: null, celebrate: null, forms: {},
      pending: {}, errors: {}, pipAnim: null, skipSetup: false, account: undefined, lastToday: null, focusKey: null,
      prefs: {}, rest: null, justDone: null};
  }

  // ---- state access ----
  function status() { return store.status(); }
  function snap() {
    const s = status();
    if (s.auth === 'signedOut') return null;
    try { return store.read(ui.date ?? undefined); } catch { return null; }
  }
  function today() { return snap()?.today; }
  /** Today's snapshot: profile and plan edits always start from the plan valid today. */
  function todaySnap() { try { if(status().auth === 'signedOut') return null; const s=store.read(); return {...s, ...(store.editablePlan?.() ?? {})}; } catch { return null; } }
  function selectedDate() { return ui.date ?? today(); }
  function reduced() { return !!(todaySnap()?.profile?.reduceMotion || motionQuery?.matches); }

  // ---- forms: values live in memory so re-renders keep them; passwords are never kept ----
  function form(id, init) {
    if (!ui.forms[id]) ui.forms[id] = typeof init === 'function' ? init() : {...(init ?? {})};
    return ui.forms[id];
  }
  function dropForm(id) { delete ui.forms[id]; delete ui.errors[id]; delete ui.pending[id]; }

  function input(formId, name, attrs = {}) {
    const fm = form(formId);
    return h('input', {type: 'text', ...attrs, value: fm[name] ?? '', 'data-key': `${formId}.${name}`,
      'aria-invalid': ui.errors[`${formId}.${name}`] ? 'true' : null,
      onInput: e => { fm[name] = e.target.value; fm._dirty = true; attrs.onInput?.(e); }});
  }
  function textarea(formId, name, attrs = {}) {
    const fm = form(formId);
    const t = h('textarea', {...attrs, 'data-key': `${formId}.${name}`, maxlength: attrs.maxlength ?? 500,
      onInput: e => { fm[name] = e.target.value; fm._dirty = true; }});
    t.value = fm[name] ?? '';
    return t;
  }
  function labeled(label, control, hint, errKey) {
    const id = 'f-' + (control.dataset.key ?? Math.random().toString(36).slice(2)).replace(/[^\w-]/g, '-');
    control.id = id;
    const errId = id + '-err', hintId = id + '-hint';
    const err = errKey && ui.errors[errKey];
    if (hint || err) control.setAttribute('aria-describedby', [hint && hintId, err && errId].filter(Boolean).join(' '));
    return h('label', {class: 'field', for: id}, label, control,
      hint && h('span', {class: 'hint', id: hintId}, hint),
      err && h('span', {class: 'err', id: errId}, err));
  }
  function fieldError(key, msg) { ui.errors[key] = msg; }

  // ---- navigation ----
  function go(name, params = {}, {replace = false} = {}) {
    if (!replace && ui.view !== name) ui.history.push({view: ui.view, params: ui.params});
    ui.view = name; ui.params = params; ui.focusKey = 'heading';
    render();
    if (typeof scrollTo === 'function') try { scrollTo(0, 0); } catch {}
  }
  function back() {
    const prev = ui.history.pop() ?? {view: 'today', params: {}};
    ui.view = prev.view; ui.params = prev.params; ui.focusKey = ui.returnKey ?? 'heading'; ui.returnKey = null;
    render();
  }
  function openSheet(name, params = {}, trigger) {
    ui.sheet = {name, params, formDate: selectedDate(), openedOn:today(), followToday: ui.date == null, trigger: trigger ?? document.activeElement?.dataset?.key};
    ui.focusKey = 'sheet';
    render();
  }
  function closeSheet() {
    const t = ui.sheet?.trigger;
    if (ui.sheet?.formId) dropForm(ui.sheet.formId);
    ui.sheet = null; ui.focusKey = t ?? null;
    render();
  }
  function setDate(iso) {
    ui.date = iso && iso !== today() ? iso : null;
    render();
  }

  // ---- feedback ----
  function announce(msg) { live.textContent = ''; later(() => { live.textContent = msg; }, 40); }
  function feedback(res, label, extra = null) {
    const xp = res.xpDelta ?? 0;
    const msg = xp > 0 ? `${label}. +${xp} XP` : xp < 0 ? `${label}. ${xp} XP` : `${label}.`;
    // A finished training always gets its summary overlay; other bookings celebrate only new XP.
    const celebrate = (xp > 0 || !!extra) && !reduced() && !ui.lastWasPast;
    ui.pipAnim = reduced() ? null : (xp > 0 ? 'jump' : 'nudge');
    later(() => { ui.pipAnim = null; }, 600);
    const showFor = extra ? 2400 : 1600;
    const startUndo = celebrate ? showFor : 0;
    const cid = Symbol('celebrate');
    ui.celebrate = celebrate ? {id: cid, msg: xp > 0 ? `+${xp} XP` : '', label, xp, ...(extra ?? {})} : null;
    if (celebrate) later(() => { if (ui.celebrate?.id === cid) { ui.celebrate = null; render(); } }, showFor);
    const id = Symbol('toast');
    ui.toast = {id, msg, token: res.undoToken ?? null, until: Date.now() + startUndo + 8000, kind: 'ok'};
    later(() => { if (ui.toast?.id === id) { ui.toast = null; render(); } }, startUndo + 8000);
    announce(msg);
  }
  function errorToast(code, retry) {
    const id = Symbol('toast');
    ui.toast = {id, msg: f.errorText(code), kind: 'err', retry};
    later(() => { if (ui.toast?.id === id) { ui.toast = null; render(); } }, 12000);
    announce(f.errorText(code));
  }

  /**
   * Dispatch one user action. The command id stays the same while the same payload is retried
   * (idempotent after timeouts); a changed payload gets a new id. Success is shown only after
   * the store confirms; on failure the form stays filled and no XP is shown.
   */
  async function run(key, type, payload, {date, label = 'Gespeichert', onOk, toastOnError = false, quiet = false, celebrate = null} = {}) {
    const p = ui.pending[key];
    if (p?.busy) return {ok: false, code: 'BUSY'};
    const json = JSON.stringify([type, payload, date ?? null]);
    const entry = p && p.json === json ? p : {id: f.uuid(), json};
    ui.pending[key] = entry; entry.busy = true;
    delete ui.errors[key];
    render();
    const account = ui.account;
    const previous = actionQueue; let release; actionQueue = new Promise(resolve => { release = resolve; });
    await previous;
    if(account !== ui.account){release();return {ok:false,code:'AUTH'};}
    const s = snap();
    const target = date ?? selectedDate();
    let res;
    try {
      const openedOn = ui.sheet?.openedOn;
      const confirmed = Object.values(ui.forms).some(fm => fm?._dateChoice === target);
      res = await store.dispatch({id: entry.id, revision: s?.revision ?? 0, date: target, openedOn, type, payload: confirmed ? {...payload,confirmDate:true} : payload});
    } catch (e) {
      res = {ok: false, code: e?.code ?? 'NETWORK'};
    }
    release();
    if(account !== ui.account) return res ?? {ok:false,code:'AUTH'};
    entry.busy = false;
    if (!res || !res.ok) {
      const code = res?.code ?? 'STORAGE';
      ui.errors[key] = f.errorText(code);
      ui.errorCodes = {...(ui.errorCodes ?? {}), [key]: code};
      if (code === 'CONFLICT') ui.conflict = true;
      if (toastOnError) errorToast(code, () => run(key, type, payload, {date, label, onOk, toastOnError, quiet, celebrate}));
      else announce(f.errorText(code));
      render();
      return res ?? {ok: false, code};
    }
    delete ui.pending[key];
    if (ui.errorCodes) delete ui.errorCodes[key];
    ui.lastWasPast = target !== today();
    if (!quiet) feedback(res, label, celebrate);
    onOk?.(res);
    render();
    return res;
  }

  async function undo() {
    const t = ui.toast;
    if (!t?.token) return;
    ui.toast = null;
    const res = await run('undo', 'UNDO', {token: t.token}, {label: 'Rückgängig gemacht', toastOnError: true});
    if (res.ok) { ui.toast = {...ui.toast, token: null}; ui.focusKey = 'heading'; render(); }
  }

  async function refreshAfterConflict() {
    const r = await store.refresh?.();
    if (!r || r.ok) ui.conflict = false;
    render();
  }

  // ---- shared building blocks for views ----
  const ctx = {
    store, engine, ui, h, f, pip, icon, ico, snap, todaySnap, status, today, selectedDate, reduced,
    form, dropForm, input, textarea, labeled, fieldError, go, back, openSheet, closeSheet, setDate, run, render: () => render(),
    announce, errorToast,
    /** Short confirmation with one action (for example undo of a local change). */
    actionToast(msg, label, fn) {
      const id = Symbol('toast');
      ui.toast = {id, msg, kind: 'ok', action: {label, fn}, until: Date.now() + 8000};
      later(() => { if (ui.toast?.id === id) { ui.toast = null; render(); } }, 8000);
      announce(msg);
    },
    /** Confirmation for an engine command that returned an undo token (store UNDO). */
    showUndo(res, msg) { feedback({...res, xpDelta: 0}, msg); },
    feedback: (res, label, extra) => feedback(res, label, extra),
    btn(label, onClick, attrs = {}) { return h('button', {type: 'button', ...attrs, onClick}, label); },
    errorFor(key) { const e = ui.errors[key]; return e ? h('p', {class: 'err', role: 'alert'}, e) : null; },
    busy(key) { return !!ui.pending[key]?.busy; },
    header(title, {backTo = true, sub} = {}) {
      return h('div', {}, h('div', {class: 'row'},
        backTo && h('button', {type: 'button', class: 'ghost', 'aria-label': 'Zurück', 'data-key': 'back', onClick: back}, icon.back()),
        h('h1', {tabindex: '-1', 'data-key': 'heading', class: 'grow'}, title)),
        sub && h('p', {class: 'muted'}, sub));
    },
    dateBanner,
    sheetForm(formId) { if (ui.sheet) ui.sheet.formId = formId; },
    /** Ask for confirmation if the day changed while a form was open (A10). Returns target date or null if waiting. */
    confirmDate(formId) {
      const sh = ui.sheet;
      if (!sh || sh.openedOn === today()) return sh?.formDate ?? selectedDate();
      const fm = form(formId);
      if (fm._dateChoice) return fm._dateChoice;
      fm._askDate = true; render();
      return null;
    },
    dateChoice(formId) {
      const sh = ui.sheet, fm = form(formId);
      if (!fm._askDate || fm._dateChoice) return null;
      return h('div', {class: 'banner past', role: 'alert'},
        h('span', {}, `Inzwischen ist ein neuer Tag. Für welchen Tag speichern?`),
        h('div', {class: 'row'},
          ctx.btn(f.formatDay(sh.formDate), () => { fm._dateChoice = sh.formDate; fm._askDate = false; render(); }, {'data-key': 'date-old'}),
          ctx.btn('Heute', () => { fm._dateChoice = today(); fm._askDate = false; render(); }, {'data-key': 'date-new'})));
    }
  };

  function dateBanner(s) {
    if (!s || s.date === s.today) return null;
    return h('div', {class: 'banner past', role: 'note'},
      h('span', {}, `Nachtrag für ${f.formatDay(s.date)}`),
      h('button', {type: 'button', 'data-key': 'back-today', onClick: () => setDate(null)}, 'Zurück zu heute'));
  }

  // ---- screens that are always present ----
  function loadingScreen() {
    return h('main', {class: 'stack', 'aria-busy': 'true'},
      h('div', {class: 'top'}, h('span', {class: 'brand'}, 'pulse.')),
      h('p', {class: 'muted'}, 'Lädt …'));
  }

  function loginScreen(st) {
    const fm = form('login', {email: ''});
    const key = 'login';
    const signup = !!fm.signup;
    const toggle = () => {
      fm.signup = !signup; fm.notice = ''; delete ui.errors[key];
      ui.focusKey = 'heading'; render();
    };
    const submit = async e => {
      e.preventDefault();
      if (ctx.busy(key)) return;
      fm.notice = '';
      if (!e.target.reportValidity()) return;
      const pw = e.target.querySelector('input[type=password]');
      const password = pw.value; pw.value = '';
      const email = fm.email.trim();
      if (signup) {
        const repeat = e.target.querySelector('[name=repeat]');
        const matches = repeat.value === password; repeat.value = '';
        if (!matches) { ui.errors[key] = 'Die Passwörter stimmen nicht überein.'; render(); return; }
      }
      delete ui.errors[key];
      if (!email || !password) { ui.errors[key] = 'Bitte E-Mail und Passwort eingeben.'; render(); return; }
      ui.pending[key] = {busy: true}; render();
      let res;
      try { res = signup ? await store.signUp(email, password) : await store.signIn(email, password); } catch (err) { res = {ok: false, code: err?.code ?? 'NETWORK'}; }
      delete ui.pending[key];
      if (!res?.ok) ui.errors[key] = ({
        RATE_LIMIT:'Bitte warte einen Moment und versuche es erneut.',
        SIGNUP_DISABLED:'Die Registrierung ist derzeit deaktiviert.',
        WEAK_PASSWORD:'Wähle ein stärkeres Passwort.',
        INVALID_EMAIL:'Prüfe deine E-Mail-Adresse.',
        MAIL_RESTRICTED:'Der Mailversand ist für diese Adresse noch nicht freigeschaltet.',
        SIGNUP_FAILED:'Registrierung nicht abgeschlossen. Versuche die Anmeldung oder probiere es später erneut.'
      })[res?.code] ?? f.errorText(res?.code ?? 'AUTH');
      else if (signup && res.confirmationRequired) {
        fm.signup = false;
        fm.notice = 'Prüfe dein Postfach und den Spamordner. Wenn du eine Bestätigungsmail erhältst, öffne den Link und melde dich danach hier an.';
        ui.focusKey = 'heading';
      }
      else { dropForm('login'); ui.focusKey = 'heading'; }
      render();
    };
    const busy = ctx.busy(key);
    return h('main', {class: 'stack'},
      h('div', {class: 'top'}, h('span', {class: 'brand'}, 'pulse.'), statusPill(st)),
      h('div', {class: 'row'}, pip({size: 72}), h('h1', {tabindex: '-1', 'data-key': 'heading', class: 'grow'}, signup ? 'Konto erstellen' : 'Anmelden')),
      h('p', {class: 'muted', role: 'status'}, fm.notice || (signup ? 'Dein persönliches Pulse-Konto mit E-Mail und Passwort.' : 'Melde dich mit deinem Pulse-Konto an.')),
      h('form', {class: 'stack', onSubmit: submit, novalidate: true},
        labeled('E-Mail', input('login', 'email', {type: 'email', autocomplete: 'username', inputmode: 'email', required: true})),
        labeled('Passwort', h('input', {type: 'password', autocomplete: signup ? 'new-password' : 'current-password', minlength: signup ? 8 : null, required: true, 'data-key': 'login.password'}),
          signup ? 'Mindestens 8 Zeichen.' : 'Wird nicht gespeichert.'),
        signup ? labeled('Passwort wiederholen', h('input', {type:'password', name:'repeat', autocomplete:'new-password', required:true, 'data-key':'login.repeat'})) : null,
        ctx.errorFor(key),
        h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'login-submit'}, busy ? 'Bitte warten …' : signup ? 'Konto erstellen' : 'Anmelden')),
      typeof store.signUp === 'function' ? h('button', {type:'button', class:'full', disabled:busy, onClick:toggle}, signup ? 'Zurück zur Anmeldung' : 'Konto erstellen') : null);
  }

  function recoveryScreen(s) {
    return h('main', {class: 'stack'},
      h('div', {class: 'top'}, h('span', {class: 'brand'}, 'pulse.'), statusPill(status())),
      h('h1', {tabindex: '-1', 'data-key': 'heading'}, 'Daten prüfen'),
      h('div', {class: 'banner error', role: 'alert'}, f.errorText(s.error)),
      h('p', {}, 'Es wurde nichts überschrieben. Sichere zuerst die Rohdaten. Danach kannst du eine geprüfte Sicherung einlesen oder bewusst neu beginnen.'),
      VIEWS.dataTools ? VIEWS.dataTools(ctx, {recovery: true}) :
        ctx.btn('Rohdaten exportieren', () => downloadExport(), {class: 'primary full', 'data-key': 'export'}));
  }

  function downloadExport() {
    const json = store.exportJSON();
    const blob = new Blob([json], {type: 'application/json'});
    const a = h('a', {href: URL.createObjectURL(blob), download: `pulse-sicherung-${today() ?? 'export'}.json`});
    document.body.appendChild(a); a.click(); a.remove();
    later(() => URL.revokeObjectURL(a.href), 2000);
  }
  ctx.downloadExport = downloadExport;

  function statusPill(st) {
    const conflict = ui.conflict || st.phase === 'conflict';
    const phase = conflict ? 'conflict' : st.phase;
    if (st.auth === 'signedOut' && phase === 'ready') return h('span', {class: 'status', 'data-phase': 'loading', 'data-key': 'status'}, 'Nicht angemeldet');
    return h('span', {class: 'row', style: {gap: '6px'}},
      st.mode === 'local' && h('span', {class: 'local-badge'}, 'Nur auf diesem Gerät'),
      h('span', {class: 'status', 'data-phase': phase, 'data-key': 'status'}, f.PHASE_TEXT[phase] ?? phase));
  }
  ctx.statusPill = statusPill;

  function conflictBanner() {
    if (!ui.conflict && status().phase !== 'conflict') return null;
    return h('div', {class: 'banner error', role: 'alert'},
      h('span', {}, 'Konflikt: Die Daten wurden an anderer Stelle geändert. Nichts wurde überschrieben.'),
      ctx.btn('Neu laden', refreshAfterConflict, {'data-key': 'conflict-reload'}));
  }

  function movementActive(s) {
    const m = s?.movement?.settings;
    return !!(m && ((m.sports ?? []).length || m.physioEnabled));
  }
  /** "Training fortsetzen": the running session is one tap away from every other view. */
  function resumeBar(s) {
    if (ui.view === 'session' || ui.view === 'move' || ui.sheet) return null;
    const open = (s?.movement?.drafts ?? []).filter(d => !d.date || d.date === s.today);
    if (!open.length) return null;
    const d = [...open].sort((a, b) => String(b.updatedAt ?? b.startedAt ?? '').localeCompare(String(a.updatedAt ?? a.startedAt ?? '')))[0];
    const sets = d.blocks.reduce((a, b) => a + b.sets.length, 0), done = d.blocks.reduce((a, b) => a + b.sets.filter(x => x.done).length, 0);
    return h('button', {type: 'button', class: 'resume-bar', 'data-key': 'resume-bar', 'aria-label': `Training fortsetzen: ${d.title || 'Training'}, ${done} von ${sets} Sätzen`,
      onClick: () => { ui.history = []; go('session', {id: d.id}, {replace: true}); }},
      ico.play(18), h('span', {class: 'grow'}, h('b', {}, 'Training fortsetzen'), h('small', {}, `${d.title || 'Training'} · ${done}/${sets} Sätze`)));
  }
  function nav(s) {
    const items = NAV.filter(n => VIEWS[n.view] && (n.view !== 'move' || movementActive(s) || ui.view === 'move'));
    const owner = items.find(n => n.view === ui.view || n.also?.includes(ui.view))?.view ?? 'today';
    return h('nav', {class: 'pulse-nav', 'aria-label': 'Hauptnavigation'}, h('div', {style: {'--n': items.length}},
      items.map(n => h('button', {type: 'button', 'data-key': 'nav-' + n.view, 'aria-label': n.label,
        'aria-current': owner === n.view ? 'page' : null,
        onClick: () => { ui.history = []; go(n.view, {}, {replace: true}); }}, h('span', {class: 'nav-ico'}, n.icon(24)), h('span', {class: 'nav-label'}, n.label)))));
  }

  function toast() {
    const t = ui.toast;
    if (!t) return null;
    if (t.kind === 'err') return h('div', {class: 'pulse-toast err', role: 'alert'}, h('span', {}, t.msg),
      h('div', {class: 'row'},
        t.retry && ctx.btn('Erneut versuchen', () => { ui.toast = null; t.retry(); }, {'data-key': 'toast-retry'}),
        ctx.btn('Schließen', () => { ui.toast = null; render(); }, {'data-key': 'toast-close', class: 'ghost'})));
    return h('div', {class: 'pulse-toast'}, h('span', {}, t.msg),
      t.action && ctx.btn(t.action.label, () => { ui.toast = null; t.action.fn(); }, {'data-key': 'toast-action'}),
      t.token && Date.now() < t.until && h('button', {type: 'button', 'data-key': 'undo', onClick: undo}, 'Rückgängig'));
  }

  function celebration() {
    const c = ui.celebrate;
    if (!c) return null;
    if (!c.node) c.node = celebrationNode(c);
    return c.node;
  }
  function celebrationNode(c) {
    const close = () => { ui.celebrate = null; render(); };
    if (!c.stats) return h('button', {type: 'button', class: 'pulse-celebrate', 'aria-label': 'Feier schließen', 'data-key': 'celebrate', onClick: close},
      h('span', {class: 'inner'}, h('span', {class: 'pip jump'}, pip({size: 96})), h('span', {class: 'xp'}, c.msg), h('span', {}, c.label)));
    // Training summary: Pip, XP from the store (never computed here) and plain facts of the session.
    return h('button', {type: 'button', class: 'pulse-celebrate long', 'aria-label': 'Zusammenfassung schließen', 'data-key': 'celebrate', onClick: close},
      h('span', {class: 'confetti', 'aria-hidden': 'true'}, Array.from({length: 14}, (_, i) => h('i', {style: {'--i': i}}))),
      h('span', {class: 'inner finish'},
        h('span', {class: 'pip jump'}, pip({size: 104})),
        h('span', {class: 'finish-title'}, c.title ?? c.label),
        c.msg && h('span', {class: 'xp pop'}, c.msg),
        h('span', {class: 'finish-stats'}, c.stats.map(([v, l]) => h('span', {}, h('b', {}, v), h('small', {}, l)))),
        h('span', {class: 'muted'}, 'Tippen zum Schließen')));
  }

  function sheet() {
    const sh = ui.sheet;
    if (!sh || !SHEETS[sh.name]) return null;
    const content = SHEETS[sh.name](ctx, sh.params);
    // The sheet frame stays the same node while the sheet is open, so the entry transition plays once
    // and re-renders (typing, live search) only swap the content.
    if (!sh.el) {
      const full = !!SHEETS[sh.name].full;
      const panel = h('div', {class: 'pulse-sheet' + (full ? ' full' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title', 'data-key': 'sheet', tabindex: '-1',
        onKeydown: e => {
          if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
          if (e.key === 'Tab') trapFocus(e);
        }});
      const back = h('div', {class: 'pulse-sheet-back' + (full ? ' full' : ''), onClick: e => { if (e.target === back) closeSheet(); }}, panel);
      sh.el = {back, panel};
    }
    sh.el.panel.replaceChildren(content);
    return sh.el.back;
  }
  function trapFocus(e) {
    const panel = e.currentTarget;
    const items = [...panel.querySelectorAll('button:not(:disabled),input:not(:disabled),select,textarea,a[href],[tabindex="0"]')].filter(el => el.tabIndex >= 0);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  // ---- render loop ----
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; render(); });
  }

  function render() {
    const st = status();
    const accountKey = st.auth === 'signedOut' ? null : `${st.mode}:${st.email ?? 'local'}`;
    if (accountKey !== ui.account) {
      // user switch or sign-out: drop everything that belonged to the old session
      for(const saved of ui.sessionSaving?.values() ?? []) clearTimeout(saved.timer);
      ui.sessionSaving=new Map();
      const keepFocus = ui.focusKey;
      Object.assign(ui, freshUi(), {account: accountKey, focusKey: keepFocus});
    }
    const active = document.activeElement;
    const restoreKey = ui.focusKey ?? (root.contains(active) ? active?.dataset?.key : null);
    const sel = root.contains(active) && typeof active?.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    ui.focusKey = null;

    let content, s = null, showNav = false;
    if (st.auth === 'signedOut') content = loginScreen(st);
    else {
      s = snap();
      if (!s || (!s.day && s.error !== 'CORRUPT') || (st.phase === 'loading' && !ui.loaded)) content = h('main', {class:'stack'}, loadingScreen(), st.error && h('p', {role:'alert'}, f.errorText(st.error)), st.error && ctx.btn('Erneut laden', () => store.refresh(), {'data-key':'load-retry'}));
      else {
        ui.loaded = true;
        if (ui.lastToday && s.today !== ui.lastToday && ui.date == null) announce('Neuer Tag. Die Tageslisten sind wieder frei.');
        ui.lastToday = s.today;
        if (s.error === 'CORRUPT') content = recoveryScreen(s);
        else if (needsSetup(s) && VIEWS.setup) content = VIEWS.setup(ctx, s, {initial: true});
        else {
          const fn = VIEWS[ui.view] ?? VIEWS.today;
          content = h('main', {class: 'stack' + (ui.view === 'session' ? ' in-session' : '')}, conflictBanner(), fn(ctx, s, ui.params));
          showNav = true;
        }
      }
    }
    const pulseClass = reduced() ? 'pulse rm' : 'pulse';
    root.className = [...root.classList].filter(c => c !== 'pulse' && c !== 'rm').concat(pulseClass.split(' ')).join(' ');
    const oldBars = new Map([...view.querySelectorAll('[data-bar]')].map(el => [el.dataset.bar, el.style.width]));
    // In a running session its own compact bar replaces the main navigation.
    const inSession = showNav && ui.view === 'session';
    view.replaceChildren(...[content, showNav && !inSession && resumeBar(s), showNav && !inSession && nav(s), showNav && sheet(), toast(), showNav && celebration()].filter(Boolean));
    if (!reduced()) animateBars(oldBars);

    // focus restore
    const target = restoreKey && (restoreKey === 'sheet'
      ? view.querySelector('.pulse-sheet [data-autofocus]') ?? view.querySelector('.pulse-sheet')
      : view.querySelector(`[data-key="${cssEscape(restoreKey)}"]`));
    if (target && document.activeElement !== target) {
      target.focus({preventScroll: restoreKey !== 'heading'});
      if (sel && typeof target.setSelectionRange === 'function' && target.type !== 'email') try { target.setSelectionRange(sel[0], sel[1]); } catch {}
    }
  }
  /** Progress bars are rebuilt on render; replay the change from the old width so the fill glides. */
  function animateBars(oldBars) {
    for (const el of view.querySelectorAll('[data-bar]')) {
      const from = oldBars.get(el.dataset.bar), to = el.style.width;
      if (from == null || from === to) continue;
      el.style.transition = 'none'; el.style.width = from;
      void el.offsetWidth;
      el.style.transition = ''; el.style.width = to;
    }
  }
  function cssEscape(s) { return globalThis.CSS?.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }
  function needsSetup(s) {
    if (ui.skipSetup) return false;
    const current=todaySnap() ?? s;
    return current.profile?.setupComplete === false || !current.movement || current.movement.settings == null;
  }
  ctx.skipSetup = async () => {
    if(store.editablePlan){const t=todaySnap();const r=await run('setup-skip','PLAN',{profile:{...t.profile,setupComplete:true},plan:t.plan},{quiet:true,date:today()});if(!r.ok)return;}
    ui.skipSetup = true; ui.view = 'today'; render();
  };

  // ---- lifecycle ----
  const unsub = store.subscribe(schedule);
  const unsubEngine = typeof engine?.subscribe === 'function' ? engine.subscribe(schedule) : null;
  // Keep the focused set row above the on-screen keyboard: iOS shrinks the visual viewport, not the layout.
  const vv = typeof visualViewport !== 'undefined' ? visualViewport : null;
  const onViewport = () => { const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); root.style.setProperty('--kb', `${Math.round(kb)}px`); root.classList.toggle('kb-open', kb > 80); };
  vv?.addEventListener('resize', onViewport);
  const onVisible = () => { if (document.visibilityState === 'visible' && status().auth !== 'signedOut') store.refresh?.(); };
  const onBeforeUnload = e => {
    const dirty = Object.values(ui.forms).some(x => x?._dirty) || Object.values(ui.pending).some(p => p?.busy);
    if (dirty) { e.preventDefault(); e.returnValue = ''; }
  };
  document.addEventListener('visibilitychange', onVisible);
  addEventListener('beforeunload', onBeforeUnload);
  const onMotion = () => render();
  motionQuery?.addEventListener?.('change', onMotion);
  render();

  return function unmount() {
    ui.disposed=true;
    for(const saved of ui.sessionSaving?.values() ?? []) clearTimeout(saved.timer);
    unsub();
    if (typeof unsubEngine === 'function') unsubEngine();
    vv?.removeEventListener('resize', onViewport);
    for (const t of timers) clearTimeout(t);
    document.removeEventListener('visibilitychange', onVisible);
    removeEventListener('beforeunload', onBeforeUnload);
    motionQuery?.removeEventListener?.('change', onMotion);
    root.replaceChildren();
    root.classList.remove('pulse', 'rm');
  };
}
