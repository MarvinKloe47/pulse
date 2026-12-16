// Supplements und Regal (Contract 1.1): PRODUCT_SAVE, STOCK, INTAKE, PLAN for supplement slots.
// Stock, alerts and quest state come from the store. The UI never invents dosages or recommendations.
import {register} from './registry.js';
import {questTag} from './views-core.js';

const UNITS = [['g', 'g'], ['ml', 'ml'], ['Kapsel', 'Kapseln'], ['Tablette', 'Tabletten']];
const PIECE = u => u === 'Kapsel' || u === 'Tablette';

function slotsFor(s, iso) {
  const wd = isoWeekdayOf(iso);
  return (s.plan?.slots ?? []).filter(x => x.area === 'supplement' && x.weekdays.includes(wd))
    .slice().sort((a, b) => String(a.time ?? '99').localeCompare(String(b.time ?? '99')));
}
function isoWeekdayOf(iso) { const [y, m, d] = iso.split('-').map(Number); return ((new Date(y, m - 1, d, 12).getDay() + 6) % 7) + 1; }
function productOf(s, id) { return (s.products ?? []).find(p => p.id === id) ?? null; }
function intakeOf(s, slotId) { return (s.day.intakes ?? []).find(i => i.slotId === slotId) ?? null; }
function amountText(ctx, amount, unit) { return amount == null ? '—' : `${ctx.f.num(String(amount))} ${ctx.f.unitLabel(unit, String(amount))}`.trim(); }
function stockText(ctx, p) {
  if (p.kind === 'care') return null;
  if (p.stock == null) return 'Bestand unbekannt';
  return `Bestand ${amountText(ctx, p.stock, p.unit)}`;
}
function alertFor(s, productId) { return (s.alerts ?? []).find(a => a.productId === productId) ?? null; }
function alertTag(ctx, a) {
  if (!a) return null;
  const {h, f} = ctx;
  return h('span', {class: 'tag warn'}, a.state === 'empty' ? 'Leer' : 'Bald leer', a.firstShortDate ? ` · ab ${f.formatDay(a.firstShortDate, {weekday: false})}` : '');
}

// ---------- Heute-Karte ----------
function supplementCard(ctx, s) {
  if (!s.plan?.active?.includes('supplement')) return null;
  const {h} = ctx;
  const slots = slotsFor(s, s.date);
  const done = slots.filter(x => { const i = intakeOf(s, x.id); return i && i.status !== 'open'; }).length;
  const alerts = (s.alerts ?? []).filter(a => !productOf(s, a.productId)?.archived);
  return h('section', {class: 'card', 'aria-label': 'Supplements', style: {'--accent': 'var(--supp)'}},
    h('button', {type: 'button', class: 'card-open', 'data-key': 'open-supp', 'aria-label': `Supplements: ${done} von ${slots.length} dokumentiert. Details öffnen`,
      onClick: () => ctx.go('supp')},
      h('div', {class: 'card-head'}, h('span', {class: 'card-title'}, h('span', {class: 'dot', style: {background: 'var(--supp)'}}), 'Supplements'),
        questTag(ctx, s, 'supplement')),
      h('div', {class: 'big-num', style: {marginTop: '8px'}}, slots.length ? `${done}/${slots.length}` : '—'),
      h('div', {class: 'muted'}, slots.length ? 'Termine dokumentiert' : 'Heute keine Termine geplant'),
      alerts.length > 0 && h('div', {class: 'chips', style: {marginTop: '8px'}}, alerts.map(a => h('span', {class: 'tag warn'},
        `${productOf(s, a.productId)?.name ?? 'Produkt'}: ${a.state === 'empty' ? 'Leer' : 'Bald leer'}`)))));
}

// ---------- Einnahmen heute ----------
function suppView(ctx, s) {
  const {h, f} = ctx;
  const slots = slotsFor(s, s.date);
  return h('div', {class: 'stack'},
    ctx.header('Supplements', {sub: f.relativeDayLabel(s.date, s.today)}),
    ctx.dateBanner(s),
    h('p', {class: 'hint'}, 'Pulse bestätigt nichts automatisch. Ein verstrichener Termin bucht nichts.'),
    slots.length ? h('div', {class: 'stack'}, slots.map(slot => intakeCard(ctx, s, slot)))
      : h('p', {class: 'empty'}, 'Für diesen Tag ist keine Einnahme geplant.'),
    ctx.btn('Mein Regal', () => ctx.go('shelf'), {class: 'full', 'data-key': 'to-shelf'}));
}

function intakeCard(ctx, s, slot) {
  const {h, f} = ctx;
  const current = productOf(s, slot.productId);
  const p = current ? {...current,name:slot.productName ?? current.name,unit:slot.unit ?? current.unit} : null;
  const it = intakeOf(s, slot.id);
  const key = `intake-${slot.id}`;
  const fm = ctx.form(key, () => ({amount: slot.amount != null ? String(slot.amount).replace('.', ',') : ''}));
  const busy = ctx.busy(key);
  const unit = p?.unit ?? null;
  const send = (status, amount = null) => ctx.run(key, 'INTAKE', {slotId: slot.id, status, amount, time: status === 'taken' ? (ctx.selectedDate() === ctx.today() ? f.nowTime() : slot.time ?? null) : null},
    {label: status === 'taken' ? 'Eingenommen' : status === 'skipped' ? 'Ausgelassen' : 'Wieder offen'});
  const take = () => {
    delete ctx.ui.errors[`${key}.amount`];
    const amount = f.parseDecimal(fm.amount, {integer: PIECE(unit)});
    if (amount == null) { ctx.fieldError(`${key}.amount`, PIECE(unit) ? 'Ganze Stückzahl über 0.' : 'Menge über 0, zum Beispiel 1,5.'); ctx.render(); return; }
    send('taken', amount);
  };
  const legacy = !slot.productId;
  const stockLow = ctx.ui.errorCodes?.[key] === 'STOCK_LOW';
  return h('section', {class: 'card stack', 'aria-label': `${slot.label} ${p?.name ?? ''}`},
    h('div', {class: 'card-head'},
      h('div', {}, h('h3', {}, p?.name ?? slot.label), h('small', {}, [slot.label, slot.time ?? 'ohne Uhrzeit', p && stockText(ctx, p)].filter(Boolean).join(' · '))),
      it?.status === 'taken' ? h('span', {class: 'tag done'}, 'Genommen') : it?.status === 'skipped' ? h('span', {class: 'tag'}, 'Ausgelassen') : h('span', {class: 'tag'}, 'Offen')),
    p && alertTag(ctx, alertFor(s, p.id)),
    it?.status === 'taken' && [
      h('p', {}, `${amountText(ctx, it.amount, unit)}${it.time ? ' um ' + it.time : ''}`),
      ctx.btn('Zurücknehmen', () => send('open'), {class: 'ghost full', 'data-key': `${key}-open`, disabled: busy})],
    it?.status === 'skipped' && [
      h('p', {class: 'muted'}, 'Heute ausgelassen. Nichts vom Bestand abgezogen.'),
      ctx.btn('Wieder öffnen', () => send('open'), {class: 'ghost full', 'data-key': `${key}-open`, disabled: busy})],
    (!it || it.status === 'open') && (legacy
      ? [h('p', {class: 'muted'}, 'Für diesen alten Termin fehlen Produkt und Menge. Ergänze sie im Regal oder lasse ihn aus.'),
         ctx.btn('Auslassen', () => send('skipped'), {class: 'ghost full', 'data-key': `${key}-skip`, disabled: busy})]
      : [
        h('p', {class: 'muted'}, `Mein Plan: ${amountText(ctx, slot.amount, unit)}`),
        ctx.labeled(`Tatsächliche Menge${unit ? ' in ' + f.unitLabel(unit, '2') : ''}`, ctx.input(key, 'amount', {inputmode: PIECE(unit) ? 'numeric' : 'decimal'}), null, `${key}.amount`),
        h('div', {class: 'grid2'},
          ctx.btn('Genommen', take, {class: 'protein-btn', 'data-key': `${key}-take`, disabled: busy}),
          ctx.btn('Auslassen', () => send('skipped'), {class: 'ghost', 'data-key': `${key}-skip`, disabled: busy}))]),
    ctx.errorFor(key),
    stockLow && p && h('div', {class: 'row'},
      ctx.btn('Bestand zählen', () => ctx.openSheet('stock', {productId: p.id, mode: 'count'}, `${key}-count`), {'data-key': `${key}-count`}),
      ctx.btn('Bestand unbekannt', () => ctx.run(`${key}-unknown`, 'STOCK', {productId: p.id, mode: 'unknown', amount: null}, {label: 'Bestand als unbekannt markiert', date: ctx.today(), toastOnError: true}),
        {class: 'ghost', 'data-key': `${key}-unknown`})));
}

// ---------- Mein Regal ----------
function shelfView(ctx, s) {
  const {h} = ctx;
  const t = ctx.todaySnap() ?? s;
  const tab = ctx.ui.params.tab ?? 'supplement';
  const list = (t.products ?? []).filter(p => p.kind === tab && !p.archived);
  const archived = (t.products ?? []).filter(p => p.kind === tab && p.archived);
  return h('div', {class: 'stack'},
    ctx.header('Mein Regal', {backTo: ctx.ui.history.length > 0}),
    h('div', {class: 'seg', role: 'group', 'aria-label': 'Regalbereich'},
      [['supplement', 'Supplements'], ['care', 'Pflege']].map(([k, l]) => h('button', {type: 'button', 'aria-pressed': tab === k ? 'true' : 'false', 'data-key': `shelf-${k}`,
        onClick: () => { ctx.ui.params = {...ctx.ui.params, tab: k}; ctx.render(); }}, l))),
    list.length ? h('ul', {class: 'list'}, list.map(p => h('li', {},
      h('div', {class: 'grow'}, h('strong', {}, p.name), h('div', {class: 'muted'}, [p.brand, p.form, stockText(ctx, p)].filter(Boolean).join(' · ')),
        alertTag(ctx, alertFor(t, p.id))),
      ctx.btn('Öffnen', () => ctx.go('product', {id: p.id}), {'data-key': `prod-${p.id}`, 'aria-label': `${p.name} öffnen`}))))
      : h('p', {class: 'empty'}, tab === 'care' ? 'Noch keine Pflegeprodukte.' : 'Noch keine Supplements. Pulse schlägt keine Präparate oder Dosierungen vor.'),
    ctx.btn(tab === 'care' ? '+ Pflegeprodukt' : '+ Supplement', () => ctx.openSheet('product', {kind: tab}, 'prod-new'), {class: 'primary full', 'data-key': 'prod-new'}),
    archived.length > 0 && h('details', {}, h('summary', {style: {minHeight: '44px', padding: '10px 0', cursor: 'pointer'}}, `Archiviert (${archived.length})`),
      h('ul', {class: 'list'}, archived.map(p => h('li', {}, h('span', {class: 'grow'}, p.name),
        ctx.btn('Öffnen', () => ctx.go('product', {id: p.id}), {'data-key': `prod-${p.id}`, 'aria-label': `${p.name} öffnen`}))))));
}

// ---------- Produktdetail ----------
function productView(ctx, s, {id}) {
  const {h, f} = ctx;
  const t = ctx.todaySnap() ?? s;
  const p = productOf(t, id);
  if (!p) return h('div', {class: 'stack'}, ctx.header('Produkt nicht gefunden'));
  const slots = (t.plan.slots ?? []).filter(x => x.productId === p.id);
  const supp = p.kind === 'supplement';
  return h('div', {class: 'stack'},
    ctx.header(p.name, {sub: [p.brand, p.form, p.archived && 'archiviert'].filter(Boolean).join(' · ')}),
    supp && alertTag(ctx, alertFor(t, p.id)),
    supp && h('section', {class: 'card stack'},
      h('h2', {style: {marginTop: 0}}, 'Verzehrempfehlung laut Hersteller'),
      p.labelText ? h('p', {style: {whiteSpace: 'pre-wrap'}}, p.labelText) : h('p', {class: 'muted'}, 'Nicht hinterlegt'),
      p.source && h('small', {}, `Quelle: ${p.source}`),
      p.strengthText && h('small', {}, `Wirkstoff pro Portion: ${p.strengthText}`)),
    supp && h('section', {class: 'card stack'},
      h('h2', {style: {marginTop: 0}}, 'Mein Plan'),
      slots.length ? h('ul', {class: 'list'}, slots.map(sl => h('li', {style: {background: 'var(--card2)'}},
        h('div', {class: 'grow'}, h('strong', {}, sl.label || 'Termin'), h('div', {class: 'muted'},
          `${amountText(ctx, sl.amount, p.unit)} · ${sl.time ?? 'ohne Uhrzeit'} · ${weekdaysText(ctx, sl.weekdays)}`)),
        ctx.btn('Ändern', () => ctx.openSheet('slot', {productId: p.id, slotId: sl.id}, `slot-${sl.id}`), {'data-key': `slot-${sl.id}`, 'aria-label': `Termin ${sl.label} ändern`}))))
        : h('p', {class: 'muted'}, 'Noch kein Termin.'),
      !p.archived && ctx.btn('+ Termin', () => ctx.openSheet('slot', {productId: p.id}, 'slot-new'), {class: 'full', 'data-key': 'slot-new'}),
      h('p', {class: 'hint'}, 'Planänderungen gelten ab heute für noch offene Termine.')),
    supp && h('section', {class: 'card stack'},
      h('h2', {style: {marginTop: 0}}, 'Bestand'),
      h('div', {class: 'big-num'}, p.stock == null ? 'Unbekannt' : amountText(ctx, p.stock, p.unit)),
      h('small', {}, [p.pack && `Packung ${amountText(ctx, p.pack, p.unit)}`, p.lowAt && `Warnung ab ${amountText(ctx, p.lowAt, p.unit)}`, p.warnDays != null && `Vorwarnung ${p.warnDays} Tage`].filter(Boolean).join(' · ')),
      !p.archived && h('div', {class: 'grid2'},
        ctx.btn('Nachfüllen', () => ctx.openSheet('stock', {productId: p.id, mode: 'add'}, 'stock-add'), {class: 'protein-btn', 'data-key': 'stock-add', disabled: p.stock == null}),
        ctx.btn('Bestand zählen', () => ctx.openSheet('stock', {productId: p.id, mode: 'count'}, 'stock-count'), {'data-key': 'stock-count'})),
      p.stock == null && h('p', {class: 'hint'}, 'Zum Nachfüllen zuerst den Bestand zählen.'),
      !p.archived && p.stock != null && ctx.btn('Bestand unbekannt', () => ctx.run('stock-unknown', 'STOCK', {productId: p.id, mode: 'unknown', amount: null},
        {label: 'Bestand als unbekannt markiert', date: ctx.today(), toastOnError: true}), {class: 'link', 'data-key': 'stock-unknown'})),
    ctx.btn('Produkt bearbeiten', () => ctx.openSheet('product', {id: p.id, kind: p.kind}, 'prod-edit'), {class: 'full', 'data-key': 'prod-edit'}),
    ctx.btn(p.archived ? 'Wieder aktivieren' : 'Archivieren', () => ctx.run('prod-archive', 'PRODUCT_SAVE', {product: {...p, archived: !p.archived}},
      {label: p.archived ? 'Wieder aktiv' : 'Archiviert', date: ctx.today(), toastOnError: true}), {class: 'ghost full', 'data-key': 'prod-archive'}),
    p.archived ? null : h('p', {class: 'hint'}, 'Archivieren statt Löschen: alte Protokolle behalten Namen und Mengen.'));
}

function weekdaysText(ctx, days) {
  if (!days?.length) return 'keine Tage';
  if (days.length === 7) return 'täglich';
  return days.map(d => ctx.f.weekdayShort(d)).join(', ');
}

// ---------- Produkt anlegen/bearbeiten (sheet) ----------
function productSheet(ctx, {id, kind = 'supplement'}) {
  const {h, f} = ctx;
  const t = ctx.todaySnap();
  const old = id ? productOf(t, id) : null;
  const formId = `product-${id ?? 'new'}`;
  ctx.sheetForm(formId);
  const show = v => v == null ? '' : String(v).replace('.', ',');
  const fm = ctx.form(formId, () => ({
    id: old?.id ?? f.uuid(), kind: old?.kind ?? kind, name: old?.name ?? '', brand: old?.brand ?? '', form: old?.form ?? '',
    unit: old?.unit ?? (kind === 'care' ? '' : 'Kapsel'), pack: show(old?.pack), stock: show(old?.stock), lowAt: show(old?.lowAt),
    warnDays: old?.warnDays == null ? '' : String(old.warnDays), labelText: old?.labelText ?? '', source: old?.source ?? '', strengthText: old?.strengthText ?? ''
  }));
  const supp = fm.kind === 'supplement';
  const submit = e => {
    e.preventDefault();
    for (const k of ['name', 'pack', 'stock', 'lowAt', 'warnDays']) delete ctx.ui.errors[`${formId}.${k}`];
    let ok = true;
    const name = fm.name.trim();
    if (!name) { ctx.fieldError(`${formId}.name`, 'Bitte einen Namen eingeben.'); ok = false; }
    const unit = supp ? fm.unit : null;
    const dec = (k, {allowZero = false} = {}) => {
      if (!fm[k].trim()) return null;
      const v = f.parseDecimal(fm[k], {integer: PIECE(unit), allowZero});
      if (v == null) { ctx.fieldError(`${formId}.${k}`, PIECE(unit) ? 'Ganze Stückzahl.' : 'Zahl mit höchstens drei Nachkommastellen.'); ok = false; }
      return v;
    };
    const pack = supp ? dec('pack') : null;
    const stock = supp && !old ? dec('stock', {allowZero: true}) : old?.stock ?? null;
    const lowAt = supp ? dec('lowAt', {allowZero: true}) : null;
    let warnDays = null;
    if (supp && fm.warnDays.trim()) { const n = /^\d{1,3}$/.test(fm.warnDays.trim()) ? Number(fm.warnDays) : -1; if (n < 0 || n > 365) { ctx.fieldError(`${formId}.warnDays`, '0 bis 365 Tage oder leer.'); ok = false; } else warnDays = n; }
    if (!ok) { ctx.render(); return; }
    const product = {id: fm.id, kind: fm.kind, name, brand: fm.brand.trim(), form: fm.form.trim(), labelText: supp ? fm.labelText : '', source: supp ? fm.source.trim() : '',
      strengthText: supp ? fm.strengthText.trim() : '', unit, pack, stock, stockSince: old?.stockSince ?? null, lowAt, warnDays, archived: old?.archived ?? false};
    ctx.run(formId, 'PRODUCT_SAVE', {product}, {date: ctx.today(), label: old ? 'Produkt gespeichert' : 'Produkt angelegt',
      onOk: () => { ctx.closeSheet(); if (!old) ctx.go('product', {id: product.id}); }});
  };
  return h('form', {class: 'stack', onSubmit: submit, novalidate: true},
    h('h2', {id: 'sheet-title'}, old ? 'Produkt bearbeiten' : supp ? 'Supplement anlegen' : 'Pflegeprodukt anlegen'),
    ctx.labeled('Name', ctx.input(formId, 'name', {maxlength: 60, 'data-autofocus': ''}), null, `${formId}.name`),
    ctx.labeled('Marke', ctx.input(formId, 'brand', {maxlength: 60}), 'Optional'),
    ctx.labeled('Form', ctx.input(formId, 'form', {maxlength: 40, placeholder: supp ? 'Zum Beispiel Kapsel oder Pulver' : 'Zum Beispiel Creme'}), 'Optional'),
    supp && [
      ctx.labeled('Einheit', h('select', {'data-key': `${formId}.unit`, disabled: !!old, onChange: e => { ctx.form(formId).unit = e.target.value; }},
        UNITS.map(([v, l]) => h('option', {value: v, selected: fm.unit === v}, l))), old ? 'Die Einheit ist nach dem Anlegen gesperrt, damit der Verlauf stimmt.' : null),
      ctx.labeled('Packungsinhalt', ctx.input(formId, 'pack', {inputmode: 'decimal'}), 'Optional, wird beim Nachfüllen vorgeschlagen', `${formId}.pack`),
      !old && ctx.labeled('Aktueller Bestand', ctx.input(formId, 'stock', {inputmode: 'decimal'}), 'Leer lassen für ohne Bestandsführung', `${formId}.stock`),
      ctx.labeled('Warnen ab Bestand', ctx.input(formId, 'lowAt', {inputmode: 'decimal'}), 'Optional', `${formId}.lowAt`),
      ctx.labeled('Vorwarnung in Tagen', ctx.input(formId, 'warnDays', {inputmode: 'numeric'}), 'Optional, 0 bis 365', `${formId}.warnDays`),
      ctx.labeled('Verzehrempfehlung laut Etikett', ctx.textarea(formId, 'labelText', {maxlength: 1000}), 'Wortgetreu vom Etikett abschreiben. Pulse ergänzt nichts.'),
      ctx.labeled('Quelle', ctx.input(formId, 'source', {maxlength: 120}), 'Optional, zum Beispiel Etikett oder Website'),
      ctx.labeled('Wirkstoff pro Portion', ctx.input(formId, 'strengthText', {maxlength: 120}), 'Optional, zum Beispiel 10 µg. Keine Umrechnung.')],
    ctx.errorFor(formId),
    h('button', {type: 'submit', class: 'primary full', 'data-key': 'sheet-save', disabled: ctx.busy(formId)}, ctx.busy(formId) ? 'Wird gespeichert …' : 'Speichern'),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

// ---------- Termin (sheet) ----------
function slotSheet(ctx, {productId, slotId}) {
  const {h, f} = ctx;
  const t = ctx.todaySnap();
  const p = productOf(t, productId);
  const old = slotId ? t.plan.slots.find(x => x.id === slotId) : null;
  const formId = `slot-${slotId ?? 'new'}`;
  ctx.sheetForm(formId);
  const fm = ctx.form(formId, () => ({id: old?.id ?? f.uuid(), label: old?.label ?? '', time: old?.time ?? '', amount: old?.amount != null ? String(old.amount).replace('.', ',') : '',
    weekdays: [...(old?.weekdays ?? [1, 2, 3, 4, 5, 6, 7])]}));
  const save = slots => ctx.run(formId, 'PLAN', {profile: t.profile, plan: {...t.plan, slots, active:[...new Set([...t.plan.active,'supplement'])]}}, {date: ctx.today(), label: 'Plan gespeichert', onOk: () => ctx.closeSheet()});
  const submit = e => {
    e.preventDefault();
    for (const k of ['amount', 'time', 'weekdays']) delete ctx.ui.errors[`${formId}.${k}`];
    let ok = true;
    const amount = f.parseDecimal(fm.amount, {integer: PIECE(p?.unit)});
    if (amount == null) { ctx.fieldError(`${formId}.amount`, PIECE(p?.unit) ? 'Ganze Stückzahl über 0.' : 'Menge über 0.'); ok = false; }
    if (fm.time && !f.isTime(fm.time)) { ctx.fieldError(`${formId}.time`, 'Uhrzeit als HH:MM.'); ok = false; }
    if (!fm.weekdays.length) { ctx.fieldError(`${formId}.weekdays`, 'Mindestens einen Wochentag wählen.'); ok = false; }
    if (!ok) { ctx.render(); return; }
    const slot = {...(old ?? {}), id: fm.id, area: 'supplement', label: fm.label.trim() || (fm.time ? `${fm.time} Uhr` : 'Termin'), time: fm.time || null,
      weekdays: [...fm.weekdays].sort(), productId: p.id, amount};
    const slots = old ? t.plan.slots.map(x => x.id === old.id ? slot : x) : [...t.plan.slots, slot];
    save(slots);
  };
  return h('form', {class: 'stack', onSubmit: submit, novalidate: true},
    h('h2', {id: 'sheet-title'}, old ? 'Termin ändern' : 'Termin hinzufügen'),
    h('p', {class: 'muted'}, p?.name),
    ctx.labeled('Bezeichnung', ctx.input(formId, 'label', {maxlength: 40, placeholder: 'Zum Beispiel Morgens', 'data-autofocus': ''}), 'Optional'),
    ctx.labeled(`Menge pro Termin${p?.unit ? ' in ' + f.unitLabel(p.unit, '2') : ''}`, ctx.input(formId, 'amount', {inputmode: 'decimal'}), 'Deine eigene Menge. Pulse schlägt keine Dosierung vor.', `${formId}.amount`),
    ctx.labeled('Uhrzeit', ctx.input(formId, 'time', {type: 'time'}), 'Optional', `${formId}.time`),
    weekdayPicker(ctx, fm, formId),
    ctx.errorFor(formId),
    h('button', {type: 'submit', class: 'primary full', 'data-key': 'sheet-save', disabled: ctx.busy(formId)}, 'Speichern'),
    old && ctx.btn('Termin entfernen', () => save(t.plan.slots.filter(x => x.id !== old.id)), {class: 'danger full', 'data-key': 'slot-remove'}),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}

export function weekdayPicker(ctx, fm, formId) {
  const {h, f} = ctx;
  return h('fieldset', {style: {border: 0, padding: 0, margin: 0}},
    h('legend', {style: {fontWeight: 600, marginBottom: '6px'}}, 'Wochentage'),
    h('div', {class: 'grid4'}, [1, 2, 3, 4, 5, 6, 7].map(d => h('button', {type: 'button', 'aria-pressed': fm.weekdays.includes(d) ? 'true' : 'false',
      'aria-label': f.weekdayLong(d), 'data-key': `${formId}-wd-${d}`, class: fm.weekdays.includes(d) ? 'primary' : '',
      onClick: () => { fm.weekdays = fm.weekdays.includes(d) ? fm.weekdays.filter(x => x !== d) : [...fm.weekdays, d]; ctx.ui.focusKey = `${formId}-wd-${d}`; ctx.render(); }}, f.weekdayShort(d)))),
    ctx.ui.errors[`${formId}.weekdays`] && h('p', {class: 'err'}, ctx.ui.errors[`${formId}.weekdays`]));
}

// ---------- Bestand: nachfüllen / zählen (sheet) ----------
function stockSheet(ctx, {productId, mode = 'add'}) {
  const {h, f} = ctx;
  const t = ctx.todaySnap();
  const p = productOf(t, productId);
  const formId = `stock-${mode}`;
  ctx.sheetForm(formId);
  const fm = ctx.form(formId, () => ({amount: mode === 'add' && p?.pack ? String(p.pack).replace('.', ',') : ''}));
  const amount = f.parseDecimal(fm.amount, {integer: PIECE(p?.unit), allowZero: mode === 'count'});
  const preview = mode === 'add' && amount != null && p?.stock != null ? addDec(p.stock, amount) : null;
  const submit = e => {
    e.preventDefault();
    delete ctx.ui.errors[`${formId}.amount`];
    if (amount == null) { ctx.fieldError(`${formId}.amount`, PIECE(p?.unit) ? 'Ganze Stückzahl.' : 'Zahl mit höchstens drei Nachkommastellen.'); ctx.render(); return; }
    ctx.run(formId, 'STOCK', {productId, mode, amount}, {date: ctx.today(), label: mode === 'add' ? 'Nachgefüllt' : 'Bestand gezählt', onOk: () => ctx.closeSheet()});
  };
  return h('form', {class: 'stack', onSubmit: submit, novalidate: true},
    h('h2', {id: 'sheet-title'}, mode === 'add' ? 'Packung hinzufügen' : 'Bestand zählen'),
    h('p', {class: 'muted'}, `${p?.name ?? ''} · jetzt ${p?.stock == null ? 'unbekannt' : amountText(ctx, p.stock, p.unit)}`),
    ctx.labeled(mode === 'add' ? 'Hinzufügen' : 'Gezählter Bestand', ctx.input(formId, 'amount', {inputmode: 'decimal', 'data-autofocus': '',
      onInput: e => { ctx.form(formId).amount = e.target.value; ctx.ui.focusKey = `${formId}.amount`; ctx.render(); }}), p?.unit ? f.unitLabel(p.unit, '2') : null, `${formId}.amount`),
    preview && h('p', {class: 'big-num', 'aria-live': 'polite'}, `${f.num(p.stock)} + ${f.num(amount)} = ${f.num(preview)}`),
    h('p', {class: 'hint'}, mode === 'add' ? 'Erst „Bestätigen“ verändert den Bestand. Ein Nachkauf ist keine Einnahme.' : 'Setzt den tatsächlich gezählten Wert als Korrektur.'),
    ctx.errorFor(formId),
    h('button', {type: 'submit', class: 'primary full', 'data-key': 'sheet-save', disabled: ctx.busy(formId)}, 'Bestätigen'),
    ctx.btn('Abbrechen', () => ctx.closeSheet(), {class: 'ghost full', 'data-key': 'sheet-cancel'}));
}
/** Display-only preview of a refill (a + b) on decimal strings; the store computes the real stock. */
function addDec(a, b) {
  const m = s => { const [i, fr = ''] = String(s).split('.'); return Number(i) * 1000 + Number(fr.padEnd(3, '0')); };
  const t = m(a) + m(b);
  const fr = String(t % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${Math.floor(t / 1000)}${fr ? '.' + fr : ''}`;
}

register({
  views: {supp: suppView, shelf: shelfView, product: productView},
  sheets: {product: productSheet, slot: slotSheet, stock: stockSheet},
  cards: {supplement: supplementCard}
});
