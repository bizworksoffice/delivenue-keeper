/* 取引条件明示書の下書き。法令判断はしない。通信しない。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MeijishoDoc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CORE = [
    ['client', '発注者名'],
    ['contractor', '受注者名'],
    ['work', '業務の内容'],
    ['reward', '報酬額'],
    ['payDate', '支払期日'],
    ['payMethod', '支払方法']
  ];

  var EXTRA = [
    ['orderDate', '業務委託をした日'],
    ['due', '給付を受領する期日・役務の提供を受ける期日'],
    ['place', '給付を受領する場所・役務の提供を受ける場所']
  ];

  function text(value) {
    return String(value == null ? '' : value).trim();
  }

  function shown(value, asDate, dates) {
    var raw = text(value);
    if (!raw) return '';
    if (asDate) return dates.formatJa(raw) || raw;
    return raw;
  }

  function missingCore(fields) {
    var out = [];
    for (var i = 0; i < CORE.length; i++) {
      if (!text(fields[CORE[i][0]])) out.push(CORE[i][1]);
    }
    return out;
  }

  function missingExtra(fields) {
    var out = [];
    for (var i = 0; i < EXTRA.length; i++) {
      if (!text(fields[EXTRA[i][0]])) out.push(EXTRA[i][1]);
    }
    return out;
  }

  function payDateIssue(fields, dates) {
    if (!text(fields.payDate) || !text(fields.receivedDate)) return '';
    var cap = dates.day60(fields.receivedDate);
    if (!cap || !dates.parseISODate(fields.payDate)) return '';
    if (dates.diffDays(cap, fields.payDate) > 0) {
      return '入力した支払期日（' + dates.formatJa(fields.payDate) + '）は、受領日を1日目とした60日目（' + dates.formatJa(cap) + '）より後です（要確認）。';
    }
    return '';
  }

  function model(fields, dates) {
    fields = fields || {};
    var cap = text(fields.receivedDate) ? dates.day60(fields.receivedDate) : null;
    var rows = [
      ['発注者名', shown(fields.client, false, dates), 'client'],
      ['受注者名', shown(fields.contractor, false, dates), 'contractor'],
      ['業務の内容', shown(fields.work, false, dates), 'work'],
      ['報酬額', shown(fields.reward, false, dates), 'reward'],
      ['支払期日', shown(fields.payDate, true, dates), 'payDate'],
      ['支払方法', shown(fields.payMethod, false, dates), 'payMethod'],
      ['その他条件', shown(fields.other, false, dates), 'other'],
      ['業務委託をした日', shown(fields.orderDate, true, dates), 'orderDate'],
      ['給付を受領する期日・役務の提供を受ける期日', shown(fields.due, false, dates), 'due'],
      ['給付を受領する場所・役務の提供を受ける場所', shown(fields.place, false, dates), 'place'],
      ['検査完了期日（検査をする場合）', shown(fields.inspect, true, dates), 'inspect']
    ];
    var lines = ['取引条件明示書（下書き）', ''];
    for (var i = 0; i < rows.length; i++) {
      lines.push(rows[i][0] + ': ' + (rows[i][1] || '（未入力）'));
    }
    lines.push('');
    lines.push('支払期日の管理（この端末のメモ）');
    lines.push('給付を受領した日: ' + (shown(fields.receivedDate, true, dates) || '（未入力）'));
    if (cap) {
      lines.push('受領日を1日目とした60日目（上限の目安）: ' + dates.formatJa(cap));
      lines.push('支払期日は、この60日目以前で、できる限り短い特定の日にする必要があります（要確認）。');
    }
    var issue = payDateIssue(fields, dates);
    if (issue) lines.push(issue);
    lines.push('');
    lines.push('法令の正確な要件は原典・専門家で確認してください。この文章は下書きです。');
    return {
      missingCore: missingCore(fields),
      missingExtra: missingExtra(fields),
      inspectEmpty: !text(fields.inspect),
      payDateIssue: issue,
      rows: rows,
      receivedLabel: shown(fields.receivedDate, true, dates),
      cap: cap,
      capLabel: cap ? dates.formatJa(cap) : '',
      plain: lines.join('\n')
    };
  }

  return {
    CORE: CORE,
    EXTRA: EXTRA,
    missingCore: missingCore,
    missingExtra: missingExtra,
    payDateIssue: payDateIssue,
    model: model
  };
});
