// WatchHub desktop shell: loads the built web app from ./web.
const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');

const PROTOCOL = 'watchhub';
const INDEX = path.join(__dirname, 'web', 'index.html');
let win = null;

// Exposes video.audioTracks so the player can switch audio tracks (multi-language files).
app.commandLine.appendSwitch('enable-blink-features', 'AudioVideoTracks');

// watchhub://login-callback?code=… comes back here after Google / e-mail sign-in.
if (process.defaultApp && process.argv.length >= 2) {
  app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(PROTOCOL);
}

function handleDeepLink(url) {
  if (!url || !url.startsWith(`${PROTOCOL}://`) || !win) return;
  const u = new URL(url);
  const query = {};
  for (const k of ['code', 'error', 'error_description']) if (u.searchParams.get(k)) query[k] = u.searchParams.get(k);
  // Reload the app with ?code=… – supabase-js exchanges it for a session (PKCE).
  win.loadFile(INDEX, { query, hash: '/account' });
  if (win.isMinimized()) win.restore();
  win.focus();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => handleDeepLink(argv.find((a) => a.startsWith(`${PROTOCOL}://`))));
  app.on('open-url', (e, url) => {
    e.preventDefault();
    handleDeepLink(url);
  });

  app.whenReady().then(() => {
    // Desktop is not bound by browser CORS: allow addons that don't send CORS headers.
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      const headers = { ...details.responseHeaders };
      const hasCors = Object.keys(headers).some((k) => k.toLowerCase() === 'access-control-allow-origin');
      if (!hasCors) headers['Access-Control-Allow-Origin'] = ['*'];
      callback({ responseHeaders: headers });
    });

    win = new BrowserWindow({
      width: 1400,
      height: 900,
      minWidth: 360,
      backgroundColor: '#0f0f1a',
      autoHideMenuBar: true,
      title: 'WatchHub',
      icon: path.join(__dirname, 'build', 'icon.png'),
      webPreferences: { contextIsolation: true, nodeIntegration: false },
    });
    // External links (sign-in, addon configure pages, magnets, external players) open in the OS.
    win.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: 'deny' };
    });
    win.loadFile(INDEX);
    handleDeepLink(process.argv.find((a) => a.startsWith(`${PROTOCOL}://`)));
  });

  app.on('window-all-closed', () => app.quit());
}
