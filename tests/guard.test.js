const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { resolveInside } = require('../electron/guard'); const C = require('../src/core.js');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rl-')); fs.mkdirSync(path.join(root, 'sub')); fs.writeFileSync(path.join(root, 'sub', 'a.txt'), 'x');
fs.writeFileSync(path.join(os.tmpdir(), 'rl-secret.txt'), 's');
assert(resolveInside(root, 'sub/a.txt').endsWith('a.txt')); assert(resolveInside(root, ''));
for (const bad of ['../rl-secret.txt', 'sub/../../x', 'C:\\Windows', '\\\\srv\\share', '..\\x']) assert.throws(() => resolveInside(root, bad), bad);
try { fs.symlinkSync(path.join(os.tmpdir(), 'rl-secret.txt'), path.join(root, 'lnk')); assert.throws(() => resolveInside(root, 'lnk')); } catch (e) { if (e.code !== 'EPERM') throw e; }
assert.strictEqual(C.keyToSendKeys('a'), 'a'); assert.strictEqual(C.keyToSendKeys('+'), '{+}'); assert.strictEqual(C.keyToSendKeys('Enter'), '{ENTER}'); assert.strictEqual(C.keyToSendKeys('Shift'), null);
assert(C.isSafeRel('a/b') && !C.isSafeRel('../x') && !C.isSafeRel('C:/x'));
console.log('guard + keys tests OK');
