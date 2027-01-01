/* ================= محاضر استلام الطلبيات — نسخة مبسّطة: تاريخ + صور ================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const ARD = '٠١٢٣٤٥٦٧٨٩';
const arNum = v => String(v == null ? '' : v).replace(/[0-9]/g, d => ARD[+d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'ord-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const isoDate = o => o.date || (o.createdAt || '').slice(0, 10) || todayISO();
const monthKey = o => isoDate(o).slice(0, 7);
const fmtDateAR = iso => { if (!iso) return ''; const p = String(iso).split('-'); return p.length === 3 ? arNum(p[0] + '/' + p[1] + '/' + p[2]) : arNum(iso); };
function dateLabel(iso) {
  const p = String(iso || '').split('-');
  if (p.length !== 3) return fmtDateAR(iso);
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  return DAYS[d.getDay()] + ' ' + arNum(+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + arNum(p[0]);
}
const monthLabel = ym => { const [y, m] = ym.split('-'); return MONTHS[+m - 1] + ' ' + arNum(y); };
const phLabel = n => n === 0 ? 'مفيش صور' : n === 1 ? 'صورة واحدة' : n === 2 ? 'صورتين' : n <= 10 ? arNum(n) + ' صور' : arNum(n) + ' صورة';

/* ظهور الصور بتلاشي بسيط */
function fadeImgs(root) {
  (root || document).querySelectorAll('img:not(.fade):not(#lbImg)').forEach(im => {
    im.classList.add('fade');
    const done = () => im.classList.add('in');
    if (im.complete && im.naturalWidth) requestAnimationFrame(done);
    else { im.addEventListener('load', done, { once: true }); im.addEventListener('error', done, { once: true }); }
  });
}

function toast(msg) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2600);
}
function busy(on, txt) {
  const b = $('#busy'); if (!b) return;
  if (txt) b.querySelector('span').textContent = txt;
  b.classList.toggle('on', !!on);
}

/* ---------- قاعدة البيانات ---------- */
const DB_NAME = 'mahader-db', DB_VER = 1;
let _db = null;
function dbOpen() {
  if (_db) return Promise.resolve(_db);
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('orders')) db.createObjectStore('orders', { keyPath: 'id' });
    };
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

function newOrder() {
  return { id: uid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), date: todayISO(), photos: [] };
}
function normalize(o) {
  o.photos = Array.isArray(o.photos) ? o.photos : [];
  if (!o.date) o.date = isoDate(o);
  return o;
}

/* ---------- التوجيه ---------- */
function route() {
  const h = (location.hash || '#/').replace(/^#/, '');
  const parts = h.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  if (parts[0] === 'o' && parts[1]) return renderOrder(parts[1]);
  if (parts[0] === 'month' && parts[1]) return renderMonth(parts[1]);
  return renderHome();
}

/* ---------- الرئيسية ---------- */
async function renderHome() {
  const orders = (await dbAll()).map(normalize);
  const months = Array.from(new Set(orders.map(monthKey))).sort().reverse();
  const curM = todayISO().slice(0, 7);
  if (!months.includes(curM)) months.unshift(curM);
  const sel = (window._selMonth && months.includes(window._selMonth)) ? window._selMonth : curM;
  window._selMonth = sel;

  const list = orders.filter(o => monthKey(o) === sel)
    .sort((a, b) => isoDate(b).localeCompare(isoDate(a)) || (b.createdAt || '').localeCompare(a.createdAt || ''));

  const cards = list.map(o => {
    const thumbs = o.photos.slice(0, 4).map(p => '<img src="' + p.dataUrl + '" alt="">').join('');
    return '<a class="ocard" href="#/o/' + o.id + '">' +
      '<div class="r1"><span class="no">' + esc(dateLabel(isoDate(o))) + '</span>' +
      (o.photos.length ? '<span class="chip">' + phLabel(o.photos.length) + '</span>' : '') +
      '</div>' +
      (thumbs ? '<div class="thumbs">' + thumbs + '</div>' : '<div class="noph">مفيش صور لسه — افتح الطلبية وارفع صورها</div>') +
      '</a>';
  }).join('');

  const opts = months.map(m => '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + monthLabel(m) + '</option>').join('');

  $('#app').innerHTML =
    '<div class="hero"><div class="hero-in">' +
    '<div class="hero-txt"><h1>محاضر استلام الطلبيات</h1><p>أبو السيد — إدارة والتشغيل</p></div>' +
    '<div class="hero-acts"><button class="btn" id="newBtn">+ محضر جديد</button>' +
    '<button class="btn alt" id="monthPdf">PDF الشهر</button></div></div></div>' +
    '<div class="wrap"><div class="filters"><div class="fright"><select id="monthSel">' + opts + '</select>' +
    '<span class="count">' + arNum(list.length) + ' طلبية</span></div></div>' +
    '<div class="olist">' + (cards || '<div class="empty"><span class="big">📄</span>مفيش محاضر في ' + monthLabel(sel) + '<br>ابدأ بمحضر جديد</div>') + '</div>' +
    '<div class="foot"><div class="note">صور المحاضر بتتظبط لوحدها لما ترفعها (تصحيح الميل + قص الحواف + تفتيح وتوضيح) وبتتخزن على الجهاز.</div>' +
    '<div class="acts2"><button class="btn ghost sm" id="backupBtn">نسخة احتياطية</button>' +
    '<button class="btn ghost sm" id="restoreBtn">استرجاع من نسخة</button>' +
    '<input type="file" accept="application/json,.json" id="restoreInput" hidden></div></div></div>';

  fadeImgs();

  $('#newBtn').onclick = async () => { const o = newOrder(); await dbPut(o); window._autoPick = true; location.hash = '#/o/' + o.id; };
  $('#monthSel').onchange = e => { window._selMonth = e.target.value; renderHome(); };
  $('#monthPdf').onclick = () => { location.hash = '#/month/' + sel; };
  $('#backupBtn').onclick = async () => {
    const all = await dbAll();
    const blob = new Blob([JSON.stringify({ app: 'mahader', v: 1, at: new Date().toISOString(), orders: all })], { type: 'application/json' });
    download(blob, 'محاضر-نسخة-' + todayISO() + '.json');
    toast('اتنزلت النسخة الاحتياطية');
  };
  $('#restoreBtn').onclick = () => $('#restoreInput').click();
  $('#restoreInput').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      busy(true, 'بيرجّع النسخة…');
      const data = JSON.parse(await f.text());
      const arr = Array.isArray(data) ? data : (data.orders || []);
      let n = 0;
      for (const o of arr) { if (!o || !o.id) continue; await dbPut(normalize(o)); n++; }
      toast('اترجع ' + arNum(n) + ' محضر');
      renderHome();
    } catch (err) { toast('الملف مش مقروء'); }
    finally { busy(false); e.target.value = ''; }
  };
}

/* ---------- شاشة الطلبية ---------- */
let cur = null, saveTimer = null;

async function renderOrder(id) {
  const o = await dbGet(id);
  if (!o) { location.hash = '#/'; return; }
  cur = normalize(o);
  renderOrderBody();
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
  saveTimer = setTimeout(() => { saveNow(); }, 400);
}

/* أيقونات بسيطة */
const ICONS = {
  cal: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 3v4M16 3v4M4 11h16"/>',
  cam: '<path d="M4 8h3l1.4-2h7.2L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.2"/>',
  plus: '<path d="M12 6v12M6 12h12"/>',
  trash: '<path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.9 13h9.2l.9-13"/>',
  share: '<path d="M12 16V4M8.2 7.8 12 4l3.8 3.8M5 14v5.5h14V14"/>',
  print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 14h10v6H7z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5M12 8.2h.01"/>',
  img: '<rect x="3.5" y="5" width="17" height="14" rx="2.2"/><circle cx="9" cy="10" r="1.5"/><path d="m5 17 4.6-4.6 2.9 2.9L16 12l3.2 3.2"/>',
  gear: '<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/>'
};
function ico(name, cls) {
  return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}
function dateParts(iso) {
  const p = String(iso || '').split('-');
  if (p.length !== 3) return { big: fmtDateAR(iso), wd: '' };
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  return { big: arNum(+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + arNum(p[0]), wd: DAYS[d.getDay()] };
}

function upButtons(has) {
  const coarse = window.matchMedia('(pointer:coarse)').matches;
  if (!coarse) return '<button class="btn ghost" id="galBtn">' + ico('img') + '<span>' + (has ? 'ضيف صورة' : 'اختار صورة') + '</span></button>';
  if (has) return '<button class="btn ghost sm" id="camBtn">' + ico('cam') + '<span>صوّر</span></button>' +
    '<button class="btn ghost sm" id="galBtn">' + ico('img') + '<span>من الجاليري</span></button>';
  return '<button class="btn" id="camBtn">' + ico('cam') + '<span>صوّر المحضر</span></button>' +
    '<button class="btn ghost" id="galBtn">' + ico('img') + '<span>اختار من الجاليري</span></button>';
}

function renderOrderBody() {
  const o = cur;
  const dt = dateParts(isoDate(o));
  const has = o.photos.length > 0;
  $('#app').innerHTML =
    '<div class="obar no-print">' +
      '<button class="ico" id="back" aria-label="رجوع">→</button>' +
      '<div class="obar-txt">' +
        '<div class="obar-date" id="oDate">' + esc(dt.big) + '</div>' +
        '<div class="obar-meta"><span id="oMeta">' + esc(dt.wd) + ' · ' + phLabel(o.photos.length) + '</span>' +
        '<span class="sep"></span><span class="saveflag" id="saveflag">اتحفظ ✓</span></div>' +
      '</div>' +
    '</div>' +
    '<div class="wrap">' +
      '<div class="card">' +
        '<div class="sec">' + ico('cal') + '<span>تاريخ الطلبية</span></div>' +
        '<div class="field"><input type="date" id="dateInput" value="' + esc(isoDate(o)) + '"></div>' +
        '<div class="hint2">' + ico('info') + '<span>الترتيب في الشهر وفي PDF بيمشي على التاريخ ده.</span></div>' +
      '</div>' +
      '<div class="card photo-first">' +
        '<div class="sec">' + ico('cam') + '<span>صور المحضر</span><span class="sp"></span>' +
          (has ? '<span class="chip" id="photoCount">' + phLabel(o.photos.length) + '</span>' : '') + '</div>' +
        (has
          ? '<div class="upbtns has">' + upButtons(true) + '</div>'
          : '<div class="upload"><span class="cam">' + ico('cam', 'lg') + '</span>' +
            '<b>ارفع صور المحضر</b><small>بتتظبط لوحدها: تصحيح الميل، قص الحواف، تفتيح وتوضيح</small>' +
            '<div class="upbtns">' + upButtons(false) + '</div></div>') +
        '<input type="file" accept="image/*" multiple id="photoInput" hidden>' +
        '<input type="file" accept="image/*" capture="environment" id="camInput" hidden>' +
        '<div class="pgrid" id="photoGrid"></div>' +
      '</div>' +
      '<div class="card quiet">' +
        '<div class="sec">' + ico('gear') + '<span>خيارات</span></div>' +
        '<button class="btn danger block" id="delOrder">' + ico('trash') + '<span>حذف الطلبية</span></button>' +
      '</div>' +
    '</div>' +
    '<div class="actions no-print">' +
      '<button class="btn ghost" id="shareBtn">' + ico('share') + '<span>مشاركة</span></button>' +
      '<button class="btn" id="printBtn">' + ico('print') + '<span>معاينة / طباعة</span></button>' +
    '</div>';

  $('#back').onclick = () => { saveNow(); location.hash = '#/'; };
  $('#dateInput').onchange = e => {
    o.date = e.target.value || o.date;
    saveNow();
    const dt2 = dateParts(isoDate(o));
    const dEl = $('#oDate'); if (dEl) dEl.textContent = dt2.big;
    const mEl = $('#oMeta'); if (mEl) mEl.textContent = dt2.wd + ' · ' + phLabel(o.photos.length);
  };
  $('#shareBtn').onclick = () => shareOrder(o);
  $('#printBtn').onclick = () => { saveNow(); location.hash = '#/month/' + monthKey(o) + '?one=' + o.id; };
  $('#delOrder').onclick = async () => {
    if (!confirm('تحذف الطلبية وصورها نهائي؟')) return;
    await dbDel(o.id); cur = null; location.hash = '#/';
  };
  const addPhotos = async e => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      busy(true, 'بيظبط الصور…');
      for (const f of files) {
        const made = await enhancePhoto(f);
        if (made && made.url) o.photos.push({ id: uid(), dataUrl: made.url, orig: await origDataUrl(f), at: new Date().toISOString(), w: made.w, h: made.h });
      }
      try { await saveNow(); }
      catch (e) {
        /* لو المساحة ضاقت: نشيل الأصل ونحاول تاني */
        o.photos.forEach(ph => { if (ph.orig) delete ph.orig; });
        await saveNow();
      }
      renderOrderBody();
      toast(files.length === 1 ? 'اتضافت صورة واتظبطت' : 'اتضافت ' + arNum(files.length) + ' صور واتظبطت');
    } catch (err) { console.warn('photo failed', err); toast('في صورة مش اتظبطت'); }
    finally { busy(false); }
  };
  $('#photoInput').onchange = addPhotos;
  $('#camInput').onchange = addPhotos;
  const camB = $('#camBtn'), galB = $('#galBtn');
  if (camB) camB.onclick = () => {
    if (window.openScanner) {
      Promise.resolve(window.openScanner(cv => { addScannedPhoto(cv); }))
        .then(ok => { if (!ok) $('#camInput').click(); })
        .catch(() => $('#camInput').click());
    } else $('#camInput').click();
  };
  if (galB) galB.onclick = () => $('#photoInput').click();
  renderPhotos();
  const flag = $('#saveflag'); if (flag) flag.textContent = 'اتحفظ ✓';
  if (window._autoPick) { window._autoPick = false; const pi = $('#photoInput'); if (pi) setTimeout(() => pi.click(), 250); }
}

function renderPhotos() {
  const g = $('#photoGrid'); if (!g || !cur) return;
  const o = cur;
  g.innerHTML = o.photos.map((p, i) =>
    '<div class="pitem"><img src="' + p.dataUrl + '" alt="صورة ' + arNum(i + 1) + '" data-view="' + i + '">' +
    '<button class="x" data-delphoto="' + i + '">×</button></div>').join('');
  g.querySelectorAll('[data-delphoto]').forEach(b => {
    b.onclick = async ev => {
      ev.stopPropagation();
      if (!confirm('تحذف الصورة دي؟')) return;
      o.photos.splice(+b.dataset.delphoto, 1);
      await saveNow(); renderOrderBody();
    };
  });
  g.querySelectorAll('[data-view]').forEach(img => {
    img.onclick = () => viewPhoto(o, +img.dataset.view);
  });
  const c = $('#photoCount'); if (c) c.textContent = phLabel(o.photos.length);
  const m = $('#oMeta'); if (m) m.textContent = dateParts(isoDate(o)).wd + ' · ' + phLabel(o.photos.length);
  fadeImgs(g);
}

let lbOrder = null, lbIndex = 0, lbOpen = false;
let lbZoom = 1, lbRot = 0, lbTX = 0, lbTY = 0;
let lbMode = 'enh';
try { if (localStorage.getItem('mahader.viewMode') === 'orig') lbMode = 'orig'; } catch (e) { }
function photoSrc(ph) { return (lbMode === 'orig' && ph && ph.orig) ? ph.orig : (ph ? ph.dataUrl : ''); }
let tStartX = 0, tStartY = 0, tDX = 0, tDY = 0, pinchStart = 0, zoomStart = 1, lastTap = 0, panStartX = 0, panStartY = 0;

function viewPhoto(o, idx) {
  lbOrder = o; lbIndex = idx;
  lbZoom = 1; lbRot = 0; lbTX = 0; lbTY = 0;
  if (!lbOpen) { lbOpen = true; try { history.pushState({ lb: 1 }, ''); } catch (e) { } }
  renderLightbox();
}

function lbMetrics() {
  const img = document.querySelector('#lb .lb-stage img');
  const stage = document.querySelector('#lb .lb-stage');
  if (!img || !stage || !img.naturalWidth) return null;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const sw2 = stage.clientWidth, sh2 = stage.clientHeight;
  const swap = ((lbRot % 180) + 180) % 180 === 90;
  const rw = swap ? ih : iw, rh = swap ? iw : ih;
  const contain = Math.min(sw2 / rw, sh2 / rh);
  const cover = Math.max(sw2 / rw, sh2 / rh);
  return { iw, ih, sw: sw2, sh: sh2, rw, rh, contain, cover, base: contain };
}

function applyLbTransform() {
  const img = document.querySelector('#lb .lb-stage img');
  const m = lbMetrics();
  if (!img || !m) return;
  const s = m.base * lbZoom;
  img.style.width = m.iw + 'px';
  img.style.height = m.ih + 'px';
  img.style.transform = 'translate(-50%,-50%) translate(' + lbTX + 'px,' + lbTY + 'px) scale(' + s + ') rotate(' + lbRot + 'deg)';
}

function lbOverflows() {
  const m = lbMetrics();
  if (!m) return false;
  const s = m.base * lbZoom;
  return m.rw * s > m.sw + 1 || m.rh * s > m.sh + 1;
}

function renderLightbox() {
  if (!lbOrder) return;
  const n = lbOrder.photos.length;
  if (lbIndex < 0) lbIndex = 0;
  if (lbIndex > n - 1) lbIndex = n - 1;
  let m = document.getElementById('lb');
  if (!m) {
    m = document.createElement('div');
    m.id = 'lb'; m.className = 'lightbox';
    document.body.appendChild(m);
    bindLbGestures(m);
  }
  m.innerHTML =
    '<div class="lb-top">' +
    '<div class="lb-tools"><button class="lb-x" id="lbClose" aria-label="إغلاق">✕</button>' +
    '<button class="lb-x" id="lbRot" aria-label="تدوير">⟳</button>' +
    (lbOrder.photos[lbIndex] && lbOrder.photos[lbIndex].orig ? '<button class="lb-x lb-mode" id="lbMode">' + (lbMode === 'orig' ? 'الأصلي' : 'المحسّن') + '</button>' : '') +
    '</div>' +
    '<span class="lb-count">' + arNum(lbIndex + 1) + ' من ' + arNum(n) + '</span></div>' +
    '<div class="lb-stage"><img id="lbImg" src="' + photoSrc(lbOrder.photos[lbIndex]) + '" alt=""></div>' +
    (n > 1 ? '<button class="lb-nav prev" id="lbPrev" aria-label="السابق">›</button><button class="lb-nav next" id="lbNext" aria-label="التالي">‹</button>' : '');
  m.querySelector('#lbClose').onclick = () => closeLightbox(true);
  m.querySelector('#lbRot').onclick = () => { lbRot = (lbRot + 90) % 360; applyLbTransform(); };
  const mb = m.querySelector('#lbMode');
  if (mb) mb.onclick = () => {
    lbMode = lbMode === 'orig' ? 'enh' : 'orig';
    try { localStorage.setItem('mahader.viewMode', lbMode); } catch (e) { }
    mb.textContent = lbMode === 'orig' ? 'الأصلي' : 'المحسّن';
    const im2 = m.querySelector('#lbImg');
    lbZoom = 1; lbTX = 0; lbTY = 0;
    if (im2) { im2.src = photoSrc(lbOrder.photos[lbIndex]); }
    applyLbTransform();
  };
  const pv = m.querySelector('#lbPrev'), nx = m.querySelector('#lbNext');
  if (pv) pv.onclick = () => { resetZoom(); lbStep(-1); };
  if (nx) nx.onclick = () => { resetZoom(); lbStep(1); };
  const img = m.querySelector('#lbImg');
  if (img) {
    img.onclick = () => {
      const now = Date.now();
      if (now - lastTap < 320) {
        if (lbZoom > 1) resetZoom(); else { lbZoom = 2.4; lbTX = 0; lbTY = 0; applyLbTransform(); }
        lastTap = 0;
      } else lastTap = now;
    };
    img.onload = applyLbTransform;
    applyLbTransform();
  }
}

function resetZoom() { lbZoom = 1; lbTX = 0; lbTY = 0; applyLbTransform(); }

function bindLbGestures(m) {
  m.addEventListener('touchstart', e => {
    if (e.touches.length === 2) {
      pinchStart = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      zoomStart = lbZoom;
      return;
    }
    if (e.touches.length !== 1) return;
    tStartX = e.touches[0].clientX; tStartY = e.touches[0].clientY;
    tDX = 0; tDY = 0;
    panStartX = lbTX; panStartY = lbTY;
  }, { passive: true });

  m.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && pinchStart) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      lbZoom = Math.min(4, Math.max(1, zoomStart * (d / pinchStart)));
      if (lbZoom === 1) { lbTX = 0; lbTY = 0; }
      applyLbTransform();
      e.preventDefault();
      return;
    }
    if (e.touches.length !== 1) return;
    tDX = e.touches[0].clientX - tStartX;
    tDY = e.touches[0].clientY - tStartY;
    const img = m.querySelector('#lbImg');
    if (!img) return;
    if (lbZoom > 1) {
      const mm = lbMetrics();
      const s2 = mm.base * lbZoom;
      img.style.transform = 'translate(-50%,-50%) translate(' + (panStartX + tDX) + 'px,' + (panStartY + tDY) + 'px) scale(' + s2 + ') rotate(' + lbRot + 'deg)';
      e.preventDefault();
    } else if (Math.abs(tDX) > Math.abs(tDY)) {
      img.style.transform = 'translateX(' + (tDX * 0.35) + 'px)';
    }
  }, { passive: false });

  m.addEventListener('touchend', () => {
    if (lbZoom > 1) { lbTX = panStartX + tDX; lbTY = panStartY + tDY; pinchStart = 0; applyLbTransform(); return; }
    if (Math.abs(tDX) > 45 && Math.abs(tDX) > Math.abs(tDY)) { if (tDX < 0) lbStep(1); else lbStep(-1); }
    pinchStart = 0; tDX = 0; tDY = 0;
    applyLbTransform();
  });

  m.addEventListener('wheel', e => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 8) return;
    lbZoom = Math.min(4, Math.max(1, lbZoom + (e.deltaY < 0 ? 0.25 : -0.25)));
    if (lbZoom === 1) { lbTX = 0; lbTY = 0; }
    applyLbTransform();
  }, { passive: true });
}

function lbStep(d) {
  if (!lbOrder) return;
  const n = lbOrder.photos.length;
  if (n < 2) return;
  lbIndex = (lbIndex + d + n) % n;
  lbZoom = 1; lbTX = 0; lbTY = 0;
  renderLightbox();
}

function closeLightbox(viaHistory) {
  const m = document.getElementById('lb');
  if (m) m.remove();
  lbOpen = false; lbOrder = null;
  if (viaHistory) { try { history.back(); } catch (e) { } }
}

window.addEventListener('popstate', () => { if (lbOpen) closeLightbox(false); });

document.addEventListener('keydown', e => {
  if (!lbOpen) return;
  if (e.key === 'Escape') closeLightbox(true);
  else if (e.key === 'ArrowLeft') lbStep(1);
  else if (e.key === 'ArrowRight') lbStep(-1);
  else if (e.key === '+' || e.key === '=') { lbZoom = Math.min(4, lbZoom + 0.5); applyLbTransform(); }
  else if (e.key === '-') { lbZoom = Math.max(1, lbZoom - 0.5); if (lbZoom === 1) { lbTX = 0; lbTY = 0; } applyLbTransform(); }
});

/* ---------- صفحات الطباعة: صور بس ---------- */
const SHEET_W = 1123, SHEET_H = 794;

function photoSheetsHTML(o, ctx) {
  const photos = o.photos || [];
  if (!photos.length) return [];
  const per = 1;
  const pages = Math.ceil(photos.length / per);
  const out = [];
  for (let p = 0; p < pages; p++) {
    const slice = photos.slice(p * per, p * per + per);
    const cells = slice.map((ph, i) =>
      '<div class="ph"><img src="' + ph.dataUrl + '" alt=""><div class="cap">صورة ' + arNum(p * per + i + 1) + ' من ' + arNum(photos.length) + '</div></div>').join('');
    const ph0 = slice[0] || {};
    const portrait = !!(ph0.w && ph0.h && ph0.h > ph0.w * 1.04);
    const mmw = portrait ? 210 : 297, mmh = portrait ? 297 : 210;
    out.push('<div class="sheet' + (portrait ? ' portrait' : '') + '" data-mmw="' + mmw + '" data-mmh="' + mmh + '">' +
      '<div class="ph-head"><span>' + (ctx ? 'محضر ' + arNum(ctx.idx) + ' من ' + arNum(ctx.total) + ' — ' : '') + esc(dateLabel(isoDate(o))) + '</span>' +
      '<span>' + arNum(p + 1) + ' / ' + arNum(pages) + '</span></div>' +
      '<div class="ph-grid' + (slice.length === 1 ? ' one' : '') + '">' + cells + '</div>' +
      (ctx ? '<div class="mnum">محضر ' + arNum(ctx.idx) + ' من ' + arNum(ctx.total) + ' · صفحة ' + arNum(ctx.pageFrom + p + 1) + ' من ' + arNum(ctx.pageTotal) + '</div>' : '') +
      '</div>');
  }
  return out;
}

function orderSheetsHTML(o, ctx) { return photoSheetsHTML(o, ctx); }

/* ---------- تحويل الصفحات لصور و PDF ---------- */
async function sheetToJpeg(el, scale) {
  scale = scale || 2;
  const mmw = +(el.dataset.mmw || 297), mmh = +(el.dataset.mmh || 210);
  const wpx = Math.round(mmw / 25.4 * 96), hpx = Math.round(mmh / 25.4 * 96);
  const css = document.getElementById('print-css').textContent;
  const clone = el.cloneNode(true);
  clone.style.cssText = 'width:' + mmw + 'mm;height:' + mmh + 'mm;margin:0;box-shadow:none;zoom:1;';
  const inner = clone.outerHTML.replace(/<(img|input|br|hr|col|source|meta|link)(?=[\s\/>])((?:[^>"']|"[^"]*"|'[^']*')*?)\/?>/gi, '<$1$2/>');
  const html = '<div xmlns="http://www.w3.org/1999/xhtml" dir="rtl" style="width:' + mmw + 'mm;height:' + mmh + 'mm;background:#fff;margin:0">' +
    '<style>' + css + '</style>' + inner + '</div>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + wpx + '" height="' + hpx + '">' +
    '<foreignObject x="0" y="0" width="' + wpx + '" height="' + hpx + '">' + html + '</foreignObject></svg>';
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = Math.round(wpx * scale); cv.height = Math.round(hpx * scale);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.92));
  return { blob: blob, w: cv.width, h: cv.height, mmw: mmw, mmh: mmh };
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
  pages.forEach((p, i) => {
    const PW = +(((p.mmw || 297) * 72 / 25.4).toFixed(2)), PH = +(((p.mmh || 210) * 72 / 25.4).toFixed(2));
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

async function sheetsToJpegs(sheetEls) {
  const out = [];
  for (const el of sheetEls) {
    const r = await sheetToJpeg(el, 2);
    out.push({ bytes: new Uint8Array(await r.blob.arrayBuffer()), w: r.w, h: r.h, mmw: r.mmw, mmh: r.mmh });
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

function hiddenSheets(htmlList) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:0;left:-20000px;width:1123px;background:#fff;z-index:-1';
  box.innerHTML = htmlList.join('');
  document.body.appendChild(box);
  return box;
}

async function orderPdf(o) {
  busy(true, 'بيجهّز الصور…');
  await ensureFixed(o);
  const box = hiddenSheets(photoSheetsHTML(o));
  try {
    busy(true, 'بيجهّز الـ PDF…');
    const pages = await sheetsToJpegs(Array.from(box.querySelectorAll('.sheet')));
    return jpegPdf(pages);
  } finally { box.remove(); busy(false); }
}

async function orderImages(o) {
  busy(true, 'بيجهّز الصور…');
  await ensureFixed(o);
  const box = hiddenSheets(photoSheetsHTML(o));
  try {
    busy(true, 'بيجهّز الصور…');
    const els = Array.from(box.querySelectorAll('.sheet'));
    const out = [];
    for (const el of els) out.push((await sheetToJpeg(el, 2)).blob);
    return out;
  } finally { box.remove(); busy(false); }
}

function safeName(o) { return 'محضر-' + isoDate(o); }

async function shareOrder(o) {
  if (!o.photos.length) { toast('مفيش صور في الطلبية دي'); return; }
  const choice = await pickShare();
  if (!choice) return;
  if (choice === 'pdf' || choice === 'save') {
    const blob = await orderPdf(o);
    if (choice === 'save') { download(blob, safeName(o) + '.pdf'); toast('اتنزل الـ PDF'); }
    else { const r = await shareBlob(blob, safeName(o) + '.pdf', 'محضر استلام'); if (r === 'downloaded') toast('جهازك مش بيدعم المشاركة — اتنزل الملف'); }
  } else {
    const imgs = await orderImages(o);
    for (let i = 0; i < imgs.length; i++) {
      const r = await shareBlob(imgs[i], safeName(o) + '-صفحة' + (i + 1) + '.jpg', 'محضر استلام');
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
      '<button class="btn ghost block" data-c="x">إلغاء</button></div>';
    m.onclick = e => { if (e.target === m) { m.remove(); res(null); } };
    m.querySelectorAll('[data-c]').forEach(b => {
      b.onclick = () => { const c = b.dataset.c; m.remove(); res(c === 'x' ? null : c); };
    });
    document.body.appendChild(m);
  });
}

/* ---------- معاينة الشهر / الطباعة ---------- */
async function renderMonth(ym, onlyId) {
  let orders = (await dbAll()).map(normalize);
  orders = orders.filter(o => monthKey(o) === ym && o.photos.length);
  if (onlyId) orders = orders.filter(o => o.id === onlyId);
  orders.sort((a, b) => isoDate(a).localeCompare(isoDate(b)) || (a.createdAt || '').localeCompare(b.createdAt || ''));

  busy(true, 'بيجهّز الصور…');
  for (const o of orders) await ensureFixed(o);
  const perOrder = orders.map(o => photoSheetsHTML(o));
  const totalPages = perOrder.reduce((a, arr) => a + arr.length, 0);
  const html = [];
  let pno = 0;
  perOrder.forEach((sheets, oi) => {
    const sheetsWithCtx = photoSheetsHTML(orders[oi], { idx: oi + 1, total: orders.length, pageFrom: pno, pageTotal: totalPages });
    pno += sheetsWithCtx.length;
    html.push.apply(html, sheetsWithCtx);
  });

  $('#app').innerHTML =
    '<div class="printbar no-print"><button class="btn ghost sm" id="mback">→ رجوع</button>' +
    '<span style="font-weight:700">' + (onlyId ? 'المحضر' : monthLabel(ym) + ' — ' + arNum(orders.length) + ' طلبية') + '</span><span class="sp"></span>' +
    '<button class="btn ghost sm" id="mimg">مشاركة PDF</button>' +
    '<button class="btn ghost sm" id="msave">تنزيل PDF</button>' +
    '<button class="btn sm" id="mprint">طباعة</button></div>' +
    (html.length ? '<div class="sheetwrap" id="printRoot">' + html.join('') + '</div>'
      : '<div class="wrap"><div class="empty"><span class="big">📄</span>مفيش صور في ' + monthLabel(ym) + '</div></div>');

  $('#mback').onclick = () => { location.hash = onlyId ? '#/o/' + onlyId : '#/'; };
  fadeImgs();
  $('#mprint').onclick = () => window.print();
  const build = async () => {
    const box = hiddenSheets(html);
    try {
      busy(true, 'بيجهّز الـ PDF…');
      const pages = await sheetsToJpegs(Array.from(box.querySelectorAll('.sheet')));
      return jpegPdf(pages);
    } finally { box.remove(); busy(false); }
  };
  const fname = (onlyId ? 'محضر-' + isoDate(orders[0] || {}) : 'محاضر-' + ym) + '.pdf';
  $('#msave').onclick = async () => { const b = await build(); download(b, fname); toast('اتنزل الـ PDF'); };
  $('#mimg').onclick = async () => { const b = await build(); const r = await shareBlob(b, fname, 'محاضر استلام'); if (r === 'downloaded') toast('جهازك مش بيدعم المشاركة — اتنزل الملف'); };
  fitSheets();
}

function fitSheets() {
  const wrap = $('#printRoot'); if (!wrap) return;
  const avail = wrap.clientWidth - 16;
  const z = Math.min(1, avail / SHEET_W);
  $$('.sheet', wrap).forEach(s => { s.style.zoom = z; });
}
window.addEventListener('resize', () => { if ($('#printRoot')) fitSheets(); });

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

function origDataUrl(file) {
  return new Promise(res => {
    try {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result || ''));
      fr.onerror = () => res('');
      fr.readAsDataURL(file);
    } catch (e) { res(''); }
  });
}

/* ---------- معالجة صور المحاضر: تصحيح الاتجاه + إزالة الظل + تحسين ---------- */
function grayOf(cv, maxW) {
  const sc = Math.min(1, maxW / Math.max(cv.width, cv.height));
  const w = Math.max(16, Math.round(cv.width * sc)), h = Math.max(16, Math.round(cv.height * sc));
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  const tx = t.getContext('2d', { willReadFrequently: true });
  tx.fillStyle = '#fff'; tx.fillRect(0, 0, w, h);
  tx.drawImage(cv, 0, 0, w, h);
  const d = tx.getImageData(0, 0, w, h).data;
  const g = new Uint8Array(w * h);
  for (let i = 0, p = 0; p < g.length; i += 4, p++) g[p] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
  return { g: g, w: w, h: h };
}

/* اتجاه سطور النص: >1 معناها السطور أفقية (الصورة قايمة) ، <1 معناها الصورة على جنبها */
function lineAxis(g, w, h) {
  let m = 0;
  for (let p = 0; p < g.length; p++) m += g[p];
  m /= g.length;
  const pr = new Float64Array(h), pc = new Float64Array(w);
  for (let y = 0; y < h; y++) { let s = 0, o = y * w; for (let x = 0; x < w; x++) { const v = g[o + x] - m; if (v < 0) s -= v; } pr[y] = s; }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = 0; y < h; y++) { const v = g[y * w + x] - m; if (v < 0) s -= v; } pc[x] = s; }
  let tr = 0, tc = 0, ar = 0, ac = 0;
  for (let y = 0; y < h; y++) tr += pr[y];
  for (let x = 0; x < w; x++) tc += pc[x];
  if (tr <= 0 || tc <= 0) return 1;
  for (let y = 1; y < h; y++) ar += Math.abs(pr[y] - pr[y - 1]);
  for (let x = 1; x < w; x++) ac += Math.abs(pc[x] - pc[x - 1]);
  return (ar / tr) / ((ac / tc) + 1e-9);
}

/* أطول شريط غامق أفقي: مكانه بيقول إذا الصورة مقلوبة ١٨٠ */
function bandPos(g, w, h) {
  let best = -1, bi = -1;
  for (let y = 0; y < h; y++) {
    let c = 0, o = y * w;
    for (let x = 0; x < w; x++) if (g[o + x] < 110) c++;
    const f = c / w;
    if (f > best) { best = f; bi = y; }
  }
  return { y: h ? (bi < 0 ? 0.5 : bi / h) : 0.5, w: best < 0 ? 0 : best };
}

function rotateCanvas(cv, deg) {
  const d = ((deg % 360) + 360) % 360;
  if (!d) return cv;
  const q = d === 90 || d === 270;
  const t = document.createElement('canvas');
  t.width = q ? cv.height : cv.width; t.height = q ? cv.width : cv.height;
  const tx = t.getContext('2d');
  tx.fillStyle = '#fff'; tx.fillRect(0, 0, t.width, t.height);
  tx.translate(t.width / 2, t.height / 2);
  tx.rotate(d * Math.PI / 180);
  tx.drawImage(cv, -cv.width / 2, -cv.height / 2);
  return t;
}

/* تعديل الميل البسيط (±١٢°) */
function deskewCanvas(cv) {
  const s = grayOf(cv, 380);
  const thr = Math.max(70, Math.min(170, (function () { let t = 0; for (let i = 0; i < s.g.length; i++) t += s.g[i]; return (t / s.g.length) * 0.72; })()));
  const score = ang => {
    const ca = Math.cos(ang * Math.PI / 180), sa = Math.sin(ang * Math.PI / 180);
    const rows = new Int32Array(s.h + Math.ceil(s.w * 0.5) + 8);
    const off = Math.ceil(s.w * 0.25) + 4;
    for (let y = 0; y < s.h; y++) {
      const ro = y * s.w;
      for (let x = 0; x < s.w; x++) {
        if (s.g[ro + x] < thr) {
          const yr = Math.round(y * ca - x * sa) + off;
          if (yr >= 0 && yr < rows.length) rows[yr]++;
        }
      }
    }
    let v = 0; for (let i = 0; i < rows.length; i++) v += rows[i] * rows[i];
    return v * (1 - Math.abs(ang) / 400);
  };
  let best = 0, bs = -1;
  for (let a = -20; a <= 20; a += 5) { const v = score(a); if (v > bs) { bs = v; best = a; } }
  for (let a = best - 5; a <= best + 5; a += 1) { const v = score(a); if (v > bs) { bs = v; best = a; } }
  for (let a = best - 1; a <= best + 1; a += 0.25) { const v = score(a); if (v > bs) { bs = v; best = a; } }
  if (Math.abs(best) < 0.25) return cv;
  const rad = best * Math.PI / 180;
  const nw = Math.round(Math.abs(cv.width * Math.cos(rad)) + Math.abs(cv.height * Math.sin(rad)));
  const nh = Math.round(Math.abs(cv.height * Math.cos(rad)) + Math.abs(cv.width * Math.sin(rad)));
  const t = document.createElement('canvas'); t.width = nw; t.height = nh;
  const tx = t.getContext('2d');
  tx.fillStyle = '#fff'; tx.fillRect(0, 0, nw, nh);
  tx.translate(nw / 2, nh / 2); tx.rotate(-rad);
  tx.drawImage(cv, -cv.width / 2, -cv.height / 2);
  return t;
}

/* إزالة الظل: نسبة الانعكاس (البكسل ÷ إضاءة الورقة) على مقياسين + منحنى ثابت */
function medF(src, w, h, r) {
  const out = new Float32Array(w * h);
  const k = (2 * r + 1) * (2 * r + 1);
  const buf = new Float32Array(k);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy < 0 ? 0 : (y + dy >= h ? h - 1 : y + dy);
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx < 0 ? 0 : (x + dx >= w ? w - 1 : x + dx);
          buf[n++] = src[yy * w + xx];
        }
      }
      const arr = buf.subarray(0, n);
      arr.sort();
      out[y * w + x] = arr[n >> 1];
    }
  }
  return out;
}

function blockDown(a, w, h, k) {
  const dw = Math.max(8, Math.round(w / k)), dh = Math.max(8, Math.round(h / k));
  const out = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const y0 = Math.floor(y * h / dh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / dh));
    for (let x = 0; x < dw; x++) {
      const x0 = Math.floor(x * w / dw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / dw));
      let t = 0, n = 0;
      for (let yy = y0; yy < y1 && yy < h; yy++) for (let xx = x0; xx < x1 && xx < w; xx++) { t += a[yy * w + xx]; n++; }
      out[y * dw + x] = n ? t / n : 255;
    }
  }
  return { d: out, w: dw, h: dh };
}

function bilinearUp(d, dw, dh, w, h, out) {
  const res = out || new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = (y * (dh - 1)) / Math.max(1, h - 1);
    const y0 = Math.floor(fy), y1 = Math.min(dh - 1, y0 + 1), wy = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = (x * (dw - 1)) / Math.max(1, w - 1);
      const x0 = Math.floor(fx), x1 = Math.min(dw - 1, x0 + 1), wx = fx - x0;
      const a0 = d[y0 * dw + x0], a1 = d[y0 * dw + x1], b0 = d[y1 * dw + x0], b1 = d[y1 * dw + x1];
      res[y * w + x] = (a0 * (1 - wx) + a1 * wx) * (1 - wy) + (b0 * (1 - wx) + b1 * wx) * wy;
    }
  }
  return res;
}

function flattenCanvas(cv) {
  const MAXD = 1900;
  let src = cv;
  if (Math.max(cv.width, cv.height) > MAXD) {
    const k = MAXD / Math.max(cv.width, cv.height);
    const t = document.createElement('canvas'); t.width = Math.round(cv.width * k); t.height = Math.round(cv.height * k);
    t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height); src = t;
  }
  const w = src.width, h = src.height, N = w * h;
  const ctx = src.getContext('2d', { willReadFrequently: true });
  const id = ctx.getImageData(0, 0, w, h), px = id.data;
  let wr = 0, wg = 0, wb = 0, wn = 0;
  for (let i = 0; i < px.length; i += 4) {
    const l = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    if (l > 185) { wr += px[i]; wg += px[i + 1]; wb += px[i + 2]; wn++; }
  }
  let kr = 1, kg = 1, kb = 1;
  if (wn > 60) {
    const mr = wr / wn, mg = wg / wn, mb = wb / wn, mid = (mr + mg + mb) / 3;
    const cl = v => Math.min(1.5, Math.max(0.66, v));
    kr = cl(mid / Math.max(1, mr)); kg = cl(mid / Math.max(1, mg)); kb = cl(mid / Math.max(1, mb));
  }
  const g1 = new Float32Array(N);
  for (let i = 0, p = 0; p < N; i += 4, p++) {
    const v = px[i] * kr * 0.299 + px[i + 1] * kg * 0.587 + px[i + 2] * kb * 0.114;
    g1[p] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  /* إضاءة الورقة: نافذة صغيرة (تتبع الظل) ثم نافذة كبيرة على نسبة الانعكاس */
  const s1 = blockDown(g1, w, h, 12);
  const b1 = bilinearUp(medF(s1.d, s1.w, s1.h, 1), s1.w, s1.h, w, h);
  const r1 = new Float32Array(N);
  for (let p = 0; p < N; p++) { const b = b1[p] < 16 ? 16 : b1[p]; r1[p] = g1[p] / b; }
  const s2 = blockDown(r1, w, h, 8);
  const b2 = bilinearUp(medF(s2.d, s2.w, s2.h, 4), s2.w, s2.h, w, h);
  const LO = 0.10, HI = 1.0, GAMMA = 1.0, WHITE = 240;
  const grey = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const c = b2[p] < 0.3 ? 0.3 : b2[p];
    let v = (r1[p] / c - LO) / (HI - LO);
    v = v < 0 ? 0 : v > 1 ? 1 : v;
    grey[p] = Math.pow(v, GAMMA) * WHITE;
  }
  const sharp = new Float32Array(N);
  const AMT = 0.35;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          s += grey[yy * w + xx]; n++;
        }
      }
      const v = grey[p] + AMT * (grey[p] - s / n);
      sharp[p] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  for (let p = 0, i = 0; p < N; p++, i += 4) {
    const g = Math.round(sharp[p]);
    px[i] = px[i + 1] = px[i + 2] = g; px[i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return src;
}

/* يقص عند خط ظل حد الورقة (الترابيزة/ورق تاني) من فوق ومن تحت */
function stripDarkEdges(cv) {
  const s = grayOf(cv, 600);
  const w = s.w, h = s.h, g = s.g;
  const rw = new Float64Array(h), rm = new Float64Array(h);
  const rk = new Float64Array(h);
  for (let y = 0; y < h; y++) { let c = 0, t = 0, k = 0, o = y * w; for (let x = 0; x < w; x++) { const v = g[o + x]; t += v; if (v > 205) c++; if (v < 160) k++; } rw[y] = c / w; rm[y] = t / w; rk[y] = k / w; }
  const med = a => { const b = Array.from(a).sort((p, q) => p - q); return b[b.length >> 1]; };
  const paper = med(rm), T = 0.65, MT = paper * 0.92;
  let y0 = 0, y1 = h - 1;
  for (let y = Math.round(h * 0.80); y < h; y++) if (rw[y] < T && rm[y] < MT && rk[y] < 0.30) { y1 = y; break; }
  if (y1 - y0 < h * 0.55) return cv;
  if (y0 === 0 && y1 === h - 1) return cv;
  const sy = cv.height / h;
  const cy = Math.round(y0 * sy), nh = Math.min(cv.height - cy, Math.round((y1 - y0 + 1) * sy));
  if (nh < 60) return cv;
  const t = document.createElement('canvas'); t.width = cv.width; t.height = nh;
  const tx = t.getContext('2d');
  tx.fillStyle = '#fff'; tx.fillRect(0, 0, cv.width, nh);
  tx.drawImage(cv, 0, cy, cv.width, nh, 0, 0, cv.width, nh);
  return t;
}

/* قص على كتلة المحضر: كثافة الحواف بتميز الورقة المكتوبة عن الفراغ والترابيزة */
function trimCanvas(cv) {
  const s = grayOf(cv, 800);
  const w = s.w, h = s.h, g = s.g;
  const ir = new Float64Array(h), ic = new Float64Array(w);
  const er = new Float64Array(h), ec = new Float64Array(w);
  for (let y = 0; y < h; y++) { let c = 0, e = 0, o = y * w; for (let x = 0; x < w; x++) { if (g[o + x] < 120) c++; if (x && Math.abs(g[o + x] - g[o + x - 1]) > 22) e++; } ir[y] = c / w; er[y] = e / w; }
  for (let x = 0; x < w; x++) { let c = 0, e = 0; for (let y = 0; y < h; y++) { if (g[y * w + x] < 120) c++; if (y && Math.abs(g[y * w + x] - g[(y - 1) * w + x]) > 22) e++; } ic[x] = c / h; ec[x] = e / h; }
  function span(ink, edg, len) {
    const T1 = 0.002, T2 = 0.004, G = Math.max(4, Math.round(len * 0.05));
    let best = null, i = 0;
    const on = k => ink[k] > T1 || edg[k] > T2;
    while (i < len) {
      if (!on(i)) { i++; continue; }
      let j = i, last = i, gap = 0;
      while (j < len) { if (on(j)) { last = j; gap = 0; } else { gap++; if (gap > G) break; } j++; }
      if (!best || (last - i) > (best[1] - best[0])) best = [i, last];
      i = j + 1;
    }
    return best;
  }
  const ys = span(ir, er, h), xs = span(ic, ec, w);
  if (!ys || !xs) return cv;
  let [y0, y1] = ys, [x0, x1] = xs;
  if (y1 - y0 < h * 0.35 || x1 - x0 < w * 0.35) return cv;
  // شيل أي حافة فاضية خالص (ترابيزة/ورق تاني من غير كتابة) — بحد أقصى ١٠٪ من كل ناحية
  const capY = Math.round(h * 0.10), capX = Math.round(w * 0.10);
  let k = 0; while (k < capY && y0 < y1 && ir[y0] < 0.01) { y0++; k++; }
  k = 0; while (k < capY && y1 > y0 && ir[y1] < 0.01) { y1--; k++; }
  k = 0; while (k < capX && x0 < x1 && ic[x0] < 0.01) { x0++; k++; }
  k = 0; while (k < capX && x1 > x0 && ic[x1] < 0.01) { x1--; k++; }
  const padY = Math.max(3, Math.round((y1 - y0) * 0.025)), padX = Math.max(3, Math.round((x1 - x0) * 0.02));
  y0 = Math.max(0, y0 - padY); y1 = Math.min(h - 1, y1 + padY);
  x0 = Math.max(0, x0 - padX); x1 = Math.min(w - 1, x1 + padX);
  const sx = cv.width / w, sy = cv.height / h;
  const cx = Math.max(0, Math.round(x0 * sx)), cy = Math.max(0, Math.round(y0 * sy));
  const cw = Math.min(cv.width - cx, Math.round((x1 - x0 + 1) * sx)), ch = Math.min(cv.height - cy, Math.round((y1 - y0 + 1) * sy));
  if (cw < 40 || ch < 40) return cv;
  const t = document.createElement('canvas'); t.width = cw; t.height = ch;
  const tx = t.getContext('2d');
  tx.fillStyle = '#fff'; tx.fillRect(0, 0, cw, ch);
  tx.drawImage(cv, cx, cy, cw, ch, 0, 0, cw, ch);
  return t;
}


/* تركيب خط من نقاط + تقاطع خطين (لكشف حدود الورقة) */
function fitLine(pts, vertical) {
  if (pts.length < 8) return null;
  const pick = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 80)) === 0);
  let Sx = 0, Sy = 0, Sxx = 0, Sxy = 0;
  for (const p of pick) { const u = vertical ? p.y : p.x, v = vertical ? p.x : p.y; Sx += u; Sy += v; Sxx += u * u; Sxy += u * v; }
  const m = pick.length;
  let d2 = m * Sxx - Sx * Sx;
  if (m < 6 || Math.abs(d2) < 1e-6) return null;
  let A = (m * Sxy - Sx * Sy) / d2, B = (Sy - A * Sx) / m;
  const res = pts.map(p => { const u = vertical ? p.y : p.x, v = vertical ? p.x : p.y; return v - (A * u + B); });
  const keep = pts.filter((p, i) => Math.abs(res[i]) < 7);
  if (keep.length < 8) return null;
  Sx = Sy = Sxx = Sxy = 0;
  for (const p of keep) { const u = vertical ? p.y : p.x, v = vertical ? p.x : p.y; Sx += u; Sy += v; Sxx += u * u; Sxy += u * v; }
  const k = keep.length; d2 = k * Sxx - Sx * Sx;
  if (Math.abs(d2) < 1e-6) return null;
  A = (k * Sxy - Sx * Sy) / d2; B = (Sy - A * Sx) / k;
  return { a: A, b: B, vertical: !!vertical };
}
function meet(L1, L2) {
  const l1 = L1.vertical ? { A: 1, B: -L1.a, C: L1.b } : { A: -L1.a, B: 1, C: L1.b };
  const l2 = L2.vertical ? { A: 1, B: -L2.a, C: L2.b } : { A: -L2.a, B: 1, C: L2.b };
  const det = l1.A * l2.B - l2.A * l1.B;
  if (Math.abs(det) < 1e-9) return null;
  return { x: (l1.C * l2.B - l2.C * l1.B) / det, y: (l1.A * l2.C - l2.A * l1.C) / det };
}

/* ===== تبييض اللي برّه الورقة (الترابيزة/ورق تاني) من غير ما نقص الورقة ===== */
function edgeLine(g, w, h, side) {
  const pts = [];
  const m = Math.round((side === 'L' || side === 'R' ? w : h) * 0.02);
  const lim = side === 'L' || side === 'R' ? Math.round(w * 0.3) : Math.round(h * 0.3);
  const step = 3;
  if (side === 'L' || side === 'R') {
    for (let y = Math.round(h * 0.06); y < h * 0.94; y += step) {
      const o = y * w;
      let bx = -1, bg = 14;
      for (let d = 2; d < lim; d++) {
        const x = side === 'L' ? d : w - 1 - d;
        if (x < 3 || x > w - 4) continue;
        const gr = Math.abs(g[o + x + 2] - g[o + x - 2]);
        if (gr > bg) { bg = gr; bx = x; }
      }
      if (bx >= 0) pts.push({ x: bx, y });
    }
    return fitLine(pts, true);
  }
  for (let x = Math.round(w * 0.06); x < w * 0.94; x += step) {
    let by = -1, bg = 14;
    for (let d = 2; d < lim; d++) {
      const y = side === 'T' ? d : h - 1 - d;
      if (y < 3 || y > h - 4) continue;
      const gr = Math.abs(g[(y + 2) * w + x] - g[(y - 2) * w + x]);
      if (gr > bg) { bg = gr; by = y; }
    }
    if (by >= 0) pts.push({ x, y: by });
  }
  return fitLine(pts, false);
}

function maskOutsidePaper(cv) {
  const s = grayOf(cv, 420);
  const lines = { L: edgeLine(s.g, s.w, s.h, 'L'), R: edgeLine(s.g, s.w, s.h, 'R'), T: edgeLine(s.g, s.w, s.h, 'T'), B: edgeLine(s.g, s.w, s.h, 'B') };
  const W = s.w, H = s.h;
  // كل ناحية: نستخدم الخط بس لو داخل في الصورة بين ٨٠٪ و٩٩.٥٪ ومفيش حبر حقيقي برّه
  const at = (k, mid) => {
    const L = lines[k];
    if (!L) return null;
    if (k === 'L' || k === 'R') return L.a * mid + L.b;
    return L.a * mid + L.b;
  };
  const inkOutside = (k, pos) => {
    let dark = 0, tot = 0;
    const y0 = Math.round(H * 0.05), y1 = Math.round(H * 0.95);
    const x0 = Math.round(W * 0.05), x1 = Math.round(W * 0.95);
    if (k === 'R') { for (let y = y0; y < y1; y += 2) for (let x = Math.round(pos) + 2; x < x1; x += 2) { tot++; if (s.g[y * W + x] < 140) dark++; } }
    else if (k === 'L') { for (let y = y0; y < y1; y += 2) for (let x = x0; x < Math.round(pos) - 2; x += 2) { tot++; if (s.g[y * W + x] < 140) dark++; } }
    else if (k === 'B') { for (let y = Math.round(pos) + 2; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { tot++; if (s.g[y * W + x] < 140) dark++; } }
    else { for (let y = y0; y < Math.round(pos) - 2; y += 2) for (let x = x0; x < x1; x += 2) { tot++; if (s.g[y * W + x] < 140) dark++; } }
    return tot < 50 ? 0 : dark / tot;
  };
  const ok = {};
  for (const k of ['L', 'R', 'T', 'B']) {
    const dim = (k === 'L' || k === 'R') ? W : H;
    const mid = (k === 'L' || k === 'R') ? H / 2 : W / 2;
    const pos = at(k, mid);
    if (pos === null) { ok[k] = false; continue; }
    const rel = (k === 'R' || k === 'B') ? pos / dim : pos / dim;
    const inside = (k === 'R' || k === 'B') ? (rel > 0.80 && rel < 0.995) : (rel < 0.20 && rel > 0.005);
    ok[k] = inside && inkOutside(k, pos) < 0.010;
  }
  if (!ok.L && !ok.R && !ok.T && !ok.B) return cv;
  const sx = cv.width / W, sy = cv.height / H;
  const pt = (k, mid) => {
    const v = at(k, mid) * (k === 'L' || k === 'R' ? sx : sy);
    return v;
  };
  // نبني مضلع: كل ناحية إما الخط المكتشف أو حد الصورة
  const xl = ok.L ? pt('L', H / 2) : 0, xr = ok.R ? pt('R', H / 2) : cv.width;
  const yt = ok.T ? pt('T', W / 2) : 0, yb = ok.B ? pt('B', W / 2) : cv.height;
  if (xr - xl < cv.width * 0.55 || yb - yt < cv.height * 0.55) return cv;
  const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height;
  const o = out.getContext('2d');
  o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
  o.drawImage(cv, 0, 0);
  o.save();
  try { o.filter = 'blur(2px)'; } catch (e) {}
  o.beginPath();
  o.rect(0, 0, out.width, out.height);
  o.moveTo(xl, yt); o.lineTo(xr, yt); o.lineTo(xr, yb); o.lineTo(xl, yb);
  o.closePath();
  o.fillStyle = '#fff';
  o.fill('evenodd');
  o.restore();
  return out;
}

/* المعالجة الكاملة: اتجاه + ميل + ظل + قص */
function processDoc(src) {
  const bw = src.width || src.naturalWidth || 0, bh = src.height || src.naturalHeight || 0;
  if (!bw || !bh) return null;
  const cap = 1700, sc0 = Math.min(1, cap / Math.max(bw, bh));
  const base = document.createElement('canvas');
  base.width = Math.max(24, Math.round(bw * sc0)); base.height = Math.max(24, Math.round(bh * sc0));
  const bx = base.getContext('2d');
  bx.fillStyle = '#fff'; bx.fillRect(0, 0, base.width, base.height);
  bx.drawImage(src, 0, 0, base.width, base.height);

  let work = base;
  let s = grayOf(work, 260);
  if (lineAxis(s.g, s.w, s.h) < 1) work = rotateCanvas(work, 90);
  work = deskewCanvas(work);
  s = grayOf(work, 400);
  const bp = bandPos(s.g, s.w, s.h);
  if (bp.w > 0.45 && bp.y > 0.5) work = rotateCanvas(work, 180);
  work = flattenCanvas(work);
  work = trimCanvas(work);
  work = stripDarkEdges(work);
  /* work = maskOutsidePaper(work); */
  return work;
}

function imgCanvasFromUrl(url) {
  return new Promise(res => {
    if (!url) return res(null);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
      const cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0);
      res(cv);
    };
    img.onerror = () => res(null);
    img.src = url;
  });
}

/* يصلّح الصور المخزنة نفسها (القديمة) — مرة واحدة لكل صورة */
async function ensureFixed(o) {
  const ph = (o && o.photos) || [];
  let changed = false;
  for (const p of ph) {
    if (!p || !p.dataUrl || p.v2) continue;
    try {
      const cv = await imgCanvasFromUrl(p.dataUrl);
      if (!cv) continue;
      const fixed = processDoc(cv);
      if (!fixed) continue;
      const url = fixed.toDataURL('image/jpeg', 0.92);
      if (url && url.length > 4000) { p.dataUrl = url; p.v2 = 1; p.w = fixed.width; p.h = fixed.height; changed = true; }
    } catch (e) { console.warn('fix failed', e); }
  }
  if (changed) { try { await dbPut(o); } catch (e) { } }
  return o;
}

/* صورة جاية من كاميرا الماسح بعد تصحيح المنظور */
async function addScannedPhoto(cv) {
  const o = cur;
  if (!o || !cv) return;
  try {
    busy(true, 'بيظبط الصورة…');
    const orig = cv.toDataURL('image/jpeg', 0.92);
    let fixed = null;
    try { fixed = processDoc(cv); } catch (e) { console.warn('scan process failed', e); }
    const use = fixed || cv;
    o.photos.push({ id: uid(), dataUrl: use.toDataURL('image/jpeg', 0.92), orig,
      at: new Date().toISOString(), w: use.width, h: use.height, v2: 1 });
    try { await saveNow(); }
    catch (e) { o.photos.forEach(p => { if (p.orig) delete p.orig; }); await saveNow(); }
    renderOrderBody();
    toast('اتضافت صورة واتظبطت');
  } catch (err) { console.warn('scan add failed', err); toast('في صورة مش اتظبطت'); }
  finally { busy(false); }
}

async function enhancePhoto(file) {
  let bmp;
  try { bmp = await loadBitmap(file); } catch (e) { bmp = null; }
  if (!bmp) return await plainPhoto(file);
  try {
    const cv = processDoc(bmp);
    if (!cv) return await plainPhoto(file);
    return { url: cv.toDataURL('image/jpeg', 0.92), w: cv.width, h: cv.height };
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
      res({ url: cv.toDataURL('image/jpeg', 0.85), w: cv.width, h: cv.height });
    };
    img.onerror = () => res(null);
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- تشغيل ---------- */
window.addEventListener('hashchange', () => {
  const h = (location.hash || '').replace(/^#/, '');
  const q = h.split('?')[1] || '';
  const one = new URLSearchParams(q).get('one');
  const parts = h.split('?')[0].split('/').filter(Boolean);
  window.scrollTo(0, 0);
  if (parts[0] === 'o' && parts[1]) return renderOrder(parts[1]);
  if (parts[0] === 'month' && parts[1]) return renderMonth(parts[1], one);
  return renderHome();
});
window.addEventListener('beforeunload', () => { if (cur) { try { dbPut(cur); } catch (e) { } } });

document.addEventListener('DOMContentLoaded', async () => {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(r => { try { r.update(); } catch (e) { } })
      .catch(() => { });
  }
});
