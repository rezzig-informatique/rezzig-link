const C = require('../src/core.js'); const assert = require('assert');
(async () => {
  const code = C.randomCode(8); assert.strictEqual(code.length, 8); assert(/^\d+$/.test(code));
  const rec = await C.makeCodeRecord(code);
  const sid = C.randomId(10);
  const proof = await C.makeProof(code, rec.salt, sid);
  assert(await C.checkProof(proof, rec.codeHash, sid), 'right code accepted');
  const bad = await C.makeProof('00000000', rec.salt, sid);
  assert(!(await C.checkProof(bad, rec.codeHash, sid)), 'wrong code rejected');
  assert(!(await C.checkProof(proof, rec.codeHash, 'other')), 'proof bound to session');
  assert.strictEqual(C.chunkCount(0), 1); assert.strictEqual(C.chunkCount(16385), 2);
  assert.strictEqual(C.fmtSize(1536), '1.5 KB');
  const cfg = C.parseConfig('const firebaseConfig = { apiKey: "AIzaX", authDomain: "a.firebaseapp.com", projectId: "p", appId: "1:2:web:3" };');
  assert(C.validConfig(cfg) && cfg.projectId === 'p');
  assert(!C.validConfig({}));
  const ice = C.buildIce('turn:t.example.com:3478 bob s3 cret\nstun:s.example.com:3478\nhttp://bad\n\nturn:nocreds:3478');
  assert.strictEqual(ice.iceServers.length, 4); assert.strictEqual(ice.iceServers[1].username, 'bob'); assert.strictEqual(ice.iceServers[1].credential, 's3 cret'); assert(!ice.iceServers[2].username); assert.strictEqual(C.buildIce('').iceServers.length, 1);
  console.log('core tests OK');
})().catch(e => { console.error(e); process.exit(1); });
