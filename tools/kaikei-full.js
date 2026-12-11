/* フル版だけの会計CSV変換。公開版の index.html には入れない。
   収入は「取り込んだCSV」か「keeperの配達記録」の一方だけ。quests は使わない。

   仕様の出典（2026-12確認）:
   - freee「取引・口座振替のインポート」: 収支区分・発生日・勘定科目・税区分・金額が必須。
     金額は税込。内税なら税額は空欄可。決済3列が空なら未決済。文字コードはUTF-8（BOM付き）。
     見出しは指定の21列。22列目は公式サンプルに無いので足していない。
     ヘルプの表はメモタグを短く書くが、ここは指定どおり長い見出しを使う。
   - マネーフォワード クラウド確定申告「仕訳帳」インポート（ヘルプ更新 2026-07-09）:
     A〜AAの27列順は公式の項目リスト。借方税額・貸方税額は0か空欄。
     文字コードは公式ページに無いので要確認。UTF-8（BOM付き）とShift-JISの両方を出す。
   - やよいの青色申告オンライン「インポートデータの記述形式」: 27列。取引先名はZとAA。
     見出しなし。Shift-JIS。金額はマイナス不可。識別フラグ2000。
     税区分は「インポートデータの税区分」（課税売上込10%、課対仕入込10%）。
     公式が「取り込まない」とした列（タイプを含む）は空欄。0は入れない。
   - タックスナップ: 独自CSVは非公開。freee形式で書き出す。要・実機確認。
   - Uber Eats: 公式の列名一覧は無い。暫定。
*/
const KAIKEI_FIELDS = [['date', '日付'], ['amount', '金額'], ['direction', '収入/支出'], ['account_title', '勘定科目'], ['tax_category', '税区分'], ['description', '摘要'], ['counterparty', '取引先']];
const FREEE_HEADER = ['収支区分', '管理番号', '発生日', '決済期日', '取引先コード', '取引先', '勘定科目', '税区分', '金額', '税計算区分', '税額', '備考', '品目', '部門', 'メモタグ（複数指定可、カンマ区切り）', 'セグメント1', 'セグメント2', 'セグメント3', '決済日', '決済口座', '決済金額'];
const MF_HEADER = ['取引No', '取引日', '借方勘定科目', '借方補助科目', '借方部門', '借方取引先', '借方税区分', '借方インボイス', '借方金額(円)', '借方税額', '貸方勘定科目', '貸方補助科目', '貸方部門', '貸方取引先', '貸方税区分', '貸方インボイス', '貸方金額(円)', '貸方税額', '摘要', '仕訳メモ', 'タグ', 'MF仕訳タイプ', '決算整理仕訳', '作成日時', '作成者', '最終更新日時', '最終更新者'];
const KAIKEI_TAX = [
  { id: 'sales10', label: '課税売上10%', freee: '課税売上10%', mf: '課税売上10%', yayoi: '課税売上込10%' },
  { id: 'sales8k', label: '課税売上8%（軽）', freee: '課税売上8%（軽）', mf: '課税売上8%（軽）', yayoi: '課税売上込 軽減8%' },
  { id: 'purchase10', label: '課対仕入10%', freee: '課対仕入10%', mf: '課対仕入10%', yayoi: '課対仕入込10%' },
  { id: 'purchase8k', label: '課対仕入8%（軽）', freee: '課対仕入8%（軽）', mf: '課対仕入8%（軽）', yayoi: '課対仕入込 軽減8%' },
  { id: 'exempt', label: '対象外', freee: '対象外', mf: '対象外', yayoi: '対象外' }
];
const KAIKEI_EXEMPT = { '租税公課': 1, '損害保険料': 1, '給料賃金': 1, '減価償却費': 1, '利子割引料': 1, '貸倒金': 1 };
const KAIKEI_LEGACY = '<button type="button" class="btn block" data-action="export-keiri">freee・弥生向けCSV</button><p class="muted small">列は、freeeの取引（収支区分・発生日・勘定科目・金額・備考）と、弥生で割り当てやすい借方・貸方を同じファイルに入れています。税区分は空欄です。決算書、仕訳帳、減価償却、銀行CSVの画面は出していません。保存済みのデータは消していません。</p>';

function kaikeiAlias(name, weight) { return { name: name, weight: weight }; }
function kaikeiGenericAliases() {
  return {
    date: [kaikeiAlias('日付', 80), kaikeiAlias('発生日', 80), kaikeiAlias('取引日', 70), kaikeiAlias('年月日', 60), kaikeiAlias('ご利用日', 60), kaikeiAlias('date', 50), kaikeiAlias('datetime', 40)],
    amount: [kaikeiAlias('税込金額', 90), kaikeiAlias('金額', 80), kaikeiAlias('合計金額', 70), kaikeiAlias('合計', 40), kaikeiAlias('amount', 50), kaikeiAlias('total', 30)],
    direction: [kaikeiAlias('収支区分', 90), kaikeiAlias('入出金', 50), kaikeiAlias('収支', 40)],
    account_title: [kaikeiAlias('勘定科目', 90), kaikeiAlias('科目', 40)],
    tax_category: [kaikeiAlias('税区分', 90), kaikeiAlias('消費税区分', 80)],
    description: [kaikeiAlias('摘要', 80), kaikeiAlias('備考', 50), kaikeiAlias('内容', 40), kaikeiAlias('description', 40), kaikeiAlias('メモ', 20)],
    counterparty: [kaikeiAlias('取引先名', 90), kaikeiAlias('取引先', 80), kaikeiAlias('相手先', 70), kaikeiAlias('店舗名', 50), kaikeiAlias('店名', 40)]
  };
}
function kaikeiUberAliases() {
  const table = {
    date: [kaikeiAlias('日付', 80), kaikeiAlias('日時', 70), kaikeiAlias('date', 60), kaikeiAlias('取引日', 50), kaikeiAlias('request time', 50), kaikeiAlias('dropoff time', 40)],
    amount: [kaikeiAlias('paid to you', 100), kaikeiAlias('payout', 80), kaikeiAlias('net payout', 80), kaikeiAlias('合計金額', 90), kaikeiAlias('受取額', 80), kaikeiAlias('お支払い額', 80), kaikeiAlias('合計', 70), kaikeiAlias('total earnings', 70), kaikeiAlias('total', 40), kaikeiAlias('fare', 15), kaikeiAlias('料金', 15), kaikeiAlias('tip', 8), kaikeiAlias('チップ', 8)],
    direction: kaikeiGenericAliases().direction,
    account_title: kaikeiGenericAliases().account_title,
    tax_category: kaikeiGenericAliases().tax_category,
    description: [kaikeiAlias('trip id', 100), kaikeiAlias('trip uuid', 90), kaikeiAlias('注文id', 80), kaikeiAlias('配達id', 70), kaikeiAlias('摘要', 40), kaikeiAlias('description', 30)],
    counterparty: [kaikeiAlias('store', 70), kaikeiAlias('restaurant', 60), kaikeiAlias('店舗', 60), kaikeiAlias('店名', 60), kaikeiAlias('取引先', 50)]
  };
  if (typeof UBER_ALIASES !== 'undefined') {
    UBER_ALIASES.date.forEach((name) => table.date.push(kaikeiAlias(name, 55)));
    UBER_ALIASES.total.forEach((name) => table.amount.push(kaikeiAlias(name, 65)));
    UBER_ALIASES.tripId.forEach((name) => table.description.push(kaikeiAlias(name, 85)));
    UBER_ALIASES.store.forEach((name) => table.counterparty.push(kaikeiAlias(name, 55)));
  }
  return table;
}
function kaikeiPresets() {
  // 出前館・Wolt・menu・クラウドワークスは、この配列に同じ形で足す。
  return [
    { id: 'none', name: 'プリセットなし', provisional: false, note: '列名から汎用の対応を推定します。違っていたら直してください。', fixed: { direction: '支出', account_title: '雑費', counterparty: '', description: '' } },
    { id: 'uber-eats', name: 'Uber Eats', provisional: true, note: '暫定（要・実物CSV確認）。Uberの支払い明細に公式の列名一覧はありません。Trip ID など、よくある見出しからの推定です。実物のCSVで列を直してください。', fixed: { direction: '収入', account_title: '売上', counterparty: 'Uber', description: '' } }
  ];
}
function kaikeiPreset(id) {
  return kaikeiPresets().find((item) => item.id === id) || kaikeiPresets()[0];
}
function kaikeiAliasTable(presetId) {
  if (presetId === 'uber-eats') return kaikeiUberAliases();
  return kaikeiGenericAliases();
}
function kaikeiMatchField(header, list) {
  const n = normHeader(header);
  let best = 0;
  list.forEach((item) => {
    const an = normHeader(item.name);
    if (!an) return;
    let score = 0;
    if (n === an) score = 1000 + item.weight + an.length;
    else if (an.length >= 3 && n.includes(an)) score = item.weight + an.length;
    if (score > best) best = score;
  });
  return best;
}
function kaikeiGuessMap(headers, aliases) {
  const fields = Object.keys(aliases);
  const map = {};
  fields.forEach((field) => { map[field] = -1; });
  const cands = [];
  headers.forEach((header, index) => {
    fields.forEach((field) => {
      const score = kaikeiMatchField(header, aliases[field]);
      if (score > 0) cands.push({ field: field, index: index, score: score });
    });
  });
  cands.sort((a, b) => b.score - a.score);
  const used = {};
  cands.forEach((cand) => {
    if (map[cand.field] >= 0 || used[cand.index]) return;
    map[cand.field] = cand.index;
    used[cand.index] = true;
  });
  return map;
}
function kaikeiHeaderScore(cells, aliases) {
  const seen = {};
  let score = 0;
  cells.forEach((cell) => {
    let bestField = '';
    let best = 0;
    Object.keys(aliases).forEach((field) => {
      const hit = kaikeiMatchField(cell, aliases[field]);
      if (hit > best) { best = hit; bestField = field; }
    });
    if (bestField && !seen[bestField]) { seen[bestField] = true; score += best; }
  });
  if (seen.date) score += 500;
  if (seen.amount) score += 500;
  return score;
}
function kaikeiAnalyze(text, fileName, presetId) {
  const rows = parseCsvText(text);
  const aliases = kaikeiAliasTable(presetId);
  let headerAt = -1;
  let best = 0;
  rows.slice(0, 40).forEach((cells, index) => {
    const score = kaikeiHeaderScore(cells, aliases);
    if (score > best) { best = score; headerAt = index; }
  });
  const preset = kaikeiPreset(presetId);
  const fixed = { direction: preset.fixed.direction, account_title: preset.fixed.account_title, counterparty: preset.fixed.counterparty, description: preset.fixed.description };
  if (headerAt < 0 || best < 400) return { fileName: fileName, headers: [], dataRows: [], map: kaikeiGuessMap([], aliases), score: best, presetId: presetId, fixed: fixed, text: text };
  const headers = rows[headerAt].map((cell) => String(cell).trim());
  return { fileName: fileName, headers: headers, dataRows: rows.slice(headerAt + 1), map: kaikeiGuessMap(headers, aliases), score: best, presetId: presetId, fixed: fixed, text: text };
}
function kaikeiDecodeBuffer(buf, fileName, presetId) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  let sjis = utf8;
  try { sjis = new TextDecoder('shift_jis').decode(bytes); } catch (err) { sjis = utf8; }
  const a = kaikeiAnalyze(utf8, fileName, presetId);
  const b = kaikeiAnalyze(sjis, fileName, presetId);
  const bad = (value) => (String(value).match(/\uFFFD/g) || []).length;
  const as = a.score - bad(utf8) * 30;
  const bs = b.score - bad(sjis) * 30;
  const best = bs > as ? b : a;
  best.encoding = bs > as ? 'shift_jis' : 'utf-8';
  return best;
}
function kaikeiReadDirection(raw, fallback) {
  const s = String(raw || '').trim();
  if (!s) return fallback === '収入' ? '収入' : '支出';
  if (/収入|入金|売上/.test(s) && !/支出/.test(s)) return '収入';
  if (/^income$/i.test(s) || /^credit$/i.test(s)) return '収入';
  if (/支出|出金|支払/.test(s)) return '支出';
  if (/^expense$/i.test(s) || /^debit$/i.test(s)) return '支出';
  return fallback === '収入' ? '収入' : '支出';
}
function kaikeiDraftRows(draft) {
  const fixed = draft.fixed || {};
  return draft.dataRows.map((cells, index) => {
    const when = parseUberWhen(draft.map.date >= 0 ? cells[draft.map.date] : '');
    let amount = draft.map.amount >= 0 ? parseMoneyCell(cells[draft.map.amount]) : null;
    let direction = draft.map.direction >= 0 ? kaikeiReadDirection(cells[draft.map.direction], fixed.direction) : kaikeiReadDirection('', fixed.direction);
    if (amount != null && amount < 0) {
      direction = direction === '収入' ? '支出' : '収入';
      amount = Math.abs(amount);
    }
    const account = (draft.map.account_title >= 0 ? String(cells[draft.map.account_title] || '').trim() : (fixed.account_title || '')) || (direction === '収入' ? '売上' : '雑費');
    const description = draft.map.description >= 0 ? String(cells[draft.map.description] || '').trim() : (fixed.description || '');
    const counterparty = draft.map.counterparty >= 0 ? String(cells[draft.map.counterparty] || '').trim() : (fixed.counterparty || '');
    const taxRaw = draft.map.tax_category >= 0 ? String(cells[draft.map.tax_category] || '').trim() : '';
    let status = 'ok';
    if (!when.date) status = 'nodate';
    else if (amount == null) status = 'bad';
    else if (!amount) status = 'empty';
    return { id: 'csv-' + index, date: when.date, amount: amount == null ? 0 : Math.abs(Math.round(amount)), direction: direction, account_title: account, tax_category: taxRaw, description: description, counterparty: counterparty, source: 'CSV', status: status };
  });
}
function kaikeiEnsure() {
  if (ui.kaikeiReady) return;
  ui.kaikeiReady = true;
  ui.kaikeiIncome = 'shifts';
  ui.kaikeiCsvOut = true;
  ui.kaikeiUseExp = true;
  ui.kaikeiUseLog = true;
  ui.kaikeiUseTxOut = true;
  ui.kaikeiUseTxIn = false;
  ui.kaikeiUseDep = false;
  ui.kaikeiPreset = 'uber-eats';
  ui.kaikeiDraft = null;
  ui.kaikeiStep = 'source';
  ui.kaikeiFormat = 'freee';
  ui.kaikeiMfEnc = 'utf8';
  ui.kaikeiTaxIn = 'sales10';
  ui.kaikeiTaxOut = 'purchase10';
  ui.kaikeiInvoice = '';
  ui.kaikeiYear = 0;
  ui.kaikeiTaxById = {};
}
function kaikeiYear() {
  if (ui.kaikeiYear) return String(ui.kaikeiYear);
  if (ui.summaryYear) return String(ui.summaryYear);
  return String(new Date().getFullYear());
}
function kaikeiKeeperLines(year) {
  // quests（クエスト）は会計に使わない。bookLines もクエストを集計しない。
  if (typeof bookLines !== 'function') return [];
  return bookLines(Number(year));
}
function kaikeiFromKeeper(line) {
  const direction = line.direction === 'income' ? '収入' : '支出';
  return {
    id: 'k-' + line.id,
    date: line.date,
    amount: Math.abs(Math.round(line.businessYen)),
    direction: direction,
    account_title: line.account || (direction === '収入' ? '売上' : '雑費'),
    tax_category: '',
    description: line.description || '',
    counterparty: line.source === '配達' ? String(line.description || '').replace(/（チップ含む）$/, '') : '',
    source: line.source,
    status: 'ok'
  };
}
function kaikeiBuildRows() {
  kaikeiEnsure();
  const year = kaikeiYear();
  const from = year + '-01-01';
  const to = year + '-12-31';
  const rows = [];
  const dropped = { csvIncome: 0, csvExpense: 0, shiftIncome: 0, year: 0 };
  if (ui.kaikeiDraft && ui.kaikeiDraft.headers && ui.kaikeiDraft.headers.length) {
    kaikeiDraftRows(ui.kaikeiDraft).forEach((row) => {
      if (row.status !== 'ok') return;
      if (row.date < from || row.date > to) { dropped.year += 1; return; }
      if (row.direction === '収入') {
        if (ui.kaikeiIncome !== 'csv') { dropped.csvIncome += 1; return; }
      } else if (!ui.kaikeiCsvOut) { dropped.csvExpense += 1; return; }
      rows.push(row);
    });
  }
  kaikeiKeeperLines(year).forEach((line) => {
    if (!(line.businessYen > 0)) return;
    if (line.direction === 'income' && line.source === '配達') {
      if (ui.kaikeiIncome !== 'shifts') { dropped.shiftIncome += 1; return; }
      rows.push(kaikeiFromKeeper(line));
      return;
    }
    if (line.direction === 'income' && line.source === '手入力') {
      if (!ui.kaikeiUseTxIn) return;
      rows.push(kaikeiFromKeeper(line));
      return;
    }
    if (line.direction !== 'expense') return;
    if ((line.source === '燃料' || line.source === '経費') && !ui.kaikeiUseExp) return;
    if (line.source === '整備' && !ui.kaikeiUseLog) return;
    if (line.source === '手入力' && !ui.kaikeiUseTxOut) return;
    if (line.source === '償却' && !ui.kaikeiUseDep) return;
    if (line.source !== '燃料' && line.source !== '経費' && line.source !== '整備' && line.source !== '手入力' && line.source !== '償却') return;
    rows.push(kaikeiFromKeeper(line));
  });
  rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.description).localeCompare(String(b.description)));
  return { rows: rows, dropped: dropped };
}
function kaikeiTaxByName(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const hit = KAIKEI_TAX.find((item) => item.freee === s || item.mf === s || item.yayoi === s || item.label === s || item.id === s);
  return hit ? hit.id : '';
}
function kaikeiTaxId(row) {
  if (ui.kaikeiTaxById && ui.kaikeiTaxById[row.id]) return ui.kaikeiTaxById[row.id];
  const named = kaikeiTaxByName(row.tax_category);
  if (named) return named;
  if (row.direction === '収入') return ui.kaikeiTaxIn || 'sales10';
  if (KAIKEI_EXEMPT[row.account_title]) return 'exempt';
  return ui.kaikeiTaxOut || 'purchase10';
}
function kaikeiTaxOf(id) {
  return KAIKEI_TAX.find((item) => item.id === id) || KAIKEI_TAX[0];
}
function kaikeiYmd(iso, pad) {
  const parts = String(iso || '').split('-');
  const y = parts[0] || '';
  const m = pad ? parts[1] : String(Number(parts[1]));
  const d = pad ? parts[2] : String(Number(parts[2]));
  return y + '/' + m + '/' + d;
}
function kaikeiClip(value, max) {
  const chars = Array.from(String(value ?? ''));
  if (chars.length <= max) return chars.join('');
  return chars.slice(0, max).join('');
}
function kaikeiCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}
function kaikeiLinesToText(lines, bom) {
  const body = lines.map((row) => row.map(kaikeiCell).join(',')).join('\r\n') + '\r\n';
  return (bom ? '\uFEFF' : '') + body;
}
function kaikeiYayoiCell(value, maxLen) {
  let s = String(value ?? '').replace(/[,"\r\n]/g, ' ').replace(/\s+/g, ' ').trim();
  s = kaikeiClip(s, maxLen);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function kaikeiSides(row) {
  const tax = kaikeiTaxOf(kaikeiTaxId(row));
  const partner = row.counterparty || '';
  if (row.direction === '収入') {
    return { debitAccount: '現金', debitTax: null, debitPartner: '', creditAccount: row.account_title || '売上', creditTax: tax, creditPartner: partner, debitCash: true, creditCash: false };
  }
  return { debitAccount: row.account_title || '雑費', debitTax: tax, debitPartner: partner, creditAccount: '現金', creditTax: null, creditPartner: '', debitCash: false, creditCash: true };
}
function kaikeiInvoiceOn(row) {
  return ui.kaikeiInvoice === 'qualified' && String(kaikeiTaxId(row)).indexOf('purchase') === 0;
}
function kaikeiFreeeLines(rows) {
  const lines = [FREEE_HEADER.slice()];
  rows.forEach((row) => {
    const tax = kaikeiTaxOf(kaikeiTaxId(row));
    const taxable = tax.id !== 'exempt';
    lines.push([row.direction, '', kaikeiYmd(row.date, false), '', '', row.counterparty || '', row.account_title, tax.freee, String(row.amount), taxable ? '内税' : '', '', row.description || '', '', '', '', '', '', '', '', '', '']);
  });
  return lines;
}
function kaikeiMfLines(rows) {
  const lines = [MF_HEADER.slice()];
  rows.forEach((row, index) => {
    const sides = kaikeiSides(row);
    const qualified = kaikeiInvoiceOn(row);
    const debitTax = sides.debitCash ? '対象外' : sides.debitTax.mf;
    const creditTax = sides.creditCash ? '対象外' : sides.creditTax.mf;
    const debitInvoice = !sides.debitCash && qualified ? '適格' : '';
    const creditInvoice = !sides.creditCash && qualified ? '適格' : '';
    lines.push([
      String(index + 1), kaikeiYmd(row.date, true),
      sides.debitAccount, '', '', sides.debitPartner, debitTax, debitInvoice, String(row.amount), '',
      sides.creditAccount, '', '', sides.creditPartner, creditTax, creditInvoice, String(row.amount), '',
      kaikeiClip(row.description || '', 200), '', '', '', '', '', '', '', ''
    ]);
  });
  return lines;
}
function kaikeiYayoiLines(rows) {
  return rows.map((row) => {
    const sides = kaikeiSides(row);
    const qualified = kaikeiInvoiceOn(row);
    let debitTax = sides.debitCash ? '対象外' : sides.debitTax.yayoi;
    let creditTax = sides.creditCash ? '対象外' : sides.creditTax.yayoi;
    if (!sides.debitCash && qualified) debitTax += '適格';
    if (!sides.creditCash && qualified) creditTax += '適格';
    return [
      '2000', '', '', kaikeiYmd(row.date, false),
      kaikeiYayoiCell(sides.debitAccount, 10), '', '', kaikeiYayoiCell(debitTax, 40), String(row.amount), '',
      kaikeiYayoiCell(sides.creditAccount, 10), '', '', kaikeiYayoiCell(creditTax, 40), String(row.amount), '',
      kaikeiYayoiCell(row.description || '', 30),
      '', '', '', '', '', '', '', '',
      kaikeiYayoiCell(sides.debitPartner, 15), kaikeiYayoiCell(sides.creditPartner, 15)
    ];
  });
}
function kaikeiFormatText(format, rows, bom) {
  const logical = format === 'taxsnap' ? 'freee' : format;
  if (logical === 'yayoi') return kaikeiYayoiLines(rows).map((row) => row.join(',')).join('\r\n') + (rows.length ? '\r\n' : '');
  if (logical === 'mf') return kaikeiLinesToText(kaikeiMfLines(rows), !!bom);
  return kaikeiLinesToText(kaikeiFreeeLines(rows), !!bom);
}
function kaikeiSjisLoad() {
  if (kaikeiSjisLoad.cp) return;
  const raw = Uint8Array.from(atob(KAIKEI_SJIS_B64), (ch) => ch.charCodeAt(0));
  const n = raw.length / 4;
  const cp = new Uint16Array(n);
  const code = new Uint16Array(n);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  for (let i = 0; i < n; i++) {
    cp[i] = view.getUint16(i * 4, false);
    code[i] = view.getUint16(i * 4 + 2, false);
  }
  kaikeiSjisLoad.cp = cp;
  kaikeiSjisLoad.code = code;
}
function kaikeiSjisFind(cp) {
  kaikeiSjisLoad();
  let lo = 0;
  let hi = kaikeiSjisLoad.cp.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const value = kaikeiSjisLoad.cp[mid];
    if (value === cp) return kaikeiSjisLoad.code[mid];
    if (value < cp) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
function kaikeiEncodeSjis(str) {
  const s = String(str).replace(/\u301C/g, '\uFF5E').replace(/\u2212/g, '\uFF0D').replace(/\u2014/g, '\u2015').replace(/\u00A5/g, '\uFFE5');
  const out = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp <= 0x7F) { out.push(cp); continue; }
    const code = cp > 0xFFFF ? -1 : kaikeiSjisFind(cp);
    if (code < 0) { out.push(0x3F); continue; }
    if (code <= 0xFF) out.push(code);
    else { out.push(code >> 8, code & 0xFF); }
  }
  return Uint8Array.from(out);
}
function kaikeiFilename(format, year) {
  if (format === 'taxsnap') return 'delivenue-keeper-taxsnap-freee-' + year + '.csv';
  if (format === 'mf') return 'delivenue-keeper-mf-' + year + '-' + (ui.kaikeiMfEnc === 'shift_jis' ? 'sjis' : 'utf8') + '.csv';
  if (format === 'yayoi') return 'delivenue-keeper-yayoi-' + year + '.csv';
  return 'delivenue-keeper-freee-' + year + '.csv';
}
function kaikeiOutputEncoding(format) {
  if (format === 'yayoi') return 'shift_jis';
  if (format === 'mf' && ui.kaikeiMfEnc === 'shift_jis') return 'shift_jis';
  return 'utf-8';
}

function kaikeiChoice(action, value, current, label) {
  const on = value === current;
  return '<button type="button" class="btn block' + (on ? ' primary' : '') + '" data-action="' + action + '" data-value="' + esc(value) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>';
}
function kaikeiCheck(flag, on, label) {
  return '<label class="checkline"><input type="checkbox" class="kaikei-flag" data-flag="' + flag + '"' + (on ? ' checked' : '') + '> ' + label + '</label>';
}
function kaikeiYearField() {
  const current = kaikeiYear();
  const years = new Set([current, String(new Date().getFullYear())]);
  if (typeof state !== 'undefined' && state) {
    ['logs', 'shifts', 'expenses', 'transactions', 'assets'].forEach((key) => {
      (state[key] || []).forEach((row) => { if (row && row.date) years.add(String(row.date).slice(0, 4)); });
    });
  }
  const opts = [...years].sort().map((year) => '<option value="' + year + '"' + (year === current ? ' selected' : '') + '>' + year + '年</option>').join('');
  return '<label class="field">年<select id="kaikei-year">' + opts + '</select></label>';
}
function kaikeiIncomeRadios() {
  const mode = ui.kaikeiIncome === 'csv' ? 'csv' : 'shifts';
  return '<p class="map-note">収入は、取り込んだCSVか、keeperの配達記録の、どちらか一方だけです。両方出すと売上が二重になります。</p><label class="checkline"><input type="radio" name="kaikei-income" value="csv"' + (mode === 'csv' ? ' checked' : '') + '> 取り込んだCSVの収入</label><label class="checkline"><input type="radio" name="kaikei-income" value="shifts"' + (mode === 'shifts' ? ' checked' : '') + '> keeperの配達記録</label>';
}
function kaikeiSourceHtml() {
  const preset = kaikeiPreset(ui.kaikeiPreset);
  const presets = kaikeiPresets().map((item) => '<option value="' + esc(item.id) + '"' + (item.id === preset.id ? ' selected' : '') + '>' + esc(item.name) + (item.provisional ? '（暫定）' : '') + '</option>').join('');
  const fileNote = ui.kaikeiDraft && ui.kaikeiDraft.headers && ui.kaikeiDraft.headers.length ? '<p class="muted small">読み込み中: ' + esc(ui.kaikeiDraft.fileName) + '（' + esc(ui.kaikeiDraft.encoding === 'shift_jis' ? 'Shift-JIS' : 'UTF-8') + '）</p><button type="button" class="btn block" data-action="kaikei-step" data-value="map">列の対応を確認</button><button type="button" class="btn ghost block" data-action="kaikei-clear">このCSVを外す</button>' : '<p class="muted small">まだCSVはありません。keeperの記録だけでも書き出せます。</p>';
  const uberShifts = (typeof state !== 'undefined' && state && state.shifts) ? state.shifts.filter((row) => row.uberKey).length : 0;
  const uberNote = uberShifts ? '<p class="muted small">この端末の配達には、Uber明細から入れた行が ' + uberShifts + ' 件あります。その収入と、同じCSVの収入を両方出すと二重になります。</p>' : '';
  return '<section class="stack" id="kaikei-root"><h2>会計CSV変換</h2><p class="muted small">売上と経費を、会計ソフトへ入れるCSVにします。クエストは使いません。金額は事業割合を掛けたあとです。保存済みの記録は消しません。</p>' + kaikeiIncomeRadios() + uberNote + kaikeiYearField() + '<h3>一緒に出す経費</h3>' + kaikeiCheck('csvout', ui.kaikeiCsvOut, '取り込んだCSVの支出') + kaikeiCheck('exp', ui.kaikeiUseExp, '経費（燃料・その他）') + kaikeiCheck('log', ui.kaikeiUseLog, '整備の金額') + kaikeiCheck('txout', ui.kaikeiUseTxOut, '手入力の支出') + kaikeiCheck('txin', ui.kaikeiUseTxIn, '手入力の収入（配達と重なると二重）') + kaikeiCheck('dep', ui.kaikeiUseDep, '固定資産の償却（定額法の覚え）') + '<p class="muted small">CSVの支出と、keeperの経費を同時に出すと、同じ支払いが二重になることがあります。Uberの明細は収入だけなので、経費はkeeper側で足せます。</p><p class="muted small">償却は、このアプリの定額法の覚えです。申告の償却額とは限りません。</p><label class="field">プリセット<select id="kaikei-preset">' + presets + '</select></label>' + (preset.provisional ? '<p class="map-note"><span class="badge">暫定</span> ' + esc(preset.note) + '</p>' : '<p class="muted small">' + esc(preset.note) + '</p>') + '<button type="button" class="btn primary block" data-action="kaikei-pick">売上・経費CSVを選ぶ</button><input id="kaikei-file" type="file" accept=".csv,text/csv,text/plain" hidden>' + fileNote + '<button type="button" class="btn block" data-action="kaikei-step" data-value="out">出力の形式へ</button></section>';
}
function kaikeiMapHtml() {
  const draft = ui.kaikeiDraft;
  if (!draft || !draft.headers || !draft.headers.length) return kaikeiSourceHtml();
  const preset = kaikeiPreset(draft.presetId || ui.kaikeiPreset);
  const options = (field) => '<option value="-1"' + (draft.map[field] < 0 ? ' selected' : '') + '>列を使わない</option>' + draft.headers.map((name, index) => '<option value="' + index + '"' + (draft.map[field] === index ? ' selected' : '') + '>' + esc(name || ('列' + (index + 1))) + '</option>').join('');
  const maps = KAIKEI_FIELDS.map(([field, label]) => '<label class="field">' + label + '<select class="kaikei-map" data-field="' + field + '">' + options(field) + '</select></label>').join('');
  const fixed = draft.fixed || {};
  const fixedDirection = '<label class="field">収入/支出（列が無いとき）<select class="kaikei-fixed" data-field="direction"><option value="収入"' + (fixed.direction === '収入' ? ' selected' : '') + '>収入</option><option value="支出"' + (fixed.direction !== '収入' ? ' selected' : '') + '>支出</option></select></label>';
  const fixedAccount = draft.map.account_title < 0 ? '<label class="field">勘定科目（列が無いとき）<input class="kaikei-fixed" data-field="account_title" value="' + esc(fixed.account_title || '') + '"></label>' : '';
  const fixedParty = draft.map.counterparty < 0 ? '<label class="field">取引先（列が無いとき）<input class="kaikei-fixed" data-field="counterparty" value="' + esc(fixed.counterparty || '') + '"></label>' : '';
  const fixedDesc = draft.map.description < 0 ? '<label class="field">摘要（列が無いとき）<input class="kaikei-fixed" data-field="description" value="' + esc(fixed.description || '') + '"></label>' : '';
  const parsed = kaikeiDraftRows(draft);
  const shown = parsed.slice(0, 20);
  const cards = shown.map((row) => {
    const label = row.status === 'ok' ? '使う' : row.status === 'nodate' ? '日付がないので飛ばす' : row.status === 'bad' ? '金額が読めないので飛ばす' : '空なので飛ばす';
    return '<article class="day-card"><strong>' + esc(row.date ? fmtDate(row.date) : '日付なし') + '</strong><p>' + esc(row.direction) + ' ' + (typeof yen === 'function' ? yen(row.amount) : String(row.amount)) + ' · ' + esc(row.account_title) + '</p><p class="muted small">' + esc(row.counterparty || '') + (row.description ? ' · ' + esc(row.description) : '') + '</p><p class="muted small">' + label + '</p></article>';
  }).join('');
  const more = parsed.length > shown.length ? '<p class="muted small">ほか ' + (parsed.length - shown.length) + ' 件も、この対応のままです。</p>' : '';
  const banner = preset.provisional ? '<p class="map-note"><span class="badge">暫定</span> ' + esc(preset.note) + ' 金額は1列だけです。料金とチップが別の列なら、合計（Paid to you など）を選んでください。</p>' : '';
  return '<section class="stack" id="kaikei-root"><h2>列の対応</h2>' + banner + '<p class="muted small">' + esc(draft.fileName) + '。文字コードは ' + (draft.encoding === 'shift_jis' ? 'Shift-JIS' : 'UTF-8') + ' と判定しました。違っていたら直してください。</p>' + maps + fixedDirection + fixedAccount + fixedParty + fixedDesc + cards + more + '<button type="button" class="btn primary block" data-action="kaikei-step" data-value="out">出力の形式へ</button><button type="button" class="btn ghost block" data-action="kaikei-step" data-value="source">戻る</button></section>';
}
function kaikeiOutHtml() {
  const built = kaikeiBuildRows();
  const rows = built.rows;
  const format = ui.kaikeiFormat || 'freee';
  const text = kaikeiFormatText(format, rows, false);
  const income = rows.filter((row) => row.direction === '収入').length;
  const expense = rows.length - income;
  const drop = built.dropped;
  const dropText = 'CSVの収入で外した ' + drop.csvIncome + ' 件 · 配達の収入で外した ' + drop.shiftIncome + ' 件' + (drop.year ? ' · 年が違うCSV ' + drop.year + ' 件' : '') + (drop.csvExpense ? ' · CSVの支出で外した ' + drop.csvExpense + ' 件' : '');
  const bothExpense = ui.kaikeiDraft && ui.kaikeiCsvOut && rows.some((row) => row.source === 'CSV' && row.direction === '支出') && rows.some((row) => row.direction === '支出' && row.source !== 'CSV');
  const formats = kaikeiChoice('kaikei-format', 'freee', format, 'freee会計') + kaikeiChoice('kaikei-format', 'mf', format, 'マネーフォワードクラウド確定申告') + kaikeiChoice('kaikei-format', 'yayoi', format, 'やよいの青色申告オンライン') + kaikeiChoice('kaikei-format', 'taxsnap', format, 'タックスナップ（freee形式）');
  const mfEnc = format === 'mf' ? '<p class="map-note"><span class="badge">要確認</span> マネーフォワードの文字コードは公式ヘルプに書かれていません。UTF-8（BOM付き）とShift-JISの両方で保存できます。</p>' + kaikeiChoice('kaikei-mfenc', 'utf8', ui.kaikeiMfEnc, 'UTF-8（BOM付き）') + kaikeiChoice('kaikei-mfenc', 'shift_jis', ui.kaikeiMfEnc, 'Shift-JIS') : '';
  const taxOpts = (selected) => KAIKEI_TAX.map((item) => '<option value="' + item.id + '"' + (item.id === selected ? ' selected' : '') + '>' + esc(item.label) + '</option>').join('');
  const notes = '<p class="muted small">freeeは取引インポート21列、UTF-8（BOM付き）。発生日は YYYY/M/D。税計算区分は内税、税額は空欄です。決済日・決済口座・決済金額は空欄なので未決済になります。税区分の文字はfreeeの税区分と揃えてください（要確認）。</p><p class="muted small">マネーフォワードは仕訳インポート27列（A〜AA、2026年7月の公式項目リスト）。1行目の見出しは公式の名前です。借方税額・貸方税額は空欄です。文字コードは要確認。</p><p class="muted small">やよいの青色申告オンラインは弥生インポート形式27列（取引先名はZ列とAA列）。見出しはありません。文字コードはShift-JIS。金額はプラスだけです。識別フラグは2000。税込の名前（課税売上込10%など）です。公式が取り込まない列は空欄です。</p><p class="map-note"><span class="badge">要確認</span> タックスナップはfreee形式で取込（要・実機確認）。独自のCSV仕様は公開されていません。</p>' + (ui.kaikeiPreset === 'uber-eats' || (ui.kaikeiDraft && ui.kaikeiDraft.presetId === 'uber-eats') ? '<p class="map-note"><span class="badge">暫定</span> Uber Eatsの列対応は暫定（要・実物CSV確認）です。</p>' : '');
  const shown = rows.slice(0, 12);
  const cards = shown.map((row) => {
    const taxId = kaikeiTaxId(row);
    return '<article class="day-card stack"><strong>' + esc(typeof fmtDate === 'function' ? fmtDate(row.date) : row.date) + ' ' + esc(row.direction) + '</strong><p>' + esc(row.account_title) + ' · ' + (typeof yen === 'function' ? yen(row.amount) : String(row.amount)) + '</p><p class="muted small">' + esc(row.description || '') + (row.counterparty ? ' · ' + esc(row.counterparty) : '') + ' · ' + esc(row.source) + '</p><label class="field">税区分<select class="kaikei-tax" data-id="' + esc(row.id) + '">' + taxOpts(taxId) + '</select></label></article>';
  }).join('');
  const more = rows.length > shown.length ? '<p class="muted small">ほか ' + (rows.length - shown.length) + ' 件は、収入・支出の既定の税区分です。租税公課・損害保険料・給料賃金・減価償却費・利子割引料・貸倒金は対象外にしています。</p>' : '<p class="muted small">租税公課・損害保険料・給料賃金・減価償却費・利子割引料・貸倒金は、支出の既定が課対仕入でも対象外にしています。</p>';
  const preview = text.split('\r\n').slice(0, 8).join('\n');
  return '<section class="stack" id="kaikei-root"><h2>出力の形式</h2><p>収入 ' + income + ' 件 · 支出 ' + expense + ' 件</p><p class="muted small">' + dropText + '</p>' + kaikeiIncomeRadios() + (ui.kaikeiIncome === 'csv' ? '<p class="map-note">keeperの配達記録の収入は、この書き出しに入れていません。</p>' : '<p class="map-note">取り込んだCSVの収入は、この書き出しに入れていません。</p>') + (ui.kaikeiUseTxIn ? '<p class="map-note">手入力の収入も出します。配達と同じ売上を入れていると二重になります。</p>' : '') + (bothExpense ? '<p class="map-note">CSVの支出と、keeperの経費を両方出しています。同じ支払いが二重になることがあります。</p>' : '') + formats + mfEnc + '<div class="grid-2"><label class="field">収入の税区分<select id="kaikei-tax-in">' + taxOpts(ui.kaikeiTaxIn) + '</select></label><label class="field">支出の税区分<select id="kaikei-tax-out">' + taxOpts(ui.kaikeiTaxOut) + '</select></label></div><label class="field">仕入の請求書区分<select id="kaikei-invoice"><option value=""' + (ui.kaikeiInvoice ? '' : ' selected') + '>空欄（弥生は自動判定。MFは空欄だと適格）</option><option value="qualified"' + (ui.kaikeiInvoice === 'qualified' ? ' selected' : '') + '>適格と書く</option></select></label><p class="muted small">課税事業者として税区分を入れます。freeeのこの形式にインボイスの列はありません。MFのインボイス列を空欄にすると、公式には適格として扱われます。</p>' + notes + cards + more + '<h3>サンプル出力</h3><pre id="kaikei-preview" class="kaikei-pre">' + esc(preview) + '</pre><button type="button" class="btn primary block" data-action="kaikei-download"' + (rows.length ? '' : ' disabled') + '>このCSVを保存</button><button type="button" class="btn ghost block" data-action="kaikei-step" data-value="' + (ui.kaikeiDraft && ui.kaikeiDraft.headers && ui.kaikeiDraft.headers.length ? 'map' : 'source') + '">戻る</button></section>';
}
function kaikeiHtml() {
  kaikeiEnsure();
  if (ui.kaikeiStep === 'map') return kaikeiMapHtml();
  if (ui.kaikeiStep === 'out') return kaikeiOutHtml();
  return kaikeiSourceHtml();
}
async function kaikeiSave(filename, text, encoding) {
  if (encoding === 'shift_jis') {
    const bytes = kaikeiEncodeSjis(text);
    const file = new File([bytes], filename, { type: 'text/csv' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        if (typeof markExported === 'function') markExported();
        return;
      }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'text/csv' }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    if (typeof markExported === 'function') markExported();
    if (typeof toast === 'function') toast('ファイルを保存しました');
    return;
  }
  if (typeof deliverText === 'function') { await deliverText(filename, text, 'text/csv'); return; }
}
function kaikeiFocus() {
  requestAnimationFrame(() => {
    const root = document.getElementById('kaikei-root');
    if (root) root.scrollIntoView({ block: 'start' });
  });
}
function kaikeiOnClick(e) {
  const btn = e.target.closest && e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action || '';
  if (action.indexOf('kaikei-') !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  kaikeiEnsure();
  if (action === 'kaikei-jump') {
    const root = document.getElementById('kaikei-root');
    if (root) root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (action === 'kaikei-pick') {
    const input = document.getElementById('kaikei-file');
    if (input) input.click();
    return;
  }
  if (action === 'kaikei-clear') {
    ui.kaikeiDraft = null;
    ui.kaikeiStep = 'source';
    render({ top: true });
    kaikeiFocus();
    return;
  }
  if (action === 'kaikei-step') {
    ui.kaikeiStep = btn.dataset.value || 'source';
    render({ top: true });
    kaikeiFocus();
    return;
  }
  if (action === 'kaikei-format') {
    ui.kaikeiFormat = btn.dataset.value || 'freee';
    render();
    return;
  }
  if (action === 'kaikei-mfenc') {
    ui.kaikeiMfEnc = btn.dataset.value === 'shift_jis' ? 'shift_jis' : 'utf8';
    render();
    return;
  }
  if (action === 'kaikei-download') {
    const built = kaikeiBuildRows();
    if (!built.rows.length) { if (typeof toast === 'function') toast('出す行がありません'); return; }
    const format = ui.kaikeiFormat || 'freee';
    const encoding = kaikeiOutputEncoding(format);
    const text = kaikeiFormatText(format, built.rows, encoding !== 'shift_jis');
    kaikeiSave(kaikeiFilename(format, kaikeiYear()), text, encoding).catch(() => { if (typeof toast === 'function') toast('保存に失敗しました'); });
  }
}
function kaikeiOnChange(e) {
  const t = e.target;
  if (!t || !t.classList) return;
  const kaikei = t.id && t.id.indexOf('kaikei-') === 0 || t.classList.contains('kaikei-map') || t.classList.contains('kaikei-fixed') || t.classList.contains('kaikei-flag') || t.classList.contains('kaikei-tax') || t.name === 'kaikei-income';
  if (!kaikei) return;
  kaikeiEnsure();
  if (t.id === 'kaikei-file') {
    const file = t.files && t.files[0];
    t.value = '';
    if (!file) return;
    file.arrayBuffer().then((buf) => {
      const draft = kaikeiDecodeBuffer(buf, file.name, ui.kaikeiPreset || 'none');
      if (!draft.headers.length) { if (typeof toast === 'function') toast('日付や金額の列が見つかりません。CSVか確認してください'); return; }
      ui.kaikeiDraft = draft;
      ui.kaikeiStep = 'map';
      render({ top: true });
      kaikeiFocus();
    }).catch(() => { if (typeof toast === 'function') toast('CSVを読めませんでした'); });
    return;
  }
  if (t.name === 'kaikei-income') { ui.kaikeiIncome = t.value === 'csv' ? 'csv' : 'shifts'; render(); return; }
  if (t.classList.contains('kaikei-flag')) {
    const key = { csvout: 'kaikeiCsvOut', exp: 'kaikeiUseExp', log: 'kaikeiUseLog', txout: 'kaikeiUseTxOut', txin: 'kaikeiUseTxIn', dep: 'kaikeiUseDep' }[t.dataset.flag];
    if (key) ui[key] = t.checked;
    render();
    return;
  }
  if (t.id === 'kaikei-preset') {
    ui.kaikeiPreset = t.value || 'none';
    if (ui.kaikeiDraft && ui.kaikeiDraft.text) {
      const encoding = ui.kaikeiDraft.encoding;
      const fileName = ui.kaikeiDraft.fileName;
      const next = kaikeiAnalyze(ui.kaikeiDraft.text, fileName, ui.kaikeiPreset);
      next.encoding = encoding;
      ui.kaikeiDraft = next.headers.length ? next : ui.kaikeiDraft;
    }
    render();
    return;
  }
  if (t.id === 'kaikei-year') { ui.kaikeiYear = t.value; render(); return; }
  if (t.classList.contains('kaikei-map') && ui.kaikeiDraft) {
    ui.kaikeiDraft.map[t.dataset.field] = Number(t.value);
    render();
    return;
  }
  if (t.classList.contains('kaikei-fixed') && ui.kaikeiDraft) {
    if (!ui.kaikeiDraft.fixed) ui.kaikeiDraft.fixed = {};
    ui.kaikeiDraft.fixed[t.dataset.field] = t.value;
    render();
    return;
  }
  if (t.classList.contains('kaikei-tax')) {
    if (!ui.kaikeiTaxById) ui.kaikeiTaxById = {};
    ui.kaikeiTaxById[t.dataset.id] = t.value;
    render();
    return;
  }
  if (t.id === 'kaikei-tax-in') { ui.kaikeiTaxIn = t.value; render(); return; }
  if (t.id === 'kaikei-tax-out') { ui.kaikeiTaxOut = t.value; render(); return; }
  if (t.id === 'kaikei-invoice') { ui.kaikeiInvoice = t.value; render(); return; }
}

if (typeof document !== 'undefined' && typeof plusEnabled === 'function') {
  const booksViewPublic = booksView;
  booksView = function () {
    let html = booksViewPublic();
    if (!plusEnabled()) return html;
    html = html.replace('<h2>経費</h2>', '<h2>経費</h2><button type="button" class="btn block no-print" data-action="kaikei-jump">会計CSV変換</button>');
    const token = KAIKEI_LEGACY + '</section>';
    if (html.indexOf(token) >= 0) return html.replace(token, '</section>' + kaikeiHtml());
    return html + kaikeiHtml();
  };
  document.addEventListener('click', kaikeiOnClick, true);
  document.addEventListener('change', kaikeiOnChange, true);
}
