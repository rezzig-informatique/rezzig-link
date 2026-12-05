(function () {
  const $ = id => document.getElementById(id);
  const C = window.Core;
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
  let badCount = 0, db, auth, user, devId, devUnsub, sessUnsubs = [], pc, dc, cur = null, localStreams = [], incoming = null;
  const log = m => { $('log').textContent = new Date().toLocaleTimeString() + '  ' + m + '\n' + $('log').textContent; };
  const banner = t => { const b = $('banner'); b.style.display = t ? 'block' : 'none'; b.textContent = t || ''; };

  // ---- config + auth
  $('theme').onclick = () => { const h = document.documentElement; h.dataset.theme = h.dataset.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('rl_theme', h.dataset.theme); };
  document.documentElement.dataset.theme = localStorage.getItem('rl_theme') || 'dark';
  const cfgText = localStorage.getItem('rl_cfg');
  if (C.validConfig(cfgText && JSON.parse(cfgText))) start(JSON.parse(cfgText)); else $('setup').style.display = '';
  $('saveCfg').onclick = () => {
    const c = C.parseConfig($('cfg').value);
    if (!C.validConfig(c)) return alert('الإعدادات ناقصة: لازم apiKey و projectId و appId');
    localStorage.setItem('rl_cfg', JSON.stringify(c)); start(c);
  };
  function start(c) {
    $('setup').style.display = 'none'; $('login').style.display = '';
    firebase.initializeApp(c); auth = firebase.auth(); db = firebase.firestore();
    if (c.emulator) { auth.useEmulator('http://' + c.emulator.auth, { disableWarnings: true }); db.useEmulator(c.emulator.fs[0], c.emulator.fs[1]); } // used by tests/e2e only
    auth.onAuthStateChanged(u => {
      user = u; $('login').style.display = u ? 'none' : ''; $('app').style.display = u ? '' : 'none';
      $('who').innerHTML = u ? u.email + ' <button class="theme" id="out">خروج</button>' : '';
      if (u) { $('out').onclick = () => auth.signOut(); init(); if (localStorage.getItem('rl_active') === '1') register(false).catch(() => {}); }
    });
  }
  const authErr = e => { $('authMsg').textContent = e.message; };
  $('btnIn').onclick = () => auth.signInWithEmailAndPassword($('email').value, $('pass').value).catch(authErr);
  $('btnUp').onclick = () => auth.createUserWithEmailAndPassword($('email').value, $('pass').value).catch(authErr);

  const devCol = () => db.collection('users').doc(user.uid).collection('devices');

  // ---- device list and host registration
  function init() {
    devId = localStorage.getItem('rl_dev') || C.randomId(8); localStorage.setItem('rl_dev', devId);
    $('devName').value = localStorage.getItem('rl_name') || 'كمبيوتر ' + devId.slice(0, 3);
    devCol().onSnapshot(s => {
      const now = Date.now(); $('devs').innerHTML = '';
      s.forEach(d => {
        const v = d.data(); if (d.id === devId) return;
        const on = v.online && now - (v.lastSeen || 0) < 90000;
        const el = document.createElement('div'); el.className = 'dev';
        el.innerHTML = '<div class="hd"><div class="pc"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></div><div><b>' + esc(v.name) + '</b><br><span class="pill ' + (on ? 'on' : 'off') + '"><i></i>' + (on ? 'متصل' : 'غير متصل') + '</span></div></div>';
        const b = document.createElement('button'); b.textContent = 'اتصال بهذا الجهاز'; b.disabled = !on; b.onclick = () => connectTo(d.id, v); el.appendChild(b);
        const seen = document.createElement('span'); seen.className = 'sm'; seen.textContent = on ? 'نشط الآن' : (v.lastSeen ? 'آخر ظهور: ' + new Date(v.lastSeen).toLocaleString('ar-DZ') : ''); el.insertBefore(seen, b);
        const row = document.createElement('div'); row.className = 'btns';
        const rn = document.createElement('button'); rn.className = 'gray'; rn.textContent = 'إعادة تسمية'; rn.onclick = () => { const n = prompt('الاسم الجديد', v.name); if (n && n.trim()) devCol().doc(d.id).update({ name: n.trim().slice(0, 40) }); };
        const dl = document.createElement('button'); dl.className = 'gray'; dl.textContent = 'حذف'; dl.onclick = () => { if (confirm('حذف الجهاز "' + v.name + '" من قائمتك؟')) devCol().doc(d.id).delete(); };
        row.appendChild(rn); row.appendChild(dl); el.appendChild(row);
        $('devs').appendChild(el);
      });
      if (!$('devs').children.length) $('devs').innerHTML = '<div class="empty">لا توجد أجهزة أخرى مفعلة بعد. ثبّت البرنامج على كمبيوتر آخر وسجّله بنفس الحساب.</div>';
    });
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function register(newCode) {
    const doc = await devCol().doc(devId).get();
    let code = localStorage.getItem('rl_code');
    if (!code || newCode || !doc.exists) { code = C.randomCode(8); localStorage.setItem('rl_code', code); }
    const rec = await C.makeCodeRecord(code);
    localStorage.setItem('rl_name', $('devName').value);
    await devCol().doc(devId).set({ name: $('devName').value, salt: rec.salt, codeHash: rec.codeHash, online: true, lastSeen: Date.now() }, { merge: true });
    $('devCode').textContent = code.replace(/(\d{4})(\d{4})/, '$1 $2');
    if (devUnsub) devUnsub();
    devUnsub = devCol().doc(devId).collection('sessions').where('status', '==', 'requested').onSnapshot(s => s.docChanges().forEach(ch => { if (ch.type === 'added') onRequest(ch.doc); }));
    clearInterval(window._hb); window._hb = setInterval(() => devCol().doc(devId).update({ lastSeen: Date.now(), online: true }).catch(() => {}), 30000);
    log('الجهاز مفعل وينتظر الطلبات'); localStorage.setItem('rl_active', '1');
  }
  $('btnReg').onclick = () => register(false).catch(e => log('خطأ: ' + e.message));
  $('btnNewCode').onclick = () => register(true).catch(e => log('خطأ: ' + e.message));
  $('btnOff').onclick = async () => { localStorage.removeItem('rl_active'); if (devUnsub) devUnsub(); clearInterval(window._hb); await devCol().doc(devId).update({ online: false }); $('devCode').textContent = '—'; log('الجهاز متوقف'); };
  window.addEventListener('beforeunload', () => { if (devId && user) devCol().doc(devId).update({ online: false }); });

  // ---- host side: incoming request
  async function onRequest(sdoc) {
    if (pc) return; const s = sdoc.data(); const dd = (await devCol().doc(devId).get()).data();
    const ok = await C.checkProof(s.proof, dd.codeHash, sdoc.id);
    if (!ok) {
      await sdoc.ref.update({ status: 'rejected', reason: 'bad_code' }); badCount++; log('طلب برقم خاطئ تم رفضه (' + badCount + ')');
      if (badCount >= 5) { badCount = 0; await register(true); log('5 محاولات خاطئة: تم توليد رقم وصول جديد تلقائيا'); }
      return;
    }
    badCount = 0;
    const allow = confirm('طلب اتصال من "' + (s.fromName || 'جهاز') + '" (رقم صحيح).\nيستطيع تبادل الملفات ومشاهدة ما تشاركه أنت فقط.\nهل توافق؟');
    if (!allow) { await sdoc.ref.update({ status: 'rejected', reason: 'declined' }); return; }
    setupPc(sdoc.ref, 'host'); cur = { ref: sdoc.ref, name: s.fromName || 'جهاز', role: 'host', t0: Date.now(), feat: {} };
    await pc.setRemoteDescription(s.offer); const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
    await sdoc.ref.update({ answer: { type: ans.type, sdp: ans.sdp }, status: 'accepted' });
    listenIce(sdoc.ref, 'ctrl'); showSess(cur.name);
  }

  // ---- controller side
  async function connectTo(id, v) {
    const code = (prompt('أدخل رقم الوصول السري للجهاز "' + v.name + '" (8 أرقام)') || '').replace(/\s/g, '');
    if (!code) return;
    const sid = C.randomId(12), ref = devCol().doc(id).collection('sessions').doc(sid);
    setupPc(ref, 'ctrl'); dc = pc.createDataChannel('rl'); wireDc(); cur = { ref, name: v.name, role: 'ctrl', t0: Date.now(), feat: {} };
    const off = await pc.createOffer(); await pc.setLocalDescription(off);
    await ref.set({ status: 'requested', fromName: $('devName').value, offer: { type: off.type, sdp: off.sdp }, proof: await C.makeProof(code, v.salt, sid), createdAt: Date.now() });
    log('تم إرسال الطلب، بانتظار موافقة صاحب الجهاز...');
    const un = ref.onSnapshot(async d => {
      const x = d.data(); if (!x) return;
      if (x.status === 'rejected') { log('رُفض الطلب: ' + (x.reason === 'bad_code' ? 'الرقم خاطئ' : 'لم يوافق')); un(); closeAll(); }
      if (x.answer && pc && !pc.currentRemoteDescription) { await pc.setRemoteDescription(x.answer); listenIce(ref, 'dev'); showSess(v.name); }
      if (x.status === 'ended') { un(); closeAll(); }
    }); sessUnsubs.push(un);
  }

  function setupPc(ref, role) {
    pc = new RTCPeerConnection(C.buildIce(localStorage.getItem('rl_turn')));
    pc.onicecandidate = e => { if (e.candidate) ref.collection('ice').add({ from: role === 'ctrl' ? 'ctrl' : 'dev', c: e.candidate.toJSON() }); };
    pc.ontrack = e => { $('vRemote').srcObject = e.streams[0]; };
    pc.ondatachannel = e => { dc = e.channel; wireDc(); };
    const me = pc; pc.onconnectionstatechange = () => {
      log('الاتصال: ' + me.connectionState);
      if (['failed', 'closed'].includes(me.connectionState)) closeAll();
      else if (me.connectionState === 'disconnected') setTimeout(() => { if (pc === me && me.connectionState !== 'connected') { log('انقطع الاتصال'); closeAll(); } }, 10000);
    };
    pc.onnegotiationneeded = async () => { if (!pc.currentRemoteDescription) return; await renegotiate(); };
  }
  function listenIce(ref, other) {
    sessUnsubs.push(ref.collection('ice').where('from', '==', other).onSnapshot(s => s.docChanges().forEach(ch => { if (ch.type === 'added') pc.addIceCandidate(ch.doc.data().c).catch(() => {}); })));
  }
  // renegotiation (screen/camera added later) goes over the data channel, not Firebase
  let negotiating = false, again = false;
  async function renegotiate() {
    if (!dc || dc.readyState !== 'open' || !pc) return;
    if (negotiating || pc.signalingState !== 'stable') { again = true; return; }
    negotiating = true;
    try { const o = await pc.createOffer(); await pc.setLocalDescription(o); dc.send(JSON.stringify({ t: 'offer', sdp: o.sdp })); } catch (e) { negotiating = false; log('تفاوض: ' + e.message); }
  }
  function negDone() { negotiating = false; if (again) { again = false; renegotiate(); } }
  function showSess(name) {
    $('sess').style.display = ''; $('sessName').textContent = name; const host = cur && cur.role === 'host';
    $('allowWrap').style.display = host ? '' : 'none'; $('btnCtl').style.display = host ? 'none' : ''; $('allowCtl').checked = false;
    $('btnPick').style.display = host && window.rlNative ? '' : 'none'; $('chatBox').innerHTML = ''; $('rfiles').innerHTML = '';
  }

  // ---- data channel: files + signalling for renegotiation
  let rx = null;
  function wireDc() {
    dc.binaryType = 'arraybuffer'; dc.onopen = () => log('قناة البيانات مفتوحة');
    dc.onmessage = async e => {
      if (typeof e.data !== 'string') { if (rx) { rx.parts.push(e.data); rx.got += e.data.byteLength; rx.el.textContent = rx.name + ' ← ' + C.fmtSize(rx.got) + ' / ' + C.fmtSize(rx.size); } return; }
      const m = JSON.parse(e.data); if (await extra(m)) return;
      if (m.t === 'offer') { await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }); const a = await pc.createAnswer(); await pc.setLocalDescription(a); dc.send(JSON.stringify({ t: 'answer', sdp: a.sdp })); }
      if (m.t === 'answer') { await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); negDone(); }
      if (m.t === 'file') { const el = document.createElement('div'); $('files').prepend(el); rx = { name: m.name, size: m.size, got: 0, parts: [], el }; }
      if (m.t === 'end') { if (rx.got !== rx.size) { rx.el.textContent = rx.name + ' — ملف ناقص (' + C.fmtSize(rx.got) + ' من ' + C.fmtSize(rx.size) + ')، أعد الإرسال'; log('ملف ناقص: ' + rx.name); rx = null; return; } const blob = new Blob(rx.parts); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = rx.name; a.textContent = ' حفظ ' + rx.name; rx.el.textContent = ''; rx.el.appendChild(a); log('وصل ملف: ' + rx.name); rx = null; }
      if (m.t === 'stop') { $('vRemote').srcObject = null; }
    };
  }
  async function sendFiles(list) {
    if (!dc || dc.readyState !== 'open') return alert('لا يوجد اتصال');
    for (const f of list) {
      const el = document.createElement('div'); $('files').prepend(el);
      const t0 = Date.now(); dc.send(JSON.stringify({ t: 'file', name: f.name, size: f.size }));
      for (let off = 0; off < f.size; off += C.CHUNK) {
        while (dc.bufferedAmount > 1 << 20) await new Promise(r => setTimeout(r, 20));
        dc.send(await f.slice(off, off + C.CHUNK).arrayBuffer()); const done = Math.min(off + C.CHUNK, f.size), sp = done / Math.max(1, (Date.now() - t0) / 1000); el.textContent = f.name + ' → ' + Math.round(done * 100 / f.size) + '% (' + C.fmtSize(done) + ' / ' + C.fmtSize(f.size) + ') ' + C.fmtSize(sp) + '/s';
      }
      dc.send(JSON.stringify({ t: 'end' })); el.textContent = f.name + ' أُرسل';
    }
  }
  $('fileIn').onchange = async e => { await sendFiles([...e.target.files]); e.target.value = ''; };
  const dz = document.querySelector('.drop');
  ['dragover', 'dragenter'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.style.borderColor = 'var(--pri)'; }));
  dz.addEventListener('dragleave', () => { dz.style.borderColor = ''; });
  dz.addEventListener('drop', e => { e.preventDefault(); dz.style.borderColor = ''; if (e.dataTransfer && e.dataTransfer.files.length) { feat('files'); sendFiles([...e.dataTransfer.files]); } });
  document.addEventListener('paste', e => { const fl = e.clipboardData && [...e.clipboardData.files]; if (fl && fl.length && cur) { feat('files'); sendFiles(fl); } });

  // ---- screen + camera, always with a visible red banner
  async function share(kind) {
    try {
      if (kind === 'screen' && N && N.sources) { const id = await pickSource(); if (!id) return; await N.setSource(id); }
      const st = kind === 'screen' ? await navigator.mediaDevices.getDisplayMedia({ video: true }) : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreams.push(st); st.getTracks().forEach(t => { pc.addTrack(t, st); t.onended = updBanner; });
      $('vLocal').srcObject = st; updBanner();
    } catch (e) { log('تعذر: ' + e.message); }
  }
  function updBanner() {
    if (cur && cur.role === 'host' && $('allowCtl').checked) { banner('التحكم عن بعد مفعل: الطرف الآخر يتحكم بجهازك الآن — ألغِ الخيار أو أنهِ الجلسة للإيقاف'); return; }
    const live = localStreams.filter(s => s.getTracks().some(t => t.readyState === 'live'));
    banner(live.length ? 'أنت تشارك الآن ' + (live.length) + ' (شاشة/كاميرا) مع "' + (cur ? cur.name : '') + '" — اضغط إنهاء الجلسة للإيقاف' : '');
  }
  $('btnScreen').onclick = () => share('screen'); $('btnCam').onclick = () => share('cam');
  $('btnEnd').onclick = async () => { try { await cur.ref.update({ status: 'ended' }); } catch (e) {} closeAll(); };
  function closeAll() {
    saveHistory(); cleanup();
    if (window.rlNative) window.rlNative.ctlStop();ctlOn = false;
    localStreams.forEach(s => s.getTracks().forEach(t => t.stop())); localStreams = [];
    sessUnsubs.forEach(u => u()); sessUnsubs = []; negotiating = false; again = false; if (pc) { pc.onconnectionstatechange = null; pc.close(); } pc = null; dc = null; cur = null;
    $('sess').style.display = 'none'; $('vRemote').srcObject = null; $('vLocal').srcObject = null; banner(''); log('انتهت الجلسة');
  }

  // ================= v0.3 extras =================
  const N = window.rlNative; let ctlOn = false, scr = null, lastMove = 0;
  const feat = k => { if (cur) cur.feat[k] = 1; };
  function addChat(who, text, me) {
    const d = document.createElement('div'); d.style.cssText = 'padding:6px 10px;margin:3px 0;border-radius:10px;font-size:13px;background:' + (me ? 'var(--pri)' : 'var(--card2)') + ';color:' + (me ? '#fff' : 'inherit') + ';width:fit-content;max-width:80%;' + (me ? '' : 'margin-inline-start:auto');
    d.textContent = text; $('chatBox').appendChild(d); $('chatBox').scrollTop = 1e9;
  }
  function sendJ(o) { if (dc && dc.readyState === 'open') dc.send(JSON.stringify(o)); }
  $('chatSend').onclick = () => { const t = $('chatIn').value.trim(); if (!t) return; sendJ({ t: 'chat', text: t }); addChat('أنا', t, true); $('chatIn').value = ''; feat('chat'); };
  $('chatIn').onkeydown = e => { if (e.key === 'Enter') $('chatSend').click(); };
  $('btnClip').onclick = async () => { try { const t = await navigator.clipboard.readText(); if (!t) return log('الحافظة فارغة'); sendJ({ t: 'clip', text: t.slice(0, 100000) }); log('أُرسلت الحافظة (' + t.length + ' حرف)'); feat('clip'); } catch (e) { log('تعذر قراءة الحافظة: ' + e.message); } };
  function showClip(text) {
    const d = document.createElement('div'); d.style.cssText = 'background:var(--card2);padding:8px 12px;border-radius:10px;margin:4px 0;font-size:13px'; d.textContent = 'وصل نص (' + text.length + ' حرف) ';
    const b = document.createElement('button'); b.className = 'gray'; b.textContent = 'نسخ'; b.onclick = () => navigator.clipboard.writeText(text).then(() => { b.textContent = 'تم '; }); d.appendChild(b); $('chatBox').appendChild(d);
  }
  // opt-in remote control: the host decides, the host can cancel any time
  $('allowCtl').onchange = async () => {
    const on = $('allowCtl').checked;
    if (on && !N) { $('allowCtl').checked = false; return alert('التحكم عن بعد يخدم فقط في نسخة exe على ويندوز'); }
    if (on) scr = await N.screen(); else N.ctlStop();
    sendJ({ t: 'ctlstate', on }); feat('ctl'); updBanner(); log(on ? 'سمحت بالتحكم عن بعد' : 'أُلغي التحكم عن بعد');
  };
  $('btnCtl').onclick = () => { if (!ctlOn) return alert('صاحب الجهاز لم يسمح بالتحكم بعد'); $('vRemote').focus(); log('انقر على الشاشة وتحكم'); };
  function norm(e) {
    const v = $('vRemote'), r = v.getBoundingClientRect(), vw = v.videoWidth || 16, vh = v.videoHeight || 9, k = Math.min(r.width / vw, r.height / vh), w = vw * k, h = vh * k;
    const x = (e.clientX - r.left - (r.width - w) / 2) / w, y = (e.clientY - r.top - (r.height - h) / 2) / h;
    return (x < 0 || x > 1 || y < 0 || y > 1) ? null : { x, y };
  }
  const vR = $('vRemote');
  vR.addEventListener('mousemove', e => { if (!ctlOn || Date.now() - lastMove < 40) return; const n = norm(e); if (n) { lastMove = Date.now(); sendJ({ t: 'ctl', k: 'm', x: n.x, y: n.y }); } });
  vR.addEventListener('mousedown', e => { if (!ctlOn) return; vR.focus(); sendJ({ t: 'ctl', k: e.button === 2 ? 'rd' : 'ld' }); e.preventDefault(); });
  vR.addEventListener('mouseup', e => { if (ctlOn) sendJ({ t: 'ctl', k: e.button === 2 ? 'ru' : 'lu' }); });
  vR.addEventListener('contextmenu', e => { if (ctlOn) e.preventDefault(); });
  vR.addEventListener('wheel', e => { if (ctlOn) { sendJ({ t: 'ctl', k: 'w', d: e.deltaY > 0 ? -120 : 120 }); e.preventDefault(); } }, { passive: false });
  vR.addEventListener('keydown', e => { if (!ctlOn) return; const k = C.keyToSendKeys(e.key); if (k && !e.ctrlKey && !e.altKey) { sendJ({ t: 'ctl', k: 'k', v: k }); e.preventDefault(); } });
  function doCtl(m) {
    if (!$('allowCtl').checked || !N || !scr) return;
    if (m.k === 'm') N.ctl({ k: 'm', a: Math.max(0, Math.min(scr.w - 1, Math.round(m.x * scr.w))), b: Math.max(0, Math.min(scr.h - 1, Math.round(m.y * scr.h))) });
    else if (m.k === 'w') N.ctl({ k: 'w', a: m.d | 0 });
    else if (m.k === 'k') N.ctl({ k: 'k', v: String(m.v).slice(0, 20) });
    else if (['ld', 'lu', 'rd', 'ru'].includes(m.k)) N.ctl({ k: m.k });
  }
  // remote folder browsing (host shares ONE folder, chosen by its owner in the exe)
  let rcur = '';
  $('btnPick').onclick = async () => { const p = await N.pick(); if (p) log('المجلد المشارك: ' + p); };
  $('btnBrowse').onclick = () => { rcur = ''; sendJ({ t: 'ls', p: '' }); feat('browse'); };
  function showList(p, items) {
    rcur = p; $('rpath').textContent = '/' + p; const box = $('rfiles'); box.innerHTML = '';
    if (p) { const up = document.createElement('div'); up.textContent = '..'; up.style.cursor = 'pointer'; up.onclick = () => sendJ({ t: 'ls', p: p.split('/').slice(0, -1).join('/') }); box.appendChild(up); }
    items.forEach(i => {
      const d = document.createElement('div'); d.style.cursor = 'pointer'; const full = (p ? p + '/' : '') + i.name;
      d.textContent = (i.dir ? '[مجلد] ' : '') + i.name + (i.dir ? '' : '  (' + C.fmtSize(i.size) + ')  تنزيل');
      d.onclick = () => sendJ(i.dir ? { t: 'ls', p: full } : { t: 'get', p: full }); box.appendChild(d);
    });
    if (!items.length) box.textContent = 'المجلد فارغ';
  }
  async function hostSendPath(rel) {
    const st = await N.stat(rel); sendJ({ t: 'file', name: st.name, size: st.size });
    for (let off = 0; off < st.size; off += C.CHUNK) { while (dc.bufferedAmount > 1 << 20) await new Promise(r => setTimeout(r, 20)); dc.send(await N.read(rel, off, C.CHUNK)); }
    sendJ({ t: 'end' }); log('أُرسل ملف: ' + st.name);
  }
  async function extra(m) {
    if (m.t === 'chat') { addChat('الطرف الآخر', String(m.text).slice(0, 2000)); return true; }
    if (m.t === 'clip') { showClip(String(m.text)); return true; }
    if (m.t === 'ctlstate') { ctlOn = !!m.on; $('btnCtl').textContent = 'تحكم عن بعد: ' + (ctlOn ? 'مسموح، انقر على الشاشة' : 'متوقف'); log(ctlOn ? 'صاحب الجهاز سمح بالتحكم' : 'أُلغي التحكم'); return true; }
    if (m.t === 'ctl') { doCtl(m); return true; }
    if (m.t === 'ls' || m.t === 'get') {
      if (!(cur && cur.role === 'host')) return true;
      try {
        if (!N || !(await N.shared())) return sendJ({ t: 'err', msg: 'صاحب الجهاز لم يختر مجلدا للمشاركة' }), true;
        if (!C.isSafeRel(m.p || '')) throw new Error('مسار غير مسموح');
        if (m.t === 'ls') sendJ({ t: 'lsr', p: m.p || '', items: await N.ls(m.p || '') }); else await hostSendPath(m.p);
      } catch (e) { sendJ({ t: 'err', msg: e.message }); }
      return true;
    }
    if (m.t === 'lsr') { showList(m.p, m.items || []); return true; }
    if (m.t === 'err') { log('الطرف الآخر: ' + m.msg); alert(m.msg); return true; }
    return false;
  }
  function cleanup() {
    if (!cur || cur.role !== 'host' || !cur.ref) return; const ref = cur.ref;
    setTimeout(async () => { try { const ice = await ref.collection('ice').get(); await Promise.all(ice.docs.map(d => d.ref.delete())); await ref.delete(); } catch (e) {} }, 3000);
  }
  // session history (Firestore, owner only)
  function saveHistory() {
    if (!cur || !db || !user) return; const c = cur; if (c.saved) return; c.saved = 1;
    if (localStreams.length) c.feat.media = 1;
    db.collection('users').doc(user.uid).collection('history').add({ peer: c.name, role: c.role, start: c.t0, end: Date.now(), features: Object.keys(c.feat) }).catch(() => {});
  }
  const _init = init; init = function () {
    _init();
    db.collection('users').doc(user.uid).collection('history').orderBy('start', 'desc').limit(15).onSnapshot(s => {
      const h = $('hist'); h.innerHTML = ''; s.forEach(d => { const v = d.data(); const el = document.createElement('div');
        el.style.cssText = 'padding:7px 0;border-bottom:1px solid var(--line)'; el.textContent = new Date(v.start).toLocaleString('ar-DZ') + '  ·  ' + (v.role === 'host' ? 'دخل إلى جهازي: ' : 'اتصلت بـ ') + v.peer + '  ·  ' + Math.max(1, Math.round((v.end - v.start) / 60000)) + ' د  ·  ' + (v.features || []).join('، '); h.appendChild(el); });
      if (!h.children.length) h.textContent = 'لا توجد جلسات بعد.';
    });
    if (N) $('autoStart').onchange = async () => { await N.autostart($('autoStart').checked); if ($('autoStart').checked) register(false).catch(() => {}); };
  };
  if (!N) $('autoStart').parentNode.style.display = 'none';

  $('turnCfg').value = localStorage.getItem('rl_turn') || '';
  $('saveTurn').onclick = () => { localStorage.setItem('rl_turn', $('turnCfg').value); log('حُفظت خوادم الاتصال (' + C.parseIce($('turnCfg').value).length + ')'); };
  // screen/window picker (exe): choose which screen or window to share
  function pickSource() {
    return new Promise(async resolve => {
      const list = await N.sources(); const g = $('pickGrid'); g.innerHTML = '';
      list.forEach(x => { const d = document.createElement('div'); d.className = 'dev'; d.style.cursor = 'pointer'; d.innerHTML = '<img style="width:100%;border-radius:8px" src="' + x.thumb + '"><b></b>'; d.querySelector('b').textContent = x.name;
        d.onclick = () => { $('picker').style.display = 'none'; resolve(x.id); }; g.appendChild(d); });
      $('pickCancel').onclick = () => { $('picker').style.display = 'none'; resolve(null); }; $('picker').style.display = 'block';
    });
  }
  let lastAct = Date.now();
  ['mousedown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { lastAct = Date.now(); }));
  setInterval(() => { if (cur && cur.role === 'host' && !localStreams.length && !$('allowCtl').checked && Date.now() - lastAct > 30 * 60000) { log('انتهت الجلسة لعدم النشاط (30 دقيقة)'); sendJ({ t: 'chat', text: 'انتهت الجلسة لعدم النشاط' }); closeAll(); } }, 60000);
  // ===== touch support (phones/tablets): tap = click, two-finger tap = right click, two-finger drag = scroll =====
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)) { $('btnScreen').style.display = 'none'; }
  let tp = null;
  const pt = t => ({ clientX: t.clientX, clientY: t.clientY });
  vR.addEventListener('touchstart', e => {
    if (!ctlOn) return; e.preventDefault();
    tp = { n: e.touches.length, x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), moved: 0, y2: e.touches.length > 1 ? (e.touches[0].clientY + e.touches[1].clientY) / 2 : 0, max: e.touches.length };
    if (e.touches.length === 1) { const n = norm(pt(e.touches[0])); if (n) sendJ({ t: 'ctl', k: 'm', x: n.x, y: n.y }); }
  }, { passive: false });
  vR.addEventListener('touchmove', e => {
    if (!ctlOn || !tp) return; e.preventDefault(); tp.max = Math.max(tp.max, e.touches.length);
    if (e.touches.length === 1) { tp.moved += Math.abs(e.touches[0].clientX - tp.x) + Math.abs(e.touches[0].clientY - tp.y); tp.x = e.touches[0].clientX; tp.y = e.touches[0].clientY;
      if (Date.now() - lastMove > 40) { const n = norm(pt(e.touches[0])); if (n) { lastMove = Date.now(); sendJ({ t: 'ctl', k: 'm', x: n.x, y: n.y }); } } }
    else if (e.touches.length === 2) { const my = (e.touches[0].clientY + e.touches[1].clientY) / 2, d = my - tp.y2; tp.moved += Math.abs(d); if (Math.abs(d) > 12) { sendJ({ t: 'ctl', k: 'w', d: d > 0 ? 120 : -120 }); tp.y2 = my; } }
  }, { passive: false });
  vR.addEventListener('touchend', e => {
    if (!ctlOn || !tp) return; e.preventDefault();
    if (e.touches.length === 0 && tp.moved < 12 && Date.now() - tp.t < 500) { const b = tp.max >= 2 ? ['rd', 'ru'] : ['ld', 'lu']; sendJ({ t: 'ctl', k: b[0] }); sendJ({ t: 'ctl', k: b[1] }); }
    if (e.touches.length === 0) tp = null;
  }, { passive: false });
  // on-screen keyboard for touch devices: a hidden input collects text and sends it as keys
  const kb = $('kbIn');
  if (isTouch) $('btnKb').style.display = '';
  $('btnKb').onclick = () => { if (!ctlOn) return alert('صاحب الجهاز لم يسمح بالتحكم بعد'); kb.style.pointerEvents = 'auto'; kb.focus(); };
  kb.addEventListener('blur', () => { kb.style.pointerEvents = 'none'; kb.value = ''; });
  kb.addEventListener('beforeinput', e => {
    if (!ctlOn) return; e.preventDefault();
    if (e.inputType === 'deleteContentBackward') sendJ({ t: 'ctl', k: 'k', v: '{BACKSPACE}' });
    else if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') sendJ({ t: 'ctl', k: 'k', v: '{ENTER}' });
    else if (e.data) for (const ch of e.data) { const k = C.keyToSendKeys(ch); if (k) sendJ({ t: 'ctl', k: 'k', v: k }); }
  });
  kb.addEventListener('keydown', e => { if (!ctlOn) return; if (e.key === 'Enter') { sendJ({ t: 'ctl', k: 'k', v: '{ENTER}' }); e.preventDefault(); } if (e.key === 'Backspace') { sendJ({ t: 'ctl', k: 'k', v: '{BACKSPACE}' }); e.preventDefault(); } });
  // ===============================================
})();
