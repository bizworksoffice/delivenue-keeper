const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const rootSw = read('sw.js');
const fullSw = read('full/sw.js');
assert.ok(rootSw.includes("const CACHE = 'avenis-techou-v29';"));
assert.ok(fullSw.includes("const CACHE = 'avenis-techou-full-v31';"));

const toolSw = read('tools/sw.js');
assert.ok(toolSw.includes("const CACHE = 'sole-tools-v2';"));
assert.ok(toolSw.includes('./kotei/index.html'));
assert.ok(toolSw.includes('./kotei/money.js'));
assert.ok(!toolSw.includes('avenis-techou'));
assert.ok(toolSw.includes("key.indexOf('sole-tools-') === 0"));

const pages = [
  'tools/index.html',
  'tools/shohizei/index.html',
  'tools/meijisho/index.html',
  'tools/kotei/index.html'
];
const phrases = {
  'tools/shohizei/index.html': [
    '概算です。実際の申告は税理士・税務署で確認してください。',
    '運送業の事業区分は国税庁資料で要確認',
    '2割特例は2026年分で終了',
    '2027年分・2028年分',
    'この納税額は地方消費税を含みます',
    '国税分だけ',
    '要確認'
  ],
  'tools/meijisho/index.html': [
    '法令の正確な要件は原典・専門家で確認してください。',
    '60日以内',
    'できる限り短い期間',
    '要確認',
    '7日以内'
  ],
  'tools/kotei/index.html': [
    '合計は目安です',
    '使ってない',
    '14日以内',
    '口座連携はありません',
    '中央値'
  ]
};

pages.forEach((rel) => {
  const html = read(rel);
  assert.ok(!html.includes('fetch('), rel + ' must not call fetch');
  assert.ok(!html.includes('XMLHttpRequest'), rel);
  const urls = html.match(/https?:\/\/[^"'()\s]+/g) || [];
  urls.forEach((url) => {
    assert.ok(/^https:\/\/(www\.)?(nta\.go\.jp|jftc\.go\.jp)\//.test(url), url);
  });
});

Object.keys(phrases).forEach((rel) => {
  const html = read(rel);
  phrases[rel].forEach((phrase) => assert.ok(html.includes(phrase), rel + ' missing ' + phrase));
});

assert.ok(read('tools/index.html').includes('href="./kotei/"'));

const publicIndex = read('index.html');
assert.ok(!publicIndex.includes('/tools/'), 'public index must not link the new tools');
assert.ok(!publicIndex.includes('tools/shohizei'));

console.log('pages guard ok');
