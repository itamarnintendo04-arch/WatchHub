// WatchHub desktop shell: loads the built web app from ./web.
const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 360,
    backgroundColor: '#0f0f1a',
    autoHideMenuBar: true,
    title: 'WatchHub',
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });

  // Desktop app is not bound by browser CORS rules: allow addons that don't send CORS headers.
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...details.responseHeaders };
    const hasCors = Object.keys(headers).some((k) => k.toLowerCase() === 'access-control-allow-origin');
    if (!hasCors) headers['Access-Control-Allow-Origin'] = ['*'];
    callback({ responseHeaders: headers });
  });

  // External links (addon configure pages, magnet links, external players) open in the OS.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.loadFile(path.join(__dirname, 'web', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
