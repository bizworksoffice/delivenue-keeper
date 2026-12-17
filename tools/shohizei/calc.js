/* 消費税3方式の概算。通信しない。端数は各段階で1円未満を切り捨てる。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ShohizeiCalc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_YEN = 10000000000000;

  var CATEGORIES = [
    { id: '1', percent: 90, short: '卸売業', detail: '卸売業（他の者から購入した商品を、性質や形状を変えずに、他の事業者へ販売する事業）' },
    { id: '2', percent: 80, short: '小売業など', detail: '小売業。農業・林業・漁業のうち、飲食料品の譲渡' },
    { id: '3', percent: 70, short: '製造業など', detail: '農業・林業・漁業（飲食料品の譲渡を除く）、鉱業、建設業、製造業、電気業、ガス業、熱供給業、水道業' },
    { id: '4', percent: 60, short: 'その他', detail: '第1・第2・第3・第5・第6種以外の事業。飲食店業など。加工賃その他これに類する料金を対価とする役務の提供も、ここに入ることがあります' },
    { id: '5', percent: 50, short: '運輸通信業・サービス業など', detail: '運輸通信業、金融業・保険業、サービス業（飲食店業に当たるものを除く）' },
    { id: '6', percent: 40, short: '不動産業', detail: '不動産業' }
  ];

  function parseYen(value) {
    var text = String(value == null ? '' : value)
      .replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
      .replace(/[，,]/g, '')
      .replace(/円/g, '')
      .replace(/\s/g, '')
      .trim();
    if (text === '') return { ok: true, yen: 0, empty: true };
    if (!/^\d+$/.test(text)) return { ok: false, yen: 0, empty: false, error: '金額は0以上の整数で入力してください。' };
    var yen = Number(text);
    if (!Number.isSafeInteger(yen) || yen > MAX_YEN) return { ok: false, yen: 0, empty: false, error: '金額が大きすぎます。10兆円以下で入力してください。' };
    return { ok: true, yen: yen, empty: false };
  }

  function truncDiv(amount, numer, denom) {
    return Math.trunc((amount * numer) / denom);
  }

  function split78(total) {
    if (!Number.isSafeInteger(total)) return null;
    var sign = total < 0 ? -1 : 1;
    var national = sign * Math.trunc((Math.abs(total) * 78) / 100);
    return { national: national, local: total - national };
  }

  function compare(input) {
    input = input || {};
    var standard = parseYen(input.standardSales);
    var reduced = parseYen(input.reducedSales);
    var purchases = parseYen(input.purchases);
    if (!standard.ok) return { ok: false, error: '標準税率の売上: ' + standard.error };
    if (!reduced.ok) return { ok: false, error: '軽減税率の売上: ' + reduced.error };
    if (!purchases.ok) return { ok: false, error: '課税仕入れ: ' + purchases.error };
    var category = null;
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === String(input.categoryId)) category = CATEGORIES[i];
    }
    if (!category) category = CATEGORIES[4];
    var standardTax = truncDiv(standard.yen, 10, 100);
    var reducedTax = truncDiv(reduced.yen, 8, 100);
    var salesTax = standardTax + reducedTax;
    var purchaseTax = truncDiv(purchases.yen, 10, 100);
    var methods = [
      { id: 'wari3', name: '3割特例', tax: truncDiv(salesTax, 30, 100) },
      { id: 'simple', name: '簡易課税', tax: truncDiv(salesTax, 100 - category.percent, 100) },
      { id: 'general', name: '本則課税（原則）', tax: salesTax - purchaseTax }
    ];
    var min = methods[0].tax;
    for (var j = 1; j < methods.length; j++) if (methods[j].tax < min) min = methods[j].tax;
    for (var k = 0; k < methods.length; k++) {
      methods[k].cheapest = methods[k].tax === min;
      methods[k].split = split78(methods[k].tax);
    }
    var cheapestCount = 0;
    for (var n = 0; n < methods.length; n++) if (methods[n].cheapest) cheapestCount += 1;
    return {
      ok: true,
      blank: standard.empty && reduced.empty && purchases.empty,
      standardSales: standard.yen,
      reducedSales: reduced.yen,
      purchases: purchases.yen,
      category: category,
      standardTax: standardTax,
      reducedTax: reducedTax,
      salesTax: salesTax,
      purchaseTax: purchaseTax,
      methods: methods,
      tie: cheapestCount > 1
    };
  }

  return {
    MAX_YEN: MAX_YEN,
    CATEGORIES: CATEGORIES,
    parseYen: parseYen,
    split78: split78,
    compare: compare
  };
});
