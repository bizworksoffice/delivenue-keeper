const assert = require('assert');
const calc = require('./calc.js');

function method(result, id) {
  return result.methods.find((item) => item.id === id);
}

const base = calc.compare({
  standardSales: '5000000',
  reducedSales: '',
  purchases: '800000',
  categoryId: '5'
});
assert.strictEqual(base.ok, true);
assert.strictEqual(base.blank, false);
assert.strictEqual(base.standardTax, 500000);
assert.strictEqual(base.reducedTax, 0);
assert.strictEqual(base.salesTax, 500000);
assert.strictEqual(base.purchaseTax, 80000);
assert.strictEqual(method(base, 'wari3').tax, 150000);
assert.strictEqual(method(base, 'simple').tax, 250000);
assert.strictEqual(method(base, 'general').tax, 420000);
assert.strictEqual(method(base, 'wari3').cheapest, true);
assert.strictEqual(method(base, 'simple').cheapest, false);
assert.strictEqual(base.tie, false);
assert.deepStrictEqual(method(base, 'wari3').split, { national: 117000, local: 33000 });

const commas = calc.compare({ standardSales: '6,000,000', reducedSales: '０', purchases: '1,500,000', categoryId: '5' });
assert.strictEqual(commas.salesTax, 600000);
assert.strictEqual(commas.purchaseTax, 150000);
assert.strictEqual(method(commas, 'wari3').tax, 180000);
assert.strictEqual(method(commas, 'simple').tax, 300000);
assert.strictEqual(method(commas, 'general').tax, 450000);

const mixed = calc.compare({ standardSales: '1000000', reducedSales: '1000000', purchases: '0', categoryId: '5' });
assert.strictEqual(mixed.standardTax, 100000);
assert.strictEqual(mixed.reducedTax, 80000);
assert.strictEqual(mixed.salesTax, 180000);
assert.strictEqual(method(mixed, 'wari3').tax, 54000);
assert.strictEqual(method(mixed, 'simple').tax, 90000);
assert.strictEqual(method(mixed, 'general').tax, 180000);

const wholesale = calc.compare({ standardSales: '6000000', reducedSales: '0', purchases: '0', categoryId: '1' });
assert.strictEqual(method(wholesale, 'simple').tax, 60000);
assert.strictEqual(method(wholesale, 'wari3').tax, 180000);
assert.strictEqual(method(wholesale, 'simple').cheapest, true);

const tie = calc.compare({ standardSales: '10000', reducedSales: '0', purchases: '7000', categoryId: '3' });
assert.strictEqual(method(tie, 'wari3').tax, 300);
assert.strictEqual(method(tie, 'simple').tax, 300);
assert.strictEqual(method(tie, 'general').tax, 300);
assert.strictEqual(tie.tie, true);

const refund = calc.compare({ standardSales: '', reducedSales: '', purchases: '1000', categoryId: '5' });
assert.strictEqual(refund.blank, false);
assert.strictEqual(method(refund, 'general').tax, -100);
assert.strictEqual(method(refund, 'general').cheapest, true);
assert.deepStrictEqual(method(refund, 'general').split, { national: -78, local: -22 });

const blank = calc.compare({ standardSales: '', reducedSales: ' ', purchases: '', categoryId: '5' });
assert.strictEqual(blank.blank, true);
assert.strictEqual(blank.salesTax, 0);

const bad = calc.compare({ standardSales: '-1', reducedSales: '0', purchases: '0', categoryId: '5' });
assert.strictEqual(bad.ok, false);

assert.strictEqual(calc.CATEGORIES.map((cat) => cat.percent).join(','), '90,80,70,60,50,40');
assert.strictEqual(calc.CATEGORIES[4].id, '5');
assert.strictEqual(calc.CATEGORIES[4].percent, 50);

console.log('shohizei calc ok');
