const { app, BrowserWindow, session, desktopCapturer, ipcMain, dialog, screen } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { spawn } = require('child_process');
const { resolveInside } = require('./guard');
let ps = null, win = null, chosenSource = null;
const cfgFile = () => path.join(app.getPath('userData'), 'rl-native.json');
const loadCfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch (e) { return {}; } };
const saveCfg = c => fs.writeFileSync(cfgFile(), JSON.stringify(c));
const PS = `Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(int f,int dx,int dy,int d,int e); }
"@
while (($l = [Console]::In.ReadLine()) -ne $null) { $p = $l.Split(' ')
 switch ($p[0]) { 'm' { [W]::SetCursorPos([int]$p[1],[int]$p[2]) | Out-Null } 'ld' { [W]::mouse_event(2,0,0,0,0) } 'lu' { [W]::mouse_event(4,0,0,0,0) } 'rd' { [W]::mouse_event(8,0,0,0,0) } 'ru' { [W]::mouse_event(16,0,0,0,0) } 'w' { [W]::mouse_event(2048,0,0,[int]$p[1],0) }
  'k' { [System.Windows.Forms.SendKeys]::SendWait([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[1]))) } } }`;
function psStart() {
  if (ps || process.platform !== 'win32') return;
  const f = path.join(os.tmpdir(), 'rl-ctl.ps1'); fs.writeFileSync(f, PS, 'utf8');
  ps = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
  ps.on('exit', () => { ps = null; });
}
ipcMain.handle('rl:screen', () => { const b = screen.getPrimaryDisplay().bounds, f = screen.getPrimaryDisplay().scaleFactor; return { w: Math.round(b.width * f), h: Math.round(b.height * f) }; });
ipcMain.handle('rl:ctl', (e, ev) => {
  psStart(); if (!ps) return false;
  const line = ev.k === 'k' ? 'k ' + Buffer.from(String(ev.v), 'utf8').toString('base64') : [ev.k, ev.a, ev.b].filter(x => x !== undefined).join(' ');
  ps.stdin.write(line + '\n'); return true;
});
ipcMain.handle('rl:ctlstop', () => { if (ps) { ps.kill(); ps = null; } });
ipcMain.handle('rl:sources', async () => (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } })).map(x => ({ id: x.id, name: x.name, thumb: x.thumbnail.toDataURL() })));
ipcMain.handle('rl:setsource', (e, id) => { chosenSource = String(id); });
ipcMain.handle('rl:shared', () => loadCfg().shared || null);
ipcMain.handle('rl:pick', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] }); if (r.canceled) return null; const c = loadCfg(); c.shared = r.filePaths[0]; saveCfg(c); return c.shared; });
ipcMain.handle('rl:ls', (e, rel) => { const c = loadCfg(); if (!c.shared) throw new Error('no shared folder'); const d = resolveInside(c.shared, rel);
  return fs.readdirSync(d, { withFileTypes: true }).slice(0, 500).map(x => { let size = 0; try { size = x.isFile() ? fs.statSync(path.join(d, x.name)).size : 0; } catch (e) {} return { name: x.name, dir: x.isDirectory(), size }; }); });
ipcMain.handle('rl:stat', (e, rel) => { const c = loadCfg(); const f = resolveInside(c.shared, rel); const st = fs.statSync(f); if (!st.isFile()) throw new Error('not a file'); return { size: st.size, name: path.basename(f) }; });
ipcMain.handle('rl:read', (e, rel, off, len) => { const c = loadCfg(); const f = resolveInside(c.shared, rel); const fd = fs.openSync(f, 'r'); try { const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, off); return b.subarray(0, n); } finally { fs.closeSync(fd); } });
ipcMain.handle('rl:autostart', (e, on) => { app.setLoginItemSettings({ openAtLogin: !!on }); return app.getLoginItemSettings().openAtLogin; });
function create() {
  win = new BrowserWindow({ width: 1200, height: 820, autoHideMenuBar: true, webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'preload.js') } });
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => { desktopCapturer.getSources({ types: ['screen', 'window'] }).then(s => { const pick = s.find(x => x.id === chosenSource) || s.find(x => x.id.startsWith('screen')) || s[0]; chosenSource = null; cb({ video: pick }); }).catch(() => cb({})); });
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['media', 'display-capture', 'clipboard-read'].includes(perm)));
  win.loadFile(path.join(__dirname, '..', 'dist', 'rezzig-link.html'));
}
app.whenReady().then(create);
app.on('window-all-closed', () => { if (ps) ps.kill(); app.quit(); });
