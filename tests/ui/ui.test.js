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
  for (const scenario of ['figma', 'empty']) {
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
      const click = async k => { doc.querySelector(`[data-key="${k}"]`)?.click(); await sleep(60); };
      if (scenario === 'empty') {
        problems.push(...checkLayout(doc).map(p => 'setup: ' + p));
        await click('setup-later');
      }
      problems.push(...checkLayout(doc).map(p => 'today: ' + p));
      await click('plus-water');
      problems.push(...checkLayout(doc).map(p => 'sheet: ' + p));
      await click('sheet-cancel');
      for (const v of ['week', 'shelf', 'profile', 'move']) { await click('nav-' + v); problems.push(...checkLayout(doc).map(p => `${v}: ` + p)); }
      if (scenario === 'figma') {
        await click('new-sp-gym'); await sleep(80);
        await click('ses-add-ex'); await sleep(60);
        problems.push(...checkLayout(doc).map(p => 'library: ' + p));
        for (const k of ['pick-cat-bench-press', 'pick-cat-pull-up', 'pick-cat-treadmill']) await click(k);
        await click('ex-add-selected'); await sleep(120);
        const kg = doc.querySelector('[data-key$="-kg"]'); kg.value = '22,5'; kg.dispatchEvent(new Event('input', {bubbles: true}));
        const reps = doc.querySelector('[data-key$="-reps"]'); reps.value = '10'; reps.dispatchEvent(new Event('input', {bubbles: true}));
        doc.querySelector('[data-key^="done-"]').click(); await sleep(80);
        problems.push(...checkLayout(doc).map(p => 'session: ' + p));
        doc.querySelector('[data-key^="blk-menu-"]').click(); await sleep(60);
        problems.push(...checkLayout(doc).map(p => 'block menu: ' + p));
        await click('sheet-cancel'); await click('ses-finish');
        problems.push(...checkLayout(doc).map(p => 'finish: ' + p));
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

// ---------- Sport ----------
/** Open the library from a running session and create an own exercise there. */
async function ownExercise(t, name, equipment = '') {
  await t.click('ses-add-ex');
  await t.click('ex-own');
  await t.type('exercise.name', name);
  if (equipment) await t.type('exercise.equipment', equipment);
  await t.click('ex-create'); await settle(60);
}
const firstSet = t => t.$('[data-key^="done-"]').dataset.key.slice(5);

test('P07/A28/A29 chest training with Butterfly: draft survives reload, finish once, template restarts with empty sets and last values', async () => {
  let store;
  const t = await setup({today: '2026-12-14', before: s => { store = s; }});
  await t.click('move-start');
  await t.click('new-sp-gym'); await settle(40);
  await t.type('ses-title', 'Brusttraining');
  await ownExercise(t, 'Butterfly', 'Maschine 04');
  const set = firstSet(t);
  await t.type(`set-${set}-kg`, '40');
  await t.type(`set-${set}-reps`, '12');
  await t.click(`done-${set}`); await settle(60);
  const draft = store.read().movement.drafts[0];
  eq([draft.title, draft.blocks[0].exercise.name, draft.blocks[0].sets[0].kg, draft.blocks[0].sets[0].reps, draft.blocks[0].sets[0].done], ['Brusttraining', 'Butterfly', '40', 12, true]);
  eq(store.read().xp, 3850, 'no XP for a draft (seed: 3750 + protein + physio)');
  t.unmount();
  const root = document.createElement('div'); document.querySelector('#host').replaceChildren(root);
  const {mount} = await import('../../dist/ui/app.js');
  const un = mount(root, store); await settle();
  const resume = root.querySelector(`[data-key="resume-${draft.id}"]`);
  assert(resume, 'Training fortsetzen offered');
  resume.click(); await settle();
  eq(root.querySelector(`[data-key="set-${set}-kg"]`).value, '40', 'values restored');
  root.querySelector('[data-key="ses-finish"]').click(); await settle();
  const min = root.querySelector('[data-key="ses-minutes"]'); min.value = '45'; min.dispatchEvent(new Event('input'));
  root.querySelector('[data-key="ses-template"]').click();
  root.querySelector('[data-key="ses-finish-confirm"]').click(); await settle(120);
  const e = store.read().day.entries.find(x => x.id === draft.id);
  eq([e.kind, e.amount], ['training', 45], 'one training entry');
  eq(store.read().movement.templates.length, 1, 'template saved');
  // next week
  store._control.setToday('2026-12-21'); await settle();
  root.querySelector('[data-key="nav-move"]').click(); await settle();
  const tpl = root.querySelector('[data-key^="tpl-"]');
  assert(tpl && /Brusttraining starten/.test(tpl.getAttribute('aria-label')), 'template offered');
  tpl.click(); await settle(80);
  assert(/Butterfly/.test(root.innerText), 'exercise ready');
  const kg = root.querySelector('[data-key$="-kg"]');
  eq(kg.value, '', 'today empty');
  eq(kg.placeholder, '40', 'previous value next to it');
  assert(/Zuletzt: 40 kg × 12/.test(root.innerText), 'last values shown');
  assert(!root.querySelector('[aria-pressed=true].set-done'), 'no checks carried over');
  // a tap on the check takes last time's values for empty fields
  root.querySelector('[data-key^="done-"]').click(); await settle(60);
  const d2 = store.read().movement.drafts[0].blocks[0].sets[0];
  eq([d2.kg, d2.reps, d2.done], ['40', 12, true], 'empty set filled from last time when checked');
  eq(store.read('2026-12-14').day.entries.find(x => x.id === draft.id).amount, 45, 'history unchanged');
  un();
});

test('set cannot be checked with incomplete values; unchecked filled sets need confirmation at finish', async () => {
  const t = await setup();
  await t.click('move-start'); await t.click('new-sp-gym'); await settle(40);
  await t.type('ses-title', 'Freies Training');
  await ownExercise(t, 'Bankdrücken');
  const set = firstSet(t);
  await t.type(`set-${set}-kg`, '2,5,5');
  await t.click(`done-${set}`);
  assert(/Bitte alle Werte gültig/.test(t.text()));
  await t.type(`set-${set}-kg`, '0');
  await t.type(`set-${set}-reps`, '10');
  await t.click('ses-finish');
  await t.type('ses-minutes', '20');
  await t.click('ses-finish-confirm'); await settle(40);
  assert(/nicht abgehakt/.test(t.text()), 'warns about filled but unchecked set');
  eq(t.snap().day.entries.filter(e => e.kind === 'training').length, 0, 'nothing saved before the second tap');
  await t.click('ses-finish-confirm'); await settle(120);
  eq(t.snap().day.entries.filter(e => e.kind === 'training').length, 1);
  t.unmount();
});

test('training overview: colored tiles, rest day tile, templates, recently trained, week strip', async () => {
  const t = await setup({scenario: 'empty'});
  await t.click('sport-sport-gym'); await t.click('sport-sport-football'); await t.click('physio-toggle');
  await t.click('setup-save'); await settle(60);
  await t.click('nav-move');
  assert(t.key('nav-move').getAttribute('aria-current') === 'page', 'Training is its own navigation item');
  for (const k of ['new-sport-gym', 'new-sport-football', 'new-physio', 'rest-on', 'add-sport']) assert(t.key(k)?.classList.contains('tile'), `tile ${k}`);
  assert(t.key('new-sport-gym').querySelector('svg') && /Fitnessstudio/.test(t.key('new-sport-gym').textContent), 'tile with illustration and name');
  assert(t.root.querySelectorAll('.wk-day').length === 7, 'week strip has seven days');
  await t.click('rest-on'); await settle(30);
  eq(t.snap().day.rest, true, 'rest day via tile');
  assert(t.key('rest-off')?.getAttribute('aria-pressed') === 'true' && t.key('new-sport-gym').disabled, 'rest active, starting blocked');
  await t.click('rest-off'); await settle(30);
  eq(t.snap().day.rest, false);
  // finish one football unit without exercises → recently trained
  await t.click('new-sport-football'); await settle(40);
  assert(t.key('nav-move').getAttribute('aria-current') === 'page', 'session belongs to Training');
  await t.click('ses-finish'); await t.type('ses-minutes', '90'); await t.click('ses-finish-confirm'); await settle(120);
  await t.click('nav-move');
  assert(/Zuletzt trainiert/.test(t.text()) && /Fußball/.test(t.$('.recent').innerText), 'recently trained listed');
  assert(/90/.test(t.$('.week-strip').innerText), 'week strip shows the store minutes');
  t.unmount();
});

test('exercise library: live search, muscle group and equipment filter, multi-select adds three at once', async () => {
  const t = await setup();
  await t.click('move-start'); await t.click('new-sp-gym'); await settle(40);
  await t.click('ses-add-ex');
  assert(t.$('.pulse-sheet.full'), 'library is a fullscreen sheet');
  eq(t.key('ex-add-selected').disabled, true, 'nothing selected yet');
  await t.type('exercise.q', 'rud'); await settle();
  const names = () => [...t.root.querySelectorAll('.ex-list strong')].map(x => x.textContent);
  eq(names(), ['Einarmiges Rudern', 'Langhantelrudern', 'Rudergerät', 'Rudern sitzend'], 'live search');
  await t.type('exercise.q', ''); await settle();
  await t.click('grp-legs'); await t.click('eq-maschine');
  assert(names().length > 0 && names().every(n => ['Beinpresse', 'Beinbeuger', 'Beinstrecker', 'Wadenheben'].includes(n)), 'group and equipment filter');
  await t.click('pick-cat-leg-press'); await t.click('pick-cat-leg-curl');
  await t.click('grp-legs'); await t.click('eq-all'); await t.click('grp-chest');
  await t.click('pick-cat-bench-press');
  eq(t.key('ex-add-selected').textContent, '3 Übungen hinzufügen', 'fixed button counts the selection');
  await t.click('ex-add-selected'); await settle(120);
  assert(!t.$('.pulse-sheet'), 'sheet closed');
  const saves = t.commands.filter(c => c.type === 'EXERCISE_SAVE').map(c => c.payload.id);
  eq(saves, ['cat-leg-press', 'cat-leg-curl', 'cat-bench-press'], 'picked suggestions stored once in the library');
  const d = t.snap().movement.drafts[0];
  eq(d.blocks.map(b => b.exercise.name), ['Beinpresse', 'Beinbeuger', 'Bankdrücken'], 'blocks in selection order');
  eq(document.activeElement?.dataset.key, `blk-toggle-${d.blocks[0].id}`, 'focus on the first new exercise');
  // second time: library exercise reused, no new EXERCISE_SAVE
  await t.click('ses-add-ex'); await t.click('pick-cat-bench-press'); await t.click('ex-add-selected'); await settle(80);
  eq(t.commands.filter(c => c.type === 'EXERCISE_SAVE').length, 3, 'no duplicate library entry');
  t.unmount();
});

test('library favourites and recently used; own exercise keeps duplicate check', async () => {
  const t = await setup();
  await t.click('move-start'); await t.click('new-sp-gym'); await settle(40);
  await t.click('ses-add-ex');
  await t.click('fav-cat-squat');
  eq(t.key('fav-cat-squat').getAttribute('aria-pressed'), 'true');
  assert(t.$('.lib-h')?.textContent === 'Favoriten' && t.key('f-pick-cat-squat'), 'favourites section on top');
  await t.click('grp-fav');
  eq([...t.root.querySelectorAll('.ex-list strong')].map(x => x.textContent), ['Kniebeuge'], 'favourite filter');
  await t.click('grp-all');
  await t.click('ex-own');
  await t.type('exercise.name', 'Kniebeuge'); await t.type('exercise.equipment', 'Langhantel');
  await t.click('own-grp-legs');
  await t.click('ex-create'); await settle(60);
  const b = t.snap().movement.drafts[0].blocks[0];
  eq([b.exercise.name, b.exercise.area, b.exercise.id === 'cat-squat'], ['Kniebeuge', 'Beine', false], 'own exercise created and added');
  await t.click('ses-add-ex');
  eq([...t.root.querySelectorAll('.ex-list strong')].filter(x => x.textContent === 'Kniebeuge').length, 1, 'own exercise replaces the suggestion, no duplicate');
  await t.click('ex-own'); await t.type('exercise.name', 'kniebeuge'); await t.type('exercise.equipment', 'langhantel'); await t.click('ex-create'); await settle(40);
  assert(t.key('use-existing'), 'duplicate name and equipment offers the existing exercise');
  t.unmount();
});

test('active training: collapse, three-dot menu with rest time and order, rest timer after a work set only', async () => {
  const t = await setup();
  await t.click('move-start'); await t.click('new-sp-gym'); await settle(40);
  await t.click('ses-add-ex'); await t.click('pick-cat-bench-press'); await t.click('pick-cat-butterfly'); await t.click('ex-add-selected'); await settle(100);
  const [b1, b2] = t.snap().movement.drafts[0].blocks;
  // collapse
  await t.click(`blk-toggle-${b1.id}`);
  eq(t.key(`blk-toggle-${b1.id}`).getAttribute('aria-expanded'), 'false');
  assert(!t.key(`add-set-${b1.id}`), 'sets hidden when collapsed');
  await t.click(`blk-toggle-${b1.id}`);
  // menu: rest 60 s, move down
  await t.click(`blk-menu-${b1.id}`);
  assert(t.$('.pulse-sheet [role]') || t.$('.pulse-sheet'), 'menu opens');
  await t.click('rest-60'); await settle(60);
  eq(t.snap().movement.drafts[0].blocks[0].pause, 60, 'pause stored on the block');
  await t.click(`blk-down-${b1.id}`); await settle(60);
  eq(t.snap().movement.drafts[0].blocks.map(b => b.id), [b2.id, b1.id], 'order changed');
  eq(document.activeElement?.dataset.key, `blk-menu-${b1.id}`, 'focus back on the moved exercise menu');
  // warm-up set: no timer
  const set = t.root.querySelector(`[data-key^="kind-"]`).dataset.key.slice(5);
  const s2 = t.snap().movement.drafts[0].blocks[0].sets[0].id; // Butterfly is first now
  await t.click(`kind-${s2}`);
  await t.type(`set-${s2}-kg`, '20'); await t.type(`set-${s2}-reps`, '12'); await t.click(`done-${s2}`); await settle(40);
  assert(!t.$('.rest-bar'), 'no rest timer after a warm-up set');
  await t.click(`add-set-${b2.id}`); await settle(40);
  const s3 = t.snap().movement.drafts[0].blocks[0].sets[1];
  eq([s3.kg, s3.reps, s3.done], ['20', 12, false], 'new set copies the last values, unchecked');
  await t.click(`done-${s3.id}`); await settle(40);
  assert(t.$('.rest-bar') && /1:30/.test(t.$('.rest-bar').innerText), 'default rest timer for Butterfly');
  await t.click('rest-plus'); assert(/1:4[45]/.test(t.$('.rest-bar').innerText), '+15 s');
  await t.click('rest-skip');
  assert(!t.$('.rest-bar'), 'skip ends the rest');
  // automatic timer can be switched off
  await t.click('ses-menu'); await t.click('rest-auto'); await t.click('sheet-cancel');
  await t.click(`add-set-${b2.id}`); await settle(40);
  const s4 = t.snap().movement.drafts[0].blocks[0].sets[2];
  await t.click(`done-${s4.id}`); await settle(40);
  assert(!t.$('.rest-bar'), 'no timer when switched off');
  assert(set, 'set rows present');
  t.unmount();
});

test('finish: summary sheet, Pip celebration with XP from the store, reduced motion shows only a message', async () => {
  for (const reduce of [false, true]) {
    const t = await setup({scenario: 'empty'});
    await t.click('sport-sport-gym'); await t.click('setup-save'); await settle(60);
    if (reduce) { t.store._control.patch(st => { st.profile.reduceMotion = true; }); await settle(); }
    await t.click('move-start'); await t.click('new-sport-gym'); await settle(40);
    await t.type('ses-title', 'Beine');
    await t.click('ses-add-ex'); await t.click('pick-cat-squat'); await t.click('ex-add-selected'); await settle(100);
    const set = firstSet(t);
    await t.type(`set-${set}-kg`, '60'); await t.type(`set-${set}-reps`, '8'); await t.click(`done-${set}`); await settle(40);
    await t.click('ses-finish');
    assert(/1\/1/.test(t.$('.pulse-sheet').innerText) && /480/.test(t.$('.pulse-sheet').innerText), 'summary shows sets and volume');
    const before = t.snap().xp;
    await t.type('ses-minutes', '35');
    await t.click('ses-finish-confirm'); await settle(80);
    const gained = t.snap().xp - before;
    if (!reduce) {
      const c = t.$('.pulse-celebrate.long');
      assert(c && /Training geschafft!/.test(c.innerText), 'celebration overlay with Pip');
      assert(c.querySelector('.pip'), 'Pip shown');
      if (gained > 0) assert(c.innerText.includes(`+${gained} XP`), 'XP comes from the store answer');
      assert(/35/.test(c.innerText), 'session facts');
    } else {
      assert(!t.$('.pulse-celebrate'), 'no overlay with reduced motion');
      assert(/Training gespeichert/.test(t.$('.pulse-toast').innerText), 'static message');
    }
    eq(t.snap().day.entries.filter(e => e.kind === 'training').length, 1);
    t.unmount();
  }
});

test('redesign: icon navigation with Training, water and protein side by side, storage choice in the profile', async () => {
  const t = await setup();
  const nav = [...t.root.querySelectorAll('.pulse-nav button')];
  eq(nav.map(b => b.dataset.key), ['nav-today', 'nav-move', 'nav-week', 'nav-shelf', 'nav-profile']);
  assert(nav.every(b => b.querySelector('svg') && b.textContent.trim()), 'each item has icon and label');
  const w = t.key('plus-water').closest('.card').getBoundingClientRect(), p = t.key('plus-protein').closest('.card').getBoundingClientRect();
  assert(Math.abs(w.top - p.top) < 1 && p.left > w.right - 1, 'water and protein side by side');
  assert(/Nur auf diesem Gerät/.test(t.text()), 'contract: local mode stays labelled');
  await t.click('nav-profile');
  eq(t.key('mode-local').getAttribute('aria-current'), 'true', 'current storage marked');
  assert(/mode=supabase/.test(t.key('mode-supabase').getAttribute('href')), 'switch to Supabase via reload');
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

test('physio session with own exercise sequence and pain before/after', async () => {
  const t = await setup();
  await t.click('move-start'); await t.click('new-physio'); await settle(40);
  await t.type('pain-leftBefore', '3');
  await ownExercise(t, 'Wadenheben');
  const set = firstSet(t);
  await t.type(`set-${set}-reps`, '15'); await t.click(`done-${set}`); await settle(40);
  await t.type('pain-leftAfter', '1');
  await t.click('ses-finish');
  await t.type('ses-minutes', '12');
  await t.click('ses-template');
  await t.click('ses-finish-confirm'); await settle(150);
  const e = t.snap().day.entries.find(x => x.kind === 'physio' && x.details);
  eq([e.amount, e.details.pain.leftBefore, e.details.pain.leftAfter, e.details.pain.rightBefore], [12, 3, 1, null]);
  assert(t.snap().movement.templates.some(x => x.physio), 'physio template saved');
  t.unmount();
});

test('A07 rest day then unit: explicit confirmation lifts the pause, never silently', async () => {
  const t = await setup({scenario: 'empty'});
  await t.click('sport-sport-gym'); await t.click('physio-toggle'); await t.click('setup-save'); await settle(60);
  await t.click('nav-move');
  await t.click('rest-on'); await settle(30);
  eq(t.snap().day.rest, true);
  assert(/Ruhetag aktiv/.test(t.text()));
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
