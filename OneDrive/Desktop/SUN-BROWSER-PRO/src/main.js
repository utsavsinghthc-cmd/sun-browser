const { app, BrowserWindow, WebContentsView, ipcMain, session, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { isAllowedNavigation, isHttpUrl, normalizeUrl } = require('./navigation');

const APP_NAME = 'SUN BROWSER';
const HOME_PATH = path.join(__dirname, 'home.html');
const HOME_URL = pathToFileURL(HOME_PATH).href;
const SHELL_URL = pathToFileURL(path.join(__dirname, 'index.html')).href;
const BLOCKED_DOMAINS = new Set([
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'adnxs.com',
  'taboola.com',
  'outbrain.com',
  'scorecardresearch.com',
  'hotjar.com',
  'googletagmanager.com',
]);

app.setName(APP_NAME);
app.setAppUserModelId('in.sunbrowser.desktop');

let win;
let nextTabId = 1;
let activeTabId = null;
let shieldsEnabled = true;
const tabs = new Map();
const downloads = [];
const reservedDownloadPaths = new Set();
const configuredSessions = new WeakSet();
const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
}

app.on('second-instance', () => {
  if (!win || win.isDestroyed()) {
    return;
  }
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
});

function dataFilePath() {
  return path.join(app.getPath('userData'), 'sun-data.json');
}

function readData() {
  try {
    const data = JSON.parse(fs.readFileSync(dataFilePath(), 'utf8'));
    if (!data || !Array.isArray(data.bookmarks) || !Array.isArray(data.history)) {
      throw new Error('Stored browser data has an invalid format');
    }
    return data;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return { bookmarks: [], history: [] };
    }
    throw error;
  }
}

function writeData(data) {
  const filePath = dataFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function activeTab() {
  return tabs.get(activeTabId);
}

function tabForWebContents(webContents) {
  for (const tab of tabs.values()) {
    if (tab.view.webContents === webContents) {
      return tab;
    }
  }
  return undefined;
}

function sendState() {
  if (!win || win.isDestroyed()) {
    return;
  }
  win.webContents.send('tabs:state', {
    tabs: [...tabs.values()].map(({ id, title, url, loading, isPrivate }) => ({
      id,
      title,
      url,
      loading,
      private: isPrivate,
    })),
    activeId: activeTabId,
    shields: shieldsEnabled,
  });
}

function setTabBounds() {
  if (!win || win.isDestroyed()) {
    return;
  }
  const [width, height] = win.getContentSize();
  for (const tab of tabs.values()) {
    if (!tab.view.webContents.isDestroyed()) {
      tab.view.setBounds({
        x: 0,
        y: 108,
        width: Math.max(0, width),
        height: Math.max(0, height - 108),
      });
    }
  }
}

function configureSession(browserSession, isPrivate) {
  if (configuredSessions.has(browserSession)) {
    return;
  }
  configuredSessions.add(browserSession);

  browserSession.webRequest.onBeforeRequest((details, callback) => {
    if (!shieldsEnabled) {
      callback({});
      return;
    }

    const hostname = new URL(details.url).hostname.toLowerCase();
    const shouldBlock = [...BLOCKED_DOMAINS].some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
    );
    callback(shouldBlock ? { cancel: true } : {});
  });

  browserSession.setPermissionRequestHandler((requestingWebContents, permission, callback) => {
    callback(permission === 'fullscreen' && Boolean(tabForWebContents(requestingWebContents)));
  });

  browserSession.on('will-download', (_event, item) => {
    const filename = path.basename(item.getFilename()) || 'download';
    const extension = path.extname(filename);
    const stem = extension ? filename.slice(0, -extension.length) : filename;
    let targetPath = path.join(app.getPath('downloads'), filename);
    let suffix = 1;
    while (reservedDownloadPaths.has(targetPath) || fs.existsSync(targetPath)) {
      targetPath = path.join(app.getPath('downloads'), `${stem} (${suffix++})${extension}`);
    }
    reservedDownloadPaths.add(targetPath);
    const download = {
      filename: path.basename(targetPath),
      path: targetPath,
      state: 'downloading',
      startedAt: Date.now(),
      private: isPrivate,
    };
    downloads.unshift(download);
    downloads.splice(50);
    item.setSavePath(targetPath);
    item.once('done', (_doneEvent, state) => {
      download.state = state;
      download.finishedAt = Date.now();
      reservedDownloadPaths.delete(targetPath);
    });
  });
}

function saveHistory(tab) {
  if (tab.isPrivate || !tab.url || tab.url === HOME_URL || tab.url.startsWith('devtools://')) {
    return;
  }
  try {
    const data = readData();
    data.history.unshift({ url: tab.url, title: tab.title, date: Date.now() });
    data.history = data.history.slice(0, 1000);
    writeData(data);
  } catch (error) {
    console.error('Could not save browsing history:', error);
  }
}

function attachTabEvents(tab) {
  const webContents = tab.view.webContents;

  webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) {
      createTab(url, tab.isPrivate);
    }
    return { action: 'deny' };
  });
  webContents.on('page-title-updated', (_event, title) => {
    tab.title = title;
    sendState();
  });
  webContents.on('did-navigate', (_event, url) => {
    tab.url = url;
    saveHistory(tab);
    sendState();
  });
  webContents.on('did-navigate-in-page', (_event, url) => {
    tab.url = url;
    sendState();
  });
  webContents.on('did-start-loading', () => {
    tab.loading = true;
    sendState();
  });
  webContents.on('did-stop-loading', () => {
    tab.loading = false;
    sendState();
  });
  webContents.on('render-process-gone', () => {
    tab.title = 'Tab crashed';
    sendState();
  });
  webContents.on('context-menu', (_event, params) => {
    const template = [];
    if (params.selectionText) {
      template.push({ label: 'Copy', role: 'copy' });
    }
    if (params.isEditable) {
      template.push({ label: 'Cut', role: 'cut' }, { label: 'Paste', role: 'paste' }, { type: 'separator' });
    }
    if (isHttpUrl(params.linkURL)) {
      template.push(
        { label: 'Open link in new tab', click: () => createTab(params.linkURL, tab.isPrivate) },
        { label: 'Copy link', click: () => win.webContents.send('clipboard:copy', params.linkURL) },
      );
    }
    if (isHttpUrl(params.srcURL)) {
      template.push({ label: 'Open image in new tab', click: () => createTab(params.srcURL, tab.isPrivate) });
    }
    template.push(
      { type: 'separator' },
      { label: 'Back', click: () => webContents.canGoBack() && webContents.goBack() },
      { label: 'Reload', click: () => webContents.reload() },
      { label: 'Inspect', click: () => webContents.inspectElement(params.x, params.y) },
    );
    Menu.buildFromTemplate(template).popup({ window: win });
  });
}

function createTab(url = '', isPrivate = false) {
  const tabId = nextTabId++;
  const browserSession = isPrivate
    ? session.fromPartition(`sun-private-${tabId}`, { cache: false })
    : session.defaultSession;
  configureSession(browserSession, isPrivate);

  const view = new WebContentsView({
    webPreferences: {
      session: browserSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: true,
    },
  });
  const tab = {
    id: tabId,
    view,
    title: 'New Tab',
    url: '',
    loading: false,
    isPrivate,
    allowedFileUrl: null,
  };
  tabs.set(tabId, tab);
  win.contentView.addChildView(view);
  attachTabEvents(tab);
  activateTab(tabId);

  if (url) {
    const targetUrl = normalizeUrl(url);
    if (targetUrl.startsWith('file:')) {
      tab.allowedFileUrl = targetUrl;
    }
    view.webContents.loadURL(targetUrl).catch((error) => {
      console.error(`Could not load address in tab ${tabId}:`, error);
    });
  } else {
    view.webContents.loadFile(HOME_PATH).catch((error) => {
      console.error('Could not load the SUN BROWSER home page:', error);
    });
  }
  sendState();
  return tabId;
}

function activateTab(tabId) {
  const tab = tabs.get(tabId);
  if (!tab) {
    throw new Error('Tab does not exist');
  }
  for (const currentTab of tabs.values()) {
    currentTab.view.setVisible(currentTab.id === tab.id);
  }
  activeTabId = tab.id;
  setTabBounds();
  sendState();
}

function closeTab(tabId) {
  const tab = tabs.get(tabId);
  if (!tab) {
    throw new Error('Tab does not exist');
  }

  tabs.delete(tab.id);
  win.contentView.removeChildView(tab.view);
  tab.view.webContents.close();
  if (activeTabId === tab.id) {
    const nextTabId = [...tabs.keys()].pop();
    if (nextTabId) {
      activateTab(nextTabId);
    } else {
      createTab();
    }
  }
  sendState();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#101116',
    title: APP_NAME,
    icon: path.join(__dirname, '..', 'assets', 'sun-logo.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile(path.join(__dirname, 'index.html')).catch((error) => {
    console.error('Could not load the SUN BROWSER window:', error);
    app.quit();
  });
  win.on('resize', setTabBounds);
  win.webContents.on('did-finish-load', () => {
    if (!tabs.size) {
      createTab();
    }
    setTabBounds();
  });
  win.on('closed', () => {
    for (const tab of tabs.values()) {
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    }
    tabs.clear();
    activeTabId = null;
    win = null;
  });
}

function assertTrustedShell(event) {
  if (!win || win.isDestroyed() || event.sender !== win.webContents) {
    throw new Error('IPC is only available to the SUN BROWSER window');
  }
}

function registerTrustedHandler(channel, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    assertTrustedShell(event);
    return handler(...args);
  });
}

registerTrustedHandler('tab:new', (url, isPrivate) => {
  if (url !== undefined && typeof url !== 'string') {
    throw new TypeError('Tab address must be a string');
  }
  if (isPrivate !== undefined && typeof isPrivate !== 'boolean') {
    throw new TypeError('Private tab flag must be a boolean');
  }
  return createTab(url || '', isPrivate === true);
});
registerTrustedHandler('tab:activate', (tabId) => {
  if (!Number.isSafeInteger(tabId)) {
    throw new TypeError('Tab ID must be an integer');
  }
  activateTab(tabId);
});
registerTrustedHandler('tab:close', (tabId) => {
  if (!Number.isSafeInteger(tabId)) {
    throw new TypeError('Tab ID must be an integer');
  }
  closeTab(tabId);
});
registerTrustedHandler('nav:go', (value) => {
  if (typeof value !== 'string') {
    throw new TypeError('Address must be a string');
  }
  const tab = activeTab();
  if (!tab) {
    throw new Error('There is no active tab');
  }
  const targetUrl = normalizeUrl(value);
  tab.allowedFileUrl = targetUrl.startsWith('file:') ? targetUrl : null;
  return tab.view.webContents.loadURL(targetUrl);
});
registerTrustedHandler('nav:action', (action) => {
  const tab = activeTab();
  if (!tab) {
    throw new Error('There is no active tab');
  }
  const webContents = tab.view.webContents;
  if (action === 'back' && webContents.canGoBack()) {
    webContents.goBack();
  } else if (action === 'forward' && webContents.canGoForward()) {
    webContents.goForward();
  } else if (action === 'reload') {
    webContents.reload();
  } else if (action === 'home') {
    tab.allowedFileUrl = null;
    return webContents.loadFile(HOME_PATH);
  } else if (!['back', 'forward'].includes(action)) {
    throw new TypeError('Unsupported navigation action');
  }
});
registerTrustedHandler('devtools:open', () => activeTab()?.view.webContents.openDevTools({ mode: 'detach' }));
registerTrustedHandler('bookmark:add', () => {
  const tab = activeTab();
  if (!tab) {
    throw new Error('There is no active tab');
  }
  if (tab.isPrivate) {
    throw new Error('Bookmarks are unavailable in private tabs');
  }
  const data = readData();
  if (!data.bookmarks.some((bookmark) => bookmark.url === tab.url)) {
    data.bookmarks.unshift({ url: tab.url, title: tab.title });
    writeData(data);
  }
  return data.bookmarks;
});
registerTrustedHandler('data:get', () => readData());
registerTrustedHandler('download:list', () => {
  const isPrivate = activeTab()?.isPrivate === true;
  return downloads
    .filter((download) => download.private === isPrivate)
    .map(({ filename, path: filePath, state, startedAt, finishedAt }) => ({
      filename,
      path: filePath,
      state,
      startedAt,
      finishedAt,
    }));
});
registerTrustedHandler('shields:toggle', () => {
  shieldsEnabled = !shieldsEnabled;
  sendState();
  return shieldsEnabled;
});
registerTrustedHandler('app:info', () => ({ name: APP_NAME, version: app.getVersion() }));
registerTrustedHandler('window:control', (action) => {
  if (!win || win.isDestroyed()) {
    throw new Error('SUN BROWSER window is not available');
  }
  if (action === 'minimize') {
    win.minimize();
  } else if (action === 'maximize') {
    win.isMaximized() ? win.unmaximize() : win.maximize();
  } else if (action === 'close') {
    win.close();
  } else {
    throw new TypeError('Unsupported window action');
  }
});

app.on('web-contents-created', (_event, webContents) => {
  webContents.on('will-navigate', (event, url) => {
    if (webContents === win?.webContents) {
      if (url !== SHELL_URL) {
        event.preventDefault();
      }
      return;
    }

    const tab = tabForWebContents(webContents);
    if (!tab || !isAllowedNavigation(url, HOME_URL, tab.allowedFileUrl)) {
      event.preventDefault();
      return;
    }
    if (url === tab.allowedFileUrl) {
      tab.allowedFileUrl = null;
    }
  });
  webContents.on('will-frame-navigate', (event, url, isMainFrame) => {
    if (!isMainFrame && url.startsWith('file:')) {
      event.preventDefault();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.whenReady()
  .then(() => {
    if (!hasSingleInstanceLock) {
      return;
    }
    configureSession(session.defaultSession, false);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  })
  .catch((error) => {
    console.error('SUN BROWSER failed to start:', error);
    app.exit(1);
  });
