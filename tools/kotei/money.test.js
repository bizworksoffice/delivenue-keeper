const assert = require('assert');
const money = require('./money.js');

assert.deepStrictEqual(money.equivalents(1980, 'month'), { monthly: 1980, yearly: 23760 });
assert.deepStrictEqual(money.equivalents(12000, 'year'), { monthly: 1000, yearly: 12000 });
assert.deepStrictEqual(money.equivalents(10000, 'year'), { monthly: 833, yearly: 10000 });
assert.strictEqual(money.parseYen('１,９８０円').yen, 1980);
assert.strictEqual(money.parseYen('-1').ok, false);

const today = '2026-12-11';
const summary = money.summarize([
  { id: 'a', name: '動画配信', amount: '1980', cycle: 'month', nextDate: '2026-12-20', category: 'fun', usage: 'often', memo: '' },
  { id: 'b', name: '雑誌', amount: '12000', cycle: 'year', nextDate: '2026-12-18', category: 'fun', usage: 'unused', memo: '' },
  { id: 'c', name: 'クラウド', amount: '9800', cycle: 'month', nextDate: '2027-01-20', category: 'work', usage: 'sometimes', memo: '' },
  { id: 'd', name: '昔のアプリ', amount: '500', cycle: 'month', nextDate: '2026-12-01', category: 'other', usage: 'unused', memo: '' }
], today);

assert.strictEqual(summary.monthlyTotal, 1980 + 1000 + 9800 + 500);
assert.strictEqual(summary.yearlyTotal, 1980 * 12 + 12000 + 9800 * 12 + 500 * 12);
assert.strictEqual(summary.unusedMonthly, 1500);
assert.strictEqual(summary.unusedYearly, 18000);
assert.strictEqual(summary.medianMonthly, 1490);
assert.deepStrictEqual(summary.rows.find((row) => row.id === 'b').reviewReasons, ['使ってない']);
assert.ok(summary.rows.find((row) => row.id === 'c').reviewReasons.indexOf('月額が高い') >= 0);
assert.strictEqual(summary.rows.find((row) => row.id === 'a').dateLevel, 'soon');
assert.strictEqual(summary.rows.find((row) => row.id === 'd').dateLevel, 'over');
assert.strictEqual(summary.rows.find((row) => row.id === 'c').dateLevel, 'ok');
assert.strictEqual(money.dateStatus('2026-12-25', today).level, 'soon');
assert.strictEqual(money.dateStatus('2026-12-26', today).level, 'ok');

const ics = money.buildIcs(summary.rows, new Date(Date.UTC(2026, 11, 11, 1, 2, 3)));
assert.strictEqual(ics.count, 4);
assert.ok(ics.text.includes('DTSTART;VALUE=DATE:20261220'));
assert.ok(ics.text.includes('DTEND;VALUE=DATE:20261221'));
assert.ok(ics.text.includes('BEGIN:VALARM'));
assert.ok(ics.text.includes('TRIGGER:-P1D'));
assert.ok(ics.text.includes('ACTION:DISPLAY'));
assert.ok(ics.text.includes('\r\n'));
assert.ok(!/https?:\/\//.test(ics.text));
ics.text.split(/\r\n/).forEach((line) => {
  assert.ok(Buffer.byteLength(line, 'utf8') <= 75, line);
});

const skipped = money.buildIcs([{ id: 'x', name: '日付なし', amount: 100, cycle: 'month', nextDate: '' }]);
assert.strictEqual(skipped.count, 0);

const folded = money.buildIcs([{
  id: 'long',
  name: 'とても長い名前のサブスクリプション',
  amount: 100,
  cycle: 'month',
  nextDate: '2026-12-20',
  usage: 'often',
  memo: 'メモ'.repeat(40)
}]);
folded.text.split(/\r\n/).forEach((line) => {
  assert.ok(Buffer.byteLength(line, 'utf8') <= 75, line);
});
assert.ok(folded.text.includes('SUMMARY:'));

console.log('kotei money ok');
