const assert = require('assert');
const dates = require('./dates.js');

assert.strictEqual(dates.day60('2026-04-01'), '2026-05-30');
assert.strictEqual(dates.diffDays('2026-04-01', '2026-05-30') + 1, 60);
assert.strictEqual(dates.day60('2026-01-01'), '2026-03-01');
assert.strictEqual(dates.diffDays('2026-01-01', '2026-03-01') + 1, 60);
assert.strictEqual(dates.day60('2024-01-01'), '2024-02-29');
assert.strictEqual(dates.diffDays('2024-01-01', '2024-02-29') + 1, 60);
assert.strictEqual(dates.day60('2026-12-31'), '2027-02-28');
assert.strictEqual(dates.diffDays('2026-12-31', '2027-02-28') + 1, 60);
assert.strictEqual(dates.day60('2026-02-31'), null);
assert.strictEqual(dates.parseISODate('2026-02-31'), null);
assert.strictEqual(dates.formatJa('2026-04-01'), '2026年4月1日');

assert.deepStrictEqual(dates.deadlineStatus('2026-05-30', '2026-05-30'), { level: 'soon', days: 0 });
assert.deepStrictEqual(dates.deadlineStatus('2026-05-30', '2026-05-23'), { level: 'soon', days: 7 });
assert.deepStrictEqual(dates.deadlineStatus('2026-05-30', '2026-05-22'), { level: 'ok', days: 8 });
assert.deepStrictEqual(dates.deadlineStatus('2026-05-30', '2026-05-31'), { level: 'over', days: -1 });
assert.strictEqual(dates.SOON_DAYS, 7);

const doc = require('./doc.js');
const empty = doc.model({}, dates);
assert.deepStrictEqual(empty.missingCore, ['発注者名', '受注者名', '業務の内容', '報酬額', '支払期日', '支払方法']);
assert.ok(empty.plain.includes('法令の正確な要件は原典・専門家で確認してください。'));

const filled = doc.model({
  client: 'サンプル商事',
  contractor: '山田花子',
  work: '案内資料の作成',
  reward: '金120,000円（税込）',
  payDate: '2026-12-10',
  payMethod: '銀行振込',
  receivedDate: '2026-10-16'
}, dates);
assert.deepStrictEqual(filled.missingCore, []);
assert.strictEqual(filled.cap, '2026-12-14');
assert.strictEqual(filled.capLabel, '2026年12月14日');
assert.strictEqual(filled.payDateIssue, '');
assert.ok(filled.plain.includes('支払期日: 2026年12月10日'));
assert.ok(filled.plain.includes('受領日を1日目とした60日目（上限の目安）: 2026年12月14日'));

const late = doc.model({
  client: 'サンプル商事',
  contractor: '山田花子',
  work: '案内資料の作成',
  reward: '金120,000円（税込）',
  payDate: '2026-12-20',
  payMethod: '銀行振込',
  receivedDate: '2026-10-16'
}, dates);
assert.ok(late.payDateIssue.includes('2026年12月20日'));
assert.ok(late.payDateIssue.includes('2026年12月14日'));
assert.ok(late.payDateIssue.includes('要確認'));

console.log('meijisho dates ok');
