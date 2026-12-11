/* 支払期日の日付計算。受領日を1日目として60日目を出す。通信しない。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MeijishoDates = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SOON_DAYS = 7;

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

  function day60(receivedIso) {
    return addDays(receivedIso, 59);
  }

  function deadlineStatus(capIso, todayIso) {
    var left = diffDays(todayIso, capIso);
    if (left == null) return null;
    var level = left < 0 ? 'over' : (left <= SOON_DAYS ? 'soon' : 'ok');
    return { level: level, days: left };
  }

  return {
    SOON_DAYS: SOON_DAYS,
    parseISODate: parseISODate,
    formatISO: formatISO,
    formatJa: formatJa,
    addDays: addDays,
    diffDays: diffDays,
    day60: day60,
    deadlineStatus: deadlineStatus
  };
});
