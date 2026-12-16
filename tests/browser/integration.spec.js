import {test,expect} from '@playwright/test';
const key=(page,k)=>page.locator(`[data-key="${k}"]`);
async function snapshot(page,date){return page.evaluate(async date=>{const {createStore}=await import('/dist/core/store.js');const s=await createStore({mode:'local'});const r=s.read(date);s.dispose();return r;},date);}
async function start(page){await page.goto('/?mode=local');await expect(key(page,'setup-save')).toBeVisible();}
async function skip(page){await start(page);await key(page,'setup-later').click();await expect(key(page,'plus-water')).toBeVisible();}
test('real store onboarding, water/protein, undo, reload and clean restart',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await skip(page);expect((await snapshot(page)).xp).toBe(0);
 await key(page,'plus-water').click();await key(page,'sheet-quick-500').click();
 await expect.poll(async()=>(await snapshot(page)).day.waterMl).toBe(500);
 await key(page,'undo').click();await expect.poll(async()=>(await snapshot(page)).day.waterMl).toBe(0);
 await key(page,'plus-water').click();await key(page,'sheet-quick-500').click();
 await key(page,'plus-protein').click();await key(page,'sheet-quick-30').click();
 await expect.poll(async()=>(await snapshot(page)).xp).toBe(100);
 await page.reload();await expect(key(page,'plus-water')).toBeVisible();
 const s=await snapshot(page);expect(s.day.waterMl).toBe(500);expect(s.day.proteinG).toBe(30);expect(s.profile.setupComplete).toBe(true);expect(errors).toEqual([]);
});
test('all existing mock browser scenarios',async({page})=>{
 test.setTimeout(180000);page.on('dialog',d=>d.accept());await page.goto('/tests/ui/run.html');
 await page.waitForFunction(()=>window.__results,{timeout:160000});
 const result=await page.evaluate(()=>window.__results);test.info().annotations.push({type:'mock-scenarios',description:String(result.total)});expect(result.results.filter(r=>!r.ok)).toEqual([]);
});
test('full real UI day: inventory, routine, own exercise, template, physio and week',async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await start(page);await key(page,'setup.name').fill('Integration');await key(page,'setup.water').fill('2,5');
 await key(page,'sport-sport-gym').check();await key(page,'physio-toggle').check();await key(page,'setup-save').click();
 await expect(key(page,'move-start')).toBeVisible();
 await key(page,'plus-water').click();await key(page,'sheet-quick-500').click();
 await key(page,'plus-protein').click();await key(page,'sheet-quick-30').click();
 await key(page,'nav-shelf').click();await key(page,'prod-new').click();
 await key(page,'product-new.name').fill('Mein Testpulver');await key(page,'product-new.unit').selectOption('g');
 await key(page,'product-new.stock').fill('10,5');await key(page,'product-new.lowAt').fill('2');await key(page,'product-new.labelText').fill('Mein eigener Etiketttext');
 await key(page,'sheet-save').click();await expect(key(page,'slot-new')).toBeVisible();await key(page,'slot-new').click();
 await key(page,'slot-new.amount').fill('1,5');await key(page,'sheet-save').click();
 await key(page,'nav-today').click();await key(page,'open-supp').click();
 await page.locator('[data-key^="intake-"][data-key$="-take"]').click();
 await expect.poll(async()=>(await snapshot(page)).products[0].stock).toBe('9');
 await page.locator('[data-key^="intake-"][data-key$="-open"]').click();await expect.poll(async()=>(await snapshot(page)).products[0].stock).toBe('10.5');
 await page.locator('[data-key^="intake-"][data-key$="-skip"]').click();
 await page.locator('[data-key^="intake-"][data-key$="-open"]').click();await page.locator('[data-key^="intake-"][data-key$="-take"]').click();
 await key(page,'nav-today').click();await key(page,'routine-create').click();await key(page,'routine-new.name').fill('Mein Abend');
 await page.locator('[data-key^="step-title-"]').fill('Reinigen');await page.locator('[data-key^="step-productName-"]').fill('Eigene Pflege');
 await key(page,'step-add').click();await page.locator('[data-key^="step-title-"]').nth(1).fill('Pflegen');
 await key(page,'step-add').click();await page.locator('[data-key^="step-title-"]').nth(2).fill('Zähne putzen');await key(page,'routine-save').click();
 await key(page,'nav-today').click();await page.locator('[data-key^="open-routine-"]').click();
 await page.locator('input[data-key^="check-"]').first().check();await page.reload();await expect(page.locator('[data-key^="open-routine-"]')).toBeVisible();
 await page.locator('[data-key^="open-routine-"]').click();expect(await page.locator('input[data-key^="check-"]:checked').count()).toBe(1);
 const checks=page.locator('input[data-key^="check-"]');await checks.nth(1).check();await checks.nth(2).check();
 await key(page,'nav-today').click();await key(page,'move-start').click();await key(page,'new-sport-gym').click();
 await key(page,'ses-title').fill('Brusttraining');await key(page,'ses-add-ex').click();await key(page,'ex-own').click();await key(page,'exercise.name').fill('Butterfly');await key(page,'exercise.equipment').fill('Maschine 04');await key(page,'ex-create').click();
 await page.locator('[data-key^="set-"][data-key$="-kg"]').fill('15,5');await page.locator('[data-key^="set-"][data-key$="-reps"]').fill('10');await page.locator('[data-key^="done-"]').click();await key(page,'ses-finish').click();await key(page,'ses-minutes').fill('30');await key(page,'ses-template').check();await key(page,'ses-finish-confirm').click();
 await expect(key(page,'move-start')).toBeVisible();await key(page,'move-physio').click();await key(page,'physio.minutes').fill('15');await key(page,'physio.leftBefore').fill('0');await key(page,'sheet-save').click();
 await expect.poll(async()=>(await snapshot(page)).xp).toBe(250);
 await page.reload();await expect(key(page,'move-start')).toBeVisible();const s=await snapshot(page);expect(s.day.minutes).toBe(45);expect(s.day.entries.find(e=>e.kind==='physio').physio.rightBefore).toBe(null);expect(s.movement.templates).toHaveLength(1);
 await key(page,'move-start').click();await page.locator('[data-key^="tpl-"]').click();await expect(page.locator('[data-key^="set-"][data-key$="-kg"]')).toHaveValue('');
 expect(await page.locator('[data-key^="done-"][aria-pressed="true"]').count()).toBe(0);
 await key(page,'ses-menu').click();await key(page,'ses-discard').click();await key(page,'discard-yes').click();
 await expect.poll(async()=>(await snapshot(page)).movement.drafts.length).toBe(0);
 await key(page,'nav-week').click();await expect(page.getByText('Auswertung bis heute')).toBeVisible();expect(errors).toEqual([]);
});
test('real export, invalid import rejection, confirmed reset and import restore',async({page})=>{
 page.on('dialog',d=>d.accept());await skip(page);await key(page,'plus-water').click();await key(page,'sheet-quick-500').click();await key(page,'nav-profile').click();
 const [download]=await Promise.all([page.waitForEvent('download'),key(page,'export').click()]);const file=await download.path();
 await key(page,'import-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{bad')});await expect(page.getByText(/kann nicht eingelesen/)).toBeVisible();
 await page.locator('summary').filter({hasText:'Alle Daten löschen'}).click();await key(page,'reset-confirm').check();await key(page,'reset-go').click();await expect(key(page,'setup-later')).toBeVisible();await key(page,'setup-later').click();
 await key(page,'nav-profile').click();await key(page,'import-file').setInputFiles(file);await expect(key(page,'import-go')).toBeDisabled();await key(page,'import-confirm').check();await key(page,'import-go').click();
 await expect.poll(async()=>(await snapshot(page)).day.waterMl).toBe(500);await page.reload();await expect(key(page,'plus-water')).toBeVisible();expect((await snapshot(page)).xp).toBe(50);
});
test('real storage failure retains form and confirmed values, retry saves once',async({page})=>{
 page.on('dialog',d=>d.accept());await skip(page);
 await page.evaluate(()=>{window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='pulse2')throw new DOMException('Test quota','QuotaExceededError');return window.originalSetItem.call(this,k,v);};});
 await key(page,'plus-water').click();await key(page,'add-water.amount').fill('330');await key(page,'sheet-save').click();
 await expect(page.getByText('Nicht gespeichert. Deine Eingabe ist noch da – bitte erneut versuchen.',{exact:true})).toBeVisible();await expect(key(page,'add-water.amount')).toHaveValue('330');expect((await snapshot(page)).xp).toBe(0);
 await page.evaluate(()=>Storage.prototype.setItem=window.originalSetItem);await key(page,'sheet-save').click();await expect.poll(async()=>(await snapshot(page)).day.waterMl).toBe(330);expect((await snapshot(page)).day.entries).toHaveLength(1);
});
test('HTTP-compatible IndexedDB lock: two tabs CAS and duplicate ID without lost updates',async({page,context})=>{
 await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));
 await skip(page);const second=await context.newPage();await second.goto('/?mode=local');await expect(key(second,'plus-water')).toBeVisible();
 for(const p of [page,second])await p.evaluate(async()=>{
  const {createStore}=await import('/dist/core/store.js');window.testStore=await createStore({mode:'local'});window.testCommand={id:crypto.randomUUID(),revision:testStore.read().revision,date:testStore.read().date,type:'ADD',payload:{entry:{id:crypto.randomUUID(),kind:'water',amount:500,time:null,note:''}}};
 });
 const results=await Promise.all([page,second].map(p=>p.evaluate(()=>testStore.dispatch(testCommand))));expect(results.filter(r=>r.ok)).toHaveLength(1);expect(results.find(r=>!r.ok).code).toBe('CONFLICT');
 const winner=results[0].ok?page:second;expect((await winner.evaluate(()=>testStore.dispatch(testCommand))).xpDelta).toBe(0);expect((await snapshot(page)).day.waterMl).toBe(500);
 await second.close();
});
test('midnight confirmation preserves selected past date and starts a clean new day',async({page})=>{
 page.on('dialog',d=>d.accept());await page.clock.install({time:new Date('2026-12-16T22:59:30Z')});await skip(page);await key(page,'plus-water').click();
 await page.clock.fastForward(90000);await key(page,'sheet-quick-500').click();await expect(key(page,'date-old')).toBeVisible();await key(page,'date-old').click();await key(page,'sheet-quick-500').click();
 await expect.poll(async()=>(await snapshot(page,'2026-12-16')).day.waterMl).toBe(500);expect((await snapshot(page)).date).toBe('2026-12-17');expect((await snapshot(page)).day.waterMl).toBe(0);await expect(key(page,'celebrate')).toHaveCount(0);
 await page.reload();await expect(key(page,'plus-water')).toBeVisible();expect((await snapshot(page,'2026-12-16')).day.waterMl).toBe(500);
});
test('320/390/430px, 200 percent text, reduced motion and keyboard navigation',async({page})=>{
 test.setTimeout(90000);await page.emulateMedia({reducedMotion:'reduce'});await skip(page);await page.addStyleTag({content:'html{font-size:200% !important}'});
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  for(const view of ['today','profile','shelf','week']){
   await key(page,`nav-${view}`).click();
   const problems=await page.evaluate(async()=>{const {checkLayout}=await import('/tests/ui/layout-check.js');return checkLayout();});expect(problems,`${width}px ${view}`).toEqual([]);
  }
 }
 await key(page,'nav-today').click();await key(page,'plus-water').click();await key(page,'sheet-quick-500').click();await expect(key(page,'celebrate')).toHaveCount(0);
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.tagName)).not.toBe('BODY');
});
test('prepared cloud configuration presents login without using local state',async({page})=>{
 await page.route('**/dist/config.local.js',route=>route.fulfill({contentType:'text/javascript',body:"export const options={mode:'supabase',config:{url:'https://test.invalid',publishableKey:'sb_publishable_fake'}};"}));
 await page.route('https://test.invalid/**',route=>route.abort());await page.goto('/');await expect(key(page,'login-submit')).toBeVisible();await expect(key(page,'plus-water')).toHaveCount(0);expect(await page.evaluate(()=>localStorage.getItem('pulse2'))).toBe(null);
});
test('intentional backfill through week writes yesterday without shifting today',async({page})=>{
 page.on('dialog',d=>d.accept());await page.clock.install({time:new Date('2026-12-16T11:00:00Z')});await skip(page);await key(page,'nav-week').click();await key(page,'day-2026-12-15').click();await key(page,'plus-water').click();await key(page,'sheet-quick-500').click();
 await expect.poll(async()=>(await snapshot(page,'2026-12-15')).day.waterMl).toBe(500);expect((await snapshot(page)).day.waterMl).toBe(0);await expect(key(page,'celebrate')).toHaveCount(0);
});
