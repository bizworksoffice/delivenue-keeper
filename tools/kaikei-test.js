const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function extractFunction(source, name) {
  const start = source.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  let i = source.indexOf('{', start);
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error('unclosed ' + name);
}

const helpers = ['normalizeDigits', 'toISO', 'ymd', 'parseUberWhen', 'parseMoneyCell', 'normHeader', 'parseCsvText'].map((name) => extractFunction(html, name)).join('\n');
const code = helpers + '\n' + fs.readFileSync(path.join(__dirname, 'kaikei-sjis.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'kaikei-full.js'), 'utf8');
const context = {
  console: console,
  TextDecoder: TextDecoder,
  TextEncoder: TextEncoder,
  Uint8Array: Uint8Array,
  Uint16Array: Uint16Array,
  DataView: DataView,
  atob: atob,
  bookLines: (year) => [
    { id: 'shift-1', date: year + '-03-02', description: 'Uber Eats（チップ含む）', account: '売上', direction: 'income', businessYen: 9999, source: '配達' },
    { id: 'exp-1', date: year + '-04-01', description: '燃料 スタンド', account: '車両費', direction: 'expense', businessYen: 1500, source: '燃料' },
    { id: 'ins-1', date: year + '-04-02', description: '保険', account: '損害保険料', direction: 'expense', businessYen: 800, source: '手入力' },
    { id: 'quest-1', date: year + '-04-03', description: 'クエスト', account: '売上', direction: 'income', businessYen: 500, source: 'クエスト' }
  ]
};
vm.createContext(context);
vm.runInContext(code, context, { filename: 'kaikei-full.js' });
const ui = {};
context.ui = ui;
vm.runInContext('ui = globalThis.ui;', context);
context.ui = ui;

function run(src) { return vm.runInContext(src, context); }

run('kaikeiEnsure()');
const sample = 'Trip ID,Date,Store,Paid to you\nT-1001,2026/3/2,みほん食堂,2580\nT-1002,2026/3/3,みほん書店,1430\n';
context.sampleBuf = Buffer.from(sample, 'utf8');
const draft = run('kaikeiDecodeBuffer(sampleBuf, "uber-sample.csv", "uber-eats")');
if (draft.encoding !== 'utf-8') throw new Error('encoding ' + draft.encoding);
if (draft.map.date < 0 || draft.map.amount < 0 || draft.map.description < 0 || draft.map.counterparty < 0) {
  throw new Error('uber map incomplete ' + JSON.stringify(draft.map));
}
if (draft.headers[draft.map.amount] !== 'Paid to you') throw new Error('amount column ' + draft.headers[draft.map.amount]);
if (draft.headers[draft.map.description] !== 'Trip ID') throw new Error('description column ' + draft.headers[draft.map.description]);
context.ui.kaikeiDraft = draft;
context.ui.kaikeiIncome = 'csv';
context.ui.kaikeiYear = 2026;
context.ui.kaikeiUseExp = true;
context.ui.kaikeiUseTxOut = true;
context.ui.kaikeiUseTxIn = false;
context.ui.kaikeiTaxIn = 'sales10';
context.ui.kaikeiTaxOut = 'purchase10';
const built = run('kaikeiBuildRows()');
if (built.dropped.shiftIncome !== 1) throw new Error('shift income should be excluded ' + JSON.stringify(built.dropped));
if (built.rows.some((row) => row.source === 'クエスト')) throw new Error('quest leaked');
if (built.rows.filter((row) => row.direction === '収入').length !== 2) throw new Error('income count ' + built.rows.filter((row) => row.direction === '収入').length);
const freee = run('kaikeiFormatText("freee", kaikeiBuildRows().rows, true)');
if (!freee.startsWith('\uFEFF')) throw new Error('freee bom missing');
const freeeBody = freee.slice(1).replace(/\r\n/g, '\n').trim().split('\n');
const header = freeeBody[0];
const expectedHeader = '収支区分,管理番号,発生日,決済期日,取引先コード,取引先,勘定科目,税区分,金額,税計算区分,税額,備考,品目,部門,メモタグ（複数指定可、カンマ区切り）,セグメント1,セグメント2,セグメント3,決済日,決済口座,決済金額';
if (header !== expectedHeader) throw new Error('freee header\n' + header);
if (header.split(',').length !== 21) throw new Error('freee columns ' + header.split(',').length);
const parsed = run('parseCsvText(' + JSON.stringify(freee) + ')');
if (parsed[0].length !== 21) throw new Error('parsed freee width ' + parsed[0].length);
const data = parsed.slice(1);
const sales = data.filter((row) => row[0] === '収入');
if (sales.length !== 2) throw new Error('freee sales ' + sales.length);
if (sales[0][2] !== '2026/3/2' || sales[0][6] !== '売上' || sales[0][7] !== '課税売上10%' || sales[0][8] !== '2580' || sales[0][9] !== '内税' || sales[0][5] !== 'みほん食堂' || sales[0][11] !== 'T-1001') {
  throw new Error('freee row ' + JSON.stringify(sales[0]));
}
if (sales[1][2] !== '2026/3/3' || sales[1][8] !== '1430') throw new Error('freee row2 ' + JSON.stringify(sales[1]));
const fuel = data.find((row) => row[6] === '車両費');
if (!fuel || fuel[0] !== '支出' || fuel[7] !== '課対仕入10%' || fuel[8] !== '1500') throw new Error('fuel ' + JSON.stringify(fuel));
const ins = data.find((row) => row[6] === '損害保険料');
if (!ins || ins[7] !== '対象外' || ins[9] !== '') throw new Error('insurance ' + JSON.stringify(ins));
if (data.some((row) => row[8][0] === '-')) throw new Error('negative amount');

context.ui.kaikeiIncome = 'shifts';
const shiftsOnly = run('kaikeiBuildRows()');
if (shiftsOnly.dropped.csvIncome !== 2) throw new Error('csv income should drop ' + JSON.stringify(shiftsOnly.dropped));
if (shiftsOnly.rows.filter((row) => row.direction === '収入').map((row) => row.amount).join() !== '9999') throw new Error('shift amount');

const mf = run('kaikeiFormatText("mf", kaikeiBuildRows().rows, true)');
const mfRows = run('parseCsvText(' + JSON.stringify(mf) + ')');
if (mfRows[0].length !== 27) throw new Error('mf width ' + mfRows[0].length);
if (mfRows[0].join(',') !== '取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額(円),借方税額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額(円),貸方税額,摘要,仕訳メモ,タグ,MF仕訳タイプ,決算整理仕訳,作成日時,作成者,最終更新日時,最終更新者') {
  throw new Error('mf header ' + mfRows[0].join(','));
}
const mfIncome = mfRows.find((row) => row[2] === '現金' && row[10] === '売上');
if (!mfIncome || mfIncome[1] !== '2026/03/02' || mfIncome[6] !== '対象外' || mfIncome[14] !== '課税売上10%' || mfIncome[8] !== '9999') throw new Error('mf income ' + JSON.stringify(mfIncome));

const yayoi = run('kaikeiFormatText("yayoi", kaikeiBuildRows().rows, false)');
if (yayoi.charCodeAt(0) === 0xFEFF) throw new Error('yayoi has bom');
const yayoiRows = yayoi.trim().split('\r\n').map((line) => line.split(','));
if (yayoiRows[0][0] !== '2000') throw new Error('yayoi flag');
yayoiRows.forEach((row) => { if (row.length !== 27) throw new Error('yayoi width ' + row.length + ' ' + row.join('|')); });
const yayoiIncome = yayoiRows.find((row) => row[10] === '売上');
if (!yayoiIncome || yayoiIncome[3] !== '2026/3/2' || yayoiIncome[4] !== '現金' || yayoiIncome[7] !== '対象外' || yayoiIncome[13] !== '課税売上込10%' || yayoiIncome[26] !== 'Uber Eats') {
  throw new Error('yayoi income ' + JSON.stringify(yayoiIncome));
}
if (yayoiRows.some((row) => row.some((cell) => /^-/.test(cell) && cell !== ''))) throw new Error('yayoi negative');

const taxsnap = run('kaikeiFormatText("taxsnap", kaikeiBuildRows().rows, true)');
if (!taxsnap.startsWith('\uFEFF収支区分,')) throw new Error('taxsnap not freee');

const jp = '日付,金額,摘要,取引先\r\n2026/4/1,1500,ガソリン,みほんSS\r\n';
context.jpBytes = run('kaikeiEncodeSjis(' + JSON.stringify(jp) + ')');
const back = new TextDecoder('shift_jis').decode(context.jpBytes);
if (back !== jp) throw new Error('sjis roundtrip ' + back);
context.ui.kaikeiPreset = 'none';
const sjisDraft = run('kaikeiDecodeBuffer(jpBytes, "expense.csv", "none")');
if (sjisDraft.encoding !== 'shift_jis') throw new Error('sjis detect ' + sjisDraft.encoding + ' score ' + sjisDraft.score);
if (sjisDraft.headers[sjisDraft.map.date] !== '日付' || sjisDraft.headers[sjisDraft.map.amount] !== '金額') throw new Error('sjis map ' + JSON.stringify(sjisDraft.map));

const neg = run('kaikeiAnalyze(' + JSON.stringify('日付,金額\n2026/5/1,-400\n') + ', "neg.csv", "none")');
context.ui.kaikeiDraft = neg;
context.ui.kaikeiIncome = 'csv';
context.ui.kaikeiCsvOut = true;
context.ui.kaikeiUseExp = false;
context.ui.kaikeiUseTxOut = false;
const flipped = run('kaikeiBuildRows().rows');
if (flipped.length !== 1 || flipped[0].direction !== '収入' || flipped[0].amount !== 400) throw new Error('flip ' + JSON.stringify(flipped));

if (html.includes('会計CSV変換')) throw new Error('public index.html must not contain the feature');
const builtHtml = fs.readFileSync(path.join(root, 'full/index.html'), 'utf8');
if (!builtHtml.includes('data-app="full"')) throw new Error('full marker missing');
if (!builtHtml.includes('会計CSV変換')) throw new Error('full ui missing');
if (!builtHtml.includes("const CACHE = 'avenis-techou-full-v33';") && !fs.readFileSync(path.join(root, 'full/sw.js'), 'utf8').includes("const CACHE = 'avenis-techou-full-v33';")) {
  throw new Error('cache version missing');
}
const sw = fs.readFileSync(path.join(root, 'full/sw.js'), 'utf8');
if (!sw.includes("const CACHE = 'avenis-techou-full-v33';")) throw new Error('full sw cache');
if (!sw.includes('./vendor/supabase/supabase.js')) throw new Error('supabase vendor not precached');
const publicSw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
if (!publicSw.includes("const CACHE = 'avenis-techou-v32';")) throw new Error('public sw changed');

console.log('OK');
console.log('--- freee sample ---');
console.log(freeeBody.join('\n'));
