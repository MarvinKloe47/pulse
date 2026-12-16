// Runs tests/ui/run.html headless in Chromium (and optionally WebKit) on its own server port.
// Usage: node tests/ui/run-ui.mjs [filter] [--port=5194] [--webkit]
// Never reuses a server on 5174; the port is started and stopped here.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium, webkit} from 'playwright';

const args = process.argv.slice(2);
const port = Number(args.find(a => a.startsWith('--port='))?.slice(7) ?? 5194);
const filter = args.find(a => !a.startsWith('--')) ?? '';
const engines = args.includes('--webkit') ? [['chromium', chromium], ['webkit', webkit]] : [['chromium', chromium]];
const server = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url)), String(port)], {stdio: ['ignore', 'pipe', 'inherit']});
await new Promise(resolve => server.stdout.once('data', resolve));
let failed = 0;
try {
  for (const [name, type] of engines) {
    const browser = await type.launch();
    const page = await browser.newPage({viewport: {width: 390, height: 844}, locale: 'de-DE'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/tests/ui/run.html${filter ? `?only=${encodeURIComponent(filter)}` : ''}`);
    await page.waitForFunction(() => window.__results, null, {timeout: 600000});
    const r = await page.evaluate(() => window.__results);
    for (const x of r.results) console.log(`${x.ok ? '✔' : '✘'} [${name}] ${x.name}${x.ok ? '' : ' — ' + x.error}`);
    console.log(`${name}: ${r.total - r.failed}/${r.total} bestanden`);
    if (errors.length) console.log(`${name} page errors:\n  ${errors.join('\n  ')}`);
    failed += r.failed + errors.length;
    await browser.close();
  }
} finally { server.kill(); }
process.exitCode = failed ? 1 : 0;
