// Screenshots of Training V2 at 320, 390 and 430 px (iPhone-like viewport, mock store and mock engine, test data only).
// Usage: node tests/ui/screenshots.mjs [port]   → tests/ui/screenshots/<width>/NN-name.png
// Starts its own server on a free port (default 5193); never uses a server that is already running on 5174.
// Needs the dev dependency Playwright and its Chromium. WIDTHS=390 limits the run to one width.
import {spawn} from 'node:child_process';
import {mkdir, rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const port = Number(process.argv[2] ?? 5193);
const base = `http://127.0.0.1:${port}/tests/ui/dev.html?scenario=training&latency=15`;
const out = fileURLToPath(new URL('./screenshots/', import.meta.url));
const server = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url)), String(port)], {stdio: ['ignore', 'pipe', 'inherit']});
await new Promise(resolve => server.stdout.once('data', resolve));

const browser = await chromium.launch();
const problems = [];
const only = process.env.WIDTHS ? process.env.WIDTHS.split(',').map(Number) : null;
try {
  if (!only) await rm(out, {recursive: true, force: true});
  for (const [width, height] of [[320, 690], [390, 844], [430, 932]].filter(([w]) => !only || only.includes(w))) {
    const dir = `${out}${width}/`;
    await rm(dir, {recursive: true, force: true});
    await mkdir(dir, {recursive: true});
    const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE'});
    page.on('pageerror', e => problems.push(`${width}: ${e.message}`));
    const k = key => page.locator(`[data-key="${key}"]`);
    const shot = async name => {
      await page.waitForTimeout(450);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      if (wide) problems.push(`${width} ${name}: horizontal overflow`);
      await page.screenshot({path: `${dir}${name}.png`});
    };
    await page.goto(base);
    await page.evaluate(() => document.querySelector('#devbar')?.remove());

    // 1 · Training page: repeat last, week, templates, sports
    await k('nav-move').click();
    await shot('01-training');

    // 2 · Library: search "pec" finds Butterfly via its English name (T03), selection with order numbers
    await k('new-sp-gym').click();
    await k('exercise.q').fill('pec');
    await page.locator('label[for="ex-pulse-butterfly"]').click();
    await k('exercise.q').fill('');
    await k('grp-brust').click();
    await page.locator('label[for="ex-pulse-cable-fly"]').click();
    await shot('02-bibliothek');
    await k('exercise.q').fill('xyzq');
    await shot('10-bibliothek-leer');
    await k('ex-clear-empty').click();

    // 3 · Body view, front and back
    await k('ex-muscles').click();
    await k('m-brust').click();
    await shot('03-muskeln');
    await k('muscles-apply').click();

    // 4 · Details: own illustration (no released media), history, alternatives with reason
    await k('info-pulse:butterfly').click();
    await shot('04-details');
    await page.evaluate(() => document.querySelector('.pulse-sheet').scrollTo(0, 9999));
    await shot('04b-details-verlauf');
    await k('detail-back').click();
    await k('info-pulse:bench-barbell').click();
    await shot('11-details-bild');
    await k('detail-back').click();
    await k('sheet-cancel').click();
    await k('close-discard').click();

    // 5 · Focus view: "Letztes Mal" tap, check, rest timer
    await k('repeat-last').click();
    await k('focus-title').waitFor();
    await k('ses-menu').click();
    await k('rest-all-90').click();
    await k('sheet-cancel').click();
    await page.locator('[data-key^="last-"]').nth(1).click();
    await page.locator('[data-key^="done-"]').nth(1).click();
    await page.locator('[data-rest-end]').waitFor();
    await shot('05-fokus');
    await page.locator('[data-key^="set-"][data-key$="-kg"]').nth(2).focus();
    await shot('12-fokus-eingabe');
    await page.evaluate(() => document.activeElement?.blur());

    // 6 · Overview
    await k('rest-skip').click();
    await k('ses-toggle-view').click();
    await shot('06-uebersicht');
    await page.locator('[data-key^="ov-open-"]').first().click();

    // 7 · Machine taken (T06): the done set stays, the open sets go to Kabelzug-Flys
    await k('focus-swap').click();
    await k('swap-pick-pulse:cable-fly').click();
    await shot('07-tauschen');
    await k('swap-confirm').click();
    await k('focus-title').waitFor();
    await shot('07b-nach-tausch');

    // save error stays visible, values stay in the form
    await page.evaluate(() => window.__pulse.store._control.failNext('STORAGE'));
    await page.locator('[data-key^="set-"][data-key$="-kg"]').first().fill('20');
    await k('save-error').waitFor({timeout: 4000}).catch(() => problems.push(`${width}: save error not shown`));
    await shot('13-speicherfehler');
    await k('save-retry').click();

    // 8 · Finish with open sets named
    await k('ses-finish').click();
    await shot('08-abschluss');
    await k('ses-finish-confirm').click();
    await page.waitForTimeout(900);
    await shot('09-gespeichert');
    await page.locator('[data-key="celebrate"]').click({timeout: 3000}).catch(() => {});

    // large text (200 %)
    await k('nav-move').click();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await shot('14-grosse-schrift');
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
else console.log('Screenshots in', out);
