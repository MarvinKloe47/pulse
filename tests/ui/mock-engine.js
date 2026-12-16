// Test double for the Pulse Exercise Engine (contract/exercise-api.md v1.1 on origin/handoff/pulse-training-v2).
// Lives only under tests/ui/. It mirrors the documented signatures and the autosave semantics
// (revision captured at the first coalesced call, no silent retry on CONFLICT) on top of mock-store.js.
// alternatives(), replaceOpenSets() and trainingReview() follow contract/exercise-api.md, "Training V2 – verbindlicher Zusatz v2".
import {MOCK_CATALOG, MOCK_VARIANTS} from './mock-catalog.js';

const clone = x => structuredClone(x);
const norm = v => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
const uuid = () => crypto.randomUUID();

export function createMockEngine({store, catalog = MOCK_CATALOG, variants = MOCK_VARIANTS, swap = true, clock = () => new Date()} = {}) {
  const byId = new Map(catalog.map(e => [e.id, e]));
  const listeners = new Set(), pending = new Map(), flights = new Map(), conflicts = new Set();
  let disposed = false;
  const raw = () => { try { return store._control.raw(); } catch { return null; } };
  const today = () => store.read().today;
  const unsub = store.subscribe(() => { for (const fn of listeners) try { fn(); } catch {} });

  const command = (type, payload, options = {}, date = today()) =>
    store.dispatch({id: options.id ?? uuid(), revision: options.revision ?? store.read().revision, date, type, payload: clone(payload)});

  function asPublic(e) {
    const base = byId.get(e.catalogId ?? e.id);
    return {...(base ?? {}), ...clone(e), nameDe: e.nameDe ?? e.name, nameEn: e.nameEn ?? base?.nameEn ?? e.name, muscleGroup: e.muscleGroup ?? base?.muscleGroup ?? e.area ?? '',
      searchTerms: e.searchTerms ?? base?.searchTerms ?? [e.name], secondaryMuscles: e.secondaryMuscles ?? base?.secondaryMuscles ?? [],
      description: e.description ?? base?.description ?? '', descriptionEn: e.descriptionEn ?? base?.descriptionEn ?? '', images: base?.images ?? [],
      source: e.source ?? base?.source ?? {provider: 'user', id: e.id, url: null, version: '1'}, licenses: e.licenses ?? base?.licenses ?? [], archived: e.archived ?? false};
  }
  function get(id) {
    const own = raw()?.movement.exercises.find(e => e.id === id);
    return own ? asPublic(own) : byId.has(id) ? {...clone(byId.get(id)), archived: false} : null;
  }
  function toStored(e) {
    const out = {id: e.id, name: e.name, area: e.area ?? e.muscleGroup ?? '', equipment: e.equipment ?? '', metric: e.metric ?? 'reps', archived: e.archived ?? false};
    for (const k of ['nameDe', 'nameEn', 'muscleGroup', 'secondaryMuscles']) if (e[k] !== undefined) out[k] = clone(e[k]);
    if (byId.has(e.id)) out.catalogId = e.id;
    return out;
  }
  function all() {
    const merged = new Map(catalog.map(e => [e.id, e]));
    for (const e of raw()?.movement.exercises ?? []) merged.set(e.id, asPublic(e));
    return [...merged.values()].filter(e => !e.archived);
  }
  function completed() {
    const days = raw()?.days ?? {};
    return Object.keys(days).sort((a, b) => b.localeCompare(a)).flatMap(date =>
      days[date].entries.filter(e => e.details?.blocks).slice().reverse().map(e => ({date, session: e.details})));
  }
  const device = b => b.equipmentConfig ?? b.exercise.equipment;
  function matching(id, {equipment, metric, side, excludeSessionId} = {}) {
    const e = get(id);
    equipment = equipment ?? e?.equipment ?? ''; metric = metric ?? e?.metric;
    return completed().filter(r => r.session.id !== excludeSessionId).flatMap(r => r.session.blocks
      .filter(b => b.exerciseId === id && (!metric || b.exercise.metric === metric) && norm(device(b)) === norm(equipment) && (side === undefined || (b.side ?? null) === side))
      .map(block => ({...r, block})));
  }
  async function flush(id) {
    if (flights.has(id)) { const r = await flights.get(id); if (!r.ok) return r; }
    if (conflicts.has(id)) return {ok: false, code: 'CONFLICT'};
    const entry = pending.get(id);
    if (!entry) return {ok: true, unchanged: true};
    clearTimeout(entry.timer); pending.delete(id);
    const work = command('SESSION_SAVE', {session: entry.session}, entry.options, entry.session.date).then(r => {
      if (r.code === 'CONFLICT') conflicts.add(id);
      if (!r.ok && !pending.has(id)) pending.set(id, {...entry, waiters: [], timer: null});
      for (const w of entry.waiters) w(r);
      return r;
    });
    flights.set(id, work);
    try { return await work; } finally { if (flights.get(id) === work) flights.delete(id); }
  }
  const draft = id => raw()?.movement.drafts.find(s => s.id === id);

  const api = {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    catalogStatus: () => ({source: 'test', version: 'test', count: catalog.length, cache: 'bundled', offline: false}),
    getExercise: id => clone(get(id)),
    selection: ids => [...new Set(ids)].map(id => clone(get(id))).filter(Boolean),
    filters() {
      const list = all(), uniq = k => [...new Set(list.map(e => e[k]))].sort((a, b) => a.localeCompare(b, 'de'));
      return {muscleGroups: uniq('muscleGroup'), equipment: uniq('equipment'), metrics: uniq('metric')};
    },
    search({query = '', muscleGroup, equipment, metric, favoritesOnly = false, limit = 30, offset = 0} = {}) {
      const favs = new Set(raw()?.movement.favorites ?? []), terms = norm(query).split(' ').filter(Boolean), term = norm(query), rank = [];
      for (const e of all()) {
        if (favoritesOnly && !favs.has(e.id)) continue;
        if (muscleGroup && norm(e.muscleGroup) !== norm(muscleGroup) || equipment && !norm(e.equipment).includes(norm(equipment)) || metric && e.metric !== metric) continue;
        const hay = norm([e.name, e.nameEn, e.muscleGroup, e.equipment, ...e.secondaryMuscles, ...e.searchTerms].join(' '));
        if (!terms.every(t => hay.includes(t))) continue;
        const name = norm(e.name);
        rank.push({e, score: term ? (name === term ? 0 : name.startsWith(term) ? 1 : norm(e.nameEn) === term ? 2 : 4) : 0});
      }
      rank.sort((a, b) => a.score - b.score || a.e.name.localeCompare(b.e.name, 'de') || a.e.id.localeCompare(b.e.id));
      return {items: clone(rank.slice(offset, offset + limit).map(x => x.e)), total: rank.length, offset, limit};
    },
    favorites: () => clone(raw()?.movement.favorites ?? []),
    async setFavorite(id, favorite, options) {
      for (const sid of new Set([...pending.keys(), ...flights.keys()])) { const r = await flush(sid); if (!r.ok) return r; }
      return command('EXERCISE_FAVORITE', {exerciseId: id, favorite}, options);
    },
    recent({limit = 20} = {}) {
      const seen = new Set(), out = [];
      for (const r of completed()) for (const b of r.session.blocks) {
        if (seen.has(b.exerciseId)) continue; seen.add(b.exerciseId);
        out.push({...asPublic(b.exercise), lastUsed: {date: r.date, sessionId: r.session.id, equipment: device(b)}});
        if (out.length >= limit) return clone(out);
      }
      return clone(out);
    },
    async saveExercise(exercise, options = {}) {
      const id = exercise.id ?? options.id ?? uuid();
      const r = await command('EXERCISE_SAVE', toStored({...get(id), ...clone(exercise), id}), options);
      return r.ok ? {...r, exerciseId: id} : r;
    },
    async addExercises(sessionId, ids, options = {}) {
      const f = await flush(sessionId); if (!f.ok) return f;
      const s = draft(sessionId); if (!s) return {ok: false, code: 'INVALID'};
      const exercises = [...new Set(ids)].map(get).filter(Boolean).map(toStored);
      if (!exercises.length) return {ok: false, code: 'INVALID'};
      const id = options.id ?? uuid();
      const r = await command('SESSION_ADD_EXERCISES', {sessionId, exercises, blockIds: exercises.map((_, i) => `${id}-b${i}`)}, {...options, id}, s.date);
      return r.ok ? {...r, sessionId} : r;
    },
    async startSession(params = {}, options = {}) {
      const p = raw(); if (!p) return {ok: false, code: 'AUTH'};
      const t = params.templateRef ? p.movement.templates.find(x => x.id === params.templateRef.id && x.version === params.templateRef.version) : null;
      if (params.templateRef && !t) return {ok: false, code: 'INVALID'};
      const id = params.id ?? options.id ?? uuid(), physio = params.physio ?? t?.physio ?? false, date = params.date ?? today();
      const session = {id, date, templateRef: params.templateRef ?? null, occurrenceId: null, sportId: physio ? null : params.sportId ?? t?.sportId ?? null, physio,
        title: params.title ?? t?.title ?? '', type: params.type ?? (physio ? 'therapy' : 'workout'), startedAt: clock().toISOString(), minutes: null, note: '',
        pain: physio ? {leftBefore: null, rightBefore: null, leftAfter: null, rightAfter: null} : null,
        blocks: (t?.blocks ?? []).map((b, bi) => ({...clone(b), id: `${id}-b${bi}`, sets: Array.from({length: b.setCount ?? (typeof b.sets === 'number' ? b.sets : 1)}, (_, si) =>
          ({id: `${id}-b${bi}-s${si}`, kind: 'work', done: false, kg: null, reps: null, seconds: null, metres: null}))})).map(({setCount, ...b}) => b)};
      const r = await command('SESSION_SAVE', {session}, options, date);
      return r.ok ? {...r, sessionId: id} : r;
    },
    async saveDraft(session, options = {}) {
      const e = pending.get(session.id); if (e) { clearTimeout(e.timer); pending.delete(session.id); }
      conflicts.delete(session.id);
      const r = await command('SESSION_SAVE', {session}, options, session.date);
      if (r.code === 'CONFLICT') conflicts.add(session.id);
      if (e) for (const w of e.waiters) w(r);
      return r;
    },
    scheduleDraft(session, {delayMs = 300, ...options} = {}) {
      if (disposed) return Promise.resolve({ok: false, code: 'AUTH'});
      if (conflicts.has(session.id)) return Promise.resolve({ok: false, code: 'CONFLICT'});
      const existing = pending.get(session.id); if (existing) clearTimeout(existing.timer);
      const entry = {session: clone(session), waiters: existing?.waiters ?? [], timer: null,
        options: {...options, id: options.id ?? existing?.options.id ?? uuid(), revision: options.revision ?? existing?.options.revision ?? store.read().revision}};
      const promise = new Promise(r => entry.waiters.push(r));
      entry.timer = setTimeout(() => { void flush(session.id); }, delayMs);
      pending.set(session.id, entry);
      return promise;
    },
    flushDraft: id => flush(id),
    pendingDraft: id => clone(pending.get(id)?.session ?? null),
    drafts: date => clone((raw()?.movement.drafts ?? []).filter(s => !date || s.date === date)),
    async finishSession(id, {minutes, saveTemplate = null}, options = {}) {
      const f = await flush(id); if (!f.ok) return f;
      const s = draft(id); if (!s) return command('SESSION_FINISH', {sessionId: id, minutes, saveTemplate}, options);
      return command('SESSION_FINISH', {sessionId: id, minutes, saveTemplate}, options, s.date);
    },
    async discardSession(id, options = {}) {
      const e = pending.get(id); if (e) { clearTimeout(e.timer); pending.delete(id); }
      if (flights.has(id)) await flights.get(id);
      conflicts.delete(id);
      const s = draft(id); if (!s) return {ok: false, code: 'INVALID'};
      return command('SESSION_STOP', {sessionId: id, status: 'discarded'}, options, s.date);
    },
    saveTemplate: (t, options) => command('TEMPLATE_SAVE', t, options),
    templates() {
      const latest = new Map();
      for (const t of raw()?.movement.templates ?? []) if (!latest.has(t.id) || latest.get(t.id).version < t.version) latest.set(t.id, t);
      return clone([...latest.values()]);
    },
    lastValues(id, options = {}) {
      const r = matching(id, options).find(x => x.block.sets.some(s => s.done));
      return r ? clone({date: r.date, sessionId: r.session.id, sets: r.block.sets.filter(s => s.done)}) : null;
    },
    personalBests(id, options = {}) {
      const best = {maxWeightKg: null, maxReps: null, maxSeconds: null, maxMetres: null, maxSetVolumeKgReps: null, fastestPaceSecondsPerKm: null};
      for (const {block} of matching(id, options)) for (const s of block.sets.filter(s => s.done && s.kind === 'work')) {
        if (s.kg != null && (best.maxWeightKg == null || Number(s.kg) > Number(best.maxWeightKg))) best.maxWeightKg = s.kg;
        if (s.reps != null) best.maxReps = Math.max(best.maxReps ?? 0, s.reps);
        if (s.seconds != null) best.maxSeconds = Math.max(best.maxSeconds ?? 0, s.seconds);
        if (s.kg != null && s.reps != null) { const v = Number(s.kg) * s.reps; if (best.maxSetVolumeKgReps == null || v > Number(best.maxSetVolumeKgReps)) best.maxSetVolumeKgReps = String(v); }
      }
      return best;
    },
    volume({sessionId} = {}) {
      let total = 0, has = false, workSets = 0, reps = 0;
      for (const r of completed()) {
        if (sessionId && r.session.id !== sessionId) continue;
        for (const b of r.session.blocks) for (const s of b.sets.filter(s => s.done && s.kind === 'work')) {
          workSets++; reps += s.reps ?? 0;
          if (b.exercise.metric === 'kgReps' && s.kg != null && s.reps != null) { has = true; total += Number(s.kg) * s.reps; }
        }
      }
      return {volumeKgReps: has ? String(total) : null, workSets, reps};
    },
    duration(id) {
      const s = draft(id); if (!s) return null;
      const elapsedSeconds = s.startedAt ? Math.max(0, Math.floor((clock().getTime() - Date.parse(s.startedAt)) / 1000)) : 0;
      return {elapsedSeconds, suggestedMinutes: Math.min(1440, Math.max(1, Math.round(elapsedSeconds / 60)))};
    },
    async startRestTimer(id, seconds, options) {
      const f = await flush(id); if (!f.ok) return f;
      const s = draft(id); if (!s) return {ok: false, code: 'INVALID'};
      return command('REST_TIMER', {sessionId: id, seconds}, options, s.date);
    },
    async stopRestTimer(id, options) {
      const f = await flush(id); if (!f.ok) return f;
      const s = draft(id); if (!s) return {ok: false, code: 'INVALID'};
      return command('REST_TIMER', {sessionId: id, seconds: null}, options, s.date);
    },
    restTimer(id) {
      const t = draft(id)?.restTimer; if (!t) return null;
      const remainingSeconds = Math.max(0, Math.ceil((Date.parse(t.endsAt) - clock().getTime()) / 1000));
      return {running: remainingSeconds > 0, remainingSeconds, endsAt: t.endsAt};
    },
    weekProposal() {
      const p = raw(); if (!p) return {eligible: false, recordedDates: [], proposal: null};
      const dates = store._control.recordedDates();
      return {eligible: dates.length >= 7, recordedDates: dates, proposal: clone(p.movement.weekProposal), stale: false};
    },
    async buildWeekProposal(options = {}) { const id = options.id ?? uuid(); return command('WEEK_PROPOSAL_BUILD', {proposalId: id}, {...options, id}); },
    async activateWeekPlan({proposalId, items, effectiveFrom, replaceConfirmed = false}, options = {}) {
      const id = options.id ?? uuid();
      const r = await command('WEEK_PLAN_ACTIVATE', {proposalId, items, effectiveFrom, replaceConfirmed, planId: id}, {...options, id});
      return r.ok ? {...r, planId: id} : r;
    },
    weekPlan(date = today()) {
      const p = raw(), plan = p?.movement.weekPlan ?? null;
      if (!plan) return {plan: null, occurrences: []};
      const [y, m, d] = date.split('-').map(Number), base = new Date(y, m - 1, d, 12);
      base.setDate(base.getDate() - ((base.getDay() + 6) % 7));
      const occurrences = [];
      for (let i = 0; i < 7; i++) {
        const day = new Date(base); day.setDate(base.getDate() + i);
        const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
        if (iso < plan.effectiveFrom) continue;
        for (const item of plan.items.filter(x => x.weekday === i + 1)) occurrences.push({...clone(item), occurrenceId: `${plan.id}:${item.id}:${iso}`, date: iso, plannedOnly: iso > today(), status: 'planned'});
      }
      return {plan: clone(plan), occurrences};
    },
    dispose() { disposed = true; for (const e of pending.values()) clearTimeout(e.timer); pending.clear(); unsub(); listeners.clear(); }
  };
  if (swap) {
    // Proposed contract addition (START.md): editorial variants first, other muscle-group matches marked separately.
    api.alternatives = (exerciseId, {equipment, metric, physio = false, limit = 20} = {}) => {
      const e = get(exerciseId); if (!e) throw Object.assign(new Error('INVALID'), {code: 'INVALID'});
      if (physio) return {comparable: [], other: [], disabled: true};
      const keep = x => x && x.id !== exerciseId && (!metric || x.metric === metric) && (!equipment || norm(x.equipment).includes(norm(equipment)));
      const comparable = (variants[exerciseId] ?? []).map(v => ({exercise: clone(get(v.id)), reason: v.reason, relationship: 'movement-variant'})).filter(x => keep(x.exercise));
      const other = api.search({muscleGroup: e.muscleGroup, limit: 100}).items.filter(x => keep(x) && !comparable.some(c => c.exercise.id === x.id))
        .map(x => ({exercise: x, reason: `Weitere ${e.muscleGroup}übungen · keine zugesicherte Gleichwertigkeit`, relationship: 'same-muscle'}));
      return {comparable: comparable.slice(0, limit), other: other.slice(0, limit), disabled: false};
    };
    api.replaceOpenSets = async (sessionId, blockId, replacementId, options = {}) => {
      const f = await flush(sessionId); if (!f.ok) return f;
      const s = draft(sessionId), ex = get(replacementId), block = s?.blocks.find(b => b.id === blockId);
      if (!s || !ex || !block || ex.id === block.exerciseId) return {ok: false, code: 'INVALID'};
      const open = block.sets.filter(x => !x.done);
      if (!open.length) return {ok: true, unchanged: true, xpDelta: 0, undoToken: null, replacementBlock: null, sourceBlock: clone(block), replacedSetCount: 0};
      if (!options.confirmDiscardValues && open.some(x => ['kg', 'reps', 'seconds', 'metres'].some(k => x[k] != null)))
        return {ok: false, code: 'CONFLICT', reason: 'OPEN_VALUES', requiresConfirmation: true};
      const id = options.id ?? uuid(), newBlockId = `${id}-replacement`;
      const r = await command('SESSION_REPLACE_OPEN', {sessionId, blockId, exercise: toStored(ex), newBlockId, confirmDiscardValues: options.confirmDiscardValues === true}, {...options, id}, s.date);
      const after = draft(sessionId);
      return r.ok ? {...r, replacementBlock: clone(after?.blocks.find(b => b.id === newBlockId) ?? null), sourceBlock: clone(after?.blocks.find(b => b.id === blockId) ?? null), replacedSetCount: open.length} : r;
    };
    api.trainingReview = () => {
      const dates = store._control.recordedDates(), firstDate = dates[0] ?? null;
      const elapsedDays = firstDate ? Math.round((Date.parse(today() + 'T12:00:00Z') - Date.parse(firstDate + 'T12:00:00Z')) / 86400000) : 0;
      return {eligible: elapsedDays >= 7, firstDate, elapsedDays, recordedDates: dates, sessions: completed().map(({date, session}) => clone({date, session}))};
    };
    api.exerciseHistory = (id, {limit = 20, ...options} = {}) => matching(id, options).slice(0, limit).map(({date, session, block}) => clone({date, sessionId: session.id, title: session.title,
      equipment: device(block), exercise: block.exercise, workSets: block.sets.filter(x => x.done && x.kind === 'work'), warmupSets: block.sets.filter(x => x.done && x.kind === 'warmup')}));
  }
  return api;
}
