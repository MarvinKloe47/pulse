// Minimal browser test harness for the Pulse UI. No dependencies.
import {mount} from '../../dist/ui/app.js';
import {createMockStore} from './mock-store.js';
import {createMockEngine} from './mock-engine.js';

const tests = [];
export function test(name, fn) { tests.push({name, fn}); }

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export function assert(cond, msg) { if (!cond) throw new Error(msg ?? 'assertion failed'); }
export function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg ?? 'not equal'}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

/** Mount the app with a fresh mock store. Returns helpers bound to that instance. */
export async function setup(opts = {}) {
  const host = document.querySelector('#host');
  const root = document.createElement('div');
  host.replaceChildren(root);
  const store = createMockStore({latency: 5, scenario: 'figma', mode: 'local', ...opts});
  const ids = [];
  const dispatch = store.dispatch;
  store.dispatch = cmd => { ids.push(cmd); return dispatch(cmd); };
  if (opts.before) await opts.before(store);
  // The engine is created and disposed by the caller (main.js in the app), never by the UI.
  const engine = opts.noEngine ? undefined : createMockEngine({store, ...(opts.engine ?? {})});
  const unmountUi = mount(root, store, engine);
  const unmount = () => { unmountUi(); engine?.dispose(); };
  await settle();
  const $ = sel => root.querySelector(sel);
  const key = k => root.querySelector(`[data-key="${k}"]`);
  const t = {
    root, store, engine, unmount, commands: ids, $, key,
    text: () => root.innerText,
    snap: () => store.read(),
    async click(k) { const el = key(k); assert(el, `missing [data-key=${k}]`); assert(!el.disabled, `disabled: ${k}`); el.click(); await settle(); },
    async type(k, value) {
      const el = key(k); assert(el, `missing [data-key=${k}]`);
      el.value = value; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true}));
    },
    async submit(k = 'sheet-save') { await t.click(k); },
    async keydown(target, keyName, extra = {}) {
      target.dispatchEvent(new KeyboardEvent('keydown', {key: keyName, bubbles: true, cancelable: true, ...extra})); await settle();
    }
  };
  return t;
}
export async function settle(ms = 40) { await sleep(ms); }

export async function runAll(filter) {
  const out = document.querySelector('#out');
  const results = [];
  for (const {name, fn} of tests) {
    if (filter && !name.toLowerCase().includes(filter.toLowerCase())) continue;
    const li = document.createElement('li');
    li.textContent = '… ' + name; out.appendChild(li);
    const started = performance.now();
    try {
      await fn();
      li.textContent = `✔ ${name}`; li.className = 'pass';
      results.push({name, ok: true});
    } catch (e) {
      li.textContent = `✘ ${name} — ${e.message}`; li.className = 'fail';
      results.push({name, ok: false, error: e.message});
    }
    li.title = `${Math.round(performance.now() - started)} ms`;
  }
  document.querySelector('#host').replaceChildren();
  const failed = results.filter(r => !r.ok).length;
  const summary = document.querySelector('#summary');
  summary.textContent = `${results.length - failed}/${results.length} bestanden`;
  summary.className = failed ? 'fail' : 'pass';
  window.__results = {total: results.length, failed, results};
  return window.__results;
}
