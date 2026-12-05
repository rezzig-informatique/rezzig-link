const { contextBridge, ipcRenderer: r } = require('electron');
contextBridge.exposeInMainWorld('rlNative', {
  sources: () => r.invoke('rl:sources'), setSource: id => r.invoke('rl:setsource', id),
  screen: () => r.invoke('rl:screen'), ctl: ev => r.invoke('rl:ctl', ev), ctlStop: () => r.invoke('rl:ctlstop'),
  shared: () => r.invoke('rl:shared'), pick: () => r.invoke('rl:pick'), ls: p => r.invoke('rl:ls', p),
  stat: p => r.invoke('rl:stat', p), read: (p, o, l) => r.invoke('rl:read', p, o, l), autostart: on => r.invoke('rl:autostart', on)
});
