// Abendroutine (Contract 1.1, 1.0 scope): one self-named routine, freely sorted steps with
// product name and note, CHECK per step, resume at the first open step. Saved via PLAN.
import {register} from './registry.js';
import {questTag} from './views-core.js';
import {weekdayPicker} from './views-supplements.js';

function isoWeekdayOf(iso) { const [y, m, d] = iso.split('-').map(Number); return ((new Date(y, m - 1, d, 12).getDay() + 6) % 7) + 1; }
function routinesFor(s, iso) { const wd = isoWeekdayOf(iso); return (s.plan?.routines ?? []).filter(r => r.weekdays.includes(wd)); }
function productName(s, step) { return step.productName || (step.productId ? (s.products ?? []).find(p => p.id === step.productId)?.name : '') || ''; }
function progress(s, r) {
  const checked = new Set(s.day.checked ?? []);
  const done = r.steps.filter(x => checked.has(x.id)).length;
  const next = r.steps.findIndex(x => !checked.has(x.id));
  return {done, total: r.steps.length, next, checked};
}

// ---------- Heute-Karte ----------
function eveningCard(ctx, s) {
  if (!s.plan?.active?.includes('evening') && s.plan?.routines?.length) return null;
  const {h} = ctx;
  const routines = routinesFor(s, s.date);
  const all = s.plan?.routines ?? [];
  if (!all.length) return h('section', {class: 'card', 'aria-label': 'Abendroutine'},
    h('div', {class: 'card-head'}, h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: 'var(--evening)'}}), 'Abend'), questTag(ctx, s, 'evening')),
    h('p', {class: 'muted'}, 'Noch keine Routine. Lege deine eigenen Schritte an.'),
    ctx.btn('+ Routine erstellen', () => ctx.go('routine-edit', {}), {class: 'primary full', 'data-key': 'routine-create'}));
  if (!routines.length) return h('section', {class: 'card', 'aria-label': 'Abendroutine'},
    h('div', {class: 'card-head'}, h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: 'var(--evening)'}}), 'Abend'), questTag(ctx, s, 'evening')),
    h('p', {class: 'muted'}, 'Heute keine Routine geplant.'));
  return h('div', {class: 'stack'}, routines.map(r => {
    const pr = progress(s, r);
    const finished = pr.next < 0;
    return h('section', {class: 'card', 'aria-label': r.name},
      h('button', {type: 'button', class: 'card-open', 'data-key': `open-routine-${r.id}`, 'aria-label': `${r.name}: ${pr.done} von ${pr.total} Schritten. Liste öffnen`,
        onClick: () => ctx.go('routine', {id: r.id})},
        h('div', {class: 'card-head'}, h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: 'var(--evening)'}}), r.name), questTag(ctx, s, 'evening')),
        h('div', {class: 'big-num', style: {marginTop: '8px'}}, `${pr.done}/${pr.total}`),
        h('div', {class: 'muted'}, finished ? 'Alle Schritte erledigt' : `${r.time ? r.time + ' · ' : ''}Weiter bei Schritt ${pr.next + 1}: ${r.steps[pr.next].title}`)),
      !finished && s.date <= s.today && h('div', {style: {marginTop: '10px'}},
        ctx.btn(pr.done ? `Weiter bei Schritt ${pr.next + 1}` : 'Starten', () => ctx.go('routine-run', {id: r.id, step: pr.next}),
          {class: 'primary full', 'data-key': `run-routine-${r.id}`})));
  }));
}

// ---------- Liste ----------
function routineView(ctx, s, {id}) {
  const {h, f} = ctx;
  const r = (s.plan?.routines ?? []).find(x => x.id === id);
  if (!r) return h('div', {class: 'stack'}, ctx.header('Routine nicht gefunden'));
  const pr = progress(s, r);
  const planned = routinesFor(s, s.date).some(x => x.id === id);
  return h('div', {class: 'stack'},
    ctx.header(r.name, {sub: `${f.relativeDayLabel(s.date, s.today)} · ${pr.done}/${pr.total} erledigt`}),
    ctx.dateBanner(s),
    !planned && h('p', {class: 'muted'}, 'An diesem Tag nicht geplant.'),
    h('ul', {class: 'list'}, r.steps.map((st, i) => {
      const done = pr.checked.has(st.id);
      const key = `check-${st.id}`;
      return h('li', {},
        h('label', {class: 'check grow', style: {background: 'transparent', padding: '4px 0'}},
          h('input', {type: 'checkbox', checked: done, disabled: !planned || ctx.busy(key) || s.date > s.today, 'data-key': key,
            onChange: e => ctx.run(key, 'CHECK', {slotId: st.id, done: e.target.checked}, {label: e.target.checked ? 'Erledigt' : 'Wieder offen', toastOnError: true})}),
          h('span', {}, h('span', {}, `${i + 1}. ${st.title}`), !st.required && h('span', {class: 'muted'}, ' (optional)'),
            productName(s, st) && h('span', {class: 'muted', style: {display: 'block'}}, productName(s, st)),
            st.note && h('span', {class: 'muted', style: {display: 'block'}}, st.note))));
    })),
    planned && pr.next >= 0 && s.date <= s.today && ctx.btn(`Geführt: weiter bei Schritt ${pr.next + 1}`, () => ctx.go('routine-run', {id, step: pr.next}), {class: 'primary full', 'data-key': 'routine-guided'}),
    ctx.btn('Routine bearbeiten', () => ctx.go('routine-edit', {id}), {class: 'full', 'data-key': 'routine-edit'}),
    h('p', {class: 'hint'}, 'Änderungen gelten ab heute. Vergangene Tage behalten ihre Haken.'));
}

// ---------- Geführter Ablauf ----------
function routineRun(ctx, s, {id, step = 0}) {
  const {h} = ctx;
  const r = (s.plan?.routines ?? []).find(x => x.id === id);
  if (!r) return h('div', {class: 'stack'}, ctx.header('Routine nicht gefunden'));
  const pr = progress(s, r);
  const i = Math.min(Math.max(0, step), r.steps.length);
  const setStep = n => { ctx.ui.params = {id, step: n}; ctx.ui.focusKey = 'heading'; ctx.render(); };
  if (i >= r.steps.length) {
    const openReq = r.steps.filter(x => x.required && !pr.checked.has(x.id));
    return h('div', {class: 'stack'},
      ctx.header(r.name, {sub: 'Abschluss'}),
      openReq.length ? [h('p', {}, 'Noch offene Pflichtschritte:'), h('ul', {class: 'list'}, openReq.map(x => h('li', {}, h('span', {class: 'grow'}, x.title),
        ctx.btn('Öffnen', () => setStep(r.steps.indexOf(x)), {'data-key': `goto-${x.id}`, 'aria-label': `${x.title} öffnen`}))))]
        : h('p', {class: 'big-num'}, 'Fertig für heute.'),
      ctx.btn('Zu Heute', () => { ctx.ui.history = []; ctx.go('today', {}, {replace: true}); }, {class: 'primary full', 'data-key': 'to-today'}));
  }
  const st = r.steps[i];
  const done = pr.checked.has(st.id);
  const key = `check-${st.id}`;
  const check = async value => {
    const res = await ctx.run(key, 'CHECK', {slotId: st.id, done: value}, {label: value ? 'Erledigt' : 'Zurückgenommen'});
    if (res.ok && value) setStep(i + 1);
  };
  return h('div', {class: 'stack'},
    ctx.header(r.name, {sub: `Schritt ${i + 1} von ${r.steps.length}`}),
    ctx.dateBanner(s),
    h('section', {class: 'card stack', 'aria-live': 'polite'},
      h('div', {class: 'step-big'}, st.title),
      !st.required && h('span', {class: 'tag'}, 'Optional'),
      productName(s, st) && h('p', {}, h('strong', {}, 'Produkt: '), productName(s, st)),
      st.note && h('p', {class: 'muted', style: {whiteSpace: 'pre-wrap'}}, st.note),
      done && h('span', {class: 'tag done'}, 'Erledigt')),
    ctx.errorFor(key),
    done ? ctx.btn('Zurücknehmen', () => check(false), {class: 'ghost full', 'data-key': 'step-undo', disabled: ctx.busy(key)})
      : ctx.btn('Erledigt', () => check(true), {class: 'primary full', 'data-key': 'step-done', disabled: ctx.busy(key)}),
    h('div', {class: 'grid2'},
      ctx.btn('Zurück', () => setStep(i - 1), {'data-key': 'step-prev', disabled: i === 0}),
      ctx.btn(done ? 'Weiter' : 'Überspringen', () => setStep(i + 1), {'data-key': 'step-next'})),
    ctx.btn('Liste anzeigen', () => ctx.go('routine', {id}, {replace: true}), {class: 'link', 'data-key': 'step-list'}));
}

// ---------- Bearbeiten ----------
function routineEdit(ctx, s, {id}) {
  const {h, f} = ctx;
  const t = ctx.todaySnap() ?? s;
  const old = id ? t.plan.routines.find(x => x.id === id) : null;
  const formId = `routine-${id ?? 'new'}`;
  const fm = ctx.form(formId, () => ({
    id: old?.id ?? f.uuid(), name: old?.name ?? '', time: old?.time ?? '', weekdays: [...(old?.weekdays ?? [1, 2, 3, 4, 5, 6, 7])],
    steps: structuredClone(old?.steps ?? [{id: f.uuid(), title: '', productId: null, productName: '', note: '', seconds: null, required: true}])
  }));
  const care = (t.products ?? []).filter(p => p.kind === 'care' && !p.archived);
  const move = (i, d) => {
    const [x] = fm.steps.splice(i, 1); fm.steps.splice(i + d, 0, x); fm._dirty = true;
    // keep keyboard focus on the moved step; switch arrows when the pressed one becomes disabled at the edge
    const at = i + d, edge = (d < 0 && at === 0) || (d > 0 && at === fm.steps.length - 1);
    ctx.ui.focusKey = `step-${(d < 0) !== edge ? 'up' : 'down'}-${x.id}`;
    ctx.announce(`Schritt jetzt an Position ${at + 1}`);
    ctx.render();
  };
  const submit = e => {
    e.preventDefault();
    delete ctx.ui.errors[`${formId}.name`]; delete ctx.ui.errors[`${formId}.steps`]; delete ctx.ui.errors[`${formId}.time`];
    let ok = true;
    const name = fm.name.trim();
    if (!name) { ctx.fieldError(`${formId}.name`, 'Gib deiner Routine einen Namen.'); ok = false; }
    if (fm.time && !f.isTime(fm.time)) { ctx.fieldError(`${formId}.time`, 'Uhrzeit als HH:MM.'); ok = false; }
    const steps = fm.steps.map(x => ({...x, title: x.title.trim(), productName: (x.productName ?? '').trim(), note: (x.note ?? '').trim()})).filter(x => x.title);
    if (!steps.length) { ctx.fieldError(`${formId}.steps`, 'Mindestens ein Schritt mit Titel.'); ok = false; }
    else if (!steps.some(x => x.required)) { ctx.fieldError(`${formId}.steps`, 'Mindestens ein Schritt muss Pflicht sein.'); ok = false; }
    if (!fm.weekdays.length) { ctx.fieldError(`${formId}.weekdays`, 'Mindestens einen Wochentag wählen.'); ok = false; }
    if (!ok) { ctx.render(); return; }
    const routine = {id: fm.id, name, time: fm.time || null, weekdays: [...fm.weekdays].sort(), steps: steps.map(x => ({
      id: x.id, title: x.title, productId: care.find(p => p.name === x.productName)?.id ?? null, productName: x.productName, note: x.note, seconds: null, required: !!x.required}))};
    const routines = old ? t.plan.routines.map(x => x.id === old.id ? routine : x) : [...t.plan.routines, routine];
    ctx.run(formId, 'PLAN', {profile: t.profile, plan: {...t.plan, routines, active:[...new Set([...t.plan.active,'evening'])]}}, {date: ctx.today(), label: 'Routine gespeichert',
      onOk: () => { ctx.dropForm(formId); ctx.back(); }});
  };
  const stepField = (st, name, label, attrs = {}) => {
    const input = h('input', {type: 'text', value: st[name] ?? '', 'data-key': `step-${name}-${st.id}`, ...attrs,
      onInput: e => { st[name] = e.target.value; fm._dirty = true; }});
    return ctx.labeled(label, input);
  };
  return h('div', {class: 'stack'},
    ctx.header(old ? 'Routine bearbeiten' : 'Routine erstellen'),
    h('form', {class: 'stack', onSubmit: submit, novalidate: true},
      ctx.labeled('Name', ctx.input(formId, 'name', {maxlength: 40, placeholder: 'Zum Beispiel Mein Abend'}), null, `${formId}.name`),
      ctx.labeled('Uhrzeit', ctx.input(formId, 'time', {type: 'time'}), 'Optional', `${formId}.time`),
      weekdayPicker(ctx, fm, formId),
      h('h2', {}, 'Schritte'),
      care.length > 0 && h('datalist', {id: 'care-products'}, care.map(p => h('option', {value: p.name}))),
      fm.steps.map((st, i) => h('section', {class: 'card stack', 'aria-label': `Schritt ${i + 1}`},
        h('div', {class: 'card-head'}, h('h3', {}, `Schritt ${i + 1}`),
          h('div', {class: 'reorder'},
            ctx.btn('↑', () => move(i, -1), {'aria-label': `Schritt ${i + 1} nach oben`, disabled: i === 0, 'data-key': `step-up-${st.id}`}),
            ctx.btn('↓', () => move(i, 1), {'aria-label': `Schritt ${i + 1} nach unten`, disabled: i === fm.steps.length - 1, 'data-key': `step-down-${st.id}`}))),
        stepField(st, 'title', 'Titel', {maxlength: 60, placeholder: 'Zum Beispiel Gesicht reinigen'}),
        stepField(st, 'productName', 'Produkt', {maxlength: 60, placeholder: 'Optional', list: care.length ? 'care-products' : null}),
        stepField(st, 'note', 'Notiz', {maxlength: 200, placeholder: 'Optional'}),
        h('label', {class: 'check', style: {background: 'var(--card2)'}}, h('input', {type: 'checkbox', checked: st.required, 'data-key': `step-req-${st.id}`,
          onChange: e => { st.required = e.target.checked; fm._dirty = true; }}), 'Pflichtschritt'),
        h('div', {class: 'grid2'},
          ctx.btn('Duplizieren', () => { fm.steps.splice(i + 1, 0, {...structuredClone(st), id: f.uuid()}); ctx.render(); }, {'data-key': `step-dup-${st.id}`, 'aria-label': `Schritt ${i + 1} duplizieren`}),
          ctx.btn('Löschen', () => { fm.steps.splice(i, 1); ctx.render(); }, {class: 'danger', 'data-key': `step-del-${st.id}`, 'aria-label': `Schritt ${i + 1} löschen`, disabled: fm.steps.length === 1})))),
      ctx.btn('+ Schritt', () => { const n = {id: f.uuid(), title: '', productId: null, productName: '', note: '', seconds: null, required: true}; fm.steps.push(n); ctx.ui.focusKey = `step-title-${n.id}`; ctx.render(); },
        {class: 'full', 'data-key': 'step-add'}),
      ctx.ui.errors[`${formId}.steps`] && h('p', {class: 'err', role: 'alert'}, ctx.ui.errors[`${formId}.steps`]),
      h('p', {class: 'hint'}, 'Alte Tage behalten ihre Namen und Haken. Produkte lassen sich später austauschen.'),
      ctx.errorFor(formId),
      h('button', {type: 'submit', class: 'primary full', 'data-key': 'routine-save', disabled: ctx.busy(formId)}, ctx.busy(formId) ? 'Wird gespeichert …' : 'Speichern'),
      ctx.btn('Abbrechen', () => { ctx.dropForm(formId); ctx.back(); }, {class: 'ghost full', 'data-key': 'routine-cancel'})));
}

register({
  views: {routine: routineView, 'routine-run': routineRun, 'routine-edit': routineEdit},
  cards: {evening: eveningCard}
});
