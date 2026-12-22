/* ================= نسخة الكمبيوتر (Electron) =================
   البرنامج بيشتغل من ملفات محلية على الجهاز (مش تحميل من النت).
   بنقدّم الملفات من سيرفر محلي صغير على 127.0.0.1 ببورت ثابت (41723)،
   عشان الـservice worker وIndexedDB يشتغلوا زي التاب بالظبط،
   والبيانات تفضل محفوظة بين التشغيلات، والمزامنة مع Supabase تشتغل.

   التحديث التلقائي: البرنامج بيفحص GitHub Releases بتاع ريبو المدرسة
   (ملف latest.yml) عند التشغيل وكل ٦ ساعات، بينزّل التحديث في الخلفية،
   وبيطبّقه عند إعادة التشغيل أو بزرار «إعادة التشغيل الآن».
   بيانات البرنامج (IndexedDB على نفس البورت) بتفضل زي ما هي بعد التحديث.

   ملاحظة أمان مهمة: البورت 41723 هو «عنوان» بيانات البرنامج.
   لو اتغير، البرنامج هيفتح على بيانات فاضية، فبنحاول الأول 41723،
   ولو كان مشغول بنتأكد الأول إن اللي ماسكه هو نسخة تانية من نفس البرنامج
   (ساعتها بنفتح النافذة الموجودة)، وبنكتب سبب المشكلة في السجل.
*/
const { app, BrowserWindow, Menu, shell, dialog, session, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');
const http = require('http');

const BASE_PORT = 41723;                 // بورت بيانات البرنامج (IndexedDB)
const PORT_TRIES = 8;                    // لو مشغول: 41723..41730
const APP_TAG = 'menshawy-control-desktop';
const ROOT = path.join(__dirname, 'app');
const CHECK_EVERY_MS = 30 * 60 * 1000;        // فحص التحديثات كل نص ساعة
const FOCUS_CHECK_GAP_MS = 5 * 60 * 1000;     // وفحص كمان لما النافذة تترجع للواجهة (بحد أدنى ٥ دقايق)
const FIRST_CHECK_MS = 5 * 1000;             // أول فحص بعد التشغيل بـ٥ ثواني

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

/* ---------------- السجل (على الديسكتوب + مجلد بيانات البرنامج) ---------------- */
let LOG_FILE = '';

function logPathDesktop() {
  try { return path.join(app.getPath('desktop'), 'menshawy-control-main.log'); } catch (e) { return ''; }
}

function logLine(msg) {
  const line = '[' + new Date().toISOString() + '] ' + msg + '\n';
  try {
    if (LOG_FILE) {
      try {
        const st = fs.statSync(LOG_FILE);
        if (st.size > 1024 * 1024) fs.writeFileSync(LOG_FILE, '');   // مانكبرش السجل بلا حدود
      } catch (e) {}
      fs.appendFileSync(LOG_FILE, line);
    }
  } catch (e) {}
  try { console.log(msg); } catch (e) {}
}

function setupLogFile() {
  LOG_FILE = logPathDesktop();
  if (!LOG_FILE) LOG_FILE = path.join(app.getPath('userData'), 'main.log');
  logLine('=== تشغيل البرنامج — النسخة ' + app.getVersion() + ' — ' + process.platform + ' ===');
  logLine('userData: ' + app.getPath('userData'));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- السيرفر المحلي ---------------- */
function safePath(urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  if (p === '/' || p === '') p = '/index.html';
  const full = path.normalize(path.join(ROOT, p));
  if (!full.startsWith(ROOT)) return null;
  return full;
}

function requestHandler(req, res) {
  // نقطة فحص: بتقول لنا إن السيرفر بتاعنا هو اللي بيرد فعلًا
  if ((req.url || '').split('?')[0] === '/__mc/health') {
    const body = JSON.stringify({ app: APP_TAG, version: app.getVersion(), pid: process.pid });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
    return;
  }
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
}

function listenOn(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(requestHandler);
    const onError = (err) => { server.removeListener('listening', onListening); reject(err); };
    const onListening = () => { server.removeListener('error', onError); resolve(server); };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

/* هل اللي ماسك البورت هو نسخة من نفس البرنامج؟ */
function probeOurs(port, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    try {
      const req = http.get({ host: '127.0.0.1', port, path: '/__mc/health', timeout: timeoutMs || 1200 }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { if (body.length < 4096) body += c; });
        res.on('end', () => {
          try { finish(JSON.parse(body).app === APP_TAG); } catch (e) { finish(false); }
        });
      });
      req.on('timeout', () => { req.destroy(); finish(false); });
      req.on('error', () => finish(false));
    } catch (e) { finish(false); }
  });
}

async function startServer() {
  for (let i = 0; i < PORT_TRIES; i++) {
    const port = BASE_PORT + i;
    try {
      const server = await listenOn(port);
      logLine('السيرفر المحلي شغال على 127.0.0.1:' + port);
      return { server, port, alreadyRunning: false };
    } catch (err) {
      logLine('فشل تشغيل البورت ' + port + ': ' + (err && err.code || err));
      if (err && err.code === 'EADDRINUSE') {
        // ممكن تكون نسخة قديمة من البرنامج لسه شغالة
        const ours = await probeOurs(port, 1200);
        if (ours) {
          logLine('البورت ' + port + ' ماسكه نسخة تانية من البرنامج');
          return { server: null, port, alreadyRunning: true };
        }
        await sleep(400);   // فرصة إن اللي ماسكه يقفل
        continue;
      }
      throw err;
    }
  }
  throw new Error('مفيش بورت متاح لتشغيل البرنامج (البورتات 41723 إلى ' + (BASE_PORT + PORT_TRIES - 1) + ' كلها مشغولة).');
}

/* نتأكد إن السيرفر بيرد فعلًا قبل ما نحمّل الشاشة */
async function waitForServer(port) {
  for (let i = 0; i < 40; i++) {
    if (await probeOurs(port, 700)) return true;
    await sleep(150);
  }
  return false;
}

/* ---------------- التحديث التلقائي ---------------- */

let mainWindow = null;
let activePort = BASE_PORT;
let updateState = { status: 'idle', version: '', percent: 0, message: '' };

function pushState(patch) {
  Object.assign(updateState, patch);
  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send('update:event', updateState); } catch (e) {}
  }
}

let lastCheckAt = 0;

function setupUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = {
    info: (m) => logLine('UPDATE ' + m),
    warn: (m) => logLine('UPDATE-WARN ' + m),
    error: (m) => logLine('UPDATE-ERROR ' + m),
    debug: (m) => logLine('UPDATE-DEBUG ' + m)
  };

  autoUpdater.on('checking-for-update', () => pushState({ status: 'checking', message: 'جاري البحث عن تحديث…' }));
  autoUpdater.on('update-available', () => { lastCheckAt = Date.now(); });
  autoUpdater.on('update-available', (info) => {
    logLine('تحديث متاح: ' + (info && info.version));
    pushState({ status: 'available', version: (info && info.version) || '', percent: 0, message: 'تحديث متاح' });
  });
  autoUpdater.on('update-not-available', (info) => {
    logLine('مفيش تحديث — النسخة الحالية ' + app.getVersion() + ' وآخر إصدار على السيرفر ' + ((info && info.version) || '؟'));
    pushState({ status: 'none', version: '', message: 'البرنامج محدّث', lastCheck: new Date().toISOString(), latest: (info && info.version) || '' });
  });
  autoUpdater.on('download-progress', (p) => pushState({
    status: 'downloading',
    percent: Math.round((p && p.percent) || 0),
    message: 'جاري تنزيل التحديث'
  }));
  try { autoUpdater.autoInstallOnAppQuit = true; autoUpdater.autoDownload = true; } catch (e) {}
  autoUpdater.on('update-downloaded', (info) => {
    logLine('التحديث اتنزّل: ' + (info && info.version));
    pushState({ status: 'downloaded', version: (info && info.version) || updateState.version, percent: 100, message: 'التحديث جاهز — هيتم التطبيق تلقائيًا' });
    /* تطبيق تلقائي بدون سؤال: نستنى لحد ما المستخدم مش بيكتب في خانة، وبعدها نعيد التشغيل على النسخة الجديدة */
    autoApplyUpdate();
  });
  autoUpdater.on('error', (err) => {
    logLine('UPDATE-ERR ' + ((err && err.stack) || err));
    pushState({ status: 'error', message: String((err && err.message) || err) });
  });

  /* التطبيق التلقائي: بنسأل الواجهة «ينفع نعيد التحميل دلوقتي؟» كل ٥ ثواني،
     ولو المستخدم بيكتب في خانة بنستنى. أقصى انتظار ٣ دقايق وبعدها بنطبّق برضه. */
  let applying = false;
  async function autoApplyUpdate() {
    if (applying) return;
    applying = true;
    const startedAt = Date.now();
    const idle = async () => {
      try {
        const win = BrowserWindow.getAllWindows()[0];
        if (!win || win.isDestroyed()) return true;
        return await win.webContents.executeJavaScript(
          '(window.App && App.canReloadNow) ? !!App.canReloadNow() : true'
        );
      } catch (e) { return true; }
    };
    for (let i = 0; i < 36; i++) {
      if (await idle() || (Date.now() - startedAt) > 3 * 60 * 1000) {
        logLine('تطبيق التحديث تلقائيًا وإعادة التشغيل');
        try { autoUpdater.quitAndInstall(false, true); } catch (e) { logLine('quitAndInstall فشل: ' + e); }
        return;
      }
      await sleep(5000);
    }
    applying = false;
  }

  const safeCheck = (force) => {
    if (!app.isPackaged) return;
    if (!force && lastCheckAt && (Date.now() - lastCheckAt) < FOCUS_CHECK_GAP_MS) return;
    lastCheckAt = Date.now();
    logLine('فحص التحديثات (النسخة الحالية ' + app.getVersion() + ')');
    autoUpdater.checkForUpdates().catch((e) => {
      logLine('فحص التحديث فشل: ' + e);
      pushState({ status: 'error', message: String((e && e.message) || e) });
    });
  };
  setTimeout(() => safeCheck(true), FIRST_CHECK_MS);
  setInterval(() => safeCheck(true), CHECK_EVERY_MS);
  // أول ما النافذة ترجع للواجهة (المستخدم بيفتح البرنامج) نعيد الفحص
  app.on('browser-window-focus', () => safeCheck(false));
  setupUpdater.safeCheck = safeCheck;
}

/* كاش الصفحة والـservice worker بيتمسح كل تشغيل، عشان أي نسخة جديدة من
   الملفات تتحمّل ومفيش كود قديم عالق. بيانات البرنامج (IndexedDB) مش بتتمسح. */
async function clearPageCaches() {
  try {
    await session.defaultSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage', 'shadercache'] });
    logLine('اتمسح كاش الصفحة (من غير ما نلمس البيانات)');
  } catch (e) { logLine('مسح الكاش فشل: ' + e); }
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
      logLine('فحص يدوي فشل: ' + e);
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  /* طباعة من البرنامج نفسه: بدون هيدر/فوتر (مفيش تاريخ أو وقت طباعة تحت الورقة) */
  ipcMain.handle('app:print', async (event) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
      if (!win) return { ok: false, error: 'مفيش نافذة للطباعة' };
      return await new Promise((resolve) => {
        win.webContents.print({ silent: false, printBackground: true, headerFooter: false, margins: { marginType: 'none' } }, (ok, reason) => {
          resolve({ ok: !!ok, reason: reason || '' });
        });
      });
    } catch (e) {
      logLine('الطباعة فشلت: ' + e);
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle('update:install', () => {
    if (updateState.status !== 'downloaded') return { ok: false, error: 'لا يوجد تحديث جاهز للتثبيت.' };
    logLine('إعادة التشغيل لتثبيت التحديث');
    setImmediate(() => { autoUpdater.quitAndInstall(true, true); });
    return { ok: true };
  });
}

/* ---------------- رسائل الخطأ ---------------- */

async function showFatal(title, detail) {
  const res = await dialog.showMessageBox({
    type: 'error',
    title: 'برنامج الكنترول',
    message: title,
    detail: detail + '\n\nملف السجل: ' + LOG_FILE,
    buttons: ['إعادة المحاولة', 'فتح مجلد السجل', 'إغلاق'],
    defaultId: 0,
    cancelId: 2,
    noLink: true
  });
  if (res.response === 0) { app.relaunch(); app.exit(0); return; }
  if (res.response === 1) { try { shell.openPath(path.dirname(LOG_FILE)); } catch (e) {} }
  app.quit();
}

/* ---------------- النافذة ---------------- */

async function createWindow(port) {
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
    if (!url.startsWith('http://127.0.0.1:' + port)) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  // واجهة التحديث (شارة النسخة + رسالة «تحديث متاح») بتتحقن جوه الشاشة
  mainWindow.webContents.on('did-finish-load', () => {
    try {
      const script = fs.readFileSync(path.join(__dirname, 'update-ui.js'), 'utf8');
      mainWindow.webContents.executeJavaScript(script, true).catch((e) => logLine('حقن واجهة التحديث فشل: ' + e));
    } catch (e) { logLine('قراءة واجهة التحديث فشلت: ' + e); }
  });

  const url = 'http://127.0.0.1:' + port + '/';
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      logLine('تحميل الشاشة: ' + url + ' (محاولة ' + attempt + ')');
      await mainWindow.loadURL(url);
      logLine('الشاشة اتحملت');
      return true;
    } catch (e) {
      lastErr = e;
      logLine('تحميل الشاشة فشل (محاولة ' + attempt + '): ' + (e && e.code) + ' ' + (e && e.message));
      if (attempt === 2) {
        // محاولة أخيرة: نتأكد إن الكاش مش هو السبب
        await clearPageCaches();
      }
      if (attempt === 3) {
        // لو فيه بروكسي على الجهاز بيمنع الاتصال بالسيرفر المحلي
        try {
          await session.defaultSession.setProxy({ mode: 'direct' });
          logLine('اتجرب الاتصال المباشر (بدون بروكسي)');
        } catch (e2) { logLine('ضبط البروكسي فشل: ' + e2); }
      }
      await sleep(700);
    }
  }

  await showFatal(
    'تعذر تشغيل شاشة البرنامج',
    'البرنامج فتح السيرفر الداخلي على 127.0.0.1:' + port + ' لكن الشاشة ماحملتش.\n' +
    'غالبًا السبب برنامج حماية على الجهاز بيمنع الاتصال الداخلي، أو نسخة قديمة عالقة.\n' +
    'جرّب: اقفل البرنامج من مدير المهام (Ctrl+Shift+Esc) وافتحه تاني، أو أوقف مضاد الفيروسات مؤقتًا.\n\n' +
    'تفاصيل الخطأ: ' + ((lastErr && (lastErr.code + ' ' + lastErr.message)) || 'غير معروف')
  );
  return false;
}

async function checkUpdatesFromMenu() {
  if (!app.isPackaged) {
    dialog.showMessageBox({ type: 'info', title: 'التحديث التلقائي', message: 'التحديث التلقائي بيشتغل في النسخة المثبّتة بس.' });
    return;
  }
  pushState({ status: 'checking', message: 'جاري البحث عن تحديث…' });
  lastCheckAt = Date.now();
  let r = null;
  try {
    r = await autoUpdater.checkForUpdates();
  } catch (e) {
    dialog.showMessageBox({
      type: 'warning',
      title: 'التحديث التلقائي',
      message: 'تعذر البحث عن تحديث',
      detail: String((e && e.message) || e) + '\n\nالسجل: ' + LOG_FILE
    });
    return;
  }
  // لو فيه فحص أو تنزيل شغال بالفعل، electron-updater بيرجّع null — مش معناها إن البرنامج محدّث
  if (!r) {
    dialog.showMessageBox({
      type: 'info',
      title: 'التحديث التلقائي',
      message: 'فيه فحص أو تنزيل للتحديث شغال بالفعل',
      detail: 'استنى شوية وهتلاقي الإشعار ظهر في الشاشة.'
    });
    return;
  }
  const latest = (r.updateInfo && r.updateInfo.version) || '';
  if (latest && latest !== app.getVersion()) return;   // رسالة «تحديث متاح» بتظهر لوحدها
  dialog.showMessageBox({
    type: 'info',
    title: 'التحديث التلقائي',
    message: 'البرنامج محدّث',
    detail: 'النسخة الحالية ' + app.getVersion() + (latest ? ' وآخر إصدار على السيرفر ' + latest : '') + '.'
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  // نسخة تانية شغالة: بنطلب منها تفتح نافذتها بدل ما نعمل نسخة جديدة
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    setupLogFile();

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
    await clearPageCaches();

    let started;
    try {
      started = await startServer();
    } catch (e) {
      logLine('بدء السيرفر فشل: ' + e);
      await showFatal('تعذر بدء السيرفر الداخلي', String((e && e.message) || e));
      return;
    }

    if (started.alreadyRunning) {
      logLine('نسخة تانية من البرنامج شغالة على نفس البورت — هنقفل النسخة دي');
      await dialog.showMessageBox({
        type: 'info',
        title: 'برنامج الكنترول',
        message: 'البرنامج مفتوح بالفعل',
        detail: 'فيه نافذة تانية من البرنامج شغالة. لو مش شايفها في الشاشة، دوّر عليها في شريط المهام.',
        buttons: ['تمام'],
        noLink: true
      });
      app.quit();
      return;
    }

    activePort = started.port;
    const ready = await waitForServer(activePort);
    if (!ready) logLine('السيرفر ماردّش على الفحص قبل التحميل');

    try {
      const ok = await createWindow(activePort);
      if (!ok) return;
      if (activePort !== BASE_PORT) {
        await dialog.showMessageBox(mainWindow, {
          type: 'warning',
          title: 'تنبيه',
          message: 'البرنامج فتح على مسار مختلف',
          detail: 'البورت ' + BASE_PORT + ' كان مشغول ببرنامج تاني، فالبرنامج فتح على البورت ' + activePort + '.\n' +
            'البيانات المحلية القديمة موجودة ومش متمسوحة، لكنها مش ظاهرة في الجلسة دي.\n' +
            'اقفل البرنامج التاني (أو أعد تشغيل الجهاز) وافتح البرنامج تاني عشان تشوف بياناتك.',
          buttons: ['تمام'],
          noLink: true
        });
      }
      setupUpdater();
    } catch (e) {
      logLine('خطأ غير متوقع: ' + ((e && e.stack) || e));
      await showFatal('تعذر تشغيل البرنامج', String((e && e.message) || e));
    }
  });

  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0 && mainWindow === null) createWindow(activePort); });
}
