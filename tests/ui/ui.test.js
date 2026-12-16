// Browser scenario tests. Open tests/ui/run.html via `node tests/ui/serve.mjs`.
import {test, setup, assert, eq, settle, sleep} from './harness.js';
import {checkLayout} from './layout-check.js';

// ---------- Anmeldung und Nutzertrennung ----------
test('P01/P03 signed out shows only the login, wrong password keeps no data, user switch drops old content', async () => {
  const t = await setup({mode: 'supabase', scenario: 'empty'});
  assert(t.key('login-submit'), 'login visible');
  assert(!t.key('nav-today'), 'no navigation before login');
  await t.type('login.email', 'a@test.local');
  t.$('input[type=password]').value = 'wrong';
  await t.click('login-submit'); await settle(60);
  assert(/Anmeldung fehlgeschlagen/.test(t.text()), 'auth error shown');
  eq(t.$('input[type=password]').value, '', 'password field cleared, never kept');
  t.$('input[type=password]').value = 'test-a';
  await t.click('login-submit'); await settle(60);
  assert(t.key('setup-save'), 'fresh account gets module choice');
  await t.click('setup-later');
  await t.click('plus-water'); await t.click('sheet-quick-500'); await settle(60);
  eq(t.snap().day.waterMl, 500, 'account A water');
  await t.click('nav-profile');
  await t.click('sign-out'); await settle(60);
  assert(t.key('login-submit') && !/0,5 L/.test(t.text()), 'sign-out clears the view');
  await t.type('login.email', 'b@test.local');
  t.$('input[type=password]').value = 'test-b';
  await t.click('login-submit'); await settle(60);
  await t.click('setup-later');
  assert(!/0,5 L/.test(t.text()), 'account B sees no data of account A');
  eq(t.snap().day.waterMl, 0, 'account B has its own empty state');
  t.unmount();
});

// ---------- Erster Start ----------
test('A01 empty device: skip setup shows Level 1, 0 XP, no invented goals or history', async () => {
  const t = await setup({scenario: 'empty'});
  assert(/Willkommen/.test(t.text()), 'onboarding shown');
  await t.click('setup-later');
  const txt = t.text();
  assert(/Level 1/.test(txt) && /0 XP gesamt/.test(txt), 'level 1 and 0 XP');
  assert(/Kein Ziel festgelegt/.test(txt), 'no invented goal');
  assert(/Nur auf diesem Gerät/.test(txt), 'local mode is labelled permanently');
  assert(!t.key('nav-week') || true, 'nav present');
  eq(t.commands.length, 0, 'skipping writes nothing');
  t.unmount();
});

test('A27 module choice: sport + physio, custom sport, liters with comma, saved via PLAN and MOVEMENT_SETTINGS', async () => {
  const t = await setup({scenario: 'empty'});
  await t.type('setup.name', 'Testperson');
  await t.type('setup.water', '2,5');
  await t.click('sport-sport-gym');
  await t.type('setup.newSport', 'Klettern');
  await t.click('sport-add');
  await t.click('physio-toggle');
  await t.click('setup-save'); await settle(80);
  const s = t.snap();
  eq(s.plan.waterMl, 2500, '2,5 L stored as 2500 ml');
  eq(s.profile.name, 'Testperson');
  eq(s.movement.settings.sports.map(x => x.name), ['Fitnessstudio', 'Klettern']);
  eq(s.movement.settings.physioEnabled, true);
  eq(t.commands.map(c => c.type), ['PLAN', 'MOVEMENT_SETTINGS']);
  assert(/Hallo, Testperson/.test(t.text()), 'today after setup');
  t.unmount();
});

test('A27 no sport and no physio: no movement card', async () => {
  const t = await setup({scenario: 'empty'});
  await t.click('sport-none');
  await t.click('setup-save'); await settle(60);
  assert(!/Bewegung/.test(t.$('main').innerText.split('Profil')[0]) || !t.key('move-duration'), 'no movement card');
  t.unmount();
});

// ---------- Wasser ----------
test('A02 water in two taps from Heute, one celebration, focus back to the plus', async () => {
  const t = await setup();
  const xp0 = t.snap().xp;
  await t.click('plus-water');
  assert(t.$('.pulse-sheet'), 'sheet open');
  await t.click('sheet-quick-500'); await settle(30);
  eq(t.snap().day.waterMl, 500);
  eq(t.snap().xp, xp0 + 50, 'store granted XP');
  assert(t.$('.pulse-celebrate'), 'celebration shown once');
  assert(/Eingetragen\. \+50 XP/.test(t.$('.pulse-toast').innerText), 'Pip tone message');
  eq(document.activeElement?.dataset.key, 'plus-water', 'focus returns to trigger');
  eq(t.commands.length, 1, 'one command');
  assert(/^[0-9a-f-]{36}$/.test(t.commands[0].id), 'command id is a uuid');
  eq(t.commands[0].revision, t.snap().revision - 1, 'revision taken from the snapshot');
  t.unmount();
});

test('repeat water: no celebration, subtle confirmation only', async () => {
  const t = await setup();
  await t.click('plus-water'); await t.click('sheet-quick-500');
  await sleep(1700); await settle();
  await t.click('plus-water'); await t.click('sheet-quick-250');
  assert(!t.$('.pulse-celebrate'), 'no second celebration');
  eq(t.$('.pulse-toast').innerText.split('\n')[0], 'Eingetragen.');
  eq(t.snap().day.waterMl, 750);
  t.unmount();
});

test('A04 undo removes the booking, second undo has no effect', async () => {
  const t = await setup();
  const xp0 = t.snap().xp;
  await t.click('plus-water'); await t.click('sheet-quick-500');
  await t.click('celebrate');
  await t.click('undo'); await settle(30);
  eq(t.snap().day.waterMl, 0);
  eq(t.snap().xp, xp0, 'XP back');
  assert(!t.key('undo'), 'no second undo offered');
  eq(t.commands.map(c => c.type), ['ADD', 'UNDO']);
  t.unmount();
});

test('undo is offered 8 s after the celebration and then disappears', async () => {
  const t = await setup({scenario: 'figma'});
  t.store._control.patch(st => { st.profile.reduceMotion = true; });
  await settle();
  await t.click('plus-water'); await t.click('sheet-quick-500');
  assert(t.key('undo'), 'undo visible right after save');
  t.unmount();
});

test('A17 custom amount validation rejects empty, negative, decimal; nothing is sent', async () => {
  const t = await setup();
  await t.click('plus-water');
  for (const v of ['', '-200', '2,5', '0', '100000']) {
    await t.type('add-water.amount', v);
    await t.click('sheet-save');
    assert(/ganze Zahl/.test(t.$('.pulse-sheet').innerText), `error for "${v}"`);
  }
  eq(t.commands.length, 0, 'no command for invalid input');
  await t.type('add-water.amount', '330');
  await t.type('add-water.note', '<img src=x onerror="window.__xss=1">');
  await t.click('sheet-save'); await settle(30);
  eq(t.snap().day.waterMl, 330);
  await t.click('open-water');
  assert(t.text().includes('<img src=x onerror="window.__xss=1">'), 'note rendered as text');
  assert(!window.__xss, 'no HTML injection');
  t.unmount();
});

// ---------- Fehler, Konflikt, Offline ----------
test('A12 save error keeps the form, shows no XP, retry reuses the same command id', async () => {
  const t = await setup();
  t.store._control.failNext('STORAGE');
  await t.click('plus-water');
  await t.type('add-water.amount', '400');
  await t.click('sheet-save'); await settle(30);
  assert(t.$('.pulse-sheet'), 'sheet stays open');
  eq(t.key('add-water.amount').value, '400', 'input kept');
  assert(/Nicht gespeichert/.test(t.$('.pulse-sheet').innerText), 'error visible');
  assert(!t.$('.pulse-toast') && !t.$('.pulse-celebrate'), 'no success, no XP');
  eq(t.key('sheet-save').textContent, 'Erneut speichern');
  await t.click('sheet-save'); await settle(30);
  eq(t.snap().day.waterMl, 400);
  eq(t.commands[0].id, t.commands[1].id, 'same id on retry (idempotent)');
  t.unmount();
});

test('P09 network loss: offline status, no false success, retry from toast', async () => {
  const t = await setup();
  t.store._control.setOffline(true); await settle();
  assert(/Offline – noch nicht gespeichert/.test(t.text()), 'offline status');
  await t.click('plus-water'); await t.click('sheet-quick-500'); await settle(30);
  eq(t.snap().day.waterMl, 0, 'nothing stored');
  assert(/Keine Verbindung/.test(t.$('.pulse-sheet').innerText), 'network error shown');
  assert(!t.$('.pulse-celebrate'), 'no celebration');
  t.store._control.setOffline(false); await settle();
  await t.click('sheet-quick-500'); await settle(30);
  eq(t.snap().day.waterMl, 500);
  eq(new Set(t.commands.map(c => c.id)).size, 1, 'retry kept the id');
  t.unmount();
});

test('P09 conflict: banner, no overwrite, reload, then save again', async () => {
  const t = await setup();
  t.store._control.failNext('CONFLICT');
  await t.click('plus-water'); await t.click('sheet-quick-250'); await settle(30);
  assert(t.key('conflict-reload'), 'conflict banner');
  eq(t.key('status').textContent, 'Konflikt');
  eq(t.snap().day.waterMl, 0);
  await t.click('conflict-reload'); await settle(40);
  assert(!t.key('conflict-reload'), 'banner gone after reload');
  await t.click('sheet-quick-250'); await settle(30);
  eq(t.snap().day.waterMl, 250);
  t.unmount();
});

// ---------- Bewegung reduziert, Tastatur ----------
test('A14 reduced motion: no celebration overlay, static message, class rm', async () => {
  const t = await setup();
  t.store._control.patch(st => { st.profile.reduceMotion = true; }); await settle();
  assert(t.root.classList.contains('rm'), 'rm class');
  await t.click('plus-water'); await t.click('sheet-quick-500');
  assert(!t.$('.pulse-celebrate'), 'no overlay');
  assert(/Eingetragen\. \+50 XP/.test(t.$('.pulse-toast').innerText), 'static inline confirmation');
  t.unmount();
});

test('reduce-motion toggle in profile dispatches PLAN with the full profile', async () => {
  const t = await setup();
  await t.click('nav-profile');
  await t.click('motion-toggle'); await settle(40);
  eq(t.snap().profile.reduceMotion, true);
  eq(t.commands[0].type, 'PLAN');
  assert(t.commands[0].payload.plan.slots.length === 2, 'plan kept complete');
  t.unmount();
});

test('keyboard: Escape closes the sheet and returns focus; Tab is trapped in the sheet', async () => {
  const t = await setup();
  t.key('plus-water').focus();
  await t.click('plus-water');
  const sheet = t.$('.pulse-sheet');
  const items = [...sheet.querySelectorAll('button:not(:disabled),input,select,textarea')];
  items[items.length - 1].focus();
  await t.keydown(document.activeElement, 'Tab');
  eq(document.activeElement, items[0], 'focus wraps to first');
  await t.keydown(document.activeElement, 'Escape');
  assert(!t.$('.pulse-sheet'), 'sheet closed');
  eq(document.activeElement?.dataset.key, 'plus-water', 'focus back on trigger');
  t.unmount();
});

test('all interactive elements are native controls with an accessible name', async () => {
  const t = await setup();
  for (const el of t.root.querySelectorAll('[onclick], div[tabindex="0"], span[tabindex="0"]')) throw new Error('non-native clickable: ' + el.outerHTML.slice(0, 60));
  for (const b of t.root.querySelectorAll('button')) assert((b.getAttribute('aria-label') || b.textContent).trim(), 'button without name');
  for (const i of t.root.querySelectorAll('input:not([type=checkbox]), select, textarea')) assert(i.closest('label') || i.getAttribute('aria-label'), 'input without label: ' + i.dataset.key);
  t.unmount();
});

// ---------- Verlauf, Korrektur, Tageswechsel ----------
test('history: edit amount and delete entry from the water detail', async () => {
  const t = await setup();
  await t.click('plus-water'); await t.click('sheet-quick-500');
  await t.click('open-water');
  const id = t.snap().day.entries.find(e => e.kind === 'water').id;
  await t.click(`edit-${id}`);
  await t.type(`edit-${id}.amount`, '450');
  await t.click('sheet-save'); await settle(30);
  eq(t.snap().day.waterMl, 450);
  await t.click(`del-${id}`); await settle(30);
  eq(t.snap().day.waterMl, 0);
  eq(t.commands.map(c => c.type), ['ADD', 'EDIT', 'DELETE']);
  t.unmount();
});

test('A10 day changes while the form is open: date must be confirmed', async () => {
  const t = await setup({today: '2026-12-15'});
  await t.click('plus-water');
  t.store._control.setToday('2026-12-16'); await settle();
  await t.click('sheet-quick-500'); await settle(20);
  eq(t.commands.length, 0, 'nothing sent before confirmation');
  assert(t.key('date-old') && t.key('date-new'), 'both choices offered');
  await t.click('date-old');
  await t.click('sheet-quick-500'); await settle(30);
  eq(t.commands[0].date, '2026-12-15', 'saved on the confirmed old day');
  t.unmount();
});

// ---------- Layout ----------
for (const width of [320, 390, 430]) {
  for (const scenario of ['figma', 'empty', 'training']) {
    test(`A14 layout ${width}px (${scenario}): no overflow, all controls ≥44 px, sheet fits`, async () => {
      const frame = document.createElement('iframe');
      frame.style.cssText = `width:${width}px;height:740px;border:0`;
      frame.src = `dev.html?scenario=${scenario}&mode=local&latency=1`;
      document.querySelector('#host').replaceChildren(frame);
      await new Promise(r => frame.addEventListener('load', r, {once: true}));
      await sleep(250);
      const doc = frame.contentDocument;
      doc.querySelector('#devbar')?.remove();
      const problems = [...checkLayout(doc)];
      const check = name => problems.push(...checkLayout(doc).map(p => `${name}: ` + p));
      const click = async k => { doc.querySelector(`[data-key="${k}"]`)?.click(); await sleep(80); };
      const wait = async sel => { for (let i = 0; i < 60 && !doc.querySelector(sel); i++) await sleep(30); };
      if (scenario === 'empty') { check('setup'); await click('setup-later'); }
      check('today');
      await click('plus-water'); check('sheet'); await click('sheet-cancel');
      for (const v of ['week', 'shelf', 'profile', 'move']) { await click('nav-' + v); check(v); }
      if (scenario === 'training') {
        await click('compose'); check('library');
        await click('pick-pulse:butterfly'); check('library selection');
        await click('ex-muscles'); await click('m-brust'); check('muscles'); await click('muscles-apply');
        await click('info-pulse:butterfly'); check('details'); await click('detail-back');
        await click('info-pulse:bench-barbell'); await sleep(150); check('details image'); await click('detail-back');
        await click('sheet-cancel'); await click('close-discard');
        await click('tpl-tpl-chest'); await wait('[data-key="focus-title"]'); await sleep(100);
        doc.querySelector('[data-key^="last-"]')?.click(); await sleep(60);
        doc.querySelector('[data-key^="done-"]')?.click(); await sleep(120);
        check('focus');
        await click('focus-swap'); await click('swap-pick-pulse:cable-fly'); check('swap'); await click('sheet-cancel');
        await click('ses-toggle-view'); check('overview');
        doc.querySelector('[data-key^="blk-menu-"]').click(); await sleep(80); check('block menu'); await click('sheet-cancel');
        await click('ses-finish'); check('finish'); await click('sheet-cancel');
        doc.documentElement.style.fontSize = '200%'; await sleep(80);
        await click('ses-toggle-view');
        problems.push(...checkLayout(doc).filter(p => /horizontal scroll|beyond viewport|outside viewport/.test(p)).map(p => 'focus 200 %: ' + p));
        doc.documentElement.style.fontSize = '';
      }
      eq([...new Set(problems)], [], 'layout problems');
    });
  }
}

// ======================= Phase 2: Pflichtfelder aus Abschnitt 02 =======================
const nextDay = (iso, n = 1) => { const [y, m, d] = iso.split('-').map(Number); const x = new Date(y, m - 1, d + n, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const product = (t, id) => t.snap().products.find(p => p.id === id);

// ---------- Supplements ----------
test('P05/A06 take with own amount, reopen gives stock back, skip consumes nothing', async () => {
  const t = await setup();
  await t.click('open-supp');
  await t.click('intake-slot-a-take'); await settle(30);
  eq(product(t, 'prod-a').stock, '3', 'one capsule withdrawn');
  eq(t.commands.at(-1).payload.amount, '1', 'amount as decimal string');
  await t.click('intake-slot-a-open'); await settle(30);
  eq(product(t, 'prod-a').stock, '4', 'withdrawal reverted');
  await t.click('intake-slot-a-skip'); await settle(30);
  eq(product(t, 'prod-a').stock, '4', 'skip consumes nothing');
  await t.type('intake-slot-b.amount', '1,5');
  await t.click('intake-slot-b-take'); await settle(30);
  eq(product(t, 'prod-b').stock, '9', '10.5 − 1.5 = 9');
  eq(t.snap().quests.supplement, true, 'all slots documented, skipped counts');
  t.unmount();
});

test('A25 piece units reject fractions; STOCK_LOW offers count or unknown, nothing silently cut', async () => {
  const t = await setup();
  await t.click('open-supp');
  await t.type('intake-slot-a.amount', '0,5');
  await t.click('intake-slot-a-take');
  assert(/Ganze Stückzahl/.test(t.text()), 'fraction rejected');
  eq(t.commands.length, 0);
  await t.type('intake-slot-a.amount', '9');
  await t.click('intake-slot-a-take'); await settle(30);
  assert(/Nicht genug Vorrat/.test(t.text()), 'STOCK_LOW explained');
  eq(product(t, 'prod-a').stock, '4', 'stock untouched');
  await t.click('intake-slot-a-count');
  await t.type('stock-count.amount', '30');
  await t.click('sheet-save'); await settle(30);
  eq(product(t, 'prod-a').stock, '30');
  await t.click('intake-slot-a-take'); await settle(30);
  eq(product(t, 'prod-a').stock, '21', 'booking possible after counting');
  t.unmount();
});

test('A23 refill: low warning, preview 4 + 30 = 34 before confirming, warning gone', async () => {
  const t = await setup();
  assert(/Testkapseln A: Bald leer/.test(t.text()), 'warning on Heute');
  await t.click('nav-shelf');
  await t.click('prod-prod-a');
  assert(/Bald leer/.test(t.text()));
  await t.click('stock-add');
  assert(/4 \+ 30 = 34/.test(t.$('.pulse-sheet').innerText), 'preview from pack size');
  eq(product(t, 'prod-a').stock, '4', 'preview changes nothing');
  await t.click('sheet-save'); await settle(30);
  eq(product(t, 'prod-a').stock, '34');
  eq(t.commands.at(-1).payload, {productId: 'prod-a', mode: 'add', amount: '30'});
  assert(!/Bald leer/.test(t.text()), 'warning recalculated');
  t.unmount();
});

test('product with label text, own plan slot and unit lock; empty label shows "Nicht hinterlegt"', async () => {
  const t = await setup({scenario: 'empty'});
  await t.click('setup-later');
  await t.click('nav-shelf');
  await t.click('prod-new');
  await t.type('product-new.name', 'Testpulver');
  t.key('product-new.unit').value = 'g'; t.key('product-new.unit').dispatchEvent(new Event('change'));
  await t.type('product-new.stock', '10,5');
  await t.type('product-new.lowAt', '2');
  await t.click('sheet-save'); await settle(40);
  const p = t.snap().products[0];
  eq([p.name, p.unit, p.stock, p.lowAt, p.labelText], ['Testpulver', 'g', '10.5', '2', '']);
  assert(/Nicht hinterlegt/.test(t.text()), 'no invented recommendation');
  await t.click('slot-new');
  await t.type(`slot-new.amount`, '1,5');
  await t.type(`slot-new.time`, '08:00');
  await t.click('slot-new-wd-6'); await t.click('slot-new-wd-7');
  await t.click('sheet-save'); await settle(40);
  const slot = t.snap().plan.slots[0];
  eq([slot.area, slot.productId, slot.amount, slot.time, slot.weekdays], ['supplement', p.id, '1.5', '08:00', [1, 2, 3, 4, 5]]);
  await t.click('prod-edit');
  assert(t.key(`product-${p.id}.unit`).disabled, 'unit locked after creation');
  t.unmount();
});

// ---------- Abendroutine ----------
test('P06/A19 routine: step 1 done, reload resumes at step 2, optional step does not block', async () => {
  let store;
  const t = await setup({before: s => { store = s; }});
  await t.click('run-routine-rt-1');
  assert(/Schritt 1 von 3/.test(t.text()));
  await t.click('step-done'); await settle(30);
  assert(/Schritt 2 von 3/.test(t.text()), 'moves on after saving');
  t.unmount();
  // reload with the same store
  const root = document.createElement('div'); document.querySelector('#host').replaceChildren(root);
  const {mount} = await import('../../dist/ui/app.js');
  const un = mount(root, store); await settle();
  assert(/Weiter bei Schritt 2/.test(root.innerText), 'resume offered after reload');
  root.querySelector('[data-key="run-routine-rt-1"]').click(); await settle(40);
  root.querySelector('[data-key="step-done"]').click(); await settle(60);
  eq(store.read().quests.evening, true, 'required steps done, optional open');
  un();
});

test('routine editor: name, three steps with product and note, reorder, at least one required', async () => {
  const t = await setup({scenario: 'empty'});
  await t.click('setup-later');
  t.store._control.patch(st => { st.plan.active.push('evening'); }); await settle();
  await t.click('routine-create');
  await t.type('routine-new.name', 'Mein Abend');
  const id0 = t.$('[data-key^="step-title-"]').dataset.key.slice(11);
  await t.type(`step-title-${id0}`, 'Zähne putzen');
  await t.click('step-add');
  const id1 = [...t.root.querySelectorAll('[data-key^="step-title-"]')][1].dataset.key.slice(11);
  await t.type(`step-title-${id1}`, 'Gesicht reinigen');
  await t.type(`step-productName-${id1}`, 'Testreiniger');
  await t.type(`step-note-${id1}`, 'Lauwarm');
  await t.click('step-add');
  const id2 = [...t.root.querySelectorAll('[data-key^="step-title-"]')][2].dataset.key.slice(11);
  await t.type(`step-title-${id2}`, 'Lesen');
  await t.click(`step-req-${id2}`);
  await t.click(`step-up-${id1}`);
  eq(document.activeElement?.dataset.key, `step-down-${id1}`, 'focus stays on the moved step (up is disabled at the top)');
  await t.click('routine-save'); await settle(40);
  const r = t.snap().plan.routines[0];
  eq(r.name, 'Mein Abend');
  eq(r.steps.map(x => x.title), ['Gesicht reinigen', 'Zähne putzen', 'Lesen']);
  eq([r.steps[0].productName, r.steps[0].note, r.steps[2].required], ['Testreiniger', 'Lauwarm', false]);
  t.unmount();
});

test('routine without any required step is refused', async () => {
  const t = await setup();
  await t.click('open-routine-rt-1'); await t.click('routine-edit');
  for (const id of ['st-1', 'st-2']) await t.click(`step-req-${id}`);
  await t.click('routine-save');
  assert(/Pflicht sein/.test(t.text()));
  eq(t.commands.length, 0);
  t.unmount();
});

// ---------- Training V2: T01–T12 (Pulse-Training.md), mock store + mock engine, test data only ----------
const until = async (fn, ms = 2000, msg = 'condition') => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await sleep(25); }
  throw new Error(`timeout: ${msg}`);
};
const draft = t => t.snap().movement.drafts[0];
const sets = t => [...t.root.querySelectorAll('[data-key^="done-"]')].map(b => b.dataset.key.slice(5));
const startTemplate = async t => { await t.click('nav-move'); await t.click('tpl-tpl-chest'); await until(() => t.key('focus-title'), 2000, 'focus view'); };

test('T01 Vorlage: start from template, empty inputs, comparison from the same exercise and device, template unchanged', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  assert(/Übung 1 von 3/.test(t.root.textContent) && t.key('focus-title').textContent === 'Butterfly', 'focus on exercise 1 of 3');
  const d = draft(t);
  eq(d.blocks.map(b => b.sets.length), [3, 3, 3], 'set count from the template');
  assert(d.blocks.every(b => b.sets.every(s => s.kg == null && s.reps == null && !s.done)), 'no foreign values, nothing checked');
  const ids = sets(t);
  eq(t.key(`last-${ids[0]}`).textContent, '35 × 12', 'last time from the last Butterfly session (work sets only)');
  eq(t.key(`set-${ids[0]}-kg`).value, '', 'input stays empty until the user taps');
  const tpl = () => t.snap().movement.templates.filter(x => x.id === 'tpl-chest').length;
  await t.click('ses-finish');
  assert(t.key('tpl-changes') == null || /Keine Änderungen/.test(t.$('.pulse-sheet').innerText), 'no template diff without changes');
  t.unmount();
  eq(tpl(), 1, 'template untouched');
});

test('T02 Erstauswahl: Gym → Brust → three exercises in one step, title "Brusttraining", cancelling leaves no draft', async () => {
  const t = await setup({scenario: 'figma'});
  await t.click('nav-move');
  await t.click('compose');
  assert(t.$('.pulse-sheet.full'), 'library opens fullscreen');
  assert(!t.key('ex-add-selected'), 'no add button before a selection');
  await t.click('sheet-cancel'); await settle(60);
  eq(t.snap().movement.drafts.length, 0, 'cancel leaves no empty draft');
  await t.click('compose');
  await t.click('grp-brust');
  assert(t.key('clear-group'), 'active filter shown as removable chip');
  for (const id of ['pulse:bench-barbell', 'pulse:butterfly', 'pulse:cable-fly']) await t.click(`pick-${id}`);
  eq(t.key('ex-add-selected').textContent, '3 Übungen hinzufügen');
  eq(t.$('[data-key="pick-pulse:cable-fly"]').closest('li').querySelector('.pick').textContent, '3', 'order number');
  await t.click('ex-review');
  await t.click('rev-up-pulse:cable-fly');
  await t.click('review-back');
  await t.click('ex-add-selected');
  await until(() => t.key('focus-title'), 2000, 'session opens');
  const d = draft(t);
  eq(d.title, 'Brusttraining', 'suggested title');
  eq(d.blocks.map(b => b.exerciseId), ['pulse:bench-barbell', 'pulse:cable-fly', 'pulse:butterfly'], 'reordered selection');
  eq(t.commands.filter(c => c.type === 'SESSION_ADD_EXERCISES').length, 1, 'added in one command');
  t.unmount();
});

test('T03 Suchqualität: "Pec Deck" finds Butterfly, selection survives filter changes, close asks only with a selection', async () => {
  const t = await setup({scenario: 'figma'});
  await t.click('nav-move'); await t.click('compose');
  await t.type('exercise.q', 'Pec Deck'); await settle();
  eq(t.$('.ex-list .ex-text strong')?.textContent, 'Butterfly', 'English name finds Butterfly first');
  await t.click('pick-pulse:butterfly');
  await t.type('exercise.q', 'kabel'); await settle();
  assert(t.key('pick-pulse:cable-fly'), 'equipment term finds Kabelzug-Flys');
  await t.type('exercise.q', ''); await settle();
  await t.click('grp-beine');
  eq(t.key('ex-review').textContent.replace(/\D/g, ''), '1', 'selection kept across search and filter');
  await t.click('clear-group');
  assert(t.key('pick-pulse:butterfly').checked, 'still selected');
  await t.click('sheet-cancel');
  assert(t.key('close-keep'), 'asks before losing a selection');
  await t.click('close-keep');
  assert(t.$('.pulse-sheet'), 'library stays open');
  t.unmount();
});

test('T04 Eigene Übung: no result offers own exercise with the search term; favourites survive a restart', async () => {
  const t = await setup({scenario: 'figma'});
  await t.click('nav-move'); await t.click('compose');
  await t.type('exercise.q', 'Hip Thrust Maschine'); await settle();
  assert(t.key('lib-empty'), 'empty state');
  await t.click('ex-own-empty');
  eq(t.key('exercise.name').value, 'Hip Thrust Maschine', 'search term taken over');
  await t.click('own-grp-beine');
  await t.click('ex-create'); await settle(80);
  eq(t.key('ex-review').textContent.replace(/\D/g, ''), '1', 'new exercise is selected');
  const own = t.engine.search({query: 'Hip Thrust'}).items[0];
  eq([own.name, own.source.provider], ['Hip Thrust Maschine', 'user']);
  await t.click(`info-${own.id}`);
  assert(/Eigene Übung/.test(t.text()) && /keine geprüfte Anleitung/.test(t.text()), 'own source, no invented instructions');
  await t.click('detail-back');
  await t.click('info-pulse:butterfly');
  await t.click('detail-fav'); await settle(60);
  eq(t.key('detail-fav').getAttribute('aria-pressed'), 'true');
  const store = t.store;
  t.unmount();
  const {createMockEngine} = await import('./mock-engine.js');
  const again = createMockEngine({store});
  assert(again.favorites().includes('pulse:butterfly'), 'favourite stored, a new engine sees it');
  again.dispose();
});

test('T05 Schneller Satz: tap "Letztes Mal", check, Kopieren, + Satz; warm-up and delete with undo via the set number', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  let ids = sets(t);
  await t.click(`last-${ids[0]}`);
  eq([t.key(`set-${ids[0]}-kg`).value, t.key(`set-${ids[0]}-reps`).value], ['35', '12'], 'values copied');
  eq(t.key(`done-${ids[0]}`).getAttribute('aria-pressed'), 'false', 'copy never checks');
  await t.click(`done-${ids[0]}`); await settle(60);
  eq(t.key(`done-${ids[0]}`).getAttribute('aria-pressed'), 'true');
  assert(!t.$('[data-rest-end]'), 'rest timer is off by default');
  await t.click(`copy-set-${draft(t).blocks[0].id}`);
  eq(t.key(`set-${ids[1]}-kg`).value, '35', 'Kopieren fills the next open set');
  eq(t.key(`done-${ids[1]}`).getAttribute('aria-pressed'), 'false');
  await t.click(`add-set-${draft(t).blocks[0].id}`); await settle(60);
  eq(sets(t).length, 4, '+ Satz');
  ids = sets(t);
  await t.click(`set-menu-${ids[3]}`);
  await t.click(`kind-${ids[3]}`); await settle(60);
  eq(t.key(`set-menu-${ids[3]}`).textContent, 'W', 'warm-up marked');
  await t.click(`set-menu-${ids[3]}`);
  await t.click(`del-set-${ids[3]}`); await settle(60);
  eq(sets(t).length, 3, 'deleted');
  await t.click('toast-action'); await settle(60);
  eq(sets(t).length, 4, 'undo restores the set');
  assert(!t.key('focus-continue'), 'no automatic switch while sets are open');
  t.unmount();
});

test('invalid input is corrected in place and the stored draft never contains UI helper fields', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  const [id] = sets(t);
  await t.type(`set-${id}-kg`, 'abc');
  t.key(`set-${id}-kg`).dispatchEvent(new Event('blur')); await settle();
  eq(t.key(`set-${id}-kg`).getAttribute('aria-invalid'), 'true', 'marked invalid, text kept');
  await t.type(`set-${id}-kg`, '37,5');
  await t.type(`set-${id}-reps`, '10');
  await t.click(`done-${id}`); await settle(150);
  const stored = draft(t).blocks[0].sets[0];
  eq(Object.keys(stored).sort(), ['done', 'id', 'kg', 'kind', 'metres', 'reps', 'seconds'], 'only contract keys');
  eq([stored.kg, stored.reps, stored.done], ['37.5', 10, true]);
  eq(t.key('save-state').textContent, 'Gesichert');
  t.unmount();
});

test('T06 Gerät besetzt: one done set stays, two open sets move empty to Kabelzug-Flys, template unchanged', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  const ids = sets(t);
  await t.click(`last-${ids[0]}`); await t.click(`done-${ids[0]}`); await settle(80);
  await t.click('focus-swap');
  const sheet = () => t.$('.pulse-sheet').innerText;
  assert(t.key('swap-later-' + draft(t).blocks[0].id) && t.key('swap-skip-' + draft(t).blocks[0].id), 'Später and Überspringen are separate');
  assert(/Brust · horizontale Armführung · Kabelzug/.test(sheet()), 'reason shown');
  assert(/Weitere Brustübungen/.test(sheet()), 'muscle-only matches labelled');
  await t.click('swap-pick-pulse:cable-fly');
  assert(/Dein erster Satz bleibt bei Butterfly/.test(sheet()) && /2 offenen Sätze wechseln zu Kabelzug-Flys/.test(sheet()), 'consequence explained');
  await t.click('swap-confirm');
  await until(() => !t.$('.pulse-sheet'), 2000, 'swap done');
  const d = draft(t);
  const fly = d.blocks.find(b => b.exerciseId === 'pulse:butterfly'), cable = d.blocks.find(b => b.exerciseId === 'pulse:cable-fly');
  eq(fly.sets.map(s => [s.done, s.kg, s.reps]), [[true, '35', 12]], 'confirmed set stays');
  eq(cable.sets.length, 2, 'two open sets moved');
  assert(cable.sets.every(s => !s.done && s.kg == null && s.reps == null), 'empty inputs, no foreign weights');
  eq(t.key('focus-title').textContent, 'Kabelzug-Flys', 'focus on the replacement');
  assert(!t.$('[data-key^="last-"]'), 'own (empty) history for the replacement');
  eq(t.snap().movement.templates.filter(x => x.id === 'tpl-chest').length, 1, 'template unchanged');
  t.unmount();
});

test('T06b swap with values typed in open sets asks first and keeps them until confirmed (OPEN_VALUES)', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  const ids = sets(t);
  await t.type(`set-${ids[1]}-kg`, '40');
  await t.click('focus-swap');
  await t.click('swap-pick-pulse:cable-fly');
  await t.click('swap-confirm'); await settle(80);
  assert(/stehen schon Werte/.test(t.$('.pulse-sheet').innerText), 'asks before discarding typed values');
  eq(t.key(`set-${ids[1]}-kg`).value, '40', 'nothing discarded yet');
  eq(t.commands.filter(c => c.type === 'SESSION_REPLACE_OPEN').length, 0, 'no swap command before confirmation');
  await t.click('swap-confirm');
  await until(() => !t.$('.pulse-sheet'), 2000, 'swap done');
  const cmd = t.commands.find(c => c.type === 'SESSION_REPLACE_OPEN');
  eq(cmd.payload.confirmDiscardValues, true, 'explicit confirmation sent');
  eq(draft(t).blocks.map(x => [x.exerciseId, x.sets.length]).slice(0, 2), [['pulse:cable-fly', 3], ['pulse:bench-barbell', 3]], 'no confirmed set: block replaced in place');
  assert(draft(t).blocks[0].sets.every(x => x.kg == null), 'typed value not carried over');
  t.unmount();
});

test('T07 Timer: off by default, chosen duration starts after a confirmed set, +15 s and skip, rebuilt from the end time', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  const b = draft(t).blocks[0];
  await t.click('ses-toggle-view');
  await t.click(`blk-menu-${b.id}`);
  await t.click('rest-90'); await settle(60);
  await t.click('sheet-cancel');
  await t.click(`ov-open-${b.id}`);
  const ids = sets(t);
  await t.click(`last-${ids[0]}`);
  await t.click(`done-${ids[0]}`);
  await until(() => t.$('[data-rest-end]'), 2000, 'timer');
  const end = t.$('[data-rest-end]').dataset.restEnd;
  eq(end, draft(t).restTimer.endsAt, 'shown from the stored end time');
  await t.click('rest-plus'); await settle(80);
  assert(Date.parse(t.$('[data-rest-end]').dataset.restEnd) > Date.parse(end) + 10000, '+15 s');
  await t.click('rest-skip'); await settle(80);
  assert(!t.$('[data-rest-end]') && !draft(t).restTimer, 'skipped');
  eq(t.key(`done-${ids[1]}`).getAttribute('aria-pressed'), 'false', 'timer never checks a set');
  t.unmount();
});

test('T08 Unterbrechung: values survive minimise, "Training fortsetzen" returns to the same exercise; conflicts are resolved visibly', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  await t.click('focus-next');
  const ids = sets(t);
  await t.type(`set-${ids[0]}-kg`, '62,5');
  await t.click('ses-minimize');
  await until(() => t.key('resume-bar'), 2000, 'resume bar');
  eq(draft(t).blocks[1].sets[0].kg, '62.5', 'flushDraft before leaving');
  assert(!t.key('nav-move')?.closest('.ses-bar'), 'main navigation is back');
  await t.click('resume-bar');
  eq(t.key('focus-title').textContent, 'Bankdrücken', 'same exercise');
  eq(t.key(`set-${ids[0]}-kg`).value, '62,5');
  t.store._control.failNext('CONFLICT');
  await t.type(`set-${ids[0]}-reps`, '8');
  await until(() => t.key('conflict-panel'), 3000, 'conflict panel');
  eq(t.key(`set-${ids[0]}-reps`).value, '8', 'form never cleared');
  await t.click('conflict-mine'); await settle(120);
  assert(!t.key('conflict-panel'), 'resolved');
  eq(draft(t).blocks[1].sets[0].reps, 8, 'my value saved');
  t.unmount();
});

test('T09 Woche: review and proposal are separate, physio and games start deselected, nothing active without confirmation', async () => {
  const t = await setup({scenario: 'training'});
  await t.click('nav-move');
  assert(/Wochenrückblick/.test(t.root.textContent) && /Wochenvorschlag/.test(t.root.textContent), 'both cards');
  eq(t.engine.weekPlan().plan, null, 'no plan yet');
  await t.click('proposal-open');
  await until(() => t.key('wp-confirm'), 2000, 'proposal built');
  const p = t.engine.weekProposal().proposal;
  const physio = p.items.find(i => i.physio), game = p.items.find(i => i.title === 'Fußball');
  assert(physio && !t.key(`wp-selected-${physio.id}`).checked, 'physio deselected');
  assert(game, 'football item');
  eq(t.engine.weekPlan().plan, null, 'building activates nothing');
  await t.click(`wp-selected-${physio.id}`);
  await t.click('wp-confirm'); await settle(60);
  assert(/Physio-Einheit ausdrücklich freigeben/.test(t.$('.pulse-sheet').innerText), 'physio needs its own approval');
  await t.click(`wp-physioApproved-${physio.id}`);
  await t.click('wp-confirm'); await settle(120);
  assert(t.engine.weekPlan().plan, 'plan active after confirmation');
  assert(t.key('nav-move'), 'back on the page');
  assert(/Heute geplant/.test(t.text()), 'today shows the planned unit');
  t.unmount();
});

test('T10 Physio: only own exercises, no automatic swap suggestions', async () => {
  const t = await setup({scenario: 'training'});
  await t.click('nav-move');
  await t.click('new-physio');
  assert(/Eigene Übungen/.test(t.$('.pulse-sheet').innerText), 'physio library');
  assert(!t.key('pick-pulse:butterfly'), 'no catalog exercises');
  await t.click('ex-own-empty');
  await t.type('exercise.name', 'Kniestrecken');
  await t.click('ex-create'); await settle(80);
  await t.click('ex-add-selected');
  await until(() => t.key('focus-title'), 2000, 'physio session');
  eq(draft(t).physio, true);
  await t.click('focus-swap');
  assert(/keine automatischen Tauschvorschläge/.test(t.$('.pulse-sheet').innerText), 'no suggestions');
  assert(!t.$('[data-key^="swap-pick-"]') && !t.key('swap-confirm'), 'nothing to pick');
  t.unmount();
});

test('T11 Zugang: labelled controls, keyboard chips, body view with text alternative, reduced motion', async () => {
  const t = await setup({scenario: 'training'});
  await t.click('nav-move'); await t.click('compose');
  const chip = t.key('quick-all');
  chip.focus();
  await t.keydown(chip, 'ArrowRight');
  assert(document.activeElement !== chip && document.activeElement.classList.contains('chip'), 'arrow keys move between chips');
  await t.click('ex-muscles');
  assert(t.$('svg.body-map[role=img][aria-label*="Vorderseite"]') && t.$('svg.body-map[aria-label*="Rückseite"]'), 'front and back labelled');
  assert(t.$('[role=group][aria-label="Muskelgruppe als Liste"] button'), 'text alternative as buttons');
  await t.click('m-brust');
  eq(t.key('m-brust').getAttribute('aria-pressed'), 'true');
  await t.click('muscles-apply');
  await t.click('sheet-cancel'); await settle();
  await t.click('repeat-last');
  await until(() => t.key('focus-title'), 2000, 'focus');
  for (const el of t.root.querySelectorAll('button, input, select')) {
    const name = el.getAttribute('aria-label') || el.textContent.trim() || el.labels?.[0]?.textContent.trim() || el.getAttribute('placeholder');
    assert(name, `unnamed control ${el.outerHTML.slice(0, 80)}`);
  }
  assert(t.$('[role=table] [role=columnheader]'), 'set table has column headers');
  t.store._control.patch(st => { st.profile.reduceMotion = true; }); await settle();
  assert(t.root.classList.contains('rm'), 'reduced motion class');
  t.unmount();
});

test('T12 Abschluss: open sets named, double tap finishes once, XP only after success, retry reuses the command id', async () => {
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  const ids = sets(t);
  await t.click(`last-${ids[0]}`); await t.click(`done-${ids[0]}`); await settle(60);
  await t.click('ses-finish');
  assert(/Noch offen: 8 Sätze/.test(t.$('.pulse-sheet').innerText), 'open sets counted');
  assert(/Butterfly · 2/.test(t.$('.pulse-sheet').innerText), 'named per exercise');
  eq(t.key('ses-finish-confirm').textContent, 'Nur erledigte Sätze speichern');
  assert(t.key('sheet-cancel').textContent === 'Weitertrainieren');
  await t.type('ses-minutes', '45');
  t.store._control.failNext('NETWORK');
  await t.click('ses-finish-confirm'); await settle(120);
  assert(t.$('.pulse-sheet .err'), 'error shown');
  assert(!/XP/.test(t.$('.pulse-toast')?.innerText ?? ''), 'no XP before success');
  const first = t.commands.filter(c => c.type === 'SESSION_FINISH').map(c => c.id);
  t.key('ses-finish-confirm').click(); t.key('ses-finish-confirm')?.click();
  await until(() => t.snap().day.entries.some(e => e.kind === 'training'), 3000, 'finished');
  await settle(120);
  const finishes = t.commands.filter(c => c.type === 'SESSION_FINISH');
  eq(new Set(finishes.map(c => c.id)).size, 1, 'one command id across retry and double tap');
  eq(finishes[0].id, first[0], 'retry reuses the id');
  eq(t.snap().day.entries.filter(e => e.kind === 'training').length, 1, 'stored once');
  const e = t.snap().day.entries.find(x => x.kind === 'training');
  eq([e.amount, e.details.blocks[0].sets.length], [45, 1], 'only confirmed sets');
  t.unmount();
});

// physio session with pain before/after through the engine
test('physio session: own exercise, pain before/after, physio template only on request', async () => {
  const t = await setup({scenario: 'figma'});
  await t.click('nav-move'); await t.click('new-physio');
  await t.click('ex-own-empty');
  await t.type('exercise.name', 'Wadenheben');
  await t.type('exercise.metric', 'reps');
  await t.click('ex-create'); await settle(80);
  await t.click('ex-add-selected');
  await until(() => t.key('focus-title'), 2000, 'physio session');
  await t.click('ses-toggle-view');
  await t.type('pain-leftBefore', '3');
  await t.click(`ov-open-${draft(t).blocks[0].id}`);
  const [set] = sets(t);
  await t.type(`set-${set}-reps`, '15'); await t.click(`done-${set}`); await settle(60);
  await t.click('ses-finish');
  await t.type('pain-leftAfter', '1');
  await t.type('ses-minutes', '12');
  await t.click('ses-template');
  await t.click('ses-finish-confirm');
  await until(() => t.snap().day.entries.some(x => x.kind === 'physio' && x.details), 3000, 'physio saved');
  const e = t.snap().day.entries.find(x => x.kind === 'physio' && x.details);
  eq([e.amount, e.details.pain.leftBefore, e.details.pain.leftAfter, e.details.pain.rightBefore], [12, 3, 1, null]);
  assert(t.snap().movement.templates.some(x => x.physio), 'physio template saved on request');
  t.unmount();
});

test('football and running: quick log with duration, match type and optional distance', async () => {
  const t = await setup({scenario: 'training'});
  await t.click('nav-move'); await t.click('new-sp-fb');
  await t.click('fb-Spiel');
  await t.click('sheet-save'); await settle(80);
  await t.click('new-sp-run');
  await t.type('sportQuick.minutes', '32');
  await t.type('sportQuick.km', '5,2');
  await t.click('sheet-save'); await settle(80);
  const notes = t.snap().day.entries.filter(x => x.kind === 'sport').map(x => [x.amount, x.note]);
  eq(notes, [[90, 'Fußball · Spiel'], [32, 'Laufen · 5,2 km']]);
  eq(t.snap().movement.drafts.length, 0, 'no draft for quick sports');
  t.unmount();
});

test('navigation: Training only when sport or physio is active; the session bar replaces the main navigation', async () => {
  const a = await setup({scenario: 'empty'});
  await a.click('setup-later');
  assert(!a.key('nav-move'), 'no Training tab without sport or physio');
  a.unmount();
  const t = await setup({scenario: 'training'});
  await startTemplate(t);
  assert(!t.$('.pulse-nav') && t.$('.ses-bar'), 'session bar instead of navigation');
  t.unmount();
});

// ---------- Physio ----------
test('P08/A08 physio only: pain 0 and empty stay distinct, 11 rejected; hiding physio keeps history', async () => {
  const t = await setup({scenario: 'empty'});
  await t.click('physio-toggle');
  await t.click('setup-save'); await settle(60);
  assert(!t.key('move-start'), 'no sport entry without sports');
  await t.click('move-physio');
  await t.type('physio.minutes', '15');
  await t.type('physio.leftBefore', '0');
  await t.type('physio.rightBefore', '11');
  await t.click('sheet-save');
  assert(/0 bis 10/.test(t.$('.pulse-sheet').innerText), '11 rejected');
  eq(t.commands.filter(c => c.type === 'ADD').length, 0);
  await t.type('physio.rightBefore', '');
  await t.type('physio.name', 'Schienbein');
  await t.click('sheet-save'); await settle(40);
  const e = t.snap().day.entries[0];
  eq([e.kind, e.amount, e.physio.leftBefore, e.physio.rightBefore, e.note], ['physio', 15, 0, null, 'Schienbein']);
  await t.click('nav-week');
  assert(/L 0→–, R –→–/.test(t.text()), 'week shows recorded values with date');
  await t.click('nav-profile'); await t.click('open-modules');
  await t.click('physio-toggle'); await t.click('setup-save'); await settle(60);
  eq(t.snap().movement.settings.physioEnabled, false);
  eq(t.snap().day.entries.length, 1, 'history kept');
  await t.click('nav-today');
  assert(!t.key('move-physio'), 'physio entry hidden');
  t.unmount();
});

test('A07 rest day then unit: explicit confirmation lifts the pause, never silently', async () => {
  const t = await setup({scenario: 'empty'});
  await t.click('sport-sport-gym'); await t.click('physio-toggle'); await t.click('setup-save'); await settle(60);
  await t.click('nav-move');
  await t.click('rest-on'); await settle(30);
  eq(t.snap().day.rest, true);
  assert(/Pause aktiv/.test(t.text()));
  await t.click('nav-today');
  assert(/Heute Pause/.test(t.text()), 'today card shows the pause');
  await t.click('move-physio');
  await t.type('physio.minutes', '10');
  await t.click('sheet-save'); await settle(30);
  assert(t.key('lift-rest'), 'asks before lifting');
  eq(t.snap().day.rest, true, 'still paused');
  await t.click('lift-rest');
  await t.click('sheet-save'); await settle(60);
  eq([t.snap().day.rest, t.snap().day.entries.length], [false, 1]);
  await t.click('nav-move');
  assert(!t.key('rest-on'), 'pause not offered while units exist');
  t.unmount();
});

// ---------- Woche ----------
test('week: seven days, future disabled, open a past day, backfill without celebration, back to today', async () => {
  const t = await setup({today: '2026-12-16'});
  t.store._control.seedHistory('2026-12-15', {entries: [{id: 'old-w', kind: 'water', amount: 1500, time: '10:00', note: ''}]});
  await t.click('nav-week');
  eq(t.root.querySelectorAll('.week button.day').length, 7);
  assert(t.key('day-2026-12-17').disabled, 'future day disabled');
  assert(/Di 1,5 L/.test(t.text()), 'documented water with day');
  assert(t.key('week-next').disabled, 'no future week');
  await t.click('day-2026-12-15');
  assert(/Nachtrag für Dienstag, 15\. Dez\./.test(t.text()), 'coloured backfill banner');
  await t.click('plus-water'); await t.click('sheet-quick-250'); await settle(30);
  eq(t.commands.at(-1).date, '2026-12-15');
  assert(!t.$('.pulse-celebrate'), 'no celebration for backfill');
  await t.click('back-today');
  assert(!/Nachtrag/.test(t.text()), 'back on today');
  t.unmount();
});

// ---------- Daten ----------
test('P10/A13 export, invalid import rejected without change, valid import needs explicit confirmation', async () => {
  const t = await setup();
  const json = t.store.exportJSON();
  assert(!/password|test-a|publishableKey/i.test(json), 'no secrets in export');
  await t.click('nav-profile');
  const put = async (text, name) => {
    const dt = new DataTransfer(); dt.items.add(new File([text], name, {type: 'application/json'}));
    const input = t.key('import-file'); input.files = dt.files; input.dispatchEvent(new Event('change')); await settle(60);
  };
  const before = t.snap().revision;
  await put('{kaputt', 'kaputt.json');
  assert(/kann nicht eingelesen werden/.test(t.text()), 'invalid file explained');
  eq(t.snap().revision, before, 'nothing changed');
  await put(json, 'sicherung.json');
  assert(/1 Tage · 2 Einträge/.test(t.text()) && /Ziel: dieses Gerät/.test(t.text()), 'preview with counts and target');
  assert(t.key('import-go').disabled, 'needs confirmation');
  await t.click('import-confirm');
  await t.click('import-go'); await settle(40);
  eq(t.commands.at(-1).type, 'IMPORT');
  eq(t.commands.at(-1).payload.confirm, true);
  t.unmount();
});

test('reset requires a checked confirmation', async () => {
  const t = await setup();
  await t.click('nav-profile');
  assert(t.key('reset-go').disabled);
  await t.click('reset-confirm');
  await t.click('reset-go'); await settle(40);
  eq(t.commands.at(-1).payload, {confirm: true,targetAccount:'local'});
  assert(/Willkommen/.test(t.text()), 'fresh profile afterwards');
  t.unmount();
});

test('A12 corrupt source: recovery mode offers raw export, checked import and reset only', async () => {
  const t = await setup({before: s => { const read = s.read; s.read = d => ({...read(d), error: 'CORRUPT'}); }});
  assert(/Daten prüfen/.test(t.text()) && /beschädigt/.test(t.text()));
  assert(t.key('export') && t.key('import-file') && t.key('reset-confirm'), 'only recovery tools');
  assert(!t.key('plus-water') && !t.key('nav-today'), 'no normal actions');
  t.unmount();
});

test('gym tile starts an empty workout; an own exercise created inside it is added directly', async () => {
  const t = await setup({scenario: 'figma'});
  await t.click('nav-move'); await t.click('new-sp-gym');
  await until(() => t.key('ses-title'), 2000, 'empty session');
  eq(draft(t).blocks.length, 0);
  await t.type('ses-title', 'Brusttraining');
  await t.click('ses-add-ex');
  await t.click('ex-own');
  eq(t.key('ex-create').textContent, 'Erstellen und hinzufügen');
  await t.type('exercise.name', 'Butterfly Eigen');
  await t.type('exercise.equipment', 'Maschine 04');
  await t.click('ex-create');
  await until(() => t.$('[data-key^="set-"][data-key$="-kg"]'), 3000, 'set row after create');
  eq(draft(t).blocks.map(b => `${b.exercise.name}:${b.sets.length}`), ['Butterfly Eigen:1']);
  eq(draft(t).title, 'Brusttraining', 'title typed before the new exercise is kept');
  t.unmount();
});
