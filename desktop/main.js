/* ================= نسخة الكمبيوتر (Electron) =================
   البرنامج بيشتغل من ملفات محلية على الجهاز (مش تحميل من النت).
   بنقدّم الملفات من سيرفر محلي صغير على 127.0.0.1 ببورت ثابت،
   عشان الـservice worker وIndexedDB يشتغلوا زي التاب بالظبط،
   والبيانات تفضل محفوظة بين التشغيلات، والمزامنة مع Supabase تشتغل.

   التحديث التلقائي: البرنامج بيفحص GitHub Releases بتاع ريبو المدرسة
   (ملف latest.yml) عند التشغيل وكل ٦ ساعات، بينزّل التحديث في الخلفية،
   وبيطبّقه عند إعادة التشغيل أو بزرار «إعادة التشغيل الآن».
   بيانات البرنامج (IndexedDB على نفس البورت) بتفضل زي ما هي بعد التحديث.
*/
const { app, BrowserWindow, Menu, shell, dialog, session, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');
const http = require('http');

const PORT = 41723;            // بورت ثابت: عليه بتتحفظ بيانات البرنامج (IndexedDB)
const ROOT = path.join(__dirname, 'app');
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;   // فحص التحديثات كل ٦ ساعات
const FIRST_CHECK_MS = 8 * 1000;             // أول فحص بعد التشغيل بـ٨ ثواني

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function safePath(urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  if (p === '/' || p === '') p = '/index.html';
  const full = path.normalize(path.join(ROOT, p));
  if (!full.startsWith(ROOT)) return null;
  return full;
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const file = safePath(req.url || '/');
      if (!file) { res.writeHead(403); res.end('forbidden'); return; }
      fs.readFile(file, (err, data) => {
        if (err) {
          // أي مسار غير موجود يرجّع index.html (تطبيق صفحة واحدة)
          fs.readFile(path.join(ROOT, 'index.html'), (e2, html) => {
            if (e2) { res.writeHead(404); res.end('not found'); return; }
            res.writeHead(200, { 'Content-Type': MIME['.html'] });
            res.end(html);
          });
          return;
        }
        const ext = path.extname(file).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache'
        });
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

/* ================= التحديث التلقائي ================= */

let mainWindow = null;
let updateState = { status: 'idle', version: '', percent: 0, message: '' };

function logLine(msg) {
  try {
    fs.appendFileSync(
      path.join(app.getPath('userData'), 'update.log'),
      '[' + new Date().toISOString() + '] ' + msg + '\n'
    );
  } catch (e) { /* السجل مش حرج */ }
}

function pushState(patch) {
  Object.assign(updateState, patch);
  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send('update:event', updateState); } catch (e) {}
  }
}

function setupUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = {
    info: (m) => logLine('INFO ' + m),
    warn: (m) => logLine('WARN ' + m),
    error: (m) => logLine('ERROR ' + m),
    debug: (m) => logLine('DEBUG ' + m)
  };

  autoUpdater.on('checking-for-update', () => pushState({ status: 'checking', message: 'جاري البحث عن تحديث…' }));
  autoUpdater.on('update-available', (info) => {
    logLine('update available ' + (info && info.version));
    pushState({ status: 'available', version: (info && info.version) || '', percent: 0, message: 'تحديث متاح' });
  });
  autoUpdater.on('update-not-available', () => pushState({ status: 'none', version: '', message: 'البرنامج محدّث' }));
  autoUpdater.on('download-progress', (p) => pushState({
    status: 'downloading',
    percent: Math.round((p && p.percent) || 0),
    message: 'جاري تنزيل التحديث'
  }));
  autoUpdater.on('update-downloaded', (info) => {
    logLine('update downloaded ' + (info && info.version));
    pushState({ status: 'downloaded', version: (info && info.version) || updateState.version, percent: 100, message: 'التحديث جاهز' });
  });
  autoUpdater.on('error', (err) => {
    logLine('ERR ' + ((err && err.stack) || err));
    pushState({ status: 'error', message: String((err && err.message) || err) });
  });

  const safeCheck = () => {
    if (!app.isPackaged) return;
    autoUpdater.checkForUpdates().catch((e) => logLine('check failed ' + e));
  };
  setTimeout(safeCheck, FIRST_CHECK_MS);
  setInterval(safeCheck, CHECK_EVERY_MS);
}

/* بعد أي تحديث: نمسح كاش الصفحة والـservice worker بس،
   عشان النسخة الجديدة من الملفات تتحمّل. البيانات (IndexedDB) مش بتتمسح. */
async function clearStaleCachesOnUpgrade() {
  const file = path.join(app.getPath('userData'), 'last-run.json');
  let last = '';
  try { last = (JSON.parse(fs.readFileSync(file, 'utf8')) || {}).version || ''; } catch (e) {}
  const current = app.getVersion();
  if (last && last !== current) {
    logLine('upgraded ' + last + ' -> ' + current + ' (clearing page caches only)');
    try {
      await session.defaultSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage', 'shadercache'] });
    } catch (e) { logLine('clear caches failed ' + e); }
  }
  try { fs.writeFileSync(file, JSON.stringify({ version: current, at: new Date().toISOString() })); } catch (e) {}
}

function registerUpdaterIpc() {
  ipcMain.handle('app:version', () => ({ version: app.getVersion(), packaged: app.isPackaged }));
  ipcMain.handle('update:state', () => updateState);
  ipcMain.handle('update:check', async () => {
    if (!app.isPackaged) return { ok: false, error: 'التحديث التلقائي بيشتغل في النسخة المثبّتة بس.' };
    try {
      const r = await autoUpdater.checkForUpdates();
      return { ok: true, version: (r && r.updateInfo && r.updateInfo.version) || '' };
    } catch (e) {
      logLine('manual check failed ' + e);
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle('update:install', () => {
    if (updateState.status !== 'downloaded') return { ok: false, error: 'لا يوجد تحديث جاهز للتثبيت.' };
    logLine('quitAndInstall');
    setImmediate(() => { autoUpdater.quitAndInstall(true, true); });
    return { ok: true };
  });
}

/* ================= النافذة ================= */

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#f6f1e9',
    title: 'برنامج الكنترول — مدرسة عبد الله المنشاوي',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });

  // أي لينك خارجي يفتح في المتصفح، مش جوه البرنامج
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://127.0.0.1:' + PORT)) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  // واجهة التحديث (شارة النسخة + رسالة «تحديث متاح») بتتحقن جوه الشاشة
  mainWindow.webContents.on('did-finish-load', () => {
    try {
      const script = fs.readFileSync(path.join(__dirname, 'update-ui.js'), 'utf8');
      mainWindow.webContents.executeJavaScript(script, true).catch((e) => logLine('inject failed ' + e));
    } catch (e) { logLine('inject read failed ' + e); }
  });

  try {
    await mainWindow.loadURL('http://127.0.0.1:' + PORT + '/');
  } catch (e) {
    dialog.showErrorBox('تعذر تشغيل البرنامج', String(e && e.message || e));
  }
}

async function checkUpdatesFromMenu() {
  if (!app.isPackaged) {
    dialog.showMessageBox({ type: 'info', title: 'التحديث التلقائي', message: 'التحديث التلقائي بيشتغل في النسخة المثبّتة بس.' });
    return;
  }
  pushState({ status: 'checking', message: 'جاري البحث عن تحديث…' });
  try {
    const r = await autoUpdater.checkForUpdates();
    const v = (r && r.updateInfo && r.updateInfo.version) || '';
    if (v && v !== app.getVersion()) return;                 // رسالة «تحديث متاح» هتظهر لوحدها
    dialog.showMessageBox({
      type: 'info',
      title: 'التحديث التلقائي',
      message: 'البرنامج محدّث',
      detail: 'النسخة الحالية ' + app.getVersion() + ' وهي الأحدث.'
    });
  } catch (e) {
    dialog.showMessageBox({
      type: 'warning',
      title: 'التحديث التلقائي',
      message: 'تعذر البحث عن تحديث',
      detail: String((e && e.message) || e)
    });
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {
        label: 'البرنامج',
        submenu: [
          { label: 'التحقق من التحديثات', click: () => checkUpdatesFromMenu() },
          { type: 'separator' },
          { role: 'reload', label: 'إعادة تحميل' },
          { role: 'forceReload', label: 'تحديث كامل' },
          { type: 'separator' },
          { role: 'toggleDevTools', label: 'أدوات المطوّر' },
          { type: 'separator' },
          { role: 'quit', label: 'خروج' }
        ]
      },
      {
        label: 'عرض',
        submenu: [
          { role: 'zoomIn', label: 'تكبير' },
          { role: 'zoomOut', label: 'تصغير' },
          { role: 'resetZoom', label: 'الحجم الطبيعي' },
          { role: 'togglefullscreen', label: 'شاشة كاملة' }
        ]
      }
    ]));
    registerUpdaterIpc();
    await clearStaleCachesOnUpgrade();
    try {
      await startServer();
      await createWindow();
      setupUpdater();
    } catch (e) {
      dialog.showErrorBox('تعذر بدء السيرفر المحلي', String(e && e.message || e));
      app.quit();
    }
  });

  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}
