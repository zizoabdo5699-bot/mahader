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
        const dataUrl = await enhancePhoto(f);
        if (dataUrl) o.photos.push({ id: uid(), dataUrl, orig: await origDataUrl(f), at: new Date().toISOString() });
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
  if (camB) camB.onclick = () => $('#camInput').click();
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
  const per = photos.length === 1 ? 1 : 2;
  const pages = Math.ceil(photos.length / per);
  const out = [];
  for (let p = 0; p < pages; p++) {
    const slice = photos.slice(p * per, p * per + per);
    const cells = slice.map((ph, i) =>
      '<div class="ph"><img src="' + ph.dataUrl + '" alt=""><div class="cap">صورة ' + arNum(p * per + i + 1) + ' من ' + arNum(photos.length) + '</div></div>').join('');
    out.push('<div class="sheet">' +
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

async function sheetsToJpegs(sheetEls) {
  const out = [];
  for (const el of sheetEls) {
    const blob = await sheetToJpeg(el, 2);
    out.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: Math.round(SHEET_W * 2), h: Math.round(SHEET_H * 2) });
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
  const box = hiddenSheets(photoSheetsHTML(o));
  try {
    busy(true, 'بيجهّز الـ PDF…');
    const pages = await sheetsToJpegs(Array.from(box.querySelectorAll('.sheet')));
    return jpegPdf(pages);
  } finally { box.remove(); busy(false); }
}

async function orderImages(o) {
  const box = hiddenSheets(photoSheetsHTML(o));
  try {
    busy(true, 'بيجهّز الصور…');
    const els = Array.from(box.querySelectorAll('.sheet'));
    const out = [];
    for (const el of els) out.push(await sheetToJpeg(el, 2));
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

async function enhancePhoto(file) {
  let bmp;
  try { bmp = await loadBitmap(file); } catch (e) { bmp = null; }
  if (!bmp) return await plainPhoto(file);
  try {
    const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight;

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

    const rad = best * Math.PI / 180;
    const nw = Math.round(Math.abs(bw * Math.cos(rad)) + Math.abs(bh * Math.sin(rad)));
    const nh = Math.round(Math.abs(bh * Math.cos(rad)) + Math.abs(bw * Math.sin(rad)));
    let rot = document.createElement('canvas'); rot.width = nw; rot.height = nh;
    const rctx = rot.getContext('2d');
    rctx.fillStyle = '#fff'; rctx.fillRect(0, 0, nw, nh);
    rctx.translate(nw / 2, nh / 2); rctx.rotate(-rad);
    rctx.drawImage(bmp, -bw / 2, -bh / 2);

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
    const bx0 = Math.max(0, Math.min(x0 + ex, x1)), by0 = Math.max(0, Math.min(y0 + ey, y1));
    const bx1 = Math.min(sw - 1, Math.max(x1 - ex, x0)), by1 = Math.min(sh - 1, Math.max(y1 - ey, y0));
    const srcX = Math.max(0, bx0 / csc), srcY = Math.max(0, by0 / csc);
    const srcW = Math.min(nw - srcX, Math.max(16, (bx1 - bx0) / csc)), srcH = Math.min(nh - srcY, Math.max(16, (by1 - by0) / csc));

    const OUT = 2800;
    const osc = Math.min(1, OUT / Math.max(srcW, srcH));
    const fw = Math.max(24, Math.round(srcW * osc)), fh = Math.max(24, Math.round(srcH * osc));
    const out = document.createElement('canvas'); out.width = fw; out.height = fh;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.drawImage(rot, srcX, srcY, srcW, srcH, 0, 0, fw, fh);
    const id = octx.getImageData(0, 0, fw, fh);
    const px = id.data;
    const N = fw * fh;
    /* توازن أبيض: نخلي الورقة متعادلة اللون */
    let wr = 0, wg = 0, wb = 0, wn = 0;
    for (let i2 = 0; i2 < px.length; i2 += 4) {
      const l = px[i2] * 0.299 + px[i2 + 1] * 0.587 + px[i2 + 2] * 0.114;
      if (l > 185) { wr += px[i2]; wg += px[i2 + 1]; wb += px[i2 + 2]; wn++; }
    }
    let kr = 1, kg = 1, kb = 1;
    if (wn > 60) {
      const mr = wr / wn, mg = wg / wn, mb = wb / wn;
      const mid = (mr + mg + mb) / 3;
      const cl = v => Math.min(1.5, Math.max(0.66, v));
      kr = cl(mid / Math.max(1, mr)); kg = cl(mid / Math.max(1, mg)); kb = cl(mid / Math.max(1, mb));
    }
    const g1 = new Float32Array(N);
    for (let i2 = 0, p2 = 0; p2 < N; i2 += 4, p2++) {
      const v = px[i2] * kr * 0.299 + px[i2 + 1] * kg * 0.587 + px[i2 + 2] * kb * 0.114;
      g1[p2] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    /* خلفية محلية ناعمة — تفتيح الظل من غير تضخيم النويز */
    const ii = new Float64Array((fw + 1) * (fh + 1));
    for (let y = 0; y < fh; y++) {
      let rowSum = 0;
      for (let x = 0; x < fw; x++) {
        rowSum += g1[y * fw + x];
        ii[(y + 1) * (fw + 1) + (x + 1)] = ii[y * (fw + 1) + (x + 1)] + rowSum;
      }
    }
    const rad2 = Math.max(8, Math.round(Math.min(fw, fh) / 14));
    const bgA = new Float32Array(N);
    for (let y = 0; y < fh; y++) {
      const ya = Math.max(0, y - rad2), yb = Math.min(fh - 1, y + rad2);
      for (let x = 0; x < fw; x++) {
        const xa = Math.max(0, x - rad2), xb = Math.min(fw - 1, x + rad2);
        const A2 = ii[yb * (fw + 1) + (xb + 1)] - ii[ya * (fw + 1) + (xb + 1)] - ii[yb * (fw + 1) + xa] + ii[ya * (fw + 1) + xa];
        bgA[y * fw + x] = A2 / ((xb - xa + 1) * (yb - ya + 1));
      }
    }
    /* مستوى الورقة = النسبة العليا من السطوع */
    const histP = new Uint32Array(256);
    for (let p2 = 0; p2 < N; p2++) histP[Math.min(255, Math.max(0, bgA[p2] | 0))]++;
    let accP = 0, paperLvl = 235;
    for (let v = 255; v >= 0; v--) { accP += histP[v]; if (accP >= N * 0.30) { paperLvl = v; break; } }
    const floor = Math.max(90, paperLvl * 0.82);
    const flat = new Float32Array(N);
    for (let p2 = 0; p2 < N; p2++) {
      const den = Math.max(bgA[p2], floor);
      flat[p2] = Math.min(255, 255 * (g1[p2] / den));
    }
    /* مستويات معتدلة + سطوع + تباين خفيف */
    const hist = new Uint32Array(256);
    for (let p2 = 0; p2 < N; p2++) hist[Math.min(255, Math.max(0, flat[p2] | 0))]++;
    const pct = q => { let a = 0, i3 = 0; for (; i3 < 256; i3++) { a += hist[i3]; if (a >= N * q) break; } return i3; };
    const lo = Math.min(pct(0.02), 110), hi = Math.max(pct(0.88), lo + 30);
    const grey = new Float32Array(N);
    for (let p2 = 0; p2 < N; p2++) {
      let v = (flat[p2] - lo) / (hi - lo);
      v = v < 0 ? 0 : v > 1 ? 1 : v;
      v = Math.pow(v, 0.96);
      v = 0.5 + (v - 0.5) * 1.08;
      v = v < 0 ? 0 : v > 1 ? 1 : v;
      grey[p2] = v * 252;
    }
    /* unsharp خفيف */
    const sharp = new Float32Array(N);
    const AMT = 0.35;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const p2 = y * fw + x;
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= fh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= fw) continue;
            sum += grey[yy * fw + xx]; n++;
          }
        }
        const blur = sum / n;
        let v = grey[p2] + AMT * (grey[p2] - blur);
        sharp[p2] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
    for (let p = 0, i = 0; p < N; p++, i += 4) {
      const g = Math.round(sharp[p]);
      px[i] = px[i + 1] = px[i + 2] = g; px[i + 3] = 255;
    }
    octx.putImageData(id, 0, 0);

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
    let tx0 = 0, ty0 = 0, tx1 = fw - 1, ty1 = fh - 1;
    const rowWhite = y => { let c = 0; for (let x = 0; x < fw; x++) if (px[(y * fw + x) * 4] > 250) c++; return c > fw * 0.995; };
    const colWhite = x => { let c = 0; for (let y = 0; y < fh; y++) if (px[(y * fw + x) * 4] > 250) c++; return c > fh * 0.995; };
    while (ty0 < fh * 0.08 && rowWhite(ty0)) ty0++;
    while (ty1 > fh * 0.92 && rowWhite(ty1)) ty1--;
    while (tx0 < fw * 0.08 && colWhite(tx0)) tx0++;
    while (tx1 > fw * 0.92 && colWhite(tx1)) tx1--;
    let trimmed = out;
    if (tx0 || ty0 || tx1 < fw - 1 || ty1 < fh - 1) {
      const tw = tx1 - tx0 + 1, th = ty1 - ty0 + 1;
      if (tw > fw * 0.6 && th > fh * 0.6) {
        const tc = document.createElement('canvas'); tc.width = tw; tc.height = th;
        tc.getContext('2d').drawImage(out, tx0, ty0, tw, th, 0, 0, tw, th);
        trimmed = tc;
      }
    }

    const st0 = gstat(trimmed);
    let final = trimmed;
    if (st0.bottom > st0.top * 1.4 + 1) {
      const flipc = document.createElement('canvas'); flipc.width = trimmed.width; flipc.height = trimmed.height;
      const fx = flipc.getContext('2d');
      fx.translate(fw / 2, fh / 2); fx.rotate(Math.PI);
      fx.drawImage(trimmed, -trimmed.width / 2, -trimmed.height / 2);
      final = flipc;
    }
    return final.toDataURL('image/jpeg', 0.92);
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
