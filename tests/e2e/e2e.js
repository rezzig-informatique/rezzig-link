// End-to-end: two browsers, Firebase Auth+Firestore emulators, real WebRTC (fake camera). Run: see tests/e2e/run.sh
const puppeteer = require('puppeteer-core'); const path = require('path'); const fs = require('fs'); const assert = require('assert');
const URL = 'file://' + path.resolve(__dirname, '../../dist/rezzig-link.html');
const cfg = { apiKey: 'fake', projectId: 'demo-rl', appId: '1:1:web:1', authDomain: 'x', emulator: { auth: 'localhost:9199', fs: ['localhost', 9180] } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, ms = 30000) { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(250); } throw new Error('timeout: ' + label); }
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--allow-file-access-from-files', '--auto-select-desktop-capture-source=Entire screen', '--auto-accept-this-tab-capture'] });
  const mk = async name => { const ctx = await br.createBrowserContext(); const pg = await ctx.newPage(); pg.name = name; await pg.setViewport({ width: 1280, height: 860, hasTouch: true });
    await pg.evaluateOnNewDocument(c => { localStorage.setItem('rl_cfg', JSON.stringify(c)); }, cfg);
    pg.errors = []; pg.on('pageerror', e => pg.errors.push(e.message)); return pg; };
  const A = await mk('host'), B = await mk('ctrl'); let code = null;
  // host runs as the exe would: mock of the native bridge (the real one is electron/preload.js)
  await A.evaluateOnNewDocument(() => { window.__ctl = []; window.rlNative = { screen: async () => ({ w: 1000, h: 500 }), ctl: async e => { window.__ctl.push(e); }, ctlStop: async () => {}, shared: async () => '/x', pick: async () => '/x',
    ls: async p => p === '' ? [{ name: 'sub', dir: true, size: 0 }, { name: 'a.txt', dir: false, size: 5 }] : [], stat: async () => ({ size: 5, name: 'a.txt' }), read: async (p, o, l) => new TextEncoder().encode('hello').slice(o, o + l), autostart: async () => true, sources: async () => [{ id: 'screen:0:0', name: 'Screen 1', thumb: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, { id: 'window:9:0', name: 'Notepad', thumb: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }], setSource: async id => { window.__src = id; } }; });
  A.on('dialog', d => d.accept()); B.on('dialog', d => d.accept(code));
  const email = 'owner' + Date.now() + '@test.dz', pw = 'secret123';
  await A.goto(URL); await B.goto(URL);
  await A.type('#email', email); await A.type('#pass', pw); await A.$eval('#btnUp', e => e.click());
  await waitFor(() => A.$eval('#app', e => e.style.display !== 'none'), 'A signed up');
  await B.type('#email', email); await B.type('#pass', pw); await B.$eval('#btnIn', e => e.click());
  await waitFor(() => B.$eval('#app', e => e.style.display !== 'none'), 'B signed in');
  await A.$eval('#devName', e => e.value = 'HostPC'); await A.$eval('#btnReg', e => e.click());
  code = await waitFor(() => A.$eval('#devCode', e => /\d/.test(e.textContent) ? e.textContent.replace(/\s/g, '') : ''), 'code shown'); console.log('host code', code);
  await B.$eval('#devName', e => e.value = 'CtrlPC');
  await waitFor(() => B.$$eval('#devs button', bs => bs.length && !bs[0].disabled), 'device online on B'); console.log('B sees HostPC online');  await sleep(600); await B.screenshot({ path: '/downloads/shots/rezzig-link-dashboard.png' });
  // wrong code first
  const wrong = code; code = '00000000'; await B.$eval('#devs button', e => e.click());
  await waitFor(() => B.$eval('#log', e => e.textContent.includes('الرقم خاطئ')), 'wrong code rejected'); console.log('wrong code rejected');
  code = wrong; await sleep(500); await B.$eval('#devs button', e => e.click());
  await waitFor(() => B.$eval('#sess', e => e.style.display !== 'none'), 'session B', 40000);
  await waitFor(() => A.$eval('#sess', e => e.style.display !== 'none'), 'session A'); console.log('session up both sides');
  await waitFor(() => B.$eval('#log', e => e.textContent.includes('قناة البيانات مفتوحة')), 'datachannel'); console.log('data channel open');
  // chat
  await B.type('#chatIn', 'مرحبا'); await B.$eval('#chatSend', e => e.click());
  await waitFor(() => A.$eval('#chatBox', e => e.textContent.includes('مرحبا')), 'chat'); console.log('chat ok');
  // file B -> A
  const f = '/tmp/e2e-file.bin'; const buf = require('crypto').randomBytes(300000); fs.writeFileSync(f, buf);
  await (await B.$('#fileIn')).uploadFile(f);
  const href = await waitFor(() => A.$eval('#files a', a => a.href), 'file received', 30000);
  const got = await A.evaluate(async h => { const b = await (await fetch(h)).arrayBuffer(); const d = await crypto.subtle.digest('SHA-256', b); return [b.byteLength, Array.from(new Uint8Array(d)).map(x => x.toString(16).padStart(2, '0')).join('')]; }, href);
  assert.strictEqual(got[0], 300000); assert.strictEqual(got[1], require('crypto').createHash('sha256').update(buf).digest('hex')); console.log('file 300000 bytes identical (sha256)');
  assert(await B.$eval('#files', f => /\d+%|أُرسل/.test(f.textContent)), 'sender shows progress/done'); console.log('sender shows progress and done');
  // drag and drop a file onto the drop zone (B -> A)
  await B.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['dropped-content'], 'dropped.txt')); document.querySelector('.drop').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); });
  await waitFor(() => A.$$eval('#files a', as => as.some(a => a.textContent.includes('dropped.txt'))), 'dropped file received'); console.log('drag-and-drop file delivered');
  // camera A -> B (fake device), red banner on A
  await A.$eval('#btnCam', e => e.click());
  await waitFor(() => A.$eval('#banner', e => e.style.display === 'block'), 'banner on A'); console.log('red banner shown on host');
  await waitFor(() => B.$eval('#vRemote', v => v.videoWidth > 0), 'remote video on B', 30000); console.log('camera video arrives on controller');
  // screen share (headless: capture source is auto-selected; non-fatal if the headless build refuses)
  await A.$eval('#btnScreen', e => e.click()); await waitFor(() => A.$eval('#picker', p => p.style.display === 'block'), 'picker shown'); await A.$$eval('#pickGrid .dev', d => d[1].click()); assert.strictEqual(await A.evaluate(() => window.__src), 'window:9:0'); console.log('screen/window picker passes chosen source to native'); await sleep(2500);
  console.log('screen share: ' + (await A.$eval('#log', e => e.textContent.includes('تعذر')) ? 'SKIPPED (headless chrome has no capture source)' : 'started'));
  // remote control: refused to controller until host opts in
  await B.$eval('#vRemote', v => v.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 50, clientY: 50 })));
  await sleep(500); assert.strictEqual(await A.evaluate(() => window.__ctl.length), 0); console.log('no control before host opts in');
  await A.$eval('#allowCtl', e => e.click());
  await waitFor(() => B.$eval('#btnCtl', b => b.textContent.includes('مسموح')), 'ctl state on B');
  assert(await A.$eval('#banner', e => e.textContent.includes('التحكم عن بعد'))); console.log('host banner says control is ON');
  await B.setViewport({ width: 1280, height: 1600, hasTouch: true }); await B.$eval('#vRemote', v => v.scrollIntoView({ block: 'center' }));
  const box = await B.$eval('#vRemote', v => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await B.mouse.move(box.x, box.y); await B.mouse.move(box.x + 1, box.y + 1); await B.mouse.down(); await B.mouse.up(); await B.keyboard.press('KeyA');
  await waitFor(() => A.evaluate(() => window.__ctl.some(e => e.k === 'm') && window.__ctl.some(e => e.k === 'ld') && window.__ctl.some(e => e.k === 'k' && e.v === 'a')), 'ctl events reach host native bridge');
  const mv = (await A.evaluate(() => window.__ctl)).find(e => e.k === 'm'); assert(mv.a > 300 && mv.a < 700 && mv.b > 100 && mv.b < 400, 'center maps to screen center: ' + JSON.stringify(mv)); console.log('mouse/click/key forwarded, mapped to host screen', JSON.stringify(mv));
  // touch: tap on the video = click on host; two-finger tap = right click; on-screen keyboard text
  await B.$eval('#vRemote', v => v.scrollIntoView({ block: 'center' }));
  const tb = await B.$eval('#vRemote', v => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 4, y: r.top + r.height / 2 }; });
  const n1 = await A.evaluate(() => window.__ctl.length); await B.touchscreen.tap(tb.x, tb.y);
  await waitFor(() => A.evaluate(n => window.__ctl.slice(n).some(e => e.k === 'm') && window.__ctl.slice(n).some(e => e.k === 'ld') && window.__ctl.slice(n).some(e => e.k === 'lu'), n1), 'touch tap -> click'); console.log('touch tap becomes mouse click on host');
  await B.$eval('#kbIn', k => { k.focus(); }); await B.evaluate(() => { const k = document.getElementById('kbIn'); k.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: 'hi', bubbles: true, cancelable: true })); k.dispatchEvent(new InputEvent('beforeinput', { inputType: 'deleteContentBackward', bubbles: true, cancelable: true })); });
  await waitFor(() => A.evaluate(() => window.__ctl.filter(e => e.k === 'k').map(e => e.v).join(',').includes('h,i,{BACKSPACE}')), 'on-screen keyboard keys'); console.log('on-screen keyboard text forwarded');
  await A.$eval('#allowCtl', e => e.click()); await waitFor(() => B.$eval('#btnCtl', b => b.textContent.includes('متوقف')), 'ctl off'); const n0 = await A.evaluate(() => window.__ctl.length);
  await B.mouse.move(box.x + 5, box.y + 5); await B.mouse.down(); await B.mouse.up(); await sleep(500); assert.strictEqual(await A.evaluate(() => window.__ctl.length), n0); console.log('control stops when host unticks');
  // shared folder browse + download B <- A
  await B.$eval('#btnBrowse', e => e.click()); await waitFor(() => B.$eval('#rfiles', e => e.textContent.includes('a.txt')), 'folder list'); console.log('remote folder listing ok');
  await B.$$eval('#rfiles div', ds => ds.find(d => d.textContent.includes('a.txt')).click());
  await waitFor(() => B.$$eval('#files a', as => as.some(a => a.textContent.includes('a.txt'))), 'download from remote folder');
  const txt = await B.evaluate(async () => { const a = [...document.querySelectorAll('#files a')].find(a => a.textContent.includes('a.txt')); return await (await fetch(a.href)).text(); }); assert.strictEqual(txt, 'hello'); console.log('download from shared folder ok');
  // clipboard send
  await B.evaluate(() => { navigator.clipboard.readText = async () => 'نص من الحافظة'; }); await B.$eval('#btnClip', e => e.click());
  await waitFor(() => A.$eval('#chatBox', e => e.textContent.includes('وصل نص')), 'clip'); console.log('clipboard text delivered');
  await B.setViewport({ width: 1280, height: 1250, hasTouch: true }); await B.$eval('#sess', e => e.scrollIntoView()); await sleep(300); await B.screenshot({ path: '/downloads/shots/rezzig-link-session.png' });
  await B.$eval('#theme', e => e.click()); await sleep(300); await B.screenshot({ path: '/downloads/shots/rezzig-link-light-theme.png' }); await B.$eval('#theme', e => e.click());
  await B.setViewport({ width: 390, height: 844, hasTouch: true, deviceScaleFactor: 2 }); await sleep(500);
  await B.$eval('#sess', e => e.scrollIntoView()); await sleep(300); await B.screenshot({ path: '/downloads/shots/rezzig-link-mobile-session.png' });
  assert(await B.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'no horizontal overflow on phone width'); console.log('phone layout: no horizontal overflow');
  // end session -> history
  await B.$eval('#btnEnd', e => e.click());
  await waitFor(() => A.$eval('#sess', e => e.style.display === 'none'), 'A closed');
  await waitFor(() => B.$eval('#hist', e => e.textContent.includes('HostPC')), 'history on B'); console.log('history saved');
  const errs = [...A.errors, ...B.errors]; assert.strictEqual(errs.length, 0, 'page errors: ' + errs.join('|'));
  await B.screenshot({ path: '/downloads/e2e-ctrl.png', fullPage: true });
  await br.close(); console.log('E2E PASS');
})().catch(e => { console.error('E2E FAIL', e.message); process.exit(1); });
