const { contextBridge, ipcRenderer } = require('electron');

const INVOKE_CHANNELS = new Set([
  'tab:new',
  'tab:activate',
  'tab:close',
  'nav:go',
  'nav:action',
  'devtools:open',
  'bookmark:add',
  'data:get',
  'download:list',
  'shields:toggle',
  'app:info',
  'window:control',
]);

function subscribe(channel, listener) {
  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function');
  }
  const handler = (_event, data) => listener(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('sun', {
  invoke(channel, ...args) {
    if (!INVOKE_CHANNELS.has(channel)) {
      throw new Error('Blocked IPC');
    }
    return ipcRenderer.invoke(channel, ...args);
  },
  onTabs: (listener) => subscribe('tabs:state', listener),
  onCopy: (listener) => subscribe('clipboard:copy', listener),
});
