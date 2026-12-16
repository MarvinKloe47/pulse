// Core screens: Heute, Wasser/Protein, Eintragen/Bearbeiten, Modulwahl, Profil.
import {register, CARDS, AREA_ORDER} from './registry.js';

const AMOUNT = {
  water: {title: 'Wasser', unit: 'ml', quick: [250, 500], color: 'var(--water)', btn: 'water-btn', note: 'Notiz (optional)'},
  protein: {title: 'Protein', unit: 'g', quick: [20, 30], color: 'var(--protein)', btn: 'protein-btn', note: 'Mahlzeit (optional)'}
};
const AREA_LABEL = {water: 'Wasser', protein: 'Protein', supplement: 'Supplements', movement: 'Bewegung', evening: 'Abend'};

// Sport presets for the one-time module choice (§09). IDs are stable so later edits keep them.
const SPORT_PRESETS = [
  {id: 'sport-gym', name: 'Fitnessstudio', kind: 'gym'},
  {id: 'sport-football', name: 'Fußball', kind: 'football'},
  {id: 'sport-running', name: 'Laufen', kind: 'endurance'},
  {id: 'sport-cycling', name: 'Radfahren', kind: 'endurance'},
  {id: 'sport-swimming', name: 'Schwimmen', kind: 'endurance'},
  {id: 'sport-home', name: 'Training zu Hause', kind: 'custom'}
];

// ---------- Heute ----------
function todayView(ctx, s) {
  const {h, f} = ctx;
  const q = s.quests ?? {};
  const planned = Object.keys(q);
  const done = planned.filter(k => q[k]).length;
  const name = s.profile?.name?.trim();
  return h('div', {class: 'stack'},
    h('div', {class: 'top'}, h('span', {class: 'brand', 'aria-hidden': 'true'}, 'pulse.'), ctx.statusPill(ctx.status())),
    h('div', {},
      h('h1', {tabindex: '-1', 'data-key': 'heading'}, name ? `Hallo, ${name}` : 'Hallo'),
      h('div', {class: 'row'},
        h('span', {class: 'muted'}, f.formatDay(s.date)),
        h('span', {class: 'tag'}, `Serie: ${f.num(s.streak ?? 0)} ${s.streak === 1 ? 'Tag' : 'Tage'}`))),
    ctx.dateBanner(s),
    levelCard(ctx, s, done, planned.length),
    h('div', {class: 'cards'}, todayCards(ctx, s)),
    h('p', {class: 'muted', style: {textAlign: 'center', marginTop: '18px'}},
      planned.length && done === planned.length ? 'Alles erledigt. Morgen geht’s weiter.' : ''));
}

/** Water and protein sit side by side when both are active; the other areas follow full width. */
function todayCards(ctx, s) {
  const {h} = ctx;
  const areas = AREA_ORDER.filter(a => CARDS[a]);
  const pair = ['water', 'protein'].every(a => s.plan?.active?.includes(a));
  const out = [];
  for (const a of areas) {
    if (pair && a === 'protein') continue;
    if (pair && a === 'water') { out.push(h('div', {class: 'pair'}, CARDS.water(ctx, s, {compact: true}), CARDS.protein(ctx, s, {compact: true}))); continue; }
    out.push(CARDS[a](ctx, s));
  }
  return out.filter(Boolean);
}

function levelCard(ctx, s, done, total) {
  const {h, f} = ctx;
  const span = f.LEVEL_SPAN;
  const toNext = span - (s.levelXP ?? 0);
  const anim = ctx.ui.pipAnim;
  return h('section', {class: 'card level', 'aria-label': 'Level und Quests'},
    h('div', {class: 'level-row'},
      h('span', {class: 'pip' + (anim ? ' ' + anim : '')}, ctx.pip({size: 64})),
      h('div', {class: 'grow', style: {flex: '1'}},
        h('div', {class: 'big-num'}, `Level ${f.num(s.level ?? 1)}`),
        h('div', {class: 'num', style: {fontWeight: 700}}, `${f.num(s.levelXP ?? 0)} / ${f.num(span)} XP`))),
    h('div', {class: 'bar', role: 'progressbar', 'aria-label': 'XP bis zum nächsten Level', 'aria-valuemin': 0, 'aria-valuemax': span,
      'aria-valuenow': s.levelXP ?? 0}, h('span', {'data-bar': 'level', style: {width: `${f.ratio(s.levelXP ?? 0, span) * 100}%`}})),
    h('div', {class: 'row', style: {justifyContent: 'space-between', marginTop: '10px', fontWeight: 700}},
      h('span', {}, total ? `${done}/${total} Quests` : 'Heute frei'),
      h('span', {}, `noch ${f.num(toNext)} XP bis Level ${f.num((s.level ?? 1) + 1)}`)),
    h('small', {}, `${f.num(s.xp ?? 0)} XP gesamt`));
}

function questTag(ctx, s, area, {goalReached} = {}) {
  const {h} = ctx;
  if (!(area in (s.quests ?? {}))) return h('span', {class: 'tag'}, 'Nicht geplant');
  if (goalReached) return h('span', {class: 'tag done'}, 'Ziel erreicht');
  return s.quests[area] ? h('span', {class: 'tag done'}, 'Erledigt') : h('span', {class: 'tag'}, 'Offen');
}
export {questTag};

function amountCard(kind) {
  return (ctx, s, {compact = false} = {}) => {
    if (!s.plan?.active?.includes(kind)) return null;
    const {h, f} = ctx;
    const cfg = AMOUNT[kind];
    const value = kind === 'water' ? s.day.waterMl : s.day.proteinG;
    const goal = kind === 'water' ? s.plan.waterMl : s.plan.proteinG;
    const shown = kind === 'water' ? f.litres(value ?? 0) : `${f.num(value ?? 0)} g`;
    const goalText = goal == null ? 'Kein Ziel festgelegt'
      : kind === 'water' ? `von ${f.litres(goal)}` : `von ${f.num(goal)} g · noch ${f.num(Math.max(0, goal - (value ?? 0)))} g`;
    const reached = goal != null && value >= goal;
    const plus = h('button', {type: 'button', class: `plus ${cfg.btn}`, 'data-key': `plus-${kind}`, 'aria-label': `${cfg.title} eintragen`,
      onClick: () => ctx.openSheet('add', {kind}, `plus-${kind}`)}, ctx.icon.plus());
    const fill = goal != null && h('div', {class: 'bar', 'aria-hidden': 'true'}, h('span', {'data-bar': `amount-${kind}`, style: {width: `${f.ratio(value, goal) * 100}%`}}));
    if (compact) return h('section', {class: 'card compact', 'aria-label': cfg.title, style: {'--accent': cfg.color}},
      h('button', {type: 'button', class: 'card-open', 'data-key': `open-${kind}`, 'aria-label': `${cfg.title}: ${shown}, ${goalText}. Details öffnen`,
        onClick: () => ctx.go('amount', {kind})},
        h('span', {class: 'card-title'}, h('span', {class: 'ico-dot', style: {background: cfg.color}}, ctx.ico[kind](16)), cfg.title),
        h('div', {class: 'big-num'}, shown),
        h('div', {class: 'muted small-text'}, goal == null ? 'Kein Ziel festgelegt' : kind === 'water' ? `von ${f.litres(goal)}` : `von ${f.num(goal)} g`),
        kind === 'protein' && goal != null && h('div', {class: 'muted small-text'}, `noch ${f.num(Math.max(0, goal - (value ?? 0)))} g`),
        fill || h('div', {class: 'bar ghost-bar', 'aria-hidden': 'true'}),
        h('div', {class: 'foot'}, questTag(ctx, s, kind, {goalReached: reached}))),
      plus);
    return h('section', {class: 'card has-plus', 'aria-label': cfg.title, style: {'--accent': cfg.color}},
      h('button', {type: 'button', class: 'card-open', 'data-key': `open-${kind}`, 'aria-label': `${cfg.title}: ${shown}, ${goalText}. Details öffnen`,
        onClick: () => ctx.go('amount', {kind})},
        h('div', {class: 'card-head'},
          h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: cfg.color}}), cfg.title),
          questTag(ctx, s, kind, {goalReached: reached})),
        h('div', {class: 'big-num', style: {marginTop: '8px'}}, shown),
        h('div', {class: 'muted'}, goalText),
        fill),
      plus);
  };
}

// ---------- Wasser / Protein Detail ----------
function amountView(ctx, s, {kind = 'water'}) {
  const {h, f} = ctx;
  const cfg = AMOUNT[kind];
  const value = kind === 'water' ? s.day.waterMl : s.day.proteinG;
  const goal = kind === 'water' ? s.plan.waterMl : s.plan.proteinG;
  const entries = s.day.entries.filter(e => e.kind === kind)
    .slice().sort((a, b) => String(a.time ?? '').localeCompare(String(b.time ?? '')));
  const fmt = n => kind === 'water' ? `${f.num(n)} ml` : `${f.num(n)} g`;
  return h('div', {class: 'stack'},
    ctx.header(cfg.title, {sub: f.relativeDayLabel(s.date, s.today)}),
    ctx.dateBanner(s),
    h('section', {class: 'card', style: {'--accent': cfg.color}},
      h('div', {class: 'big-num'}, kind === 'water' ? f.litres(value ?? 0) : `${f.num(value ?? 0)} g`),
      h('div', {class: 'muted'}, goal == null ? 'Kein Ziel festgelegt' : `Ziel ${kind === 'water' ? f.litres(goal) : f.num(goal) + ' g'}` +
        (kind === 'protein' ? ` · noch ${f.num(Math.max(0, goal - (value ?? 0)))} g` : '')),
      goal != null && h('div', {class: 'bar', role: 'progressbar', 'aria-label': 'Fortschritt zum Tagesziel', 'aria-valuemin': 0, 'aria-valuemax': 100,
        'aria-valuenow': Math.round(f.ratio(value, goal) * 100)}, h('span', {'data-bar': `detail-${kind}`, style: {width: `${f.ratio(value, goal) * 100}%`}}))),
    h('div', {class: 'grid2'},
      cfg.quick.map(n => h('button', {type: 'button', class: cfg.btn, 'data-key': `quick-${kind}-${n}`, disabled: ctx.busy(`quick-${kind}`),
        onClick: () => quickAdd(ctx, kind, n)}, `+ ${fmt(n)}`)),
      h('button', {type: 'button', class: 'ghost', 'data-key': `custom-${kind}`, onClick: () => ctx.openSheet('add', {kind, custom: true}, `custom-${kind}`)}, 'Eigene Menge')),
    ctx.errorFor(`quick-${kind}`),
    h('h2', {}, 'Verlauf'),
    entries.length ? h('ul', {class: 'list'}, entries.map(e => h('li', {},
      h('div', {class: 'grow'}, h('strong', {class: 'num'}, fmt(e.amount)), ' ', h('span', {class: 'muted'}, e.time ?? 'ohne Uhrzeit'),
        e.note && h('div', {class: 'muted'}, e.note)),
      h('div', {class: 'row'},
        ctx.btn('Bearbeiten', () => ctx.openSheet('edit', {entryId: e.id}, `edit-${e.id}`), {'data-key': `edit-${e.id}`, 'aria-label': `${fmt(e.amount)} bearbeiten`}),
        ctx.btn('Löschen', () => ctx.run(`del-${e.id}`, 'DELETE', {entryId: e.id}, {label: 'Gelöscht', toastOnError: true}),
          {'data-key': `del-${e.id}`, class: 'danger', 'aria-label': `${fmt(e.amount)} löschen`, disabled: ctx.busy(`del-${e.id}`)})))))
      : h('p', {class: 'empty'}, 'Noch keine Einträge an diesem Tag.'));
}

function quickAdd(ctx, kind, amount) {
  const time = ctx.selectedDate() === ctx.today() ? ctx.f.nowTime() : null;
  return ctx.run(`quick-${kind}`, 'ADD', {entry: {id: ctx.f.uuid(), kind, amount, time, note: ''}}, {label: 'Eingetragen', toastOnError: true});
}

// ---------- Eintragen (sheet) ----------
function addSheet(ctx, {kind = 'water', custom = false}) {
  const {h, f} = ctx;
  const cfg = AMOUNT[kind];
  const formId = `add-${kind}`;
  ctx.sheetForm(formId);
  const isToday = ctx.selectedDate() === ctx.today();
  const fm = ctx.form(formId, () => ({amount: '', note: '', time: isToday ? f.nowTime() : '', entryId: f.uuid()}));
  const busy = ctx.busy(formId);
  const save = amount => {
    const date = ctx.confirmDate(formId);
    if (!date) return;
    const entry = {id: fm.entryId, kind, amount, time: fm.time ? fm.time : null, note: (fm.note ?? '').trim()};
    ctx.run(formId, 'ADD', {entry}, {date, label: 'Eingetragen', onOk: () => ctx.closeSheet()});
  };
  const submit = e => {
    e.preventDefault();
    delete ctx.ui.errors[`${formId}.amount`]; delete ctx.ui.errors[`${formId}.time`];
    const amount = f.parsePositiveInt(fm.amount, 99999);
    let ok = true;
    if (amount == null) { ctx.fieldError(`${formId}.amount`, `Bitte eine ganze Zahl über 0 in ${cfg.unit} eingeben.`); ok = false; }
    if (fm.time && !f.isTime(fm.time)) { ctx.fieldError(`${formId}.time`, 'Uhrzeit als HH:MM.'); ok = false; }
    if (!ok) { ctx.render(); return; }
    save(amount);
  };
  return h('div', {class: 'stack'},
    h('h2', {id: 'sheet-title'}, `${cfg.title} eintragen`),
    !isToday && h('div', {class: 'banner past'}, `Nachtrag für ${f.formatDay(ctx.selectedDate())}`),
    ctx.dateChoice(formId),
    h('div', {class: 'grid2'}, cfg.quick.map((n, i) => h('button', {type: 'button', class: cfg.btn, 'data-key': `sheet-quick-${n}`,
      'data-autofocus': !custom && i === cfg.quick.length - 1 ? '' : null, disabled: busy, onClick: () => save(n)}, `+ ${f.num(n)} ${cfg.unit}`))),
    h('form', {class: 'stack', onSubmit: submit, novalidate: true},
      ctx.labeled(`Eigene Menge in ${cfg.unit}`, ctx.input(formId, 'amount', {inputmode: 'numeric', autocomplete: 'off', 'data-autofocus': custom ? '' : null}),
        kind === 'water' ? 'Zum Beispiel 330' : 'Zum Beispiel 25', `${formId}.amount`),
      ctx.labeled('Uhrzeit', ctx.input(formId, 'time', {type: 'time'}), isToday ? null : 'Leer lassen, wenn unbekannt.', `${formId}.time`),
      ctx.labeled(cfg.note, ctx.input(formId, 'note', {maxlength: 500, autocomplete: 'off'})),
      ctx.errorFor(formId),
      h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'sheet-save'},
        busy ? 'Wird gespeichert …' : ctx.ui.errors[formId] ? 'Erneut speichern' : 'Speichern'),
      ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'})));
}

// ---------- Bearbeiten (sheet) ----------
function editSheet(ctx, {entryId}) {
  const {h, f} = ctx;
  const s = ctx.snap();
  const e = s?.day.entries.find(x => x.id === entryId);
  if (!e) return h('div', {class: 'stack'}, h('h2', {id: 'sheet-title'}, 'Eintrag nicht gefunden'),
    h('p', {}, 'Dieser Eintrag existiert nicht mehr. Vielleicht wurde er an anderer Stelle gelöscht.'),
    ctx.btn('Schließen', () => ctx.closeSheet(), {class: 'primary full', 'data-autofocus': ''}));
  const formId = `edit-${entryId}`;
  ctx.sheetForm(formId);
  const fm = ctx.form(formId, () => ({amount: String(e.amount), time: e.time ?? '', note: e.note ?? ''}));
  const unit = e.kind === 'water' ? 'ml' : e.kind === 'protein' ? 'g' : 'Min.';
  const max = ['water', 'protein'].includes(e.kind) ? 99999 : 1440;
  const busy = ctx.busy(formId) || ctx.busy(`${formId}-del`);
  const submit = ev => {
    ev.preventDefault();
    delete ctx.ui.errors[`${formId}.amount`]; delete ctx.ui.errors[`${formId}.time`];
    const amount = f.parsePositiveInt(fm.amount, max);
    let ok = true;
    if (amount == null) { ctx.fieldError(`${formId}.amount`, `Ganze Zahl von 1 bis ${f.num(max)}.`); ok = false; }
    if (fm.time && !f.isTime(fm.time)) { ctx.fieldError(`${formId}.time`, 'Uhrzeit als HH:MM.'); ok = false; }
    if (!ok) { ctx.render(); return; }
    ctx.run(formId, 'EDIT', {entry: {...e, amount, time: fm.time || null, note: fm.note.trim()}}, {label: 'Geändert', onOk: () => ctx.closeSheet()});
  };
  return h('form', {class: 'stack', onSubmit: submit, novalidate: true},
    h('h2', {id: 'sheet-title'}, 'Eintrag bearbeiten'),
    ctx.labeled(`Menge in ${unit}`, ctx.input(formId, 'amount', {inputmode: 'numeric', 'data-autofocus': ''}), null, `${formId}.amount`),
    ctx.labeled('Uhrzeit', ctx.input(formId, 'time', {type: 'time'}), null, `${formId}.time`),
    ctx.labeled('Notiz', ctx.input(formId, 'note', {maxlength: 500})),
    ctx.errorFor(formId), ctx.errorFor(`${formId}-del`),
    h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'sheet-save'}, busy ? 'Wird gespeichert …' : 'Speichern'),
    ctx.btn('Eintrag löschen', () => ctx.run(`${formId}-del`, 'DELETE', {entryId}, {label: 'Gelöscht', onOk: () => ctx.closeSheet()}),
      {class: 'danger full', disabled: busy, 'data-key': 'sheet-delete'}),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

// ---------- Modulwahl / erster Start ----------
function setupView(ctx, s, {initial = false} = {}) {
  const {h, f} = ctx;
  const t = ctx.todaySnap() ?? s;
  const existing = !!(t.profile?.name || t.plan?.waterMl || t.plan?.proteinG || t.plan?.slots?.length || t.plan?.routines?.length || t.products?.length);
  const full = initial && !existing;
  const cur = t.movement?.settings;
  const formId = 'setup';
  const fm = ctx.form(formId, () => {
    const chosen = new Set((cur?.sports ?? []).map(x => x.id));
    const custom = (cur?.sports ?? []).filter(x => !SPORT_PRESETS.some(p => p.id === x.id));
    return {name: t.profile?.name ?? '', water: t.plan?.waterMl ? String(t.plan.waterMl / 1000).replace('.', ',') : '',
      protein: t.plan?.proteinG ? String(t.plan.proteinG) : '', chosen: [...chosen], custom, newSport: '', physio: !!cur?.physioEnabled};
  });
  const busy = ctx.busy(formId) || ctx.busy(`${formId}-plan`);
  const toggle = id => { fm.chosen = fm.chosen.includes(id) ? fm.chosen.filter(x => x !== id) : [...fm.chosen, id]; fm._dirty = true; ctx.render(); };
  const addCustom = () => {
    const name = (fm.newSport ?? '').trim().slice(0, 40);
    if (!name) return;
    if ([...SPORT_PRESETS, ...fm.custom].some(x => x.name.toLowerCase() === name.toLowerCase())) { ctx.fieldError(`${formId}.newSport`, 'Diese Sportart gibt es schon.'); ctx.render(); return; }
    const sp = {id: 'sport-' + f.uuid(), name, kind: 'custom'};
    fm.custom = [...fm.custom, sp]; fm.chosen = [...fm.chosen, sp.id]; fm.newSport = ''; delete ctx.ui.errors[`${formId}.newSport`];
    ctx.ui.focusKey = `${formId}.newSport`; ctx.render();
  };
  const submit = async e => {
    e.preventDefault();
    for (const k of ['water', 'protein']) delete ctx.ui.errors[`${formId}.${k}`];
    let ok = true, waterMl = null, proteinG = null;
    if (full) {
      if (fm.water.trim()) { waterMl = f.parseLitresToMl(fm.water); if (waterMl == null) { ctx.fieldError(`${formId}.water`, 'Liter als Zahl, zum Beispiel 2,5.'); ok = false; } }
      if (fm.protein.trim()) { proteinG = f.parsePositiveInt(fm.protein, 99999); if (proteinG == null) { ctx.fieldError(`${formId}.protein`, 'Ganze Gramm über 0.'); ok = false; } }
    }
    if (!ok) { ctx.render(); return; }
    const all = [...SPORT_PRESETS, ...fm.custom];
    const sports = all.filter(x => fm.chosen.includes(x.id)).map(({id, name, kind}) => ({id, name, kind}));
    if (full) {
      const plan = {...t.plan, waterMl, proteinG};
      const r1 = await ctx.run(`${formId}-plan`, 'PLAN', {profile: {...t.profile, name: fm.name.trim(), setupComplete:true}, plan}, {date: ctx.today(), quiet: true});
      if (!r1.ok) return;
    }
    await ctx.run(formId, 'MOVEMENT_SETTINGS', {sports, physioEnabled: !!fm.physio, mode: cur?.mode ?? 'diary'},
      {date: ctx.today(), label: 'Gespeichert', onOk: () => { ctx.dropForm(formId); if (!initial) ctx.back(); }});
  };
  const sportChecks = [...SPORT_PRESETS, ...fm.custom].map(sp => h('label', {class: 'check'},
    h('input', {type: 'checkbox', checked: fm.chosen.includes(sp.id), 'data-key': `sport-${sp.id}`, onChange: () => toggle(sp.id)}), sp.name));

  return h(initial ? 'main' : 'div', {class: 'stack'},
    initial && h('div', {class: 'top'}, h('span', {class: 'brand', 'aria-hidden': 'true'}, 'pulse.'), ctx.statusPill(ctx.status())),
    initial ? h('div', {class: 'row'}, ctx.pip({size: 64}), h('h1', {tabindex: '-1', 'data-key': 'heading', class: 'grow'}, full ? 'Willkommen' : 'Bewegung wählen'))
      : ctx.header('Sport und Physio'),
    initial && !full && h('p', {class: 'muted'}, 'Neu in Pulse: Sport und Physio. Deine bisherigen Daten bleiben unverändert.'),
    h('form', {class: 'stack', onSubmit: submit, novalidate: true},
      full && [
        ctx.labeled('Wie darf Pip dich nennen?', ctx.input(formId, 'name', {maxlength: 40, autocomplete: 'nickname'}), 'Optional'),
        ctx.labeled('Wasserziel in Litern', ctx.input(formId, 'water', {inputmode: 'decimal', autocomplete: 'off'}), 'Optional, zum Beispiel 2,5', `${formId}.water`),
        ctx.labeled('Proteinziel in Gramm', ctx.input(formId, 'protein', {inputmode: 'numeric', autocomplete: 'off'}), 'Optional', `${formId}.protein`)
      ],
      h('fieldset', {class: 'stack', style: {border: 0, padding: 0, margin: 0}},
        h('legend', {}, h('h2', {style: {margin: '6px 0'}}, 'Was machst du gern?')),
        h('p', {class: 'muted'}, 'Mehrfachauswahl. Keine Angaben zu Fitnessniveau oder Gewicht nötig.'),
        sportChecks,
        h('div', {class: 'row'},
          h('div', {class: 'grow'}, ctx.labeled('Eigene Sportart', ctx.input(formId, 'newSport', {maxlength: 40, autocomplete: 'off',
            onKeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); addCustom(); } }}), null, `${formId}.newSport`)),
          ctx.btn('Hinzufügen', addCustom, {'data-key': 'sport-add', style: {alignSelf: 'flex-end'}})),
        ctx.btn('Kein Sport', () => { fm.chosen = []; ctx.render(); }, {class: 'ghost', 'data-key': 'sport-none'})),
      h('fieldset', {class: 'stack', style: {border: 0, padding: 0, margin: 0}},
        h('legend', {}, h('h2', {style: {margin: '6px 0'}}, 'Möchtest du Physio eintragen?')),
        h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: fm.physio, 'data-key': 'physio-toggle',
          onChange: ev => { fm.physio = ev.target.checked; ctx.render(); }}), 'Physio separat anzeigen'),
        h('p', {class: 'muted'}, 'Unabhängig vom Sport. Keine Diagnoseabfrage, keine vorausgefüllten Übungen.')),
      !fm.chosen.length && !fm.physio && h('p', {class: 'muted'}, 'Ohne Sport und Physio gibt es keine Bewegungskarte und keine Bewegungsquest.'),
      ctx.errorFor(`${formId}-plan`), ctx.errorFor(formId),
      h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'setup-save'}, busy ? 'Wird gespeichert …' : 'Speichern'),
      initial && ctx.btn('Später', () => ctx.skipSetup(), {class: 'ghost full', 'data-key': 'setup-later'})));
}

// ---------- Bewegung (Basis: Ruhetag und Dauer) ----------
function movementOn(s) {
  const m = s.movement?.settings;
  const recorded=s.day?.rest || s.day?.entries?.some(e=>['training','sport','physio'].includes(e.kind));
  return !!(recorded || m && (m.sports.length > 0 || m.physioEnabled)) && s.plan?.active?.includes('movement');
}
export {movementOn};

function restControls(ctx, s) {
  const {h} = ctx;
  const hasUnits = s.day.entries.some(e => ['training', 'sport', 'physio'].includes(e.kind));
  if (s.day.rest) return h('div', {class: 'stack'},
    h('p', {style: {fontWeight: 700}}, 'Heute Pause. Zählt auch.'),
    ctx.btn('Pause aufheben', () => ctx.run('rest', 'REST', {rest: false}, {label: 'Pause aufgehoben', toastOnError: true}),
      {class: 'ghost full', 'data-key': 'rest-off', disabled: ctx.busy('rest')}));
  if (hasUnits) return null;
  return ctx.btn('Heute Pause', () => ctx.run('rest', 'REST', {rest: true}, {label: 'Pause eingetragen', toastOnError: true}),
    {class: 'ghost full', 'data-key': 'rest-on', disabled: ctx.busy('rest')});
}
export {restControls};

function movementCardBasic(ctx, s) {
  if (!movementOn(s)) return null;
  const {h, f} = ctx;
  const units = s.day.entries.filter(e => ['training', 'sport', 'physio'].includes(e.kind));
  return h('section', {class: 'card', 'aria-label': 'Bewegung', style: {'--accent': 'var(--move)'}},
    h('div', {class: 'card-head'}, h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: 'var(--move)'}}), 'Bewegung'),
      questTag(ctx, s, 'movement')),
    h('div', {class: 'big-num', style: {marginTop: '8px'}}, `${f.num(s.day.minutes ?? 0)} Min.`),
    h('div', {class: 'muted'}, units.length ? `${units.length} ${units.length === 1 ? 'Einheit' : 'Einheiten'}` : 'Noch keine Einheit'),
    h('div', {class: 'stack', style: {marginTop: '10px'}},
      ctx.btn('Dauer erfassen', () => ctx.openSheet('duration', {}, 'move-duration'), {class: 'move-btn full', 'data-key': 'move-duration'}),
      restControls(ctx, s)));
}

function durationSheet(ctx) {
  const {h, f} = ctx;
  const s = ctx.snap();
  const m = s.movement?.settings ?? {sports: [], physioEnabled: false};
  const formId = 'duration';
  ctx.sheetForm(formId);
  const options = [...m.sports.map(sp => ({value: sp.id, label: sp.name, kind: sp.kind === 'gym' ? 'training' : 'sport'})),
    ...(m.physioEnabled ? [{value: 'physio', label: 'Physio', kind: 'physio'}] : [])];
  const isToday = ctx.selectedDate() === ctx.today();
  const fm = ctx.form(formId, () => ({what: options[0]?.value ?? '', minutes: '', note: '', time: isToday ? f.nowTime() : '', entryId: f.uuid()}));
  const busy = ctx.busy(formId) || ctx.busy(`${formId}-rest`);
  const submit = async e => {
    e.preventDefault();
    delete ctx.ui.errors[`${formId}.minutes`];
    const minutes = f.parsePositiveInt(fm.minutes, 1440);
    if (minutes == null) { ctx.fieldError(`${formId}.minutes`, 'Ganze Minuten von 1 bis 1440.'); ctx.render(); return; }
    const opt = options.find(o => o.value === fm.what) ?? options[0];
    if (!opt) return;
    const date = ctx.confirmDate(formId); if (!date) return;
    if (s.day.rest) {
      if (!fm.liftRest) { fm.askRest = true; ctx.render(); return; }
      const r = await ctx.run(`${formId}-rest`, 'REST', {rest: false}, {date, quiet: true});
      if (!r.ok) return;
    }
    const note = [opt.kind === 'physio' ? '' : opt.label, fm.note.trim()].filter(Boolean).join(' · ').slice(0, 500);
    ctx.run(formId, 'ADD', {entry: {id: fm.entryId, kind: opt.kind, amount: minutes, time: fm.time || null, note}},
      {date, label: 'Eingetragen', onOk: () => ctx.closeSheet()});
  };
  return h('form', {class: 'stack', onSubmit: submit, novalidate: true},
    h('h2', {id: 'sheet-title'}, 'Dauer erfassen'),
    ctx.dateChoice(formId),
    !options.length ? h('p', {}, 'Wähle zuerst im Profil eine Sportart oder Physio.') : [
      ctx.labeled('Was?', h('select', {'data-key': `${formId}.what`, onChange: ev => { fm.what = ev.target.value; }},
        options.map(o => h('option', {value: o.value, selected: o.value === fm.what}, o.label)))),
      ctx.labeled('Minuten', ctx.input(formId, 'minutes', {inputmode: 'numeric', 'data-autofocus': ''}), null, `${formId}.minutes`),
      ctx.labeled('Uhrzeit', ctx.input(formId, 'time', {type: 'time'})),
      ctx.labeled('Notiz', ctx.input(formId, 'note', {maxlength: 400}), 'Optional')],
    fm.askRest && h('div', {class: 'banner past', role: 'alert'},
      h('span', {}, 'Dieser Tag ist als Pause markiert. Pause aufheben und Einheit speichern?'),
      ctx.btn('Pause aufheben', () => { fm.liftRest = true; fm.askRest = false; ctx.render(); }, {'data-key': 'lift-rest'})),
    ctx.errorFor(`${formId}-rest`), ctx.errorFor(formId),
    options.length && h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'sheet-save'}, busy ? 'Wird gespeichert …' : 'Speichern'),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

// ---------- Profil ----------
function profileView(ctx, s) {
  const {h, f} = ctx;
  const t = ctx.todaySnap() ?? s;
  const st = ctx.status();
  const formId = 'profile';
  const fm = ctx.form(formId, () => ({name: t.profile?.name ?? '', water: t.plan?.waterMl ? String(t.plan.waterMl / 1000).replace('.', ',') : '',
    protein: t.plan?.proteinG ? String(t.plan.proteinG) : '', active: [...(t.plan?.active ?? [])]}));
  const busy = ctx.busy(formId);
  const submit = e => {
    e.preventDefault();
    for (const k of ['water', 'protein']) delete ctx.ui.errors[`${formId}.${k}`];
    let ok = true, waterMl = null, proteinG = null;
    if (fm.water.trim()) { waterMl = f.parseLitresToMl(fm.water); if (waterMl == null) { ctx.fieldError(`${formId}.water`, 'Liter als Zahl, zum Beispiel 2,5.'); ok = false; } }
    if (fm.protein.trim()) { proteinG = f.parsePositiveInt(fm.protein, 99999); if (proteinG == null) { ctx.fieldError(`${formId}.protein`, 'Ganze Gramm über 0.'); ok = false; } }
    if (!ok) { ctx.render(); return; }
    const keepMovement = t.plan.active.includes('movement');
    const active = ['water', 'protein', 'supplement', 'movement', 'evening'].filter(a => a === 'movement' ? keepMovement : fm.active.includes(a));
    ctx.run(formId, 'PLAN', {profile: {...t.profile, name: fm.name.trim()}, plan: {...t.plan, waterMl, proteinG, active}},
      {date: ctx.today(), label: 'Gespeichert. Gilt ab heute', onOk: () => { fm._dirty = false; }});
  };
  const setMotion = v => ctx.run('motion', 'PLAN', {profile: {...t.profile, reduceMotion: v}, plan: t.plan},
    {date: ctx.today(), label: v ? 'Animationen aus' : 'Animationen an', toastOnError: true});
  const m = t.movement?.settings;
  return h('div', {class: 'stack'},
    ctx.header('Profil', {backTo: false}),
    h('div', {class: 'row'}, ctx.statusPill(st), st.email && h('span', {class: 'muted'}, st.email)),
    h('form', {class: 'card stack', onSubmit: submit, novalidate: true},
      h('h2', {style: {marginTop: 0}}, 'Name und Ziele'),
      ctx.labeled('Name', ctx.input(formId, 'name', {maxlength: 40}), 'Optional'),
      ctx.labeled('Wasserziel in Litern', ctx.input(formId, 'water', {inputmode: 'decimal'}), 'Leer lassen für kein Ziel', `${formId}.water`),
      ctx.labeled('Proteinziel in Gramm', ctx.input(formId, 'protein', {inputmode: 'numeric'}), 'Leer lassen für kein Ziel', `${formId}.protein`),
      h('fieldset', {class: 'stack', style: {border: 0, padding: 0, margin: 0}}, h('legend', {style: {fontWeight: 700, marginBottom: '6px'}}, 'Aktive Bereiche'),
        ['water', 'protein', 'supplement', 'evening'].map(a => h('label', {class: 'check'},
          h('input', {type: 'checkbox', checked: fm.active.includes(a), 'data-key': `area-${a}`,
            onChange: ev => { fm.active = ev.target.checked ? [...fm.active, a] : fm.active.filter(x => x !== a); fm._dirty = true; }}), AREA_LABEL[a]))),
      h('p', {class: 'hint'}, 'Neue Ziele gelten ab heute. Vergangene Tage behalten ihren Plan.'),
      ctx.errorFor(formId),
      h('button', {type: 'submit', class: 'primary full', disabled: busy, 'data-key': 'profile-save'}, busy ? 'Wird gespeichert …' : 'Speichern')),
    h('section', {class: 'card stack'},
      h('h2', {style: {marginTop: 0}}, 'Bewegung'),
      h('p', {}, m ? [m.sports.length ? m.sports.map(x => x.name).join(', ') : 'Kein Sport', ' · Physio ', m.physioEnabled ? 'an' : 'aus'] : 'Noch nicht gewählt'),
      ctx.btn('Sport und Physio ändern', () => ctx.go('modules'), {class: 'full', 'data-key': 'open-modules'})),
    h('section', {class: 'card stack'},
      h('h2', {style: {marginTop: 0}}, 'Bewegung und Animation'),
      h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: !!t.profile?.reduceMotion, 'data-key': 'motion-toggle', disabled: ctx.busy('motion'),
        onChange: ev => setMotion(ev.target.checked)}), 'Animationen ausschalten'),
      h('p', {class: 'hint'}, 'Statt Feier erscheint dann eine ruhige Meldung. Die Systemeinstellung „Bewegung reduzieren“ wird immer beachtet.')),
    storageCard(ctx, st),
    VIEWS_EXTRA.dataTools && VIEWS_EXTRA.dataTools(ctx, {}),
    st.mode !== 'local' && h('section', {class: 'card stack'},
      ctx.btn('Abmelden', async () => { await ctx.store.signOut(); }, {class: 'danger full', 'data-key': 'sign-out'})),
    h('p', {class: 'muted', style: {fontSize: '13px'}}, 'Pulse 1.0 · Pip ist noch ein Platzhalter.'));
}
/**
 * Storage choice, moved here from the page header. Switching reloads the page with ?mode=…;
 * dist/main.js decides what that means. Data is never moved between modes by the UI.
 */
function storageCard(ctx, st) {
  const {h} = ctx;
  const href = mode => { try { const u = new URL(location.href); u.searchParams.set('mode', mode); u.hash = ''; return u.pathname + u.search; } catch { return `?mode=${mode}`; } };
  const opt = (mode, title, sub) => h('a', {href: href(mode), class: 'mode-opt', 'data-key': `mode-${mode}`, 'aria-current': st.mode === mode ? 'true' : null},
    h('strong', {}, title), h('small', {}, sub), st.mode === mode && h('span', {class: 'tag done'}, 'Aktiv'));
  return h('section', {class: 'card stack', 'aria-labelledby': 'h-storage'},
    h('h2', {id: 'h-storage', style: {marginTop: 0}}, 'Speicherort'),
    h('div', {class: 'mode-grid'},
      opt('local', 'Lokaler Modus', 'Nur auf diesem Gerät'),
      opt('supabase', 'Supabase', 'Cloud mit Anmeldung')),
    h('p', {class: 'hint'}, 'Ein Wechsel lädt Pulse neu. Daten werden dabei nicht übertragen. Nutze dafür Export und Import.'));
}

// Optional extra blocks provided by other modules (data tools).
export const VIEWS_EXTRA = {};

register({
  views: {today: todayView, amount: amountView, setup: setupView, modules: (ctx, s) => setupView(ctx, s, {initial: false}), profile: profileView},
  sheets: {add: addSheet, edit: editSheet, duration: durationSheet},
  cards: {water: amountCard('water'), protein: amountCard('protein'), movement: movementCardBasic}
});
