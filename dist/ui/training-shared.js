// Shared, read-only helpers for the training views. Nothing here computes XP, minutes or quests:
// it only reads snapshots, builds draft payloads for SESSION_SAVE and formats values for display.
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
/** Default rest between work sets when an exercise has no own pause (UI preference, not stored). */
export const DEFAULT_REST = 90;

export function settings(s) { return s.movement?.settings ?? {sports: [], physioEnabled: false, mode: 'diary'}; }
export function latestTemplates(s) {
  const by = new Map();
  for (const t of s.movement?.templates ?? []) if (!by.has(t.id) || by.get(t.id).version < t.version) by.set(t.id, t);
  const m = settings(s);
  return [...by.values()].filter(t => t.physio ? m.physioEnabled : m.sports.some(sp => sp.id === t.sportId));
}
export function sessionTitle(e) { return e.details?.title || e.note || ({training: 'Training', sport: 'Sport', physio: 'Physio'})[e.kind]; }
export function emptySet(kind = 'work') { return {id: uid(), kind, done: false, kg: null, reps: null, seconds: null, metres: null}; }
export function drafts(s) { return (s.movement?.drafts ?? []).filter(d => !d.date || d.date === s.date); }

/** Finished sessions of the last `days` days up to `date`, newest first. Read-only. */
export function recentSessions(ctx, date, days = 14) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const iso = ctx.f.addDays(date, -i);
    let s; try { s = ctx.store.read(iso); } catch { continue; }
    for (const e of [...s.day.entries].reverse()) if (UNIT_KINDS.includes(e.kind) && e.details?.blocks) out.push({date: iso, entry: e});
  }
  return out;
}
/** Last completed values for an exercise before `date` (same exercise id), by set position. */
export function lastValues(ctx, exerciseId, date, excludeId) {
  for (const {entry, date: d} of recentSessions(ctx, date, 60)) {
    if (entry.id === excludeId) continue;
    const b = entry.details.blocks.find(x => x.exerciseId === exerciseId);
    if (b) return {date: d, sets: b.sets.filter(x => x.done !== false && x.kind !== 'warmup')};
  }
  return null;
}
/** Exercise ids used in recent sessions, most recent first. */
export function recentExerciseIds(ctx, date) {
  const ids = [];
  for (const {entry} of recentSessions(ctx, date, 60)) for (const b of entry.details.blocks) if (!ids.includes(b.exerciseId)) ids.push(b.exerciseId);
  return ids;
}

export function setText(f, set) {
  const parts = [];
  if (set.kg != null) parts.push(`${f.num(set.kg)} kg`);
  if (set.reps != null) parts.push(`${set.reps}`);
  if (set.metres != null) parts.push(`${f.num(set.metres)} m`);
  if (set.seconds != null) parts.push(`${set.seconds} s`);
  return parts.join(' × ') || '—';
}
/** Short form for the narrow "Vorher" column: 40×12, 30 s, 500 m×120 s. */
export function prevText(f, set) {
  const parts = [];
  if (set.kg != null) parts.push(f.num(set.kg));
  if (set.reps != null) parts.push(String(set.reps));
  if (set.metres != null) parts.push(`${f.num(set.metres)} m`);
  if (set.seconds != null) parts.push(`${set.seconds} s`);
  return parts.join('×') || '—';
}
export function sportKind(s, ses) {
  if (ses.physio) return 'physio';
  return settings(s).sports.find(x => x.id === ses.sportId)?.kind ?? 'custom';
}

export async function startSession(ctx, s, {template, from, sport, physio}) {
  const m = settings(s);
  const base = template ?? from?.details ?? null;
  const isPhysio = !!(physio || base?.physio);
  const sportId = isPhysio ? null : (sport?.id ?? base?.sportId ?? m.sports[0]?.id ?? null);
  const blocks = (base?.blocks ?? []).map(b => ({
    id: uid(), exerciseId: b.exerciseId, exercise: b.exercise, side: b.side ?? null, ...(b.pause != null ? {pause: b.pause} : {}),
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
  return res;
}

// ---------- draft handling ----------
export function savingFor(ctx) { return ctx.ui.sessionSaving ??= new Map(); }
export function draftOf(ctx, s, id) {
  const key = `session-${id}`;
  if (ctx.ui.forms[key]) return ctx.ui.forms[key];
  const d = (s.movement?.drafts ?? []).find(x => x.id === id);
  if (!d) return null;
  ctx.ui.forms[key] = structuredClone(d);
  return ctx.ui.forms[key];
}
/** Debounced SESSION_SAVE of the draft on screen; `now` saves immediately. */
export function persist(ctx, session, {now = false} = {}) {
  const st = savingFor(ctx).get(session.id) ?? {};
  savingFor(ctx).set(session.id, st);
  clearTimeout(st.timer);
  session._dirty = true;
  const account = ctx.ui.account;
  const go = async () => {
    if (ctx.ui.account !== account || ctx.ui.disposed) return;
    if (ctx.busy(`draft-${session.id}`)) { st.again = true; return; }
    const res = await ctx.run(`draft-${session.id}`, 'SESSION_SAVE', {session: cleanSession(session)}, {quiet: true, date: session.date});
    if (res.ok && !st.again) { session._dirty = false; ctx.render(); }
    if (st.again) { st.again = false; go(); }
  };
  if (now) go(); else st.timer = setTimeout(go, 700);
}
/** Strip UI-only helper fields (raw input text, flags) before sending a session to the store. */
export function cleanSession(ses) {
  const out = {};
  for (const [k, v] of Object.entries(ses)) if (!k.startsWith('_')) out[k] = v;
  out.minutes = ses.minutes == null || String(ses.minutes).trim() === '' ? null : Number(ses.minutes);
  out.blocks = (ses.blocks ?? []).map(({_open, ...b}) => ({...b, sets: b.sets.map(({_raw, ...x}) => x)}));
  return structuredClone(out);
}
