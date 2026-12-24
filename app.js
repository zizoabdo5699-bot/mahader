/* ===== محاضر استلام الطلبيات — التطبيق ===== */
'use strict';

/* ---------- أدوات ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const ARD = '٠١٢٣٤٥٦٧٨٩';
const arNum = v => String(v == null ? '' : v).replace(/[0-9]/g, d => ARD[+d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'ord-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const isoDate = o => o.date || (o.createdAt || '').slice(0, 10) || todayISO();
const monthKey = o => isoDate(o).slice(0, 7);
const fmtDateAR = iso => { if (!iso) return ''; const p = String(iso).split('-'); return p.length === 3 ? arNum(p[0] + '/' + p[1] + '/' + p[2]) : arNum(iso); };
const fmtTimeAR = t => {
  if (!t) return '';
  const m = String(t).match(/^(\d{1,2}):(\d{2})/); if (!m) return arNum(t);
  let h = +m[1]; const mi = m[2]; const ap = h >= 12 ? 'م' : 'ص'; h = h % 12; if (h === 0) h = 12;
  return arNum(h + ':' + mi) + ' ' + ap;
};
const monthLabel = ym => { const [y, m] = ym.split('-'); return MONTHS[+m - 1] + ' ' + arNum(y); };

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 2200);
}
function busy(on, txt) {
  const b = $('#busy'); if (txt) $('#busyText').textContent = txt;
  b.hidden = !on;
}

/* ---------- قاعدة البيانات ---------- */
const DB_NAME = 'mahader-db', DB_VER = 1;
let _db = null;
function dbOpen() {
  return new Promise((res, rej) => {
    if (_db) return res(_db);
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('orders')) db.createObjectStore('orders', { keyPath: 'id' }); };
    r.onsuccess = () => { _db = r.result; res(_db); };
    r.onerror = () => rej(r.error);
  });
}
function txStore(mode) {
  return dbOpen().then(db => db.transaction('orders', mode).objectStore('orders'));
}
const dbAll = () => txStore('readonly').then(s => new Promise((res, rej) => { const q = s.getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }));
const dbGet = id => txStore('readonly').then(s => new Promise((res, rej) => { const q = s.get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }));
const dbPut = o => txStore('readwrite').then(s => new Promise((res, rej) => { const q = s.put(o); q.onsuccess = () => res(true); q.onerror = () => rej(q.error); }));
const dbDel = id => txStore('readwrite').then(s => new Promise((res, rej) => { const q = s.delete(id); q.onsuccess = () => res(true); q.onerror = () => rej(q.error); }));

/* ---------- نموذج المحضر ---------- */
const DECISIONS = [
  { v: 'full', t: 'قبول كامل' },
  { v: 'partial', t: 'قبول جزئي مع رفض المخالفات' },
  { v: 'reject', t: 'رفض كامل للطلبية' }
];
const ITEM_COLS = [
  { k: 'name', t: 'الصنف / رقم الدفعة', wide: true },
  { k: 'qty', t: 'الكمية المستلمة' },
  { k: 'expiry', t: 'تاريخ الصلاحية' },
  { k: 'heat', t: 'الحرارة' },
  { k: 'texture', t: 'القوام' },
  { k: 'allergy', t: 'التحاسس' },
  { k: 'visual', t: 'الفحص الظاهرى (البرطمان / كانز)' },
  { k: 'carton', t: 'نظافة الكرتون' },
  { k: 'impurities', t: 'الشوائب وجودة المنتج' },
  { k: 'shape', t: 'شكل البيل' }
];
const VIO_COLS = [
  { k: 'name', t: 'الصنف' },
  { k: 'type', t: 'نوع المخالفة' },
  { k: 'qty', t: 'الكمية المرفوضة' }
];
const VIO_CHECKS = [
  { k: 'photographed', t: 'تم التصوير' },
  { k: 'rejectedSystem', t: 'تم الرفض على السيستم' },
  { k: 'sentGroup', t: 'تم الإرسال على الجروب' },
  { k: 'returnedTransport', t: 'تم الإرجاع مع النقل' }
];
const emptyItem = () => ({ name: '', qty: '', expiry: '', heat: '', texture: '', allergy: '', visual: '', carton: '', impurities: '', shape: '', decision: '' });
const emptyVio = () => ({ name: '', type: '', qty: '', photographed: false, rejectedSystem: false, sentGroup: false, returnedTransport: false });

function newOrder() {
  return {
    id: uid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    reportNo: '', date: todayISO(), branchName: '', branchCode: '', receiveTime: nowHM(),
    orderNo: '', truckDriver: '',
    items: [emptyItem(), emptyItem(), emptyItem()],
    violations: [emptyVio(), emptyVio()],
    finalDecision: '', notes: '', sigBranch: '', sigDriver: '', sigArea: '',
    photos: []
  };
}
function normalize(o) {
  o.items = Array.isArray(o.items) ? o.items : [];
  o.violations = Array.isArray(o.violations) ? o.violations : [];
  o.photos = Array.isArray(o.photos) ? o.photos : [];
  return o;
}

/* ---------- حالة ---------- */
let orders = [];

/* ---------- التوجيه ---------- */
function route() {
  const h = (location.hash || '#/').replace(/^#/, '');
  const parts = h.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  if (parts[0] === 'order' && parts[1]) return renderEditor(parts[1]);
  if (parts[0] === 'print' && parts[1]) return renderPrint(parts[1]);
  if (parts[0] === 'month' && parts[1]) return renderMonth(parts[1]);
  return renderHome();
}

/* ---------- الرئيسية ---------- */
async function renderHome() {
  orders = (await dbAll()).map(normalize);
  const months = Array.from(new Set(orders.map(monthKey))).sort().reverse();
  const cur = new Date().toISOString().slice(0, 7);
  if (!months.includes(cur)) months.unshift(cur);
  const sel = (window._selMonth && months.includes(window._selMonth)) ? window._selMonth : cur;
  window._selMonth = sel;

  const list = orders.filter(o => monthKey(o) === sel).sort((a, b) => (isoDate(a) + (a.reportNo || '')).localeCompare(isoDate(b) + (b.reportNo || '')));

  const cards = list.map(o => {
    const d = DECISIONS.find(x => x.v === o.finalDecision);
    const cls = o.finalDecision === 'full' ? 'ok' : o.finalDecision === 'partial' ? 'warn' : o.finalDecision === 'reject' ? 'bad' : '';
    const thumbs = o.photos.slice(0, 4).map(p => '<img src="' + p.dataUrl + '" alt="">').join('');
    return '<a class="ocard" href="#/order/' + o.id + '">' +
      '<span class="dot"></span><div class="main">' +
      '<div class="r1"><span class="no">' + (o.reportNo ? 'محضر ' + esc(arNum(o.reportNo)) : 'محضر بدون رقم') + '</span>' +
      (d ? '<span class="chip ' + cls + '">' + esc(d.t) + '</span>' : '<span class="chip">لسه محددتش القرار</span>') + '</div>' +
      '<div class="meta"><span>' + fmtDateAR(isoDate(o)) + '</span>' +
      (o.branchName ? '<span>' + esc(o.branchName) + '</span>' : '') +
      (o.orderNo ? '<span>طلبية ' + esc(arNum(o.orderNo)) + '</span>' : '') +
      '<span>' + arNum(o.photos.length) + ' صور</span></div>' +
      (thumbs ? '<div class="thumbs">' + thumbs + '</div>' : '') +
      '</div></a>';
  }).join('');

  const opts = months.map(m => '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + monthLabel(m) + '</option>').join('');

  $('#app').innerHTML =
    '<div class="hero"><h1>محاضر استلام الطلبيات</h1><p>أبو السيد — إدارة والتشغيل</p>' +
    '<div class="acts"><button class="btn" id="newBtn">+ محضر جديد</button>' +
    '<button class="btn alt" id="monthPdf">PDF محاضر الشهر</button></div></div>' +
    '<div class="wrap"><div class="filters"><select id="monthSel">' + opts + '</select>' +
    '<span class="count">' + arNum(list.length) + ' محضر في ' + monthLabel(sel) + '</span></div>' +
    '<div class="olist">' + (cards || '<div class="empty"><span class="big">📄</span>مفيش محاضر في ' + monthLabel(sel) + '<br>ابدأ بمحضر جديد</div>') + '</div>' +
    '<div style="margin-top:18px" class="note">الصور بتتظبط لوحدها لما ترفعها (تصحيح الميل + قص الحواف + تفتيح وتوضيح) وتتخزن مع المحضر، وبتطلع معاه في الطباعة.</div>' +
    '<div class="acts2"><button class="btn ghost sm" id="backupBtn">نسخة احتياطية</button>' +
    '<button class="btn ghost sm" id="restoreBtn">استرجاع من نسخة</button>' +
    '<input type="file" accept="application/json,.json" id="restoreInput" hidden></div></div>';

  $('#newBtn').onclick = async () => { const o = newOrder(); await dbPut(o); window._autoPick = true; location.hash = '#/order/' + o.id; };
  $('#monthSel').onchange = e => { window._selMonth = e.target.value; renderHome(); };
  $('#monthPdf').onclick = () => { location.hash = '#/month/' + sel; };
  $('#backupBtn').onclick = async () => {
    const all = await dbAll();
    const blob = new Blob([JSON.stringify({ app: 'mahader', v: 1, at: new Date().toISOString(), orders: all })], { type: 'application/json' });
    download(blob, 'محاضر-نسخة-' + new Date().toISOString().slice(0, 10) + '.json');
    toast('اتنزلت النسخة الاحتياطية');
  };
  $('#restoreBtn').onclick = () => $('#restoreInput').click();
  $('#restoreInput').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      busy(true, 'بيرجّع النسخة…');
      const data = JSON.parse(await f.text());
      const list2 = Array.isArray(data) ? data : (data.orders || []);
      let n = 0;
      for (const o of list2) { if (!o || !o.id) continue; await dbPut(normalize(o)); n++; }
      toast('اترجع ' + arNum(n) + ' محضر');
      renderHome();
    } catch (err) { toast('الملف مش مقروء'); }
    finally { busy(false); e.target.value = ''; }
  };
}

/* ---------- محرر المحضر ---------- */
let cur = null, saveTimer = null;

async function renderEditor(id) {
  const o = await dbGet(id);
  if (!o) { location.hash = '#/'; return; }
  cur = normalize(o);
  renderEditorBody();
}

function saveNow() {
  if (!cur) return Promise.resolve();
  cur.updatedAt = new Date().toISOString();
  const flag = $('#saveflag'); if (flag) flag.textContent = 'اتحفظ ✓';
  return dbPut(cur);
}
function scheduleSave() {
  const flag = $('#saveflag'); if (flag) flag.textContent = 'بيتحفظ…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveNow(); }, 500);
}

function renderEditorBody() {
  const o = cur;
  const itemRows = o.items.map((it, i) => {
    const seg = '<div class="seg"><button type="button" class="' + (it.decision === 'قبول' ? 'on' : '') + '" data-i="' + i + '" data-dec="قبول">قبول</button>' +
      '<button type="button" class="' + (it.decision === 'رفض' ? 'on rej' : '') + '" data-i="' + i + '" data-dec="رفض">رفض</button></div>';
    return '<div class="rowcard">' +
      '<div class="rh"><span class="rn">' + arNum(i + 1) + '</span>' +
      '<input data-i="' + i + '" data-c="name" value="' + esc(it.name) + '" placeholder="الصنف / رقم الدفعة">' +
      '<button type="button" class="del" data-delitem="' + i + '">×</button></div>' +
      '<div class="mini">' +
      '<div class="field"><label>الكمية المستلمة</label><input data-i="' + i + '" data-c="qty" value="' + esc(it.qty) + '"></div>' +
      '<div class="field"><label>تاريخ الصلاحية</label><input data-i="' + i + '" data-c="expiry" value="' + esc(it.expiry) + '" placeholder="2026/12/06"></div>' +
      '<div class="field"><label>الحرارة</label><input data-i="' + i + '" data-c="heat" value="' + esc(it.heat) + '"></div>' +
      '<div class="field"><label>القوام</label><input data-i="' + i + '" data-c="texture" value="' + esc(it.texture) + '"></div>' +
      '<div class="field"><label>التحاسس</label><input data-i="' + i + '" data-c="allergy" value="' + esc(it.allergy) + '"></div>' +
      '<div class="field"><label>الفحص الظاهرى (البرطمان / كانز)</label><input data-i="' + i + '" data-c="visual" value="' + esc(it.visual) + '"></div>' +
      '<div class="field"><label>نظافة الكرتون</label><input data-i="' + i + '" data-c="carton" value="' + esc(it.carton) + '"></div>' +
      '<div class="field"><label>الشوائب وجودة المنتج</label><input data-i="' + i + '" data-c="impurities" value="' + esc(it.impurities) + '"></div>' +
      '<div class="field"><label>شكل البيل</label><input data-i="' + i + '" data-c="shape" value="' + esc(it.shape) + '"></div>' +
      '</div>' + seg + '</div>';
  }).join('');

  const vioRows = o.violations.map((v, i) => {
    const chks = VIO_CHECKS.map(c =>
      '<label class="chk' + (v[c.k] ? ' on' : '') + '"><input type="checkbox" data-v="' + i + '" data-k="' + c.k + '"' + (v[c.k] ? ' checked' : '') + '>' + c.t + '</label>').join('');
    return '<div class="rowcard">' +
      '<div class="rh"><span class="rn">' + arNum(i + 1) + '</span>' +
      '<input data-v="' + i + '" data-c="name" value="' + esc(v.name) + '" placeholder="الصنف">' +
      '<button type="button" class="del" data-delvio="' + i + '">×</button></div>' +
      '<div class="mini">' +
      '<div class="field"><label>نوع المخالفة</label><input data-v="' + i + '" data-c="type" value="' + esc(v.type) + '"></div>' +
      '<div class="field"><label>الكمية المرفوضة</label><input data-v="' + i + '" data-c="qty" value="' + esc(v.qty) + '"></div>' +
      '</div><div class="checks">' + chks + '</div></div>';
  }).join('');

  const decOpts = DECISIONS.map(d =>
    '<label class="' + (o.finalDecision === d.v ? 'on' : '') + '"><input type="radio" name="dec" value="' + d.v + '"' + (o.finalDecision === d.v ? ' checked' : '') + '>' + d.t + '</label>').join('');

  const photoCard = '<div class="card photo-first"><h2>صور المحضر<span class="sp"></span><span class="hint" id="photoCount">' + arNum(o.photos.length) + ' صور</span></h2>' +
    '<div class="upload" id="uploadBox"><span class="big">📷</span>ارفع صورة المحضر اللي كتبته بإيدك' +
    '<small>بتتظبط لوحدها: تصحيح الميل، قص الحواف، تفتيح وتوضيح — وتتخزن مع المحضر ومش بتضيع</small>' +
    '<input type="file" accept="image/*" multiple id="photoInput" hidden></div>' +
    '<div class="pgrid" id="photoGrid"></div>' +
    '<div class="hint2">البيانات اللي تحت اختيارية — املاها لو عايز المحضر يطلع مطبوع بالكيبورد كمان.</div></div>';

  $('#app').innerHTML =
    '<div class="bar no-print"><button class="ico" id="back">→</button>' +
    '<div class="ttl">' + (o.reportNo ? 'محضر رقم ' + esc(arNum(o.reportNo)) : 'محضر جديد') + '<span class="sub">' + fmtDateAR(isoDate(o)) + '</span></div>' +
    '<span class="saveflag" id="saveflag"></span></div>' +
    '<div class="wrap">' + photoCard +
    '<div class="card"><h2>بيانات المحضر</h2><div class="grid">' +
    '<div class="field"><label>رقم المحضر</label><input data-f="reportNo" value="' + esc(o.reportNo) + '" placeholder="03417/0348"></div>' +
    '<div class="field"><label>التاريخ</label><input type="date" data-f="date" value="' + esc(o.date) + '"></div>' +
    '<div class="field"><label>اسم الفرع</label><input data-f="branchName" value="' + esc(o.branchName) + '" placeholder="سوق مصر"></div>' +
    '<div class="field"><label>كود الفرع</label><input data-f="branchCode" value="' + esc(o.branchCode) + '"></div>' +
    '<div class="field"><label>وقت الاستلام</label><input type="time" data-f="receiveTime" value="' + esc(o.receiveTime) + '"></div>' +
    '<div class="field"><label>رقم الطلبية / امر التوريد</label><input data-f="orderNo" value="' + esc(o.orderNo) + '"></div>' +
    '<div class="field"><label>رقم سيارة النقل / السائق</label><input data-f="truckDriver" value="' + esc(o.truckDriver) + '"></div>' +
    '</div></div>' +

    '<div class="card"><h2>أولاً: فحص الأصناف المستلمة<span class="sp"></span>' +
    '<button class="btn soft sm" id="fillGood">تعبئة الفراغات «جيد»</button></h2>' +
    '<div id="itemsBox">' + itemRows + '</div>' +
    '<button class="btn ghost block" id="addItem">+ إضافة صنف</button></div>' +

    '<div class="card"><h2>ثانياً: المخالفات المرفوضة</h2>' +
    '<div id="vioBox">' + vioRows + '</div>' +
    '<button class="btn ghost block" id="addVio">+ إضافة مخالفة</button></div>' +

    '<div class="card"><h2>ثالثاً: القرار النهائي</h2><div class="decopt" id="decBox">' + decOpts + '</div></div>' +

    '<div class="card"><h2>ملاحظات</h2><div class="field"><textarea data-f="notes" placeholder="أي ملاحظات على الطلبية">' + esc(o.notes) + '</textarea></div></div>' +

    '<div class="card"><h2>التوقيعات والاعتماد</h2><div class="grid">' +
    '<div class="field"><label>مندوب الفرع</label><input data-f="sigBranch" value="' + esc(o.sigBranch) + '"></div>' +
    '<div class="field"><label>السائق</label><input data-f="sigDriver" value="' + esc(o.sigDriver) + '"></div>' +
    '<div class="field"><label>مدير المنطقة (اعتماد)</label><input data-f="sigArea" value="' + esc(o.sigArea) + '"></div>' +
    '</div></div>' +

    '<div class="note">كل اللي بتكتبه بيتحفظ لوحده على الجهاز. الطباعة A4 أفقي مطابقة للورقة، والأرقام بتطلع عربي-هندي.</div>' +
    '</div>' +

    '<div class="actions no-print"><button class="btn ghost" id="shareBtn">مشاركة</button>' +
    '<button class="btn" id="printBtn">طباعة / معاينة</button></div>';

  bindEditor();
  renderPhotos();
  if (window._autoPick) { window._autoPick = false; const pi = $('#photoInput'); if (pi) setTimeout(() => pi.click(), 250); }
  const flag = $('#saveflag'); if (flag) flag.textContent = 'اتحفظ ✓';
}

function bindEditor() {
  const o = cur;
  $('#back').onclick = () => { saveNow(); location.hash = '#/'; };

  $('#app').addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.f) { o[t.dataset.f] = t.value; scheduleSave(); return; }
    if (t.dataset.i != null && t.dataset.c) { o.items[+t.dataset.i][t.dataset.c] = t.value; scheduleSave(); return; }
    if (t.dataset.v != null && t.dataset.c) { o.violations[+t.dataset.v][t.dataset.c] = t.value; scheduleSave(); return; }
  });
  $('#app').addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.v != null && t.dataset.k) {
      o.violations[+t.dataset.v][t.dataset.k] = t.checked;
      t.closest('.chk').classList.toggle('on', t.checked);
      scheduleSave(); return;
    }
    if (t.name === 'dec') {
      o.finalDecision = t.value;
      $$('#decBox label').forEach(l => l.classList.toggle('on', l.querySelector('input').checked));
      scheduleSave();
    }
  });
  $('#app').addEventListener('click', async e => {
    const b = e.target.closest('[data-dec]');
    if (b) {
      const i = +b.dataset.i; o.items[i].decision = (o.items[i].decision === b.dataset.dec) ? '' : b.dataset.dec;
      const seg = b.closest('.seg');
      seg.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x.dataset.dec === o.items[i].decision); x.classList.toggle('rej', x.dataset.dec === 'رفض' && x.classList.contains('on')); });
      scheduleSave(); return;
    }
    const di = e.target.closest('[data-delitem]');
    if (di) { o.items.splice(+di.dataset.delitem, 1); if (!o.items.length) o.items.push(emptyItem()); await saveNow(); renderEditorBody(); return; }
    const dv = e.target.closest('[data-delvio]');
    if (dv) { o.violations.splice(+dv.dataset.delvio, 1); if (!o.violations.length) o.violations.push(emptyVio()); await saveNow(); renderEditorBody(); return; }
  });

  $('#addItem').onclick = async () => { o.items.push(emptyItem()); await saveNow(); renderEditorBody(); };
  $('#addVio').onclick = async () => { o.violations.push(emptyVio()); await saveNow(); renderEditorBody(); };
  $('#fillGood').onclick = async () => {
    const keys = ['heat', 'texture', 'allergy', 'visual', 'carton', 'impurities', 'shape'];
    let n = 0;
    o.items.forEach(it => keys.forEach(k => { if (!String(it[k] || '').trim()) { it[k] = 'جيد'; n++; } }));
    await saveNow(); renderEditorBody();
    toast(n ? 'اتملى ' + arNum(n) + ' خانة بـ «جيد»' : 'كل الخانات مليانة');
  };
  $('#printBtn').onclick = () => { saveNow(); location.hash = '#/print/' + o.id; };
  $('#shareBtn').onclick = () => shareOrder(o);
  $('#uploadBox').onclick = () => $('#photoInput').click();
  $('#photoInput').onchange = async e => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    busy(true, 'بيظبط الصور…');
    try {
      for (const f of files) {
        try {
          const dataUrl = await enhancePhoto(f);
          o.photos.push({ id: uid(), dataUrl, at: new Date().toISOString() });
        } catch (err) { console.warn('photo failed', err); }
      }
      await saveNow();
      renderPhotos();
      toast('اتضافت ' + arNum(files.length) + ' صورة واتظبطت');
    } finally { busy(false); }
  };
}

function renderPhotos() {
  const g = $('#photoGrid'); if (!g) return;
  const o = cur;
  g.innerHTML = o.photos.map((p, i) =>
    '<div class="pitem"><img src="' + p.dataUrl + '" alt="صورة ' + arNum(i + 1) + '">' +
    '<button class="x" data-delphoto="' + i + '">×</button></div>').join('');
  g.querySelectorAll('[data-delphoto]').forEach(b => {
    b.onclick = async () => { o.photos.splice(+b.dataset.delphoto, 1); await saveNow(); renderPhotos(); };
  });
  const c = $('#photoCount'); if (c) c.textContent = arNum(o.photos.length) + ' صور';
}

/* ---------- بناء صفحات المحضر للطباعة ---------- */
const EMPTY_ITEM = emptyItem();

function letterhead(o) {
  return '<div class="lh">' +
    '<div class="lh-r"><div class="co-name">أبو السيد</div><div class="co-dept">إدارة والتشغيل</div></div>' +
    '<div class="lh-l">رقم المحضر: <span class="fill">' + esc(arNum(o.reportNo)) + '</span><br>الأصدار: 01</div>' +
    '</div>' +
    '<div class="band">محضر فحص استلام الطلبية</div>' +
    '<div class="band-grey"></div>';
}

function page1HTML(o) {
  const items = o.items.slice();
  const n = Math.max(10, items.length);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const it = items[i] || EMPTY_ITEM;
    const dec = it.decision === 'قبول'
      ? '<span class="box on"></span>قبول <span class="box"></span>رفض'
      : it.decision === 'رفض'
        ? '<span class="box"></span>قبول <span class="box on"></span>رفض'
        : '<span class="box"></span>قبول <span class="box"></span>رفض';
    rows.push('<tr>' +
      '<td>' + arNum(i + 1) + '</td>' +
      '<td class="r">' + esc(it.name) + '</td>' +
      '<td>' + esc(arNum(it.qty)) + '</td>' +
      '<td>' + esc(arNum(it.expiry)) + '</td>' +
      '<td>' + esc(it.heat) + '</td>' +
      '<td>' + esc(it.texture) + '</td>' +
      '<td>' + esc(it.allergy) + '</td>' +
      '<td>' + esc(it.visual) + '</td>' +
      '<td>' + esc(it.carton) + '</td>' +
      '<td>' + esc(it.impurities) + '</td>' +
      '<td>' + esc(it.shape) + '</td>' +
      '<td class="dec-cell">' + dec + '</td></tr>');
  }
  return '<div class="sheet">' + letterhead(o) +
    '<div class="hdr">' +
    '<div class="hdr-cell"><span class="lbl">اسم الفرع</span><span class="val">' + esc(o.branchName) + '</span></div>' +
    '<div class="hdr-cell"><span class="lbl">كود الفرع</span><span class="val">' + esc(arNum(o.branchCode)) + '</span></div>' +
    '<div class="hdr-cell"><span class="lbl">التاريخ</span><span class="val">' + fmtDateAR(isoDate(o)) + '</span></div>' +
    '<div class="hdr-cell"><span class="lbl">وقت الاستلام</span><span class="val">' + fmtTimeAR(o.receiveTime) + '</span></div>' +
    '<div class="hdr-cell"><span class="lbl">رقم الطلبية / امر التوريد</span><span class="val">' + esc(arNum(o.orderNo)) + '</span></div>' +
    '<div class="hdr-cell"><span class="lbl">رقم سيارة النقل / السائق</span><span class="val">' + esc(arNum(o.truckDriver)) + '</span></div>' +
    '</div>' +
    '<div class="sec">أولاً: فحص الأصناف المستلمة</div>' +
    '<table class="t1"><colgroup>' +
    '<col style="width:4%"><col style="width:17%"><col style="width:8%"><col style="width:9%"><col style="width:5%"><col style="width:5%">' +
    '<col style="width:5%"><col style="width:13%"><col style="width:7%"><col style="width:9%"><col style="width:6%"><col style="width:12%">' +
    '</colgroup><thead><tr>' +
    '<th>م</th><th>الصنف / رقم الدفعة</th><th>الكمية المستلمة</th><th>تاريخ الصلاحية</th><th>الحرارة</th><th>القوام</th><th>التحاسس</th>' +
    '<th>الفحص الظاهرى (البرطمان / كانز)</th><th>نظافة الكرتون</th><th>الشوائب وجودة المنتج</th><th>شكل البيل</th><th>القرار</th>' +
    '</tr></thead><tbody>' + rows.join('') + '</tbody></table>' +
    '<div class="foot">لا يتم اعتماد استلام الطلبية على السيستم قبل الانتهاء من محضر الفحص الخاص بالفرع.</div>' +
    '</div>';
}

function page2HTML(o) {
  const vios = o.violations.slice();
  const n = Math.max(5, vios.length);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const v = vios[i] || emptyVio();
    const bx = k => '<span class="box' + (v[k] ? ' on' : '') + '"></span>';
    rows.push('<tr>' +
      '<td>' + arNum(i + 1) + '</td>' +
      '<td class="r">' + esc(v.name) + '</td>' +
      '<td class="r">' + esc(v.type) + '</td>' +
      '<td>' + esc(arNum(v.qty)) + '</td>' +
      '<td>' + bx('photographed') + '</td>' +
      '<td>' + bx('rejectedSystem') + '</td>' +
      '<td>' + bx('sentGroup') + '</td>' +
      '<td>' + bx('returnedTransport') + '</td></tr>');
  }
  const opt = (v, t) => '<span class="opt"><span class="box' + (o.finalDecision === v ? ' on' : '') + '"></span>' + t + '</span>';
  return '<div class="sheet">' + letterhead(o) +
    '<div class="band-light"></div>' +
    '<div class="sec">ثانياً: المخالفات المرفوضة</div>' +
    '<table class="t2"><colgroup><col style="width:5%"><col style="width:26%"><col style="width:24%"><col style="width:13%">' +
    '<col style="width:8%"><col style="width:8%"><col style="width:8%"><col style="width:8%"></colgroup><thead><tr>' +
    '<th>م</th><th>الصنف</th><th>نوع المخالفة</th><th>الكمية المرفوضة</th><th>تم التصوير</th><th>تم الرفض على السيستم</th>' +
    '<th>تم الإرسال على الجروب</th><th>تم الإرجاع مع النقل</th>' +
    '</tr></thead><tbody>' + rows.join('') + '</tbody></table>' +
    '<div class="sec">ثالثاً: القرار النهائي</div>' +
    '<div class="dec">' + opt('full', 'قبول كامل') + opt('partial', 'قبول جزئي مع رفض المخالفات') + opt('reject', 'رفض كامل للطلبية') + '</div>' +
    '<div class="sec">ملاحظات</div>' +
    '<div class="notes">' + esc(o.notes) + '</div>' +
    '<div class="sec">التوقيعات والاعتماد</div>' +
    '<div class="sigs">' +
    '<div class="sig"><div class="sig-t">مندوب الفرع</div><div class="sig-n">' + esc(o.sigBranch) + '</div><div class="sig-l">الاسم / التوقيع</div></div>' +
    '<div class="sig"><div class="sig-t">السائق</div><div class="sig-n">' + esc(o.sigDriver) + '</div><div class="sig-l">الاسم / التوقيع</div></div>' +
    '<div class="sig"><div class="sig-t">مدير المنطقة (اعتماد)</div><div class="sig-n">' + esc(o.sigArea) + '</div><div class="sig-l">الاسم / التوقيع</div></div>' +
    '</div>' +
    '<div class="foot">لا يتم اعتماد استلام الطلبية على السيستم الا بعد اعتماد المحضر من الادارة العليا وارفاق نسخة PDF على الجروب الخاص بالمخزن.</div>' +
    '</div>';
}

function photoSheetsHTML(o) {
  if (!o.photos.length) return [];
  const per = 4, out = [];
  const total = o.photos.length;
  const pages = Math.ceil(total / per);
  for (let p = 0; p < pages; p++) {
    const slice = o.photos.slice(p * per, p * per + per);
    const cells = slice.map((ph, i) =>
      '<div class="ph"><img src="' + ph.dataUrl + '" alt=""><div class="cap">صورة ' + arNum(p * per + i + 1) + '</div></div>').join('');
    out.push('<div class="sheet">' +
      '<div class="ph-head"><span>ملحق صور محضر رقم ' + esc(arNum(o.reportNo) || '—') + '</span>' +
      '<span>' + arNum(p + 1) + ' / ' + arNum(pages) + '</span></div>' +
      '<div class="ph-grid" style="grid-template-rows:' + (slice.length <= 2 ? '1fr' : '1fr 1fr') + '">' + cells + '</div>' +
      '<div class="pgno">' + esc(o.branchName || '') + ' — ' + fmtDateAR(isoDate(o)) + '</div>' +
      '</div>');
  }
  return out;
}

function orderSheetsHTML(o) { return [page1HTML(o), page2HTML(o)].concat(photoSheetsHTML(o)); }

/* ---------- تحويل الصفحات لصور و PDF ---------- */
const SHEET_W = 1123, SHEET_H = 794;

async function sheetToJpeg(el, scale) {
  scale = scale || 2;
  const css = document.getElementById('print-css').textContent;
  const clone = el.cloneNode(true);
  clone.style.cssText = 'width:297mm;height:210mm;margin:0;box-shadow:none;zoom:1;';
  const inner = clone.outerHTML.replace(/<(img|input|br|hr|col|source|meta|link)(?=[\s\/>])((?:[^>"']|"[^"]*"|'[^']*')*?)\/?>/gi, '<$1$2/>');
  const html = '<div xmlns="http://www.w3.org/1999/xhtml" dir="rtl" style="width:297mm;height:210mm;background:#fff;margin:0">' +
    '<style>' + css + '</style>' + inner + '</div>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + SHEET_W + '" height="' + SHEET_H + '">' +
    '<foreignObject x="0" y="0" width="' + SHEET_W + '" height="' + SHEET_H + '">' + html + '</foreignObject></svg>';
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = Math.round(SHEET_W * scale); cv.height = Math.round(SHEET_H * scale);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.92));
}

function jpegPdf(pages) {
  const enc = new TextEncoder();
  const chunks = []; let size = 0;
  const put = b => { chunks.push(b); size += b.length; };
  const putStr = s => put(enc.encode(s));
  putStr('%PDF-1.4\n');
  const n = pages.length, total = 3 + n * 3;
  const offs = [];
  const startObj = num => { offs[num] = size; putStr(num + ' 0 obj\n'); };
  startObj(1); putStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const kids = pages.map((_, i) => (3 + i * 3) + ' 0 R').join(' ');
  startObj(2); putStr('<< /Type /Pages /Kids [' + kids + '] /Count ' + n + ' >>\nendobj\n');
  const PW = 841.89, PH = 595.28;
  pages.forEach((p, i) => {
    const pageNum = 3 + i * 3, contNum = pageNum + 1, imgNum = pageNum + 2;
    startObj(pageNum);
    putStr('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 ' + imgNum + ' 0 R >> >> /Contents ' + contNum + ' 0 R >>\nendobj\n');
    const content = 'q\n' + PW + ' 0 0 ' + PH + ' 0 0 cm\n/Im0 Do\nQ\n';
    startObj(contNum);
    putStr('<< /Length ' + enc.encode(content).length + ' >>\nstream\n' + content + 'endstream\nendobj\n');
    startObj(imgNum);
    putStr('<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.bytes.length + ' >>\nstream\n');
    put(p.bytes);
    putStr('\nendstream\nendobj\n');
  });
  const xrefStart = size;
  let xref = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
  for (let i = 1; i < total; i++) xref += String(offs[i] || 0).padStart(10, '0') + ' 00000 n \n';
  putStr(xref);
  putStr('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF\n');
  return new Blob(chunks, { type: 'application/pdf' });
}

async function sheetsToJpegs(sheetEls, onProgress) {
  const out = [];
  for (let i = 0; i < sheetEls.length; i++) {
    const blob = await sheetToJpeg(sheetEls[i], 2);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    out.push({ bytes, w: Math.round(SHEET_W * 2), h: Math.round(SHEET_H * 2) });
    if (onProgress) onProgress(i + 1, sheetEls.length);
  }
  return out;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function shareBlob(blob, name, title) {
  try {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: title || name });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'shared';
  }
  download(blob, name);
  return 'downloaded';
}

/* حاوية مخفية فيها صفحات جاهزة للتحويل */
function hiddenSheets(htmlList) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:0;left:-20000px;width:1123px;background:#fff;z-index:-1';
  box.innerHTML = htmlList.join('');
  document.body.appendChild(box);
  return box;
}

async function orderPdf(o) {
  const box = hiddenSheets(orderSheetsHTML(o));
  try {
    busy(true, 'بيجهّز الـ PDF…');
    const pages = await sheetsToJpegs(Array.from(box.querySelectorAll('.sheet')));
    return jpegPdf(pages);
  } finally { box.remove(); busy(false); }
}

async function orderImages(o) {
  const box = hiddenSheets(orderSheetsHTML(o));
  try {
    busy(true, 'بيجهّز الصور…');
    const els = Array.from(box.querySelectorAll('.sheet'));
    const out = [];
    for (const el of els) out.push(await sheetToJpeg(el, 2));
    return out;
  } finally { box.remove(); busy(false); }
}

function safeName(o) {
  const no = (o.reportNo || '').replace(/[\/\\:*?"<>|]/g, '-') || 'بدون-رقم';
  return 'محضر-' + no + '-' + isoDate(o);
}

async function shareOrder(o) {
  const choice = await pickShare();
  if (!choice) return;
  if (choice === 'pdf' || choice === 'save') {
    const blob = await orderPdf(o);
    if (choice === 'save') { download(blob, safeName(o) + '.pdf'); toast('اتنزل الـ PDF'); }
    else { const r = await shareBlob(blob, safeName(o) + '.pdf', 'محضر استلام طلبية'); if (r === 'downloaded') toast('جهازك مش بيدعم المشاركة — اتنزل الملف'); }
  } else {
    const imgs = await orderImages(o);
    for (let i = 0; i < imgs.length; i++) {
      const r = await shareBlob(imgs[i], safeName(o) + '-صفحة' + (i + 1) + '.jpg', 'محضر استلام طلبية');
      if (r === 'downloaded') { toast('اتنزلت الصور'); break; }
    }
  }
}

function pickShare() {
  return new Promise(res => {
    const m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;background:rgba(20,20,16,.45);z-index:80;display:flex;align-items:flex-end;justify-content:center';
    m.innerHTML = '<div style="background:#fff;border-radius:18px 18px 0 0;padding:16px;width:100%;max-width:520px">' +
      '<div style="font-weight:700;margin-bottom:12px">مشاركة المحضر</div>' +
      '<button class="btn block" data-c="pdf" style="margin-bottom:8px">مشاركة PDF</button>' +
      '<button class="btn ghost block" data-c="img" style="margin-bottom:8px">مشاركة صور الصفحات</button>' +
      '<button class="btn soft block" data-c="save" style="margin-bottom:8px">تنزيل PDF</button>' +
      '<button class="btn ghost block" data-c="">إلغاء</button></div>';
    m.onclick = e => {
      const b = e.target.closest('[data-c]');
      if (b) { m.remove(); res(b.dataset.c); }
      else if (e.target === m) { m.remove(); res(''); }
    };
    document.body.appendChild(m);
  });
}

/* ---------- معاينة الطباعة ---------- */
async function renderPrint(id) {
  const o = (await dbGet(id)) ? normalize(await dbGet(id)) : null;
  if (!o) { location.hash = '#/'; return; }
  cur = o;
  $('#app').innerHTML =
    '<div class="printbar no-print"><button class="btn ghost sm" id="pback">→ رجوع</button>' +
    '<span class="sp"></span>' +
    '<button class="btn ghost sm" id="pshare">مشاركة</button>' +
    '<button class="btn sm" id="pprint">طباعة / حفظ PDF</button></div>' +
    '<div class="sheetwrap" id="printRoot">' + orderSheetsHTML(o).join('') + '</div>' +
    '<div class="wrap no-print"><div class="note">دي معاينة الورقة زي ما هتطلع في الطباعة بالظبط (A4 أفقي). صفحة أولى: بيانات الطلبية وفحص الأصناف، صفحة تانية: المخالفات والقرار والتوقيعات، وبعدها ملحق الصور.</div></div>';
  $('#pback').onclick = () => { location.hash = '#/order/' + o.id; };
  $('#pprint').onclick = () => window.print();
  $('#pshare').onclick = () => shareOrder(o);
  fitSheets();
}

function fitSheets() {
  const wrap = $('#printRoot'); if (!wrap) return;
  const avail = wrap.clientWidth - 16;
  const z = Math.min(1, avail / SHEET_W);
  $$('.sheet', wrap).forEach(s => { s.style.zoom = z; });
}
window.addEventListener('resize', () => { if ($('#printRoot')) fitSheets(); });

/* ---------- محاضر الشهر ---------- */
async function renderMonth(ym) {
  orders = (await dbAll()).map(normalize);
  const list = orders.filter(o => monthKey(o) === ym)
    .sort((a, b) => (isoDate(a) + '|' + (a.reportNo || '')).localeCompare(isoDate(b) + '|' + (b.reportNo || '')));
  const html = [];
  const perOrder = list.map(o => orderSheetsHTML(o));
  const totalPages = perOrder.reduce((a, arr) => a + arr.length, 0);
  let pno = 0;
  perOrder.forEach((sheets, oi) => {
    sheets.forEach(sh => {
      pno++;
      html.push(sh.replace(/<\/div>$/, '<div class="mnum">محضر ' + arNum(oi + 1) + ' من ' + arNum(list.length) +
        ' · صفحة ' + arNum(pno) + ' من ' + arNum(totalPages) + '</div></div>'));
    });
  });
  $('#app').innerHTML =
    '<div class="printbar no-print"><button class="btn ghost sm" id="mback">→ رجوع</button>' +
    '<span style="font-weight:700">' + monthLabel(ym) + ' — ' + arNum(list.length) + ' محضر</span><span class="sp"></span>' +
    '<button class="btn ghost sm" id="mimg">مشاركة PDF</button>' +
    '<button class="btn ghost sm" id="msave">تنزيل PDF</button>' +
    '<button class="btn sm" id="mprint">طباعة</button></div>' +
    (list.length ? '<div class="sheetwrap" id="printRoot">' + html.join('') + '</div>'
      : '<div class="wrap"><div class="empty"><span class="big">📄</span>مفيش محاضر في ' + monthLabel(ym) + '</div></div>');
  $('#mback').onclick = () => { location.hash = '#/'; };
  $('#mprint').onclick = () => window.print();
  const build = async () => {
    const box = hiddenSheets(html);
    try {
      busy(true, 'بيجهّز PDF الشهر…');
      const els = Array.from(box.querySelectorAll('.sheet'));
      const pages = [];
      for (let i = 0; i < els.length; i++) {
        const blob = await sheetToJpeg(els[i], 1.7);
        pages.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: Math.round(SHEET_W * 1.7), h: Math.round(SHEET_H * 1.7) });
      }
      return jpegPdf(pages);
    } finally { box.remove(); busy(false); }
  };
  const fname = 'محاضر-استلام-' + ym + '.pdf';
  $('#msave').onclick = async () => { const b = await build(); download(b, fname); toast('اتنزل PDF الشهر'); };
  $('#mimg').onclick = async () => { const b = await build(); const r = await shareBlob(b, fname, 'محاضر الشهر'); if (r === 'downloaded') toast('جهازك مش بيدعم المشاركة — اتنزل الملف'); };
  fitSheets();
}

/* ---------- تحسين الصور تلقائي ---------- */
function loadBitmap(file) {
  if (window.createImageBitmap) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  }
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

async function enhancePhoto(file) {
  let bmp;
  try { bmp = await loadBitmap(file); } catch (e) { bmp = null; }
  if (!bmp) return await plainPhoto(file);
  try {
    const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight;

    /* 1) نسخة صغيرة للتحليل */
    const A = 380;
    const sc = Math.min(1, A / Math.max(bw, bh));
    const aw = Math.max(24, Math.round(bw * sc)), ah = Math.max(24, Math.round(bh * sc));
    const ac = document.createElement('canvas'); ac.width = aw; ac.height = ah;
    const actx = ac.getContext('2d', { willReadFrequently: true });
    actx.drawImage(bmp, 0, 0, aw, ah);
    const ad = actx.getImageData(0, 0, aw, ah).data;
    const gray = new Uint8Array(aw * ah);
    let sum = 0;
    for (let i = 0, p = 0; p < gray.length; i += 4, p++) {
      const g = (ad[i] * 0.299 + ad[i + 1] * 0.587 + ad[i + 2] * 0.114) | 0;
      gray[p] = g; sum += g;
    }
    const mean = sum / gray.length;
    const thr = Math.max(70, Math.min(170, mean * 0.72));

    /* 2) الميل: بحث واسع لأن الصورة ممكن تكون مصورة بالعرض */
    const score = ang => {
      const ca = Math.cos(ang * Math.PI / 180), sa = Math.sin(ang * Math.PI / 180);
      const rows = new Int32Array(ah + Math.ceil(aw * 1.2) + 6);
      const off = Math.ceil(aw * 0.6) + 3;
      for (let y = 0; y < ah; y++) {
        const rowOff = y * aw;
        for (let x = 0; x < aw; x++) {
          if (gray[rowOff + x] < thr) {
            const yr = Math.round(y * ca - x * sa) + off;
            if (yr >= 0 && yr < rows.length) rows[yr]++;
          }
        }
      }
      let s2 = 0; for (let i = 0; i < rows.length; i++) s2 += rows[i] * rows[i];
      return s2 * (1 - Math.abs(ang) / 2200);
    };
    let best = 0, bestScore = -1;
    for (let a = -90; a <= 90; a += 6) { const s = score(a); if (s > bestScore) { bestScore = s; best = a; } }
    for (let a = best - 6; a <= best + 6; a += 1.5) { const s = score(a); if (s > bestScore) { bestScore = s; best = a; } }
    for (let a = best - 1.5; a <= best + 1.5; a += 0.35) { const s = score(a); if (s > bestScore) { bestScore = s; best = a; } }

    /* 3) دوران الصورة الكاملة */
    const rad = best * Math.PI / 180;
    const nw = Math.round(Math.abs(bw * Math.cos(rad)) + Math.abs(bh * Math.sin(rad)));
    const nh = Math.round(Math.abs(bh * Math.cos(rad)) + Math.abs(bw * Math.sin(rad)));
    let rot = document.createElement('canvas'); rot.width = nw; rot.height = nh;
    const rctx = rot.getContext('2d');
    rctx.fillStyle = '#fff'; rctx.fillRect(0, 0, nw, nh);
    rctx.translate(nw / 2, nh / 2); rctx.rotate(-rad);
    rctx.drawImage(bmp, -bw / 2, -bh / 2);

    /* 4) قص منطقة الورق (أفتح جزء في الصورة) */
    const S = 300, csc = Math.min(1, S / Math.max(nw, nh));
    const sw = Math.max(20, Math.round(nw * csc)), sh = Math.max(20, Math.round(nh * csc));
    const small = document.createElement('canvas'); small.width = sw; small.height = sh;
    const smctx = small.getContext('2d', { willReadFrequently: true });
    smctx.drawImage(rot, 0, 0, sw, sh);
    const sd = smctx.getImageData(0, 0, sw, sh).data;
    const sg = new Uint8Array(sw * sh);
    const hist0 = new Uint32Array(256);
    for (let i = 0, p = 0; p < sg.length; i += 4, p++) {
      const g = (sd[i] * 0.299 + sd[i + 1] * 0.587 + sd[i + 2] * 0.114) | 0;
      sg[p] = g; hist0[g]++;
    }
    let acc = 0, paper = 255;
    for (let i = 255; i >= 0; i--) { acc += hist0[i]; if (acc >= sw * sh * 0.25) { paper = i; break; } }
    const cut = Math.max(70, paper * 0.72);
    let x0 = sw, y0 = sh, x1 = 0, y1 = 0, found = 0;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      if (sg[y * sw + x] > cut) { found++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (found < sw * sh * 0.2) { x0 = 0; y0 = 0; x1 = sw - 1; y1 = sh - 1; }
    const ex = Math.round((x1 - x0) * 0.004), ey = Math.round((y1 - y0) * 0.004);
    const bx0 = Math.min(x0 + ex, x1), by0 = Math.min(y0 + ey, y1), bx1 = Math.max(x1 - ex, x0), by1 = Math.max(y1 - ey, y0);
    const srcX = Math.max(0, bx0 / csc), srcY = Math.max(0, by0 / csc);
    const srcW = Math.min(nw - srcX, Math.max(16, (bx1 - bx0) / csc)), srcH = Math.min(nh - srcY, Math.max(16, (by1 - by0) / csc));

    /* 5) مستند أبيض: تصحيح إضاءة + تباين */
    const OUT = 1600;
    const osc = Math.min(1, OUT / Math.max(srcW, srcH));
    const fw = Math.max(24, Math.round(srcW * osc)), fh = Math.max(24, Math.round(srcH * osc));
    const out = document.createElement('canvas'); out.width = fw; out.height = fh;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.drawImage(rot, srcX, srcY, srcW, srcH, 0, 0, fw, fh);
    const id = octx.getImageData(0, 0, fw, fh);
    const px = id.data;
    const N = fw * fh;
    const g1 = new Float32Array(N);
    for (let i = 0, p = 0; p < N; i += 4, p++) g1[p] = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    const ii = new Float64Array((fw + 1) * (fh + 1));
    for (let y = 0; y < fh; y++) {
      let rowSum = 0;
      for (let x = 0; x < fw; x++) {
        rowSum += g1[y * fw + x];
        ii[(y + 1) * (fw + 1) + (x + 1)] = ii[y * (fw + 1) + (x + 1)] + rowSum;
      }
    }
    const r = Math.max(6, Math.round(Math.min(fw, fh) / 20));
    const flat = new Float32Array(N);
    for (let y = 0; y < fh; y++) {
      const ya = Math.max(0, y - r), yb = Math.min(fh - 1, y + r);
      for (let x = 0; x < fw; x++) {
        const xa = Math.max(0, x - r), xb = Math.min(fw - 1, x + r);
        const A2 = ii[yb * (fw + 1) + (xb + 1)] - ii[ya * (fw + 1) + (xb + 1)] - ii[yb * (fw + 1) + xa] + ii[ya * (fw + 1) + xa];
        const area = (xb - xa + 1) * (yb - ya + 1);
        const bg = A2 / area;
        const v = g1[y * fw + x];
        flat[y * fw + x] = Math.min(255, Math.max(0, 255 * (v / Math.max(bg, 12))));
      }
    }
    const hist = new Uint32Array(256);
    for (let p = 0; p < N; p++) hist[Math.min(255, Math.max(0, flat[p] | 0))]++;
    const pct = q => { let a = 0, i = 0; for (; i < 256; i++) { a += hist[i]; if (a >= N * q) break; } return i; };
    const lo = Math.min(pct(0.03), 130), hi = Math.max(pct(0.94), lo + 25);
    for (let p = 0, i = 0; p < N; p++, i += 4) {
      let v = (flat[p] - lo) / (hi - lo);
      v = v < 0 ? 0 : v > 1 ? 1 : v;
      v = v < 0.5 ? v * 0.9 : 0.45 + (v - 0.5) * 1.1;
      v = v > 0.9 ? 1 : v;
      const g = Math.round(v * 255);
      px[i] = px[i + 1] = px[i + 2] = g; px[i + 3] = 255;
    }
    octx.putImageData(id, 0, 0);

    /* 6) التأكد إن الورقة مش مقلوبة ١٨٠° — الترويسة والجداول الداكنة في الأعلى */
    const gstat = cv => {
      const sw0 = 240, sc0 = Math.min(1, sw0 / Math.max(cv.width, cv.height));
      const w0 = Math.max(20, Math.round(cv.width * sc0)), h0 = Math.max(20, Math.round(cv.height * sc0));
      const t = document.createElement('canvas'); t.width = w0; t.height = h0;
      const tx = t.getContext('2d', { willReadFrequently: true });
      tx.drawImage(cv, 0, 0, w0, h0);
      const dd = tx.getImageData(0, 0, w0, h0).data;
      const rows = new Float64Array(h0);
      let tot = 0;
      for (let y = 0; y < h0; y++) {
        let sm = 0;
        for (let x = 0; x < w0; x++) { const i = (y * w0 + x) * 4; sm += dd[i]; }
        rows[y] = sm / w0; tot += rows[y];
      }
      const mean0 = tot / h0;
      const cnt = (a, b2) => { let n = 0; for (let y = Math.floor(a); y < Math.floor(b2); y++) if (rows[y] < mean0 - 45) n++; return n; };
      return { top: cnt(0, h0 * 0.28), bottom: cnt(h0 * 0.72, h0) };
    };
    const st0 = gstat(out);
    let final = out;
    if (st0.bottom > st0.top * 1.4 + 1) {
      const flipc = document.createElement('canvas'); flipc.width = fw; flipc.height = fh;
      const fx = flipc.getContext('2d');
      fx.translate(fw / 2, fh / 2); fx.rotate(Math.PI);
      fx.drawImage(out, -fw / 2, -fh / 2);
      final = flipc;
    }
    return final.toDataURL('image/jpeg', 0.85);
  } catch (e) {
    console.warn('enhance failed', e);
    return await plainPhoto(file);
  }
}

function plainPhoto(file) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const max = 1600, sc = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      res(cv.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => res('');
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- تشغيل ---------- */
window.addEventListener('hashchange', route);
window.addEventListener('beforeunload', () => { if (cur) { try { dbPut(cur); } catch (e) { } } });
async function seedDemo() {
  try {
    const r = await fetch('demo.json');
    const list = await r.json();
    for (const o of list) { if (!(await dbGet(o.id))) await dbPut(o); }
  } catch (e) { console.warn('demo seed failed', e); }
}

document.addEventListener('DOMContentLoaded', async () => {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  if (/[?&]demo=1/.test(location.search)) await seedDemo();
  route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
});
