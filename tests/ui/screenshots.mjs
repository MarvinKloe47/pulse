// Screenshots of the training redesign at 320, 390 and 430 px (iPhone-like, mock store, fictitious data).
// Usage: node tests/ui/screenshots.mjs        → tests/ui/screenshots/<width>/NN-name.png
// Needs the project's dev dependency Playwright (npm install) and its Chromium.
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const port = 5191;
const base = `http://127.0.0.1:${port}/tests/ui/dev.html?scenario=figma&latency=20`;
const out = fileURLToPath(new URL('./screenshots/', import.meta.url));
const server = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url)), String(port)], {stdio: ['ignore', 'pipe', 'inherit']});
await new Promise(resolve => server.stdout.once('data', resolve));

const browser = await chromium.launch();
const problems = [];
try {
  for (const [width, height] of [[320, 690], [390, 844], [430, 932]]) {
    const dir = `${out}${width}/`;
    await mkdir(dir, {recursive: true});
    const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE'});
    page.on('pageerror', e => problems.push(`${width}: ${e.message}`));
    const k = key => page.locator(`[data-key="${key}"]`);
    const shot = async name => {
      await page.waitForTimeout(650);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      if (wide) problems.push(`${width} ${name}: horizontal overflow`);
      await page.screenshot({path: `${dir}${name}.png`});
    };
    const top = () => page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); });
    await page.goto(base);
    await page.evaluate(() => document.querySelector('#devbar')?.remove());

    await shot('01-heute');

    // one finished training with template so the overview has templates, history and a week bar
    await k('nav-move').click();
    await k('new-sp-gym').click();
    await k('ses-title').fill('Push Day');
    await k('ses-add-ex').click();
    for (const id of ['cat-bench-press', 'cat-butterfly', 'cat-lateral-raise']) await page.locator(`label[for="ex-${id}"]`).click();
    await k('ex-add-selected').click();
    for (const [i, [kg, reps]] of [['40', '12'], ['22,5', '10'], ['8', '15']].entries()) {
      await page.locator('[data-key^="set-"][data-key$="-kg"]').nth(i).fill(kg);
      await page.locator('[data-key^="set-"][data-key$="-reps"]').nth(i).fill(reps);
    }
    for (let i = 0; i < 3; i++) await page.locator('[data-key^="done-"]').nth(i).click();
    await k('rest-skip').click();
    await k('ses-finish').click();
    await k('ses-minutes').fill('48');
    await k('ses-template').check();
    await k('ses-finish-confirm').click();
    await page.waitForTimeout(2600);
    await page.locator('[data-key="celebrate"]').click({timeout: 1000}).catch(() => {});

    // an unfinished one for "Training fortsetzen"
    await k('nav-move').click();
    await page.locator('[data-key^="tpl-"]').first().click();
    await page.locator('[data-key^="set-"][data-key$="-kg"]').first().fill('42,5');
    await page.locator('[data-key^="set-"][data-key$="-reps"]').first().fill('10');
    await page.locator('[data-key^="done-"]').first().click();
    await k('rest-skip').click();
    await k('ses-later').click();
    await top();
    await shot('02-training-uebersicht');
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await shot('03-training-uebersicht-unten');

    // library
    await page.locator('[data-key^="resume-"]').first().click();
    await top();
    await shot('04-aktives-training');
    await page.locator('[data-key^="done-"]').nth(1).evaluate(el => el.scrollIntoView({block: 'center'}));
    await page.locator('[data-key^="set-"][data-key$="-kg"]').nth(1).fill('20');
    await page.locator('[data-key^="set-"][data-key$="-reps"]').nth(1).fill('12');
    await page.locator('[data-key^="done-"]').nth(1).click();
    await page.waitForTimeout(150);
    await page.screenshot({path: `${dir}05-satz-abgehakt-pausentimer.png`});
    await k('rest-skip').click();
    await page.locator('[data-key^="blk-toggle-"]').first().click();
    await top();
    await shot('06-uebung-eingeklappt');
    await page.locator('[data-key^="blk-menu-"]').nth(1).click();
    await shot('07-uebung-menue');
    await k('sheet-cancel').click();
    await k('ses-menu').click();
    await shot('08-training-menue');
    await k('sheet-cancel').click();
    await k('ses-add-ex').click();
    await shot('09-bibliothek');
    await k('grp-legs').click();
    await k('eq-maschine').click();
    await page.locator('label[for="ex-cat-leg-press"]').click();
    await page.locator('label[for="ex-cat-leg-curl"]').click();
    await k('fav-cat-leg-press').click();
    await shot('10-bibliothek-filter-auswahl');
    await k('grp-legs').click(); await k('eq-all').click();
    await k('exercise.q').fill('rud');
    await shot('11-bibliothek-suche');
    await k('exercise.q').fill('');
    await k('ex-own').click();
    await k('exercise.name').fill('Adduktoren');
    await k('own-grp-legs').click();
    await k('exercise.equipment').fill('Maschine 12');
    await shot('12-eigene-uebung');
    await k('ex-back').click();
    await k('sheet-cancel').click();
    await k('ses-finish').click();
    await shot('13-training-beenden');
    await k('ses-finish-confirm').click();
    await page.waitForTimeout(150);
    await page.screenshot({path: `${dir}14-abschluss-pip.png`});
    await page.waitForTimeout(2600);

    await k('nav-profile').click();
    await page.locator('#h-storage').evaluate(el => el.scrollIntoView({block: 'start'}));
    await shot('15-profil-speicherort');
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Screenshots in ${out}`);
