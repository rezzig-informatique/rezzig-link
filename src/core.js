// Pure helpers, testable in node. MIT, Fateh Rezzig / Rezzig Informatique.
(function (root) {
  async function sha256Hex(str) {
    const c = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto : require('crypto').webcrypto;
    const buf = await c.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function randomCode(len) {
    const c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : require('crypto').webcrypto;
    const a = new Uint32Array(len); c.getRandomValues(a);
    return Array.from(a).map(x => x % 10).join('');
  }
  function randomId(len) {
    const al = 'abcdefghijkmnpqrstuvwxyz23456789';
    const c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : require('crypto').webcrypto;
    const a = new Uint32Array(len); c.getRandomValues(a);
    return Array.from(a).map(x => al[x % al.length]).join('');
  }
  async function makeCodeRecord(code) {
    const salt = randomId(12);
    return { salt, codeHash: await sha256Hex(salt + ':' + code) };
  }
  // proof sent by the controller; the device checks it without the code travelling in clear
  async function makeProof(code, salt, sid) { return sha256Hex(await sha256Hex(salt + ':' + code) + ':' + sid); }
  async function checkProof(proof, codeHash, sid) { return proof === await sha256Hex(codeHash + ':' + sid); }
  // file chunking for the data channel
  const CHUNK = 16 * 1024;
  function chunkCount(size) { return Math.max(1, Math.ceil(size / CHUNK)); }
  function fmtSize(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }
  function validConfig(c) { return !!(c && c.apiKey && c.projectId && c.appId); }
  function parseConfig(text) {
    // accepts the JS snippet Firebase shows, or plain JSON
    const o = {};
    for (const k of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) {
      const m = new RegExp('["\']?' + k + '["\']?\\s*:\\s*["\']([^"\']+)["\']').exec(text);
      if (m) o[k] = m[1];
    }
    return o;
  }
  const NAMED = { Enter: '{ENTER}', Backspace: '{BACKSPACE}', Tab: '{TAB}', Escape: '{ESC}', Delete: '{DEL}', ArrowLeft: '{LEFT}', ArrowRight: '{RIGHT}', ArrowUp: '{UP}', ArrowDown: '{DOWN}', Home: '{HOME}', End: '{END}', PageUp: '{PGUP}', PageDown: '{PGDN}' };
  // browser KeyboardEvent.key -> Windows SendKeys string (null = unsupported / ignore)
  function keyToSendKeys(key) {
    if (NAMED[key]) return NAMED[key];
    if (typeof key === 'string' && key.length === 1) return '+^%~(){}[]'.includes(key) ? '{' + key + '}' : key;
    return null;
  }
  function isSafeRel(rel) { return typeof rel === 'string' && !rel.includes('\0') && !/(^|[\\/])\.\.([\\/]|$)/.test(rel) && !/^[a-zA-Z]:/.test(rel) && !/^[\\/]{2}/.test(rel); }
  // optional own TURN/STUN servers, one per line: "turn:host:3478 user pass" or "stun:host:3478"
  function parseIce(text) {
    const out = [];
    for (const line of String(text || '').split(/\n/)) {
      const p = line.trim().split(/\s+/); if (!p[0]) continue;
      if (!/^(stun|stuns|turn|turns):[^\s]+$/i.test(p[0])) continue;
      const o = { urls: p[0] }; if (/^turns?:/i.test(p[0]) && p[1] && p[2]) { o.username = p[1]; o.credential = p.slice(2).join(' '); }
      out.push(o);
    }
    return out;
  }
  const DEFAULT_ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  function buildIce(text) { const extra = parseIce(text); return { iceServers: DEFAULT_ICE.concat(extra) }; }
  const api = { parseIce, buildIce, keyToSendKeys, isSafeRel, sha256Hex, randomCode, randomId, makeCodeRecord, makeProof, checkProof, CHUNK, chunkCount, fmtSize, validConfig, parseConfig };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
