const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const start = source.indexOf('  function isPlausiblePlmProductSize(');
assert.ok(start >= 0, 'isPlausiblePlmProductSize is present in the build');
const end = source.indexOf('\n  function ', start + 1);
const helper = source.slice(start, end);
const context = vm.createContext({
  isPlaceholderPackageDimensions: ({ packageNums }) => Array.isArray(packageNums)
    && packageNums.slice(0, 3).length === 3
    && packageNums.slice(0, 3).every((value) => Math.abs(Number(value) - 1) < 0.0001),
});
vm.runInContext(helper, context);

assert.equal(context.isPlausiblePlmProductSize([62933, 41056, 13.9], [4.3, 4.3, 14.2]), false,
  'impossible PLM dimensions are rejected against a valid carton size');
assert.equal(context.isPlausiblePlmProductSize([4.1, 4.1, 14], [4.3, 4.3, 14.2]), true,
  'plausible product dimensions remain valid');
assert.equal(context.isPlausiblePlmProductSize([14, 4.1, 4.1], [4.3, 4.3, 14.2]), true,
  'rotated product dimensions are compared independent of orientation');
assert.equal(context.isPlausiblePlmProductSize([62933, 41056, 13.9], [1, 1, 1]), true,
  'placeholder carton dimensions do not invalidate product dimensions');
assert.match(source, /isPlausiblePlmProductSize\(plmProductNums, packageNums\)/,
  'normalization applies the size sanity check before preferring PLM dimensions');

console.log('PLM product-size sanity: impossible dimensions rejected, valid and placeholder cases preserved');
