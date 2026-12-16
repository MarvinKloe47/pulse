// Shared helpers for the training views. All training data goes through the Exercise Engine that the caller passes to
// mount(root, store, engine) (contract/exercise-api.md). Nothing here computes XP, minutes, volume, bests or quests,
// and there is no catalog, favourite store or timer of our own: the UI keeps only the form on screen.
import {uuid as uid} from './format.js';

export const METRICS = {
  kgReps: {label: 'Gewicht und Wiederholungen', short: 'kg × Wdh.', fields: ['kg', 'reps']},
  reps: {label: 'Nur Wiederholungen', short: 'Wdh.', fields: ['reps']},
  holdSec: {label: 'Haltezeit in Sekunden', short: 'Haltezeit', fields: ['seconds']},
  durationSec: {label: 'Dauer in Sekunden', short: 'Dauer', fields: ['seconds']},
  distanceTime: {label: 'Distanz und Zeit', short: 'Meter und Zeit', fields: ['metres', 'seconds']}
};
export const FIELD = {kg: {label: 'kg', mode: 'decimal'}, reps: {label: 'Wdh.', mode: 'numeric'}, seconds: {label: 'Sek.', mode: 'numeric'}, metres: {label: 'Meter', mode: 'numeric'}};
export const UNIT_KINDS = ['training', 'sport', 'physio'];
export const REST_CHOICES = [60, 90, 120, 180];

export function settings(s) { return s.movement?.settings ?? {sports: [], physioEnabled: false, mode: 'diary'}; }
export function engineOf(ctx) { return ctx.engine ?? null; }
export function latestTemplates(ctx, s) {
  const e = engineOf(ctx), m = settings(s);
  const list = e ? e.templates() : [];
  return list.filter(t => t.physio ? m.physioEnabled : m.sports.some(sp => sp.id === t.sportId));
}
export function sessionTitle(e) { return e.details?.title || e.note || ({training: 'Training', sport: 'Sport', physio: 'Physio'})[e.kind]; }
export function emptySet(kind = 'work') { return {id: uid(), kind, done: false, kg: null, reps: null, seconds: null, metres: null}; }
export function drafts(s) { return (s.movement?.drafts ?? []).filter(d => !d.date || d.date === s.date); }
export const fieldsOf = metric => METRICS[metric]?.fields ?? METRICS.reps.fields;
export const deviceOf = b => b.equipmentConfig ?? b.exercise?.equipment ?? '';

/** Finished sessions of the last `days` days up to `date`, newest first. Read-only (snapshots). */
export function recentSessions(ctx, date, days = 14) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const iso = ctx.f.addDays(date, -i);
    let s; try { s = ctx.store.read(iso); } catch { continue; }
    for (const e of [...s.day.entries].reverse()) if (UNIT_KINDS.includes(e.kind) && e.details?.blocks) out.push({date: iso, entry: e});
  }
  return out;
}
/** Last confirmed sets for exactly this exercise and device (engine rule), or null. */
export function lastValues(ctx, b, excludeSessionId) {
  const e = engineOf(ctx);
  if (!e || !b.exerciseId) return null;
  try { return e.lastValues(b.exerciseId, {equipment: deviceOf(b), metric: b.exercise?.metric, excludeSessionId}); } catch { return null; }
}

export function setText(f, set) {
  const parts = [];
  if (set.kg != null) parts.push(`${f.num(set.kg)} kg`);
  if (set.reps != null) parts.push(`${set.reps}`);
  if (set.metres != null) parts.push(`${f.num(set.metres)} m`);
  if (set.seconds != null) parts.push(`${set.seconds} s`);
  return parts.join(' × ') || '—';
}
/** Short form for the "Letztes Mal" column: 35 × 12, 30 s, 500 m × 120 s. */
export function prevText(f, set) {
  const parts = [];
  if (set.kg != null) parts.push(f.num(set.kg));
  if (set.reps != null) parts.push(String(set.reps));
  if (set.metres != null) parts.push(`${f.num(set.metres)} m`);
  if (set.seconds != null) parts.push(`${set.seconds} s`);
  return parts.join(' × ') || '—';
}
export function sportKind(s, ses) {
  if (ses.physio) return 'physio';
  return settings(s).sports.find(x => x.id === ses.sportId)?.kind ?? 'custom';
}
const TRAINING_TITLE = {Brust: 'Brusttraining', 'Rücken': 'Rückentraining', Beine: 'Beintraining', Schultern: 'Schultertraining', Arme: 'Armtraining', Bauch: 'Bauchtraining', Waden: 'Wadentraining'};
/** Suggested editable title for a first training: "Brusttraining" for one muscle group, "Mein Training" when mixed. */
export function suggestTitle(exercises) {
  const groups = [...new Set(exercises.map(x => x.muscleGroup || x.area).filter(Boolean))];
  return groups.length === 1 && TRAINING_TITLE[groups[0]] ? TRAINING_TITLE[groups[0]] : 'Mein Training';
}
const TYPE_OF = {gym: 'workout', football: 'practice', endurance: 'individual', custom: 'individual'};

/**
 * Start a session through the engine. With `exerciseIds`, the draft is created only together with its first exercises,
 * so cancelling the library before adding leaves no empty draft behind.
 */
export async function startSession(ctx, s, {template, from, planned, sport, physio, exerciseIds, title, type, open = true}) {
  const e = engineOf(ctx);
  if (!e) return {ok: false, code: 'CONFIG'};
  const m = settings(s);
  const isPhysio = !!(physio || template?.physio || from?.details?.physio || planned?.physio);
  const sp = isPhysio ? null : sport ?? m.sports.find(x => x.id === (template?.sportId ?? from?.details?.sportId ?? planned?.sportId)) ?? m.sports[0];
  const key = 'session-start';
  ctx.ui.pending[key] = {busy: true}; delete ctx.ui.errors[key]; ctx.render();
  const res = await e.startSession({sportId: sp?.id ?? null, physio: isPhysio, date: s.date,
    title: title ?? template?.title ?? from?.details?.title ?? planned?.title ?? (isPhysio ? 'Physio' : sp && sp.kind !== 'gym' ? sp.name : ''),
    type: type ?? (isPhysio ? 'therapy' : TYPE_OF[sp?.kind] ?? 'workout'),
    ...(template ? {templateRef: {id: template.id, version: template.version}} : {})});
  let out = res;
  const source = from?.details?.blocks ?? planned?.blocks;
  if (res.ok && source?.length) {
    // Repeat a finished unit: same exercises and set count, empty values and no checks.
    const draft = e.drafts(s.date).find(d => d.id === res.sessionId);
    if (draft) {
      draft.blocks = source.map((b, bi) => ({id: `${draft.id}-b${bi}`, exerciseId: b.exerciseId, exercise: b.exercise, side: b.side ?? null,
        ...(b.pause != null ? {pause: b.pause} : {}), ...(b.equipmentConfig ? {equipmentConfig: b.equipmentConfig} : {}),
        sets: Array.from({length: Math.max(1, b.setCount ?? b.sets?.length ?? 1)}, (_, si) => ({id: `${draft.id}-b${bi}-s${si}`, kind: b.sets?.[si]?.kind === 'warmup' ? 'warmup' : 'work', done: false, kg: null, reps: null, seconds: null, metres: null}))}));
      out = await e.saveDraft(draft);
    }
  }
  if (res.ok && exerciseIds?.length) {
    out = await e.addExercises(res.sessionId, exerciseIds);
    if (!out.ok) await e.discardSession(res.sessionId); // no visible empty draft
  }
  delete ctx.ui.pending[key];
  if (!out.ok) { ctx.ui.errors[key] = ctx.f.errorText(out.code ?? 'STORAGE'); ctx.render(); return out; }
  if (open) { ctx.ui.history = []; ctx.go('session', {id: res.sessionId}, {replace: true}); }
  return {...out, sessionId: res.sessionId};
}

// ---------- draft handling ----------
// The engine debounces and saves (scheduleDraft/flushDraft). The UI only serialises its own calls so a new save
// never starts while the previous one is in flight, and keeps the form on screen until the store confirms.
export function savingFor(ctx) { return ctx.ui.sessionSaving ??= new Map(); }
function saveState(ctx, id) { const m = savingFor(ctx); if (!m.has(id)) m.set(id, {inflight: null, again: false, code: null}); return m.get(id); }
export function saveCode(ctx, id) { return savingFor(ctx).get(id)?.code ?? null; }
export function draftOf(ctx, s, id) {
  const key = `session-${id}`;
  if (ctx.ui.forms[key]) return ctx.ui.forms[key];
  const d = (s.movement?.drafts ?? []).find(x => x.id === id) ?? engineOf(ctx)?.pendingDraft?.(id);
  if (!d) return null;
  ctx.ui.forms[key] = structuredClone(d);
  return ctx.ui.forms[key];
}
/** Drop the local copy so the next render shows the stored draft (after engine operations changed it). */
export function reloadDraft(ctx, id) { delete ctx.ui.forms[`session-${id}`]; }
export function storedDraft(ctx, id) { try { return (ctx.store.read().movement?.drafts ?? []).find(d => d.id === id) ?? null; } catch { return null; } }

/** Save the draft on screen: typing waits ~0.6 s, taps save at once. Resolves with the store's answer. */
export function persist(ctx, ses, {now = false} = {}) {
  const e = engineOf(ctx);
  if (!e) return Promise.resolve({ok: false, code: 'CONFIG'});
  const st = saveState(ctx, ses.id);
  ses._dirty = true;
  if (st.code === 'CONFLICT') return Promise.resolve({ok: false, code: 'CONFLICT'}); // waits for an explicit decision
  st.code = null;
  const delayMs = now ? 0 : 600;
  // A save that is still waiting for its timer takes the newer values; a save in flight is followed by one more.
  if (e.pendingDraft?.(ses.id)) { const p = e.scheduleDraft(cleanSession(ctx, ses), {delayMs}); return st.inflight ? p : track(ctx, ses, st, p); }
  if (st.inflight) { st.again = true; return st.inflight; }
  return track(ctx, ses, st, e.scheduleDraft(cleanSession(ctx, ses), {delayMs}));
}
function track(ctx, ses, st, promise) {
  const account = ctx.ui.account;
  const p = promise.then(res => {
    if (st.inflight === p) st.inflight = null;
    if (ctx.ui.account !== account || ctx.ui.disposed) return res;
    if (st.again && res.ok) { st.again = false; persist(ctx, ses, {now: true}); }
    else if (res.ok) { ses._dirty = false; st.code = null; }
    else { st.again = false; st.code = res.code ?? 'STORAGE'; }
    ctx.render();
    return res;
  });
  st.inflight = p;
  return p;
}
/** Wait until everything typed so far is stored (before navigation, timer, swap, finish). */
export async function flushSession(ctx, ses) {
  const st = saveState(ctx, ses.id);
  for (let i = 0; i < 5 && st.inflight; i++) await st.inflight;
  if (ses._dirty && !st.code) await persist(ctx, ses, {now: true});
  for (let i = 0; i < 5 && st.inflight; i++) await st.inflight;
  if (st.code) return {ok: false, code: st.code};
  const f = await engineOf(ctx)?.flushDraft?.(ses.id);
  if (f && !f.ok) { st.code = f.code; ctx.render(); return f; }
  return {ok: true};
}
/** Store every draft on screen before another engine command: a pending draft save carries the revision it was typed
 *  against, so a favourite or a new exercise in between would otherwise turn it into a conflict. */
export async function flushOpenDrafts(ctx) {
  for (const [k, ses] of Object.entries(ctx.ui.forms)) {
    if (!k.startsWith('session-') || !ses?.id) continue;
    const r = await flushSession(ctx, ses);
    if (!r.ok) return r;
  }
  return {ok: true};
}
/** Explicit conflict resolution: keep my values and store them on top of the current revision. */
export async function keepMine(ctx, ses) {
  const e = engineOf(ctx), st = saveState(ctx, ses.id);
  await ctx.store.refresh?.();
  const res = await e.saveDraft(cleanSession(ctx, ses));
  st.code = res.ok ? null : res.code; if (res.ok) ses._dirty = false;
  ctx.render();
  return res;
}
/** Explicit conflict resolution: drop my values and show the stored draft. */
export async function takeStored(ctx, ses) {
  const st = saveState(ctx, ses.id);
  await ctx.store.refresh?.();
  st.code = null; st.again = false;
  // a deliberate saveDraft of the stored version clears the engine's conflict mark without changing data
  const stored = storedDraft(ctx, ses.id);
  if (stored) await engineOf(ctx).saveDraft(stored);
  reloadDraft(ctx, ses.id);
  ctx.render();
}
/** Strip UI-only helper fields (raw input text, flags); the persisted rest timer always comes from the store. */
export function cleanSession(ctx, ses) {
  const out = {};
  for (const [k, v] of Object.entries(ses)) if (!k.startsWith('_')) out[k] = v;
  out.blocks = (ses.blocks ?? []).map(b => { const o = {}; for (const [k, v] of Object.entries(b)) if (!k.startsWith('_')) o[k] = v; o.sets = b.sets.map(x => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith('_')))); return o; });
  const stored = storedDraft(ctx, ses.id);
  if (stored?.restTimer != null) out.restTimer = stored.restTimer; else delete out.restTimer;
  return structuredClone(out);
}

// ---------- exercise media ----------
/** Public catalog images live next to the core (dist/core/data/images); only same-origin relative paths are used. */
export function imageUrl(img) {
  const u = String(img?.url ?? '');
  const file = /^(?:data\/images\/)([\w.-]+\.(?:png|jpe?g|webp))$/i.exec(u)?.[1];
  if (file) return new URL(`../core/data/images/${file}`, import.meta.url).href;
  // The engine hands out absolute URLs of its own bundled images; anything from another origin or path is not shown.
  try {
    const abs = new URL(u);
    const own = new URL('../core/data/images/', import.meta.url);
    if (abs.origin === own.origin && abs.pathname.startsWith(own.pathname) && /^[\w.-]+\.(png|jpe?g|webp)$/i.test(abs.pathname.slice(own.pathname.length))) return abs.href;
  } catch {}
  return null;
}

/**
 * Alternatives from the engine (contract v2: {comparable, other, disabled}). Without the engine method only
 * same-muscle matches from search() are shown, labelled as such and never as equivalent. Physio gets none.
 */
export function alternativesOf(ctx, ex, {physio = false, limit = 6} = {}) {
  const e = engineOf(ctx);
  if (!e || !ex || physio) return {variants: [], others: [], disabled: !!physio};
  if (typeof e.alternatives === 'function') {
    let r;
    try { r = e.alternatives(ex.id, {physio, limit}); } catch { r = null; }
    if (r) return {variants: (r.comparable ?? []).slice(0, limit), others: (r.other ?? []).slice(0, limit), disabled: !!r.disabled};
  }
  const group = ex.muscleGroup || ex.area;
  if (!group) return {variants: [], others: [], disabled: false};
  const others = e.search({muscleGroup: group, metric: ex.metric, limit: limit + 1}).items.filter(x => x.id !== ex.id).slice(0, limit)
    .map(x => ({exercise: x, reason: [x.muscleGroup, x.equipment].filter(Boolean).join(' · '), relationship: 'same-muscle'}));
  return {variants: [], others, disabled: false};
}
/** "Weitere Brustübungen" (concept wording). */
export const othersTitle = group => group ? `Weitere ${group}übungen` : 'Weitere Übungen';
