const fs = require('fs'), path = require('path');
// resolve rel inside root only; refuses ../, drive letters, UNC and symlink escapes
function resolveInside(root, rel) {
  rel = rel || '';
  if (/\0/.test(rel) || /(^|[\\/])\.\.([\\/]|$)/.test(rel) || /^[a-zA-Z]:/.test(rel) || /^[\\/]{2}/.test(rel)) throw new Error('bad path');
  const rootReal = fs.realpathSync(root);
  const full = path.resolve(rootReal, '.' + path.sep + rel.replace(/^[\\/]+/, ''));
  const real = fs.existsSync(full) ? fs.realpathSync(full) : full;
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) throw new Error('outside shared folder');
  return real;
}
module.exports = { resolveInside };
