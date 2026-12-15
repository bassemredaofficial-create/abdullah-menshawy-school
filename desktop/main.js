/* ================= نسخة الكمبيوتر (Electron) =================
   البرنامج بيشتغل من ملفات محلية على الجهاز (مش تحميل من النت).
   بنقدّم الملفات من سيرفر محلي صغير على 127.0.0.1 ببورت ثابت،
   عشان الـservice worker وIndexedDB يشتغلوا زي التاب بالظبط،
   والبيانات تفضل محفوظة بين التشغيلات، والمزامنة مع Supabase تشتغل.
*/
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

const PORT = 41723;            // بورت ثابت: عليه بتتحفظ بيانات البرنامج (IndexedDB)
const ROOT = path.join(__dirname, 'app');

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

let mainWindow = null;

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

  try {
    await mainWindow.loadURL('http://127.0.0.1:' + PORT + '/');
  } catch (e) {
    dialog.showErrorBox('تعذر تشغيل البرنامج', String(e && e.message || e));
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
    try {
      await startServer();
      await createWindow();
    } catch (e) {
      dialog.showErrorBox('تعذر بدء السيرفر المحلي', String(e && e.message || e));
      app.quit();
    }
  });

  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}
