/* ================= قاعدة البيانات المحلية (IndexedDB) ================= */
const DB = (function () {
  const NAME = 'menshawy_control';
  const VERSION = 3;
  const STORES = {
    meta: { keyPath: 'key' },
    students: { keyPath: 'id', indexes: [['classId', 'classId'], ['seatNumber', 'seatNumber'], ['nationalId', 'nationalId'], ['sequence', 'sequence']] },
    classes: { keyPath: 'id', indexes: [['grade', 'grade']] },
    subjects: { keyPath: 'id' },
    committees: { keyPath: 'id' },
    schedule: { keyPath: 'id' },
    users: { keyPath: 'id' },
    audit: { keyPath: 'id', auto: true, indexes: [['ts', 'ts']] },
    snapshots: { keyPath: 'id', auto: true, indexes: [['ts', 'ts']] },
    grades: { keyPath: 'id', indexes: [['studentId', 'studentId'], ['subjectId', 'subjectId'], ['classId', 'classId'], ['term', 'term']] },
    locks: { keyPath: 'id', indexes: [['subjectId', 'subjectId']] },
    outbox: { keyPath: 'seq', auto: true, indexes: [['ts', 'ts']] }
  };

  // خطافات المزامنة: تُخطر طبقة المزامنة بأي كتابة محلية (بدون تعطيل العمل أوفلاين)
  const hooks = { onWrite: null, suspend: 0 };
  function setHooks(h) { Object.assign(hooks, h); }
  function notify(table, op, rows) {
    if (hooks.suspend > 0 || !hooks.onWrite) return;
    try { hooks.onWrite(table, op, rows); } catch (e) { console.warn('sync hook', e); }
  }
  function suspend(fn) { hooks.suspend++; try { return fn(); } finally { hooks.suspend--; } }
  /* نسخة تنتظر العملية كلها (فيها await) قبل ما ترجّع الإخطار للمزامنة */
  async function suspendAsync(fn) { hooks.suspend++; try { return await fn(); } finally { hooks.suspend--; } }

  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        Object.keys(STORES).forEach(name => {
          const cfg = STORES[name];
          if (db.objectStoreNames.contains(name)) return;
          const os = db.createObjectStore(name, { keyPath: cfg.keyPath, autoIncrement: !!cfg.auto });
          (cfg.indexes || []).forEach(([idxName, path]) => os.createIndex(idxName, path, { unique: false }));
        });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('قاعدة البيانات مفتوحة في نافذة أخرى. أغلق النوافذ الأخرى ثم أعد المحاولة.'));
    });
    return dbPromise;
  }

  async function run(storeName, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let out;
      try { out = fn(store); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(out && out.__req ? out.__req.result : out);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('تم إلغاء العملية'));
    });
  }

  function wrap(request) { return { __req: request }; }

  async function getAll(storeName) {
    return run(storeName, 'readonly', s => wrap(s.getAll()));
  }
  async function get(storeName, key) {
    return run(storeName, 'readonly', s => wrap(s.get(key)));
  }
  async function put(storeName, value) {
    await run(storeName, 'readwrite', s => s.put(value));
    notify(storeName, 'upsert', [value]);
    return value;
  }
  async function bulkPut(storeName, values) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      values.forEach(v => store.put(v));
      tx.oncomplete = () => { notify(storeName, 'upsert', values); resolve(values.length); };
      tx.onerror = () => reject(tx.error);
    });
  }
  async function del(storeName, key) {
    await run(storeName, 'readwrite', s => s.delete(key));
    notify(storeName, 'delete', [{ id: key }]);
  }
  async function clear(storeName) {
    await run(storeName, 'readwrite', s => s.clear());
  }
  async function count(storeName) {
    return run(storeName, 'readonly', s => wrap(s.count()));
  }

  /** كتابة/قراءة قيمة في مخزن الإعدادات */
  async function getMeta(key, fallback) {
    const row = await get('meta', key);
    return row ? row.value : fallback;
  }
  async function setMeta(key, value, silent) {
    await put('meta', { key, value });
    if (key === 'settings' && !silent) notify('settings', 'upsert', [Object.assign({ id: 'settings' }, value || {})]);
    return value;
  }

  /** تصدير كل البيانات */
  async function dumpAll() {
    const [students, classes, subjects, committees, schedule, users, grades, locks] = await Promise.all([
      getAll('students'), getAll('classes'), getAll('subjects'),
      getAll('committees'), getAll('schedule'), getAll('users'), getAll('grades'), getAll('locks')
    ]);
    return {
      students, classes, subjects, committees, schedule, grades, locks,
      users: users.map(u => ({ ...u })),
      settings: await getMeta('settings', null)
    };
  }

  return { open, getAll, get, put, bulkPut, del, clear, count, getMeta, setMeta, dumpAll, STORES, setHooks, suspend, suspendAsync };
})();
