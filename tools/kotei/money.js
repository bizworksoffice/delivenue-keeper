/* 固定費の月換算・年換算と、更新日の iCalendar。通信しない。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KoteiMoney = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_YEN = 10000000000000;
  var SOON_DAYS = 14;
  var CATEGORIES = [
    { id: '', label: '未選択' },
    { id: 'telecom', label: '通信' },
    { id: 'fun', label: '娯楽' },
    { id: 'work', label: '仕事' },
    { id: 'life', label: '生活' },
    { id: 'other', label: 'その他' }
  ];
  var USAGES = [
    { id: 'often', label: 'よく使う' },
    { id: 'sometimes', label: 'たまに' },
    { id: 'unused', label: '使ってない' }
  ];

  function parseYen(value) {
    var text = String(value == null ? '' : value)
      .replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
      .replace(/[，,]/g, '')
      .replace(/円/g, '')
      .replace(/\s/g, '')
      .trim();
    if (text === '') return { ok: false, yen: 0, empty: true, error: '金額を入力してください。' };
    if (!/^\d+$/.test(text)) return { ok: false, yen: 0, empty: false, error: '金額は0以上の整数で入力してください。' };
    var yen = Number(text);
    if (!Number.isSafeInteger(yen) || yen > MAX_YEN) return { ok: false, yen: 0, empty: false, error: '金額が大きすぎます。10兆円以下で入力してください。' };
    return { ok: true, yen: yen, empty: false };
  }

  function formatYen(n) {
    var sign = n < 0 ? '−' : '';
    var text = String(Math.abs(n));
    var grouped = '';
    while (text.length > 3) {
      grouped = ',' + text.slice(-3) + grouped;
      text = text.slice(0, -3);
    }
    return sign + text + grouped + '円';
  }

  function parseISODate(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    var y = Number(iso.slice(0, 4));
    var m = Number(iso.slice(5, 7));
    var d = Number(iso.slice(8, 10));
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function formatISO(dt) {
    var y = dt.getUTCFullYear();
    var m = String(dt.getUTCMonth() + 1);
    var d = String(dt.getUTCDate());
    if (m.length < 2) m = '0' + m;
    if (d.length < 2) d = '0' + d;
    return y + '-' + m + '-' + d;
  }

  function formatJa(iso) {
    var dt = parseISODate(iso);
    if (!dt) return '';
    return dt.getUTCFullYear() + '年' + (dt.getUTCMonth() + 1) + '月' + dt.getUTCDate() + '日';
  }

  function addDays(iso, days) {
    var dt = parseISODate(iso);
    if (!dt || !Number.isInteger(days)) return null;
    dt.setUTCDate(dt.getUTCDate() + days);
    return formatISO(dt);
  }

  function diffDays(fromIso, toIso) {
    var from = parseISODate(fromIso);
    var to = parseISODate(toIso);
    if (!from || !to) return null;
    return Math.round((to.getTime() - from.getTime()) / 86400000);
  }

  function compactDate(iso) {
    return iso ? iso.replace(/-/g, '') : '';
  }

  function categoryLabel(id) {
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i].label;
    return '未選択';
  }

  function usageLabel(id) {
    for (var i = 0; i < USAGES.length; i++) if (USAGES[i].id === id) return USAGES[i].label;
    return '';
  }

  function equivalents(amount, cycle) {
    if (cycle === 'month') return { monthly: amount, yearly: amount * 12 };
    if (cycle === 'year') return { monthly: Math.trunc(amount / 12), yearly: amount };
    return null;
  }

  function median(values) {
    if (!values.length) return null;
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[mid];
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function dateStatus(iso, todayIso) {
    if (!iso) return { level: 'none', days: null };
    var left = diffDays(todayIso, iso);
    if (left == null) return { level: 'none', days: null };
    if (left < 0) return { level: 'over', days: left };
    if (left <= SOON_DAYS) return { level: 'soon', days: left };
    return { level: 'ok', days: left };
  }

  function summarize(items, todayIso) {
    var rows = [];
    var monthlyValues = [];
    items = Array.isArray(items) ? items : [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i] || {};
      var amount = parseYen(item.amount);
      var cycle = item.cycle === 'year' || item.cycle === 'month' ? item.cycle : '';
      var money = amount.ok && cycle ? equivalents(amount.yen, cycle) : null;
      var usage = USAGES.some(function (entry) { return entry.id === item.usage; }) ? item.usage : 'often';
      var category = CATEGORIES.some(function (entry) { return entry.id === item.category; }) ? item.category : '';
      var when = dateStatus(item.nextDate || '', todayIso);
      var row = {
        id: String(item.id || ''),
        name: String(item.name || '').trim(),
        amount: amount.ok ? amount.yen : 0,
        amountOk: amount.ok,
        cycle: cycle,
        nextDate: when.level === 'none' ? '' : item.nextDate,
        category: category,
        usage: usage,
        memo: String(item.memo || ''),
        monthly: money ? money.monthly : 0,
        yearly: money ? money.yearly : 0,
        included: Boolean(money && String(item.name || '').trim()),
        dateLevel: when.level,
        days: when.days,
        review: false,
        reviewReasons: []
      };
      rows.push(row);
      if (row.included) monthlyValues.push(row.monthly);
    }
    var mid = median(monthlyValues);
    var monthlyTotal = 0;
    var yearlyTotal = 0;
    var unusedMonthly = 0;
    var unusedYearly = 0;
    var unusedCount = 0;
    for (var j = 0; j < rows.length; j++) {
      var current = rows[j];
      if (!current.included) continue;
      monthlyTotal += current.monthly;
      yearlyTotal += current.yearly;
      var reasons = [];
      if (current.usage === 'unused') reasons.push('使ってない');
      if (monthlyValues.length >= 2 && mid != null && current.monthly > mid) reasons.push('月額が高い');
      current.review = reasons.length > 0;
      current.reviewReasons = reasons;
      if (current.usage === 'unused') {
        unusedCount += 1;
        unusedMonthly += current.monthly;
        unusedYearly += current.yearly;
      }
    }
    return {
      rows: rows,
      count: monthlyValues.length,
      monthlyTotal: monthlyTotal,
      yearlyTotal: yearlyTotal,
      medianMonthly: mid,
      unusedCount: unusedCount,
      unusedMonthly: unusedMonthly,
      unusedYearly: unusedYearly
    };
  }

  function icsEscape(value) {
    return String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\n|\r/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function fold(line) {
    var encoder = new TextEncoder();
    var parts = [];
    var buf = '';
    var used = 0;
    var budget = 75;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      var size = encoder.encode(ch).length;
      if (buf && used + size > budget) {
        parts.push(buf);
        buf = ch;
        used = size;
        budget = 74;
      } else {
        buf += ch;
        used += size;
      }
    }
    if (buf || !parts.length) parts.push(buf);
    return parts.join('\r\n ');
  }

  function stamp(date) {
    var dt = date instanceof Date ? date : new Date();
    function two(n) { return n < 10 ? '0' + n : String(n); }
    return dt.getUTCFullYear() + two(dt.getUTCMonth() + 1) + two(dt.getUTCDate()) + 'T' + two(dt.getUTCHours()) + two(dt.getUTCMinutes()) + two(dt.getUTCSeconds()) + 'Z';
  }

  function buildIcs(rows, now) {
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//kotei//fixed-costs//JA',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];
    var count = 0;
    var stamped = stamp(now);
    (rows || []).forEach(function (row) {
      if (!row || !row.nextDate || !parseISODate(row.nextDate)) return;
      var end = addDays(row.nextDate, 1);
      if (!end) return;
      var cycle = row.cycle === 'year' ? '年額' : '月額';
      var description = cycle + ' ' + formatYen(row.amount || 0);
      if (row.usage) description += ' / ' + usageLabel(row.usage);
      if (row.category) description += ' / ' + categoryLabel(row.category);
      if (row.memo) description += ' / ' + row.memo;
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + icsEscape(row.id || ('kotei-' + row.nextDate + '-' + count)) + '@kotei.local');
      lines.push('DTSTAMP:' + stamped);
      lines.push('DTSTART;VALUE=DATE:' + compactDate(row.nextDate));
      lines.push('DTEND;VALUE=DATE:' + compactDate(end));
      lines.push('SUMMARY:' + icsEscape('更新: ' + (row.name || '固定費')));
      lines.push('DESCRIPTION:' + icsEscape(description));
      lines.push('BEGIN:VALARM');
      lines.push('TRIGGER:-P1D');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:' + icsEscape((row.name || '固定費') + 'の更新日です'));
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
      count += 1;
    });
    lines.push('END:VCALENDAR');
    return { count: count, text: lines.map(fold).join('\r\n') + '\r\n' };
  }

  return {
    SOON_DAYS: SOON_DAYS,
    CATEGORIES: CATEGORIES,
    USAGES: USAGES,
    parseYen: parseYen,
    formatYen: formatYen,
    parseISODate: parseISODate,
    formatJa: formatJa,
    addDays: addDays,
    diffDays: diffDays,
    equivalents: equivalents,
    median: median,
    dateStatus: dateStatus,
    categoryLabel: categoryLabel,
    usageLabel: usageLabel,
    summarize: summarize,
    buildIcs: buildIcs
  };
});
