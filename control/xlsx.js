/* ================= قراءة ملفات Excel و CSV بدون إنترنت =================
   قارئ XLSX مبني على فك ضغط ZIP المدمج في المتصفح (DecompressionStream)
   وقراءة XML بـ DOMParser. يعمل أوفلاين بالكامل بدون أي مكتبات خارجية. */
const XLSXReader = (function () {

  function u16(dv, p) { return dv.getUint16(p, true); }
  function u32(dv, p) { return dv.getUint32(p, true); }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('هذا المتصفح لا يدعم فك ضغط ملفات Excel. استخدم Google Chrome أو Microsoft Edge، أو استورد ملف CSV.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /** يرجع خريطة اسم الملف داخل الأرشيف إلى بايتاته */
  async function unzip(buffer) {
    const bytes = new Uint8Array(buffer);
    const dv = new DataView(buffer);
    let eocd = -1;
    const minStart = Math.max(0, bytes.length - 66000);
    for (let i = bytes.length - 22; i >= minStart; i--) {
      if (u32(dv, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('الملف ليس بصيغة Excel صحيحة (ZIP)');
    const total = u16(dv, eocd + 10);
    let off = u32(dv, eocd + 16);
    const entries = [];
    for (let i = 0; i < total; i++) {
      if (u32(dv, off) !== 0x02014b50) break;
      const method = u16(dv, off + 10);
      const compSize = u32(dv, off + 20);
      const nameLen = u16(dv, off + 28);
      const extraLen = u16(dv, off + 30);
      const commentLen = u16(dv, off + 32);
      const localOff = u32(dv, off + 42);
      const name = new TextDecoder('utf-8').decode(bytes.subarray(off + 46, off + 46 + nameLen));
      entries.push({ name, method, compSize, localOff });
      off += 46 + nameLen + extraLen + commentLen;
    }
    const files = {};
    for (const e of entries) {
      if (e.name.endsWith('/')) continue;
      const lNameLen = u16(dv, e.localOff + 26);
      const lExtraLen = u16(dv, e.localOff + 28);
      const dataStart = e.localOff + 30 + lNameLen + lExtraLen;
      const raw = bytes.subarray(dataStart, dataStart + e.compSize);
      if (e.method === 0) files[e.name] = raw;
      else if (e.method === 8) files[e.name] = await inflateRaw(raw);
      else throw new Error('طريقة ضغط غير مدعومة في الملف: ' + e.method);
    }
    return files;
  }

  function colIndex(ref) {
    const m = /^([A-Z]+)/.exec(ref || '');
    if (!m) return 0;
    let n = 0;
    for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  function xmlDoc(bytes) {
    const text = new TextDecoder('utf-8').decode(bytes);
    return new DOMParser().parseFromString(text, 'application/xml');
  }

  function readSharedStrings(files) {
    const out = [];
    const f = files['xl/sharedStrings.xml'];
    if (!f) return out;
    const doc = xmlDoc(f);
    const items = doc.getElementsByTagName('si');
    for (let i = 0; i < items.length; i++) {
      const ts = items[i].getElementsByTagName('t');
      let s = '';
      for (let j = 0; j < ts.length; j++) s += ts[j].textContent;
      out.push(s);
    }
    return out;
  }

  function pickSheetPath(files) {
    const names = Object.keys(files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
    if (!names.length) return null;
    names.sort((a, b) => {
      const na = +(/sheet(\d+)/.exec(a)[1]), nb = +(/sheet(\d+)/.exec(b)[1]);
      return na - nb;
    });
    return names[0];
  }

  function sheetToRows(files, path) {
    const shared = readSharedStrings(files);
    const doc = xmlDoc(files[path]);
    const rowEls = doc.getElementsByTagName('row');
    const rows = [];
    for (let i = 0; i < rowEls.length && rows.length < 20000; i++) {
      const cells = rowEls[i].getElementsByTagName('c');
      const row = [];
      for (let j = 0; j < cells.length; j++) {
        const c = cells[j];
        const idx = c.getAttribute('r') ? colIndex(c.getAttribute('r')) : row.length;
        const t = c.getAttribute('t');
        let val = null;
        if (t === 'inlineStr') {
          const ts = c.getElementsByTagName('t');
          let s = '';
          for (let k = 0; k < ts.length; k++) s += ts[k].textContent;
          val = s;
        } else {
          const v = c.getElementsByTagName('v')[0];
          if (v) {
            const raw = v.textContent;
            if (t === 's') val = shared[+raw] != null ? shared[+raw] : '';
            else if (t === 'str') val = raw;
            else if (t === 'b') val = raw === '1' ? 'نعم' : 'لا';
            else if (t === 'e') val = '';
            else {
              const n = Number(raw);
              val = Number.isFinite(n) ? n : raw;
            }
          }
        }
        if (val !== null && val !== '') row[idx] = val;
        else if (idx >= row.length) row[idx] = row[idx] === undefined ? '' : row[idx];
      }
      rows.push(row);
    }
    // إزالة الصفوف الفارغة من البداية
    while (rows.length && rows[0].every(c => c === '' || c === undefined || c === null)) rows.shift();
    return rows;
  }

  function detectDelimiter(line) {
    const cands = [',', ';', '\t', '|'];
    let best = ',', bestCount = -1;
    cands.forEach(d => {
      const c = line.split(d).length - 1;
      if (c > bestCount) { bestCount = c; best = d; }
    });
    return best;
  }

  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = text.split(/\r?\n/)[0] || '';
    const delim = detectDelimiter(firstLine);
    const rows = [];
    let row = [], field = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQ = false;
        } else field += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === delim) { row.push(field); field = ''; }
        else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
        else if (ch === '\r') { /* تجاهل */ }
        else field += ch;
      }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }

  function trimRows(rows) {
    return rows.map(r => {
      const out = [];
      for (let i = 0; i < r.length; i++) out[i] = r[i] === undefined || r[i] === null ? '' : (typeof r[i] === 'string' ? r[i].trim() : r[i]);
      return out;
    });
  }


  /** أسماء الأوراق ومساراتها داخل الملف */
  function workbookSheets(files) {
    const wb = files['xl/workbook.xml'];
    const relsFile = files['xl/_rels/workbook.xml.rels'];
    if (!wb || !relsFile) return null;
    const doc = xmlDoc(wb);
    const relDoc = xmlDoc(relsFile);
    const relMap = {};
    const relEls = relDoc.getElementsByTagName('Relationship');
    for (let i = 0; i < relEls.length; i++) {
      const id = relEls[i].getAttribute('Id');
      let target = relEls[i].getAttribute('Target') || '';
      target = target.replace(/^\//, '').replace(/^xl\//, '').replace(/^\.\//, '');
      relMap[id] = 'xl/' + target;
    }
    const out = [];
    const sheetEls = doc.getElementsByTagName('sheet');
    for (let i = 0; i < sheetEls.length; i++) {
      const name = sheetEls[i].getAttribute('name') || ('ورقة ' + (i + 1));
      const rid = sheetEls[i].getAttribute('r:id') ||
        sheetEls[i].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const path = relMap[rid];
      if (path && files[path]) out.push({ name, path });
    }
    return out;
  }

  /** يقرأ كل أوراق العمل في الملف: { sheets: [{ name, rows }] } */
  async function readWorkbook(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      const rows = trimRows(parseCSV(await U.readFileText(file)));
      return { sheets: [{ name: (file.name || 'ملف').replace(/\.[^.]+$/, ''), rows }] };
    }
    if (name.endsWith('.xls')) {
      throw new Error('صيغة xls القديمة غير مدعومة. احفظ الملف بصيغة xlsx أو CSV من Excel ثم أعد المحاولة.');
    }
    if (!(name.endsWith('.xlsx') || name.endsWith('.xlsm'))) {
      throw new Error('صيغة الملف غير مدعومة. المسموح: xlsx أو csv');
    }
    const files = await unzip(await U.readFileBuffer(file));
    let list = workbookSheets(files);
    if (!list || !list.length) {
      const p = pickSheetPath(files);
      list = p ? [{ name: 'الورقة الأولى', path: p }] : [];
    }
    if (!list.length) throw new Error('لم يتم العثور على ورقة عمل داخل الملف');
    const sheets = list.map(s => ({ name: s.name, rows: trimRows(sheetToRows(files, s.path)) }));
    if (!sheets.some(s => s.rows.length)) throw new Error('الملف فارغ');
    return { sheets };
  }

  /** يقرأ ملفاً ويرجع { rows, headers } */
  async function readFile(file) {
    const name = (file.name || '').toLowerCase();
    let rows;
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      rows = parseCSV(await U.readFileText(file));
    } else if (name.endsWith('.xlsx') || name.endsWith('.xlsm')) {
      const buf = await U.readFileBuffer(file);
      const files = await unzip(buf);
      const path = pickSheetPath(files);
      if (!path) throw new Error('لم يتم العثور على ورقة عمل داخل الملف');
      rows = sheetToRows(files, path);
    } else if (name.endsWith('.xls')) {
      throw new Error('صيغة xls القديمة غير مدعومة. احفظ الملف بصيغة xlsx أو CSV من Excel ثم أعد المحاولة.');
    } else {
      throw new Error('صيغة الملف غير مدعومة. المسموح: xlsx أو csv');
    }
    rows = trimRows(rows);
    if (!rows.length) throw new Error('الملف فارغ');
    return { rows };
  }

  return { readFile, readWorkbook, parseCSV, unzip };
})();
