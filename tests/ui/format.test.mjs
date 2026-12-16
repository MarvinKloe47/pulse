// node --test tests/ui/format.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../../dist/ui/format.js';

test('litres input: comma decimal, whole litres, invalid values (A17)', () => {
  assert.equal(f.parseLitresToMl('2,5'), 2500);
  assert.equal(f.parseLitresToMl('2.5'), 2500);
  assert.equal(f.parseLitresToMl(' 3 '), 3000);
  assert.equal(f.parseLitresToMl('0,25'), 250);
  for (const bad of ['', '-1', '0', '2,5,1', 'abc', '1,2345', '100']) assert.equal(f.parseLitresToMl(bad), null, bad);
});

test('positive whole amounts: rejects empty, negative, decimals, over max', () => {
  assert.equal(f.parsePositiveInt('500', 99999), 500);
  assert.equal(f.parsePositiveInt(' 20 ', 99999), 20);
  for (const bad of ['', '0', '-5', '2,5', '1e3', '100000', 'abc']) assert.equal(f.parsePositiveInt(bad, 99999), null, bad);
  assert.equal(f.parsePositiveInt('1441', 1440), null);
});

test('decimal strings for stock and kg use a dot and at most three decimals', () => {
  assert.equal(f.parseDecimal('10,5'), '10.5');
  assert.equal(f.parseDecimal('1.500'), '1.5');
  assert.equal(f.parseDecimal('34'), '34');
  assert.equal(f.parseDecimal('0', {allowZero: true}), '0');
  assert.equal(f.parseDecimal('0'), null);
  assert.equal(f.parseDecimal('0,5', {integer: true}), null, 'Stückbruch ungültig (A25)');
  assert.equal(f.parseDecimal('1,2345'), null);
  assert.equal(f.parseDecimal('-1'), null);
});

test('pain values: empty is unknown, 0 is a value, 11 is rejected (A08)', () => {
  assert.deepEqual(f.parsePain(''), {ok: true, value: null});
  assert.deepEqual(f.parsePain('0'), {ok: true, value: 0});
  assert.deepEqual(f.parsePain('10'), {ok: true, value: 10});
  assert.equal(f.parsePain('11').ok, false);
  assert.equal(f.parsePain('2,5').ok, false);
});

test('local calendar helpers are DST-safe and Monday-based', () => {
  assert.equal(f.isoWeekday('2026-12-14'), 1);
  assert.equal(f.isoWeekday('2026-12-20'), 7);
  assert.equal(f.mondayOf('2026-12-16'), '2026-12-14');
  assert.equal(f.addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(f.addDays('2026-03-29', 1), '2026-03-30');
  assert.equal(f.addDays('2026-10-25', 1), '2026-10-26');
  assert.equal(f.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(f.parseDay('2026-02-30'), null);
});

test('display: real values stay visible, bar ratio is clamped', () => {
  assert.equal(f.ratio(3000, 2000), 1);
  assert.equal(f.ratio(500, 2000), 0.25);
  assert.equal(f.ratio(500, null), 0);
  assert.equal(f.litres(1500), '1,5 L');
  assert.equal(f.litres(0), '0 L');
  assert.equal(f.num('10.5'), '10,5');
  assert.equal(f.num(null), '—');
});

test('every contract error code has a calm German message', () => {
  for (const code of ['INVALID', 'FUTURE', 'CONFLICT', 'STORAGE', 'CORRUPT', 'EXPIRED', 'STOCK_LOW', 'AUTH', 'NETWORK', 'CONFIG', 'FORBIDDEN'])
    assert.ok(f.ERROR_TEXT[code], code);
  assert.match(f.errorText('WHATEVER'), /Unbekannter Fehler/);
});

test('uuid is RFC 4122 v4 shaped', () => {
  assert.match(f.uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
