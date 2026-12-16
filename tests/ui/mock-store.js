// Test double for the Pulse store contract (contract/README.md, Releasevertrag 1.0).
// Lives only under tests/ui/. It is NOT the data core: rules here are simplified so the UI
// can be developed and tested without a backend. XP/quest logic below exists only so the
// double can return plausible xpDelta values; the UI never computes XP itself.
// All data is fictitious and created at runtime; nothing is read from or written to browser storage.

const clone = x => structuredClone(x);
const pad = n => String(n).padStart(2, '0');
const toDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (iso, n) => { const d = dayDate(iso); d.setDate(d.getDate() + n); return toDay(d); };
const weekday = iso => ((dayDate(iso).getDay() + 6) % 7) + 1;
const toMilli = s => s == null ? null : Math.round(Number(s) * 1000);
const fromMilli = m => {
  if (m == null) return null;
  const f = String(Math.abs(m) % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${m < 0 ? '-' : ''}${Math.floor(Math.abs(m) / 1000)}${f ? '.' + f : ''}`;
};
const AREAS = ['water', 'protein', 'supplement', 'movement', 'evening'];

export function emptyState() {
  return {
    revision: 1,
    xpBase: 0,
    profile: {name: '', reduceMotion: false},
    plan: {waterMl: null, proteinG: null, active: ['water', 'protein'], slots: [], routines: []},
    products: [],
    movement: {settings: null, exercises: [], templates: [], drafts: [], occurrences: [], proposal: null, series: [],
      favorites: [], weekProposal: null, weekPlan: null},
    days: {}
  };
}

/**
 * Scenario seeds. All values fictitious and only for UI tests.
 * 'empty'    – fresh account, triggers the one-time module choice.
 * 'figma'    – 3750 historical XP, one protein entry and a physio entry today (like snapshot.json, no water yet).
 */
export function seed(name, today) {
  const s = emptyState();
  if (name === 'empty') return s;
  s.profile.name = 'Testperson';
  s.plan = {
    waterMl: 2000, proteinG: 120,
    active: ['water', 'protein', 'supplement', 'movement', 'evening'],
    slots: [
      {id: 'slot-a', area: 'supplement', label: 'Morgens', time: '08:00', weekdays: [1, 2, 3, 4, 5, 6, 7], productId: 'prod-a', amount: '1'},
      {id: 'slot-b', area: 'supplement', label: 'Abends', time: '19:00', weekdays: [1, 2, 3, 4, 5, 6, 7], productId: 'prod-b', amount: '3'}
    ],
    routines: [{id: 'rt-1', name: 'Mein Abend', time: '21:30', weekdays: [1, 2, 3, 4, 5, 6, 7], steps: [
      {id: 'st-1', title: 'Gesicht reinigen', productId: null, productName: 'Testreiniger', note: 'Lauwarm', seconds: null, required: true},
      {id: 'st-2', title: 'Feuchtigkeitspflege', productId: null, productName: 'Testcreme', note: '', seconds: null, required: true},
      {id: 'st-3', title: 'Zähne putzen', productId: null, productName: '', note: '', seconds: null, required: false}
    ]}]
  };
  s.products = [
    {id: 'prod-a', kind: 'supplement', name: 'Testkapseln A', brand: 'Testmarke', form: 'Kapsel', labelText: '', source: '',
      strengthText: '', unit: 'Kapsel', pack: '30', stock: '4', stockSince: today, lowAt: '5', warnDays: 7, archived: false},
    {id: 'prod-b', kind: 'supplement', name: 'Testpulver B', brand: '', form: 'Pulver', labelText: 'Beispieltext vom Etikett', source: 'Etikett',
      strengthText: '', unit: 'g', pack: '500', stock: '10.5', stockSince: today, lowAt: null, warnDays: null, archived: false}
  ];
  s.movement.settings = {sports: [{id: 'sp-gym', name: 'Fitnessstudio', kind: 'gym'}], physioEnabled: true, mode: 'diary'};
  s.xpBase = 3750;
  s.days[today] = {entries: [
    {id: 'e-p1', kind: 'protein', amount: 85, time: '13:00', note: ''},
    {id: 'e-m1', kind: 'physio', amount: 15, time: '14:00', note: 'Übungen', physio: null}
  ], rest: false, checked: [], intakes: []};
  if (name === 'training') seedTraining(s, today);
  return s;
}

/** Test data only (never shipped): a chest history for T06, one template and seven documented days for the week proposal. */
function seedTraining(s, today) {
  const day = n => { const [y, m, d] = today.split('-').map(Number); const t = new Date(y, m - 1, d - n, 12); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  s.movement.settings = {sports: [{id: 'sp-gym', name: 'Fitnessstudio', kind: 'gym'}, {id: 'sp-fb', name: 'Fußball', kind: 'football'}, {id: 'sp-run', name: 'Laufen', kind: 'endurance'}],
    physioEnabled: true, mode: 'diary'};
  const ex = (id, name, equipment, muscleGroup, metric = 'kgReps') => ({id, name, equipment, muscleGroup, area: muscleGroup, metric});
  const fly = ex('pulse:butterfly', 'Butterfly', 'Maschine', 'Brust'), bench = ex('pulse:bench-barbell', 'Bankdrücken', 'Langhantel', 'Brust'),
    press = ex('pulse:overhead-press', 'Schulterdrücken', 'Kurzhanteln', 'Schultern');
  const set = (kg, reps, i, kind = 'work') => ({id: `x-${i}`, kind, done: true, kg: String(kg), reps, seconds: null, metres: null});
  const session = (id, date, title, blocks, minutes) => ({id, kind: 'training', amount: minutes, time: '18:00', note: title,
    details: {id, date, title, sportId: 'sp-gym', physio: false, type: 'workout', startedAt: `${date}T17:00:00.000Z`, minutes, note: '', pain: null, templateRef: null, occurrenceId: null,
      blocks: blocks.map(([e, sets], bi) => ({id: `${id}-b${bi}`, exerciseId: e.id, exercise: e, side: null, sets: sets.map((x, si) => ({...x, id: `${id}-b${bi}-s${si}`}))}))}});
  delete s.days[today];
  s.days[today] = blankDay();
  const plan = [[7, 'Brust & Schulter'], [6, null], [5, 'Fußball'], [4, 'Brust & Schulter'], [3, 'rest'], [2, 'Laufen'], [1, 'Brust & Schulter']];
  for (const [n, what] of plan) {
    const d = day(n); s.days[d] = blankDay();
    if (what === 'rest') s.days[d].rest = true;
    else if (what === 'Fußball') s.days[d].entries.push({id: `fb-${n}`, kind: 'sport', amount: 90, time: '19:00', note: 'Fußball · Training', details: {id: `fb-${n}`, title: 'Fußball', sportId: 'sp-fb', physio: false, type: 'practice', blocks: []}});
    else if (what === 'Laufen') s.days[d].entries.push({id: `run-${n}`, kind: 'sport', amount: 35, time: '07:00', note: 'Laufen · 5,2 km', details: {id: `run-${n}`, title: 'Laufen', sportId: 'sp-run', physio: false, type: 'individual', blocks: []}});
    else if (what) s.days[d].entries.push(session(`ses-${n}`, d, what, [
      [fly, [set(30, 12, 0, 'warmup'), set(35, 12, 1), set(35, 10, 2), set(35, 9, 3)]],
      [bench, [set(60, 8, 0), set(60, 8, 1), set(60, 7, 2)]],
      [press, [set(16, 10, 0), set(16, 9, 1)]]], 58));
    else s.days[d].entries.push({id: `ph-${n}`, kind: 'physio', amount: 20, time: '08:00', note: 'Knie', physio: {sets: 3, reps: 12, leftBefore: 3, rightBefore: null, leftAfter: 2, rightAfter: null}});
  }
  s.movement.templates.push({id: 'tpl-chest', version: 1, title: 'Brust & Schulter', sportId: 'sp-gym', physio: false,
    blocks: [{exerciseId: fly.id, exercise: fly, side: null, sets: 3}, {exerciseId: bench.id, exercise: bench, side: null, sets: 3}, {exerciseId: press.id, exercise: press, side: null, sets: 3}]});
}

// Same key rules as dist/core/validation.js sessionValid/blocksValid: unknown keys (UI helpers) are rejected.
const only = (o, allowed) => o && typeof o === 'object' && Object.keys(o).every(k => allowed.includes(k));
function sessionShapeValid(s) {
  if (!only(s, ['id', 'date', 'templateRef', 'occurrenceId', 'sportId', 'physio', 'title', 'type', 'startedAt', 'minutes', 'blocks', 'pain', 'note', 'restTimer'])) return false;
  if (s.occurrenceId != null) return false;
  return (s.blocks ?? []).every(b => only(b, ['id', 'exerciseId', 'exercise', 'side', 'targets', 'pause', 'equipmentConfig', 'setCount', 'sets'])
    && b.sets.every(x => only(x, ['id', 'kind', 'done', 'kg', 'reps', 'seconds', 'metres']) && ['warmup', 'work'].includes(x.kind)
      && (!x.done || b.exercise?.metric !== 'kgReps' || (x.kg != null && x.reps != null))));
}

function blankDay() { return {entries: [], rest: false, checked: [], intakes: []}; }

export function createMockStore(opts = {}) {
  const {
    mode = 'local', latency = 120, accounts = {'a@test.local': 'test-a', 'b@test.local': 'test-b'},
    scenario = 'empty', now = () => new Date()
  } = opts;
  let today = opts.today ?? toDay(now());
  const subs = new Set();
  const notify = () => subs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  const states = {}; // per account
  const ctl = {fail: [], offline: false, hang: false};
  let user = mode === 'local' ? 'local' : null;
  let st = null; // active state
  const status = {mode, auth: mode === 'local' ? 'local' : 'signedOut', email: null, phase: 'ready', error: null};
  const processed = new Map(); // id -> result (per account key prefix)
  let lastUndo = null;

  function account(key) {
    if (!states[key]) states[key] = typeof scenario === 'function' ? scenario(key, today) : seed(scenario, today);
    return states[key];
  }
  if (user) st = account(user);

  const wait = () => new Promise(r => setTimeout(r, latency));

  // ---- derived values (test double only) ----
  function dayOf(iso) { return st.days[iso] ?? blankDay(); }
  function plannedSlots(iso, area) { return st.plan.slots.filter(s => s.area === area && s.weekdays.includes(weekday(iso))); }
  function routineSteps(iso) {
    return st.plan.routines.filter(r => r.weekdays.includes(weekday(iso))).flatMap(r => r.steps);
  }
  function movementOn() { const m = st.movement.settings; return !!m && (m.sports.length > 0 || m.physioEnabled); }
  function quests(iso) {
    const d = dayOf(iso), q = {};
    for (const a of AREAS) {
      if (!st.plan.active.includes(a)) continue;
      if (a === 'water' || a === 'protein') q[a] = d.entries.some(e => e.kind === a);
      if (a === 'supplement') { const s = plannedSlots(iso, 'supplement'); if (s.length) q[a] = s.every(x => d.intakes.some(i => i.slotId === x.id && i.status !== 'open')); }
      if (a === 'movement' && movementOn()) q[a] = d.rest || d.entries.some(e => ['training', 'sport', 'physio'].includes(e.kind));
      if (a === 'evening') { const s = routineSteps(iso).filter(x => x.required); if (s.length) q[a] = s.every(x => d.checked.includes(x.id)); }
    }
    return q;
  }
  function totalXp() {
    let xp = st.xpBase;
    for (const iso of Object.keys(st.days)) xp += Object.values(quests(iso)).filter(Boolean).length * 50;
    return xp;
  }
  function stockOf(p) {
    return p.stock;
  }
  function alerts() {
    const out = [];
    for (const p of st.products) {
      if (p.archived || p.kind !== 'supplement' || p.stock == null) continue;
      const m = toMilli(p.stock);
      if (m === 0) out.push({productId: p.id, state: 'empty', firstShortDate: null});
      else if (p.lowAt != null && m <= toMilli(p.lowAt)) out.push({productId: p.id, state: 'low', firstShortDate: null});
    }
    return out;
  }
  function streak() {
    let n = 0, iso = today;
    if (!Object.values(quests(iso)).some(Boolean)) iso = addDays(iso, -1);
    for (let i = 0; i < 400; i++, iso = addDays(iso, -1)) {
      const d = st.days[iso];
      if (d?.rest && !d.entries.length) continue;
      if (Object.values(quests(iso)).some(Boolean)) n++; else break;
    }
    return n;
  }

  function snapshot(iso) {
    const d = dayOf(iso), xp = totalXp();
    const sum = k => d.entries.filter(e => e.kind === k).reduce((a, e) => a + e.amount, 0);
    return clone({
      revision: st.revision, date: iso, today, error: null,
      profile: st.profile, plan: st.plan, products: st.products.map(p => ({...p, stock: stockOf(p)})), alerts: alerts(),
      movement: {...st.movement, drafts: st.movement.drafts.filter(x => x.date === iso || !x.date)},
      day: {
        entries: d.entries, rest: d.rest, checked: d.checked,
        intakes: d.intakes.map(i => ({...i, productId: st.plan.slots.find(s => s.id === i.slotId)?.productId ?? i.productId ?? null})),
        waterMl: sum('water'), proteinG: sum('protein'),
        minutes: d.entries.filter(e => ['training', 'sport', 'physio'].includes(e.kind)).reduce((a, e) => a + e.amount, 0)
      },
      quests: quests(iso),
      xp, level: 1 + Math.floor(xp / 500), levelXP: xp % 500, streak: streak(), badges: []
    });
  }

  /** Days with a finished unit or a deliberate rest day (week proposal rule of the engine contract). */
  function recordedDates() {
    return Object.keys(st.days).filter(d => d <= today && (st.days[d].rest || st.days[d].entries.some(e => ['training', 'sport', 'physio'].includes(e.kind)))).sort();
  }

  // ---- commands ----
  const fail = code => ({ok: false, code});
  const isInt = (n, max) => Number.isInteger(n) && n > 0 && n <= max;
  function validEntry(e) {
    if (!e || typeof e.id !== 'string' || !['water', 'protein', 'training', 'sport', 'physio'].includes(e.kind)) return false;
    const max = ['water', 'protein'].includes(e.kind) ? 99999 : 1440;
    if (!isInt(e.amount, max)) return false;
    if (e.time != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)) return false;
    if (e.note != null && (typeof e.note !== 'string' || e.note.length > 500)) return false;
    if (e.physio) for (const k of ['leftBefore', 'rightBefore', 'leftAfter', 'rightAfter'])
      if (e.physio[k] != null && !(Number.isInteger(e.physio[k]) && e.physio[k] >= 0 && e.physio[k] <= 10)) return false;
    return true;
  }
  function mutate(cmd, d) {
    const p = cmd.payload ?? {};
    switch (cmd.type) {
      case 'ADD':
        if (!validEntry(p.entry) || d.entries.some(e => e.id === p.entry.id)) return 'INVALID';
        if (p.entry.kind !== 'water' && p.entry.kind !== 'protein' && d.rest) return 'CONFLICT';
        d.entries.push(clone(p.entry)); return null;
      case 'EDIT': {
        const i = d.entries.findIndex(e => e.id === p.entry?.id);
        if (i < 0 || !validEntry(p.entry)) return 'INVALID';
        d.entries[i] = clone(p.entry); return null;
      }
      case 'DELETE': {
        const i = d.entries.findIndex(e => e.id === p.entryId);
        if (i < 0) return 'INVALID'; d.entries.splice(i, 1); return null;
      }
      case 'REST':
        if (typeof p.rest !== 'boolean') return 'INVALID';
        if (p.rest && d.entries.some(e => ['training', 'sport', 'physio'].includes(e.kind))) return 'CONFLICT';
        d.rest = p.rest; return null;
      case 'CHECK':
        if (typeof p.done !== 'boolean' || typeof p.slotId !== 'string') return 'INVALID';
        d.checked = d.checked.filter(x => x !== p.slotId); if (p.done) d.checked.push(p.slotId); return null;
      case 'PLAN':
        if (!p.profile || !p.plan) return 'INVALID';
        st.profile = clone(p.profile); st.plan = clone(p.plan); return null;
      case 'PRODUCT_SAVE': {
        const prod = p.product; if (!prod?.id || !prod.name) return 'INVALID';
        const i = st.products.findIndex(x => x.id === prod.id);
        if (i < 0) st.products.push({...clone(prod), stockSince: cmd.date});
        else st.products[i] = {...clone(prod), stock: st.products[i].stock, stockSince: st.products[i].stockSince};
        return null;
      }
      case 'STOCK': {
        const prod = st.products.find(x => x.id === p.productId); if (!prod) return 'INVALID';
        if (p.mode === 'unknown') prod.stock = null;
        else if (p.mode === 'count') prod.stock = fromMilli(toMilli(p.amount));
        else if (p.mode === 'add') { if (prod.stock == null) return 'INVALID'; prod.stock = fromMilli(toMilli(prod.stock) + toMilli(p.amount)); }
        else return 'INVALID';
        return null;
      }
      case 'INTAKE': {
        const slot = st.plan.slots.find(s => s.id === p.slotId); if (!slot) return 'INVALID';
        const prod = st.products.find(x => x.id === slot.productId);
        const prev = d.intakes.find(i => i.slotId === p.slotId);
        // give back previous withdrawal
        if (prev?.status === 'taken' && prod?.stock != null && prev.withdrawn) prod.stock = fromMilli(toMilli(prod.stock) + toMilli(prev.withdrawn));
        d.intakes = d.intakes.filter(i => i.slotId !== p.slotId);
        d.checked = d.checked.filter(x => x !== p.slotId);
        if (p.status === 'open') return null;
        if (p.status === 'skipped') { d.intakes.push({slotId: p.slotId, status: 'skipped', amount: null, time: p.time ?? null}); return null; }
        if (p.status !== 'taken' || !(toMilli(p.amount) > 0)) return 'INVALID';
        let withdrawn = null;
        if (prod?.stock != null) {
          if (toMilli(prod.stock) < toMilli(p.amount)) return 'STOCK_LOW';
          prod.stock = fromMilli(toMilli(prod.stock) - toMilli(p.amount)); withdrawn = p.amount;
        }
        d.intakes.push({slotId: p.slotId, status: 'taken', amount: p.amount, time: p.time ?? null, withdrawn});
        d.checked.push(p.slotId);
        return null;
      }
      case 'MOVEMENT_SETTINGS':
        if (!Array.isArray(p.sports) || typeof p.physioEnabled !== 'boolean') return 'INVALID';
        st.movement.settings = clone({sports: p.sports, physioEnabled: p.physioEnabled, mode: p.mode ?? 'diary'});
        if ((p.sports.length || p.physioEnabled) && !st.plan.active.includes('movement')) st.plan.active.push('movement');
        if (!p.sports.length && !p.physioEnabled) st.plan.active = st.plan.active.filter(a => a !== 'movement');
        return null;
      case 'EXERCISE_SAVE': {
        if (!p.id || !p.name) return 'INVALID';
        const i = st.movement.exercises.findIndex(x => x.id === p.id);
        if (i < 0) st.movement.exercises.push(clone(p)); else st.movement.exercises[i] = clone(p);
        return null;
      }
      case 'TEMPLATE_SAVE':
        if (!p.id || !p.title) return 'INVALID';
        st.movement.templates.push(clone(p)); return null;
      case 'SESSION_SAVE': {
        const s = p.session; if (!s?.id || !sessionShapeValid(s)) return 'INVALID';
        const i = st.movement.drafts.findIndex(x => x.id === s.id);
        if (i < 0) st.movement.drafts.push(clone(s)); else st.movement.drafts[i] = clone(s);
        return null;
      }
      case 'SESSION_STOP':
        st.movement.drafts = st.movement.drafts.filter(x => x.id !== p.sessionId); return null;
      case 'SESSION_FINISH': {
        const s = st.movement.drafts.find(x => x.id === p.sessionId);
        if (!s) return d.entries.some(e => e.id === p.sessionId) ? null : 'INVALID';
        if (!isInt(p.minutes, 1440)) return 'INVALID';
        if (d.rest) return 'CONFLICT';
        const sport = st.movement.settings?.sports.find(x => x.id === s.sportId);
        const kind = s.physio ? 'physio' : sport?.kind === 'gym' ? 'training' : 'sport';
        const blocks = s.blocks.map(b => ({...b, sets: b.sets.filter(x => x.done)}));
        d.entries.push({id: s.id, kind, amount: p.minutes, time: s.startedAt?.slice(11, 16) ?? null, note: s.title,
          physio: s.physio ? (s.pain ?? null) : undefined, details: {...clone(s), blocks, minutes: p.minutes}});
        st.movement.drafts = st.movement.drafts.filter(x => x.id !== s.id);
        if (p.saveTemplate) {
          const prevVersions = st.movement.templates.filter(t => t.id === s.templateRef?.id);
          st.movement.templates.push({id: s.templateRef?.id ?? 'tpl-' + s.id, version: prevVersions.length + 1, title: s.title,
            sportId: s.physio ? null : s.sportId, physio: s.physio, confirmedPhysio: s.physio,
            blocks: s.blocks.map(b => ({exerciseId: b.exerciseId, exercise: b.exercise, side: b.side ?? null, ...(b.pause != null ? {pause: b.pause} : {}), sets: b.sets.length}))});
        }
        return null;
      }
      // ---- engine commands (exercise-api.md), simplified for the UI test double ----
      case 'EXERCISE_FAVORITE':
        if (typeof p.exerciseId !== 'string' || typeof p.favorite !== 'boolean') return 'INVALID';
        st.movement.favorites = st.movement.favorites.filter(x => x !== p.exerciseId);
        if (p.favorite) st.movement.favorites.push(p.exerciseId);
        return null;
      case 'SESSION_ADD_EXERCISES': {
        const s = st.movement.drafts.find(x => x.id === p.sessionId);
        if (!s || !Array.isArray(p.exercises) || !p.exercises.length) return 'INVALID';
        p.exercises.forEach((e, i) => {
          const at = st.movement.exercises.findIndex(x => x.id === e.id);
          if (at < 0) st.movement.exercises.push(clone(e)); else st.movement.exercises[at] = clone(e);
          s.blocks.push({id: p.blockIds[i], exerciseId: e.id, exercise: clone(e), side: null, equipmentConfig: e.equipment,
            sets: [{id: p.blockIds[i] + '-set', kind: 'work', done: false, kg: null, reps: null, seconds: null, metres: null}]});
        });
        return null;
      }
      case 'REST_TIMER': {
        const s = st.movement.drafts.find(x => x.id === p.sessionId); if (!s) return 'INVALID';
        if (p.seconds === null) s.restTimer = null;
        else { if (!isInt(p.seconds, 3600)) return 'INVALID'; const t = now(); s.restTimer = {id: cmd.id, seconds: p.seconds, startedAt: t.toISOString(), endsAt: new Date(t.getTime() + p.seconds * 1000).toISOString()}; }
        return null;
      }
      // Proposed by START.md (replaceOpenSets); the real command name is Codex's decision.
      case 'SESSION_REPLACE_OPEN': {
        const s = st.movement.drafts.find(x => x.id === p.sessionId);
        const bi = s?.blocks.findIndex(b => b.id === p.blockId) ?? -1;
        if (bi < 0 || !p.exercise) return 'INVALID';
        const b = s.blocks[bi], open = b.sets.filter(x => !x.done);
        if (!open.length) return 'INVALID';
        if (!p.confirmDiscardValues && open.some(x => ['kg', 'reps', 'seconds', 'metres'].some(k => x[k] != null))) return 'CONFLICT';
        const at = st.movement.exercises.findIndex(x => x.id === p.exercise.id);
        if (at < 0) st.movement.exercises.push(clone(p.exercise));
        const nb = {id: p.newBlockId, exerciseId: p.exercise.id, exercise: clone(p.exercise), side: b.side ?? null, equipmentConfig: p.exercise.equipment,
          ...(b.pause != null ? {pause: b.pause} : {}),
          sets: open.map((x, i) => ({id: `${p.newBlockId}-s${i}`, kind: x.kind, done: false, kg: null, reps: null, seconds: null, metres: null}))};
        b.sets = b.sets.filter(x => x.done);
        // like dist/core/exercise-commands.js: confirmed sets stay in the original block and the new block follows; nothing confirmed → replaced
        if (b.sets.length) s.blocks.splice(bi + 1, 0, nb); else s.blocks.splice(bi, 1, nb);
        return null;
      }
      case 'WEEK_PROPOSAL_BUILD': {
        const dates = recordedDates(); if (dates.length < 7) return 'INVALID';
        const items = [];
        for (const date of dates.slice(-7)) {
          const day = st.days[date], wd = weekday(date);
          if (day.rest) items.push({id: `${p.proposalId}-r-${date}`, sourceDate: date, sourceId: null, weekday: wd, title: 'Ruhetag', kind: 'rest', sportId: null, physio: false, selected: true, physioApproved: false, blocks: [], time: null});
          for (const e of day.entries.filter(x => ['training', 'sport', 'physio'].includes(x.kind))) {
            const physio = e.kind === 'physio';
            items.push({id: `${p.proposalId}-${items.length}`, sourceDate: date, sourceId: e.id, weekday: wd, title: e.details?.title || e.note || 'Einheit', kind: 'session',
              sportId: physio ? null : e.details?.sportId ?? st.movement.settings?.sports[0]?.id ?? null, physio, selected: !physio && e.details?.type !== 'match',
              physioApproved: false, time: e.time ?? null, blocks: (e.details?.blocks ?? []).map(({sets, ...b}) => ({...clone(b), setCount: Math.max(1, sets.length)}))});
          }
        }
        st.movement.weekProposal = {id: p.proposalId, sourceDates: dates.slice(-7), items, createdAt: now().toISOString()};
        return null;
      }
      case 'WEEK_PLAN_ACTIVATE': {
        const wp = st.movement.weekProposal;
        if (!wp || wp.id !== p.proposalId) return 'CONFLICT';
        const items = (p.items ?? []).filter(i => i.selected);
        if (!items.length || p.effectiveFrom < today) return 'INVALID';
        if (items.some(i => i.physio && !i.physioApproved)) return 'INVALID';
        if (st.movement.weekPlan && !p.replaceConfirmed) return 'CONFLICT';
        st.movement.weekPlan = {id: p.planId, sourceProposalId: p.proposalId, effectiveFrom: p.effectiveFrom, validUntil: null, items: clone(items), createdAt: now().toISOString()};
        return null;
      }
      case 'RESET':
        if (p.confirm !== true) return 'INVALID';
        Object.assign(st, emptyState(), {revision: st.revision}); return null;
      case 'IMPORT': {
        if (p.confirm !== true) return 'INVALID';
        const parsed = parseExport(p.json); if (!parsed) return 'CORRUPT';
        Object.assign(st, parsed, {revision: st.revision}); return null;
      }
      default: return 'INVALID';
    }
  }

  function parseExport(json) {
    try {
      const o = JSON.parse(json);
      if (o?.format !== 'pulse-ui-mock' || typeof o.days !== 'object' || !o.plan || !o.profile) return null;
      const s = emptyState();
      return {...s, ...clone(o.state)};
    } catch { return null; }
  }

  const UNDOABLE = new Set(['ADD', 'EDIT', 'DELETE', 'CHECK', 'REST', 'INTAKE', 'STOCK', 'SESSION_REPLACE_OPEN']);

  async function dispatch(cmd) {
    if (!st) return fail('AUTH');
    const key = user + ':' + cmd.id;
    status.phase = 'saving'; notify();
    await wait();
    if (ctl.hang) return new Promise(() => {});
    if (ctl.offline) { status.phase = 'offline'; notify(); return fail('NETWORK'); }
    const forced = ctl.fail.shift();
    if (forced) { status.phase = 'ready'; notify(); return fail(forced); }
    if (processed.has(key)) { status.phase = 'ready'; notify(); return {...processed.get(key), xpDelta: 0}; }
    if (cmd.revision !== st.revision) { status.phase = 'conflict'; notify(); return fail('CONFLICT'); }
    if (cmd.date > today && !['PLAN', 'MOVEMENT_SETTINGS', 'PRODUCT_SAVE', 'STOCK', 'EXERCISE_SAVE', 'TEMPLATE_SAVE', 'EXERCISE_FAVORITE'].includes(cmd.type)) {
      status.phase = 'ready'; notify(); return fail('FUTURE');
    }
    const before = clone(st), xpBefore = totalXp();
    if (cmd.type === 'UNDO') {
      if (!lastUndo || lastUndo.token !== cmd.payload?.token || lastUndo.revision !== st.revision || Date.now() - lastUndo.at > 10000) {
        status.phase = 'ready'; notify(); return fail('EXPIRED');
      }
      const rev = st.revision;
      Object.assign(st, lastUndo.before, {revision: rev + 1});
      lastUndo = null;
      const res = {ok: true, revision: st.revision, xpDelta: totalXp() - xpBefore, undoToken: null};
      processed.set(key, res); status.phase = 'ready'; notify(); return res;
    }
    const d = st.days[cmd.date] ?? blankDay();
    st.days[cmd.date] = d;
    const err = mutate(cmd, d);
    if (err) { Object.assign(st, before); status.phase = 'ready'; notify(); return fail(err); }
    st.revision += 1;
    const undoToken = UNDOABLE.has(cmd.type) ? 'undo-' + cmd.id : null;
    lastUndo = undoToken ? {token: undoToken, revision: st.revision, before, at: Date.now()} : null;
    const res = {ok: true, revision: st.revision, xpDelta: totalXp() - xpBefore, undoToken};
    processed.set(key, res);
    status.phase = 'ready'; notify();
    return res;
  }

  const store = {
    status: () => ({...status}),
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    read(date = today) {
      if (!st) throw Object.assign(new Error('Not signed in'), {code: 'AUTH'});
      return snapshot(date);
    },
    week(date = today) {
      const mon = addDays(date, 1 - weekday(date));
      return Array.from({length: 7}, (_, i) => { const iso = addDays(mon, i); return iso > today ? null : snapshot(iso); });
    },
    dispatch,
    async signIn(email, password) {
      status.phase = 'loading'; notify(); await wait();
      if (ctl.offline) { status.phase = 'offline'; notify(); return fail('NETWORK'); }
      if (accounts[email] !== password) { status.phase = 'ready'; status.error = 'AUTH'; notify(); return fail('AUTH'); }
      user = email; st = account(email); lastUndo = null;
      Object.assign(status, {auth: 'signedIn', email, phase: 'ready', error: null}); notify();
      return {ok: true};
    },
    async signOut() {
      if (mode === 'local') return {ok: true};
      user = null; st = null; lastUndo = null;
      Object.assign(status, {auth: 'signedOut', email: null, phase: 'ready', error: null}); notify();
      return {ok: true};
    },
    async refresh() {
      if (!st) return fail('AUTH');
      status.phase = 'loading'; notify(); await wait();
      if (ctl.offline) { status.phase = 'offline'; notify(); return fail('NETWORK'); }
      status.phase = 'ready'; notify(); return {ok: true};
    },
    exportJSON() {
      return JSON.stringify({format: 'pulse-ui-mock', version: 1, exportedAt: new Date().toISOString(),
        profile: st.profile, plan: st.plan, days: st.days, state: {...clone(st), revision: undefined}});
    },
    inspectImport(json) {
      const parsed = parseExport(json);
      if (!parsed) return {ok: false, code: 'CORRUPT'};
      const days = Object.keys(parsed.days).length;
      const entries = Object.values(parsed.days).reduce((a, d) => a + d.entries.length, 0);
      return {ok: true, days, entries};
    },
    // ---- test controls (not part of the contract) ----
    _control: {
      failNext: code => ctl.fail.push(code),
      setOffline: v => { ctl.offline = !!v; status.phase = v ? 'offline' : 'ready'; notify(); },
      setHang: v => { ctl.hang = !!v; },
      externalChange: () => { if (st) { st.revision += 1; notify(); } },
      setToday: iso => { today = iso; notify(); },
      get today() { return today; },
      state: () => clone(st),
      /** Direct edit of the active account state for test setup only. */
      patch: fn => { fn(st); notify(); },
      seedHistory: (iso, day) => { st.days[iso] = {...blankDay(), ...clone(day)}; notify(); },
      recordedDates: () => recordedDates(),
      raw: () => st
    }
  };
  return store;
}
