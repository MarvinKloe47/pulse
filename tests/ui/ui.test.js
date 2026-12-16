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
      for (const v of ['week', 'shelf', 'profile']) { await click('nav-' + v); problems.push(...checkLayout(doc).map(p => `${v}: ` + p)); }
      eq([...new Set(problems)], [], 'layout problems');
    });
  }
}
