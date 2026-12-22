/* ================= جسر بسيط بين البرنامج (main) والشاشة =================
   بيسمح للواجهة تعرف رقم النسخة وتطلب فحص/تثبيت التحديث،
   من غير ما الصفحة نفسها تلمس أي حاجة في النظام.
*/
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('menshawyDesktop', {
  isDesktop: true,
  version: () => ipcRenderer.invoke('app:version'),
  state: () => ipcRenderer.invoke('update:state'),
  checkNow: () => ipcRenderer.invoke('update:check'),
  installNow: () => ipcRenderer.invoke('update:install'),
  print: (opts) => ipcRenderer.invoke('app:print', opts || {}),
  onEvent: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('update:event', handler);
    return () => ipcRenderer.removeListener('update:event', handler);
  }
});
