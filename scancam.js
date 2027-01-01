/* ===== كاميرا السكان: كشف حدود الورقة وتصحيح المنظور =====
   مستقل عن الواجهة: pageQuad بيطلع أربع زوايا، warpQuad بيعمل التصحيح. */

/* خط بصيغة a*u + b = v */
function fitLine(pts, vertical) {
  const n = pts.length;
  if (n < 8) return null;
  const pick = arr => arr.filter((_, i) => i % Math.max(1, Math.floor(arr.length / 60)) === 0);
  let Sx = 0, Sy = 0, Sxx = 0, Sxy = 0;
  for (const p of pick(pts)) { const u = vertical ? p.y : p.x, v = vertical ? p.x : p.y; Sx += u; Sy += v; Sxx += u * u; Sxy += u * v; }
  const m = pick(pts).length;
  const d2 = m * Sxx - Sx * Sx;
  if (m < 6 || Math.abs(d2) < 1e-6) return null;
  let A = (m * Sxy - Sx * Sy) / d2, B = (Sy - A * Sx) / m;
  // تشذيب القيم الشاذة
  const res = pts.map(p => { const u = vertical ? p.y : p.x, v = vertical ? p.x : p.y; return v - (A * u + B); });
  const keep = pts.filter((p, i) => Math.abs(res[i]) < 6);
  if (keep.length < 8) return null;
  Sx = Sy = Sxx = Sxy = 0;
  for (const p of keep) { const u = vertical ? p.y : p.x, v = vertical ? p.x : p.y; Sx += u; Sy += v; Sxx += u * u; Sxy += u * v; }
  const k = keep.length, dd = k * Sxx - Sx * Sx;
  if (Math.abs(dd) < 1e-6) return null;
  A = (k * Sxy - Sx * Sy) / dd; B = (Sy - A * Sx) / k;
  return vertical ? { a: A, b: B, vertical: true } : { a: A, b: B, vertical: false };
}

function meet(L1, L2) {
  const l1 = L1.vertical ? { A: 1, B: -L1.a, C: L1.b } : { A: -L1.a, B: 1, C: L1.b };
  const l2 = L2.vertical ? { A: 1, B: -L2.a, C: L2.b } : { A: -L2.a, B: 1, C: L2.b };
  const det = l1.A * l2.B - l2.A * l1.B;
  if (Math.abs(det) < 1e-9) return null;
  return { x: (l1.C * l2.B - l2.C * l1.B) / det, y: (l1.A * l2.C - l2.A * l1.C) / det };
}

/* كشف الورقة بـ Sobel + Hough: أقوى ٤ خطوط، اتنين رأسيين واتنين أفقيين */
function pageQuad(g, w, h) {
  const N = w * h;
  const mag = new Float32Array(N);
  let maxM = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const o = y * w + x;
      const gx = (g[o - w + 1] + 2 * g[o + 1] + g[o + w + 1]) - (g[o - w - 1] + 2 * g[o - 1] + g[o + w - 1]);
      const gy = (g[o + w - 1] + 2 * g[o + w] + g[o + w + 1]) - (g[o - w - 1] + 2 * g[o - w] + g[o - w + 1]);
      const m = Math.abs(gx) + Math.abs(gy);
      mag[o] = m;
      if (m > maxM) maxM = m;
    }
  }
  if (maxM < 60) return null;
  const thr = Math.max(50, maxM * 0.12);
  const rmax = Math.ceil(Math.hypot(w, h));
  const NT = 90, NR = rmax * 2;
  const acc = new Int32Array(NT * NR);
  const cosT = new Float64Array(NT), sinT = new Float64Array(NT);
  for (let t = 0; t < NT; t++) { const a = (t * Math.PI) / NT; cosT[t] = Math.cos(a); sinT[t] = Math.sin(a); }
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      if (mag[y * w + x] < thr) continue;
      for (let t = 0; t < NT; t++) {
        const r = Math.round(x * cosT[t] + y * sinT[t]) + rmax;
        if (r >= 0 && r < NR) acc[t * NR + r]++;
      }
    }
  }
  // نجمع كل الخطوط القوية وناخد الأبعد من نص الصورة في كل اتجاه (حد الورقة)
  const lines = { L: [], R: [], T: [], B: [] };
  let maxV = 0;
  for (let t = 0; t < NT; t++) {
    const a = (t * Math.PI) / NT;
    const vertical = Math.abs(Math.cos(a)) > 0.9;
    const horizontal = Math.abs(Math.sin(a)) > 0.9;
    if (!vertical && !horizontal) continue;
    for (let r = 0; r < NR; r++) {
      const v = acc[t * NR + r];
      if (v < 30) continue;
      if (v > maxV) maxV = v;
      const rho = r - rmax;
      if (vertical) {
        const x = rho / cosT[t];
        if (x < 4 || x > w - 5) continue;
        (x < w / 2 ? lines.L : lines.R).push({ x, v });
      } else {
        const y = rho / sinT[t];
        if (y < 4 || y > h - 5) continue;
        (y < h / 2 ? lines.T : lines.B).push({ x: w / 2, y, v });
      }
    }
  }
  if (maxV < 30) return null;
  const minV = maxV * 0.22;
  // لكل ناحية: نجرب كل الخطوط المرشحة ونختار اللي عليه أكبر قفزة إضاءة (ورقة جوه أفتح من برّه)
  const scoreSide = (arr, side) => {
    let bestC = null, bestS = -1;
    const seen = [];
    for (const o of arr) {
      if (o.v < minV) continue;
      const pos = side === 'L' || side === 'R' ? o.x : o.y;
      if (seen.some(v => Math.abs(v - pos) < 3)) continue;
      seen.push(pos);
      let inn = 0, out = 0, n = 0;
      const D = 5;
      if (side === 'L' || side === 'R') {
        for (let y = Math.round(h * 0.1); y < h * 0.9; y += 7) {
          const x = Math.round(pos);
          const xi = side === 'L' ? x + D : x - D, xo = side === 'L' ? x - D : x + D;
          if (xi < 1 || xi > w - 2 || xo < 1 || xo > w - 2) continue;
          inn += g[y * w + xi]; out += g[y * w + xo]; n++;
        }
      } else {
        for (let x = Math.round(w * 0.1); x < w * 0.9; x += 7) {
          const y = Math.round(pos);
          const yi = side === 'T' ? y + D : y - D, yo = side === 'T' ? y - D : y + D;
          if (yi < 1 || yi > h - 2 || yo < 1 || yo > h - 2) continue;
          inn += g[yi * w + x]; out += g[yo * w + x]; n++;
        }
      }
      if (n < 10) continue;
      const sc = (inn - out) / n;
      if (sc > bestS) { bestS = sc; bestC = o; }
    }
    return bestS > 12 ? bestC : null;
  };
  const best = {
    L: scoreSide(lines.L, 'L'), R: scoreSide(lines.R, 'R'),
    T: scoreSide(lines.T, 'T'), B: scoreSide(lines.B, 'B')
  };
  if (!best.L || !best.R || !best.T || !best.B) return null;
  // نوسّع كل خط بمسح عمودي/أفقي حواليه لجمع نقاط الورقة الحقيقية
  const collect = (kind) => {
    const pts = [];
    const lim = Math.round(Math.min(w, h) * 0.12);
    if (kind === 'L' || kind === 'R') {
      const x0 = best[kind].x, dir = kind === 'L' ? 1 : -1;
      for (let y = Math.round(h * 0.08); y < h * 0.92; y += 2) {
        let bestX = -1, bestG = 30;
        for (let d = -lim; d <= lim; d++) {
          const x = Math.round(x0) + d;
          if (x < 2 || x > w - 3) continue;
          const gr = Math.abs(g[y * w + x + 1] - g[y * w + x - 1]);
          if (gr > bestG) { bestG = gr; bestX = x; }
        }
        if (bestX >= 0) pts.push({ x: bestX, y });
      }
      return pts;
    }
    const y0 = best[kind].y;
    for (let x = Math.round(w * 0.08); x < w * 0.92; x += 2) {
      let bestY = -1, bestG = 30;
      for (let d = -lim; d <= lim; d++) {
        const y = Math.round(y0) + d;
        if (y < 2 || y > h - 3) continue;
        const gr = Math.abs(g[(y + 1) * w + x] - g[(y - 1) * w + x]);
        if (gr > bestG) { bestG = gr; bestY = y; }
      }
      if (bestY >= 0) pts.push({ x, y: bestY });
    }
    return pts;
  };
  const keep = (ref, orig, dim, vertical) => {
    const mid = vertical ? h / 2 : w / 2;
    const pos = ref.a * mid + ref.b;
    if (pos < dim * 0.03 || pos > dim * 0.97) return orig;
    return ref;
  };
  const L = keep(refineLine(g, w, h, { a: 0, b: best.L.x, vertical: true }, 'L'), { a: 0, b: best.L.x, vertical: true }, w, true);
  const R = keep(refineLine(g, w, h, { a: 0, b: best.R.x, vertical: true }, 'R'), { a: 0, b: best.R.x, vertical: true }, w, true);
  const Tp = keep(refineLine(g, w, h, { a: 0, b: best.T.y, vertical: false }, 'T'), { a: 0, b: best.T.y, vertical: false }, h, false);
  const B = keep(refineLine(g, w, h, { a: 0, b: best.B.y, vertical: false }, 'B'), { a: 0, b: best.B.y, vertical: false }, h, false);
  if (!L || !R || !Tp || !B) return null;
  const tl = meet(L, Tp), tr = meet(R, Tp), br = meet(R, B), bl = meet(L, B);
  if (!tl || !tr || !br || !bl) return null;
  const q = [tl, tr, br, bl];
  for (const p of q) if (!(p.x > -w * 0.08 && p.x < w * 1.08 && p.y > -h * 0.08 && p.y < h * 1.08)) return null;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const wd = (dist(tl, tr) + dist(bl, br)) / 2, ht = (dist(tl, bl) + dist(tr, br)) / 2;
  if (wd < w * 0.4 || ht < h * 0.4 || wd * ht < w * h * 0.3) return null;
  return { q, w: wd, h: ht };
}

/* تنعيم الخط: نحرّك الخط لمكان أقوى قفزة إضاءة (ورقة جوه أفتح من اللي برّا) */
function refineLine(g, w, h, line, side, rad) {
  const pts = [];
  const horiz = side === 'L' || side === 'R';
  const R = Math.round((horiz ? w : h) * (rad || 0.07));
  const D = 4;
  const step = 4;
  const val = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : g[y * w + x]);
  const score = (x, y, d) => {
    let inn = 0, out = 0;
    for (let k = 1; k <= D; k++) {
      if (horiz) {
        const xi = side === 'L' ? x + d + k : x + d - k, xo = side === 'L' ? x + d - k : x + d + k;
        inn += val(xi, y); out += val(xo, y);
      } else {
        const yi = side === 'T' ? y + d + k : y + d - k, yo = side === 'T' ? y + d - k : y + d + k;
        inn += val(x, yi); out += val(x, yo);
      }
    }
    return (inn - out) / D;
  };
  if (horiz) {
    for (let y = Math.round(h * 0.06); y < h * 0.94; y += step) {
      const x0 = Math.round(line.a * y + line.b);
      let bx = -1, bs = 8;
      for (let d = -R; d <= R; d++) {
        const x = x0 + d;
        if (x < 6 || x > w - 7) continue;
        const sc = score(x, y, 0);
        if (sc > bs) { bs = sc; bx = x; }
      }
      if (bx >= 0) pts.push({ x: bx, y });
    }
    return fitLine(pts, true) || line;
  }
  for (let x = Math.round(w * 0.06); x < w * 0.94; x += step) {
    const y0 = Math.round(line.a * x + line.b);
    let by = -1, bs = 8;
    for (let d = -R; d <= R; d++) {
      const y = y0 + d;
      if (y < 6 || y > h - 7) continue;
      const sc = score(x, y, 0);
      if (sc > bs) { bs = sc; by = y; }
    }
    if (by >= 0) pts.push({ x, y: by });
  }
  return fitLine(pts, false) || line;
}

/* تظبيط الزوايا على دقة الصورة الكاملة: بحث محلي حوالين الزوايا الخشنة */
function refineQuad(image, quad, work) {
  const vw = image.width, vh = image.height;
  if (!vw || !vh) return quad;
  const s = Math.min(1, (work || 900) / Math.max(vw, vh));
  const w = Math.round(vw * s), h = Math.round(vh * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const cx = c.getContext('2d'); cx.drawImage(image, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data;
  const n = w * h, g = new Uint8ClampedArray(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) g[j] = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
  const q = quad.map(p => ({ x: p.x * s, y: p.y * s }));
  const mk = (p, q2, vertical) => {
    const u1 = vertical ? p.y : p.x, v1 = vertical ? p.x : p.y;
    const u2 = vertical ? q2.y : q2.x, v2 = vertical ? q2.x : q2.y;
    const a = Math.abs(u2 - u1) < 1e-6 ? 0 : (v2 - v1) / (u2 - u1);
    return { a, b: v1 - a * u1, vertical };
  };
  const sides = [
    ['T', mk(q[0], q[1], false)],
    ['B', mk(q[3], q[2], false)],
    ['L', mk(q[0], q[3], true)],
    ['R', mk(q[1], q[2], true)]
  ];
  const out = {};
  for (const [side, line] of sides) {
    const ref = refineLine(g, w, h, line, side, 0.035);
    const vertical = side === 'L' || side === 'R';
    const mid = vertical ? h / 2 : w / 2;
    const moved = Math.abs((ref.a * mid + ref.b) - (line.a * mid + line.b));
    out[side] = moved < (vertical ? w : h) * 0.05 ? ref : line;
  }
  const tl = meet(out.L, out.T), tr = meet(out.R, out.T), br = meet(out.R, out.B), bl = meet(out.L, out.B);
  if (!tl || !tr || !br || !bl) return quad;
  const rq = [tl, tr, br, bl];
  for (let i = 0; i < 4; i++) {
    if (!isFinite(rq[i].x) || !isFinite(rq[i].y)) return quad;
    if (Math.hypot(rq[i].x - q[i].x, rq[i].y - q[i].y) > Math.max(w, h) * 0.08) return quad;
    rq[i] = { x: rq[i].x / s, y: rq[i].y / s };
  }
  return rq;
}

/* تحويل المنظور */
function warpQuad(src, quad, outW, outH) {
  const [tl, tr, br, bl] = quad;
  const dx = [0, outW, outW, 0], dy = [0, 0, outH, outH];
  const sx = [tl.x, tr.x, br.x, bl.x], sy = [tl.y, tr.y, br.y, bl.y];
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    A.push([sx[i], sy[i], 1, 0, 0, 0, -dx[i] * sx[i], -dx[i] * sy[i]]); b.push(dx[i]);
    A.push([0, 0, 0, sx[i], sy[i], 1, -dy[i] * sx[i], -dy[i] * sy[i]]); b.push(dy[i]);
  }
  const n = 8;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-12) return null;
    [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const F = b.map((v, i) => v / A[i][i]);
  // نقلب المصفوفة: F بتحوّل من الصورة للمستطيل، والمطلوب العكس عشان ناخد بكسل لكل نقطة
  const m = [F[0], F[1], F[2], F[3], F[4], F[5], F[6], F[7], 1];
  const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  if (!det || !isFinite(det)) return null;
  const inv = [
    (m[4] * m[8] - m[5] * m[7]) / det, (m[2] * m[7] - m[1] * m[8]) / det, (m[1] * m[5] - m[2] * m[4]) / det,
    (m[5] * m[6] - m[3] * m[8]) / det, (m[0] * m[8] - m[2] * m[6]) / det, (m[2] * m[3] - m[0] * m[5]) / det,
    (m[3] * m[7] - m[4] * m[6]) / det, (m[1] * m[6] - m[0] * m[7]) / det, (m[0] * m[4] - m[1] * m[3]) / det
  ];
  const H = [inv[0], inv[1], inv[2], inv[3], inv[4], inv[5], inv[6], inv[7]];
  const sc = document.createElement('canvas');
  sc.width = src.width; sc.height = src.height;
  const sctx = sc.getContext('2d'); sctx.drawImage(src, 0, 0);
  const sd = sctx.getImageData(0, 0, sc.width, sc.height).data;
  const sw = sc.width, sh = sc.height;
  const out = document.createElement('canvas'); out.width = outW; out.height = outH;
  const octx = out.getContext('2d');
  const img = octx.createImageData(outW, outH);
  const od = img.data;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const den = H[6] * x + H[7] * y + 1;
      const u = (H[0] * x + H[1] * y + H[2]) / den;
      const v = (H[3] * x + H[4] * y + H[5]) / den;
      const px = Math.round(u), py = Math.round(v);
      const o = (y * outW + x) * 4;
      if (px < 0 || py < 0 || px >= sw || py >= sh) { od[o] = od[o + 1] = od[o + 2] = 245; od[o + 3] = 255; continue; }
      const so = (py * sw + px) * 4;
      od[o] = sd[so]; od[o + 1] = sd[so + 1]; od[o + 2] = sd[so + 2]; od[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/* ===== واجهة الكاميرا: معاينة حية + تصوير + شاشة تأكيد بالزوايا ===== */
(function () {
  let ui = null, vid = null, ov = null, stream = null, timer = null, running = false;
  let liveQuad = null, cap = null, capQuad = null, edit = null, editImg = null, drag = -1, onDoneCb = null;

  const CSS = `
#scanUI{position:fixed;inset:0;background:#0b0b0a;z-index:9999;display:flex;flex-direction:column;touch-action:none}
#scanUI .stage{position:relative;flex:1;overflow:hidden;background:#000}
#scanUI video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000}
#scanUI #scanOv{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#scanUI .top{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:10px;padding:14px;padding-top:max(14px,env(safe-area-inset-top));background:linear-gradient(#000a,#0000);z-index:3}
#scanUI .top b{flex:1;color:#fff;font:600 13px/1.5 system-ui,sans-serif;text-align:center;text-shadow:0 1px 4px #000}
#scanUI .top button{width:38px;height:38px;border-radius:50%;border:0;background:#0007;color:#fff;font-size:18px;line-height:1}
#scanUI .bot{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;align-items:center;padding:20px;padding-bottom:max(20px,env(safe-area-inset-bottom));background:linear-gradient(#0000,#000a);z-index:3}
#scanUI .shoot{width:70px;height:70px;border-radius:50%;border:4px solid #fff;background:#fff3;box-shadow:0 0 0 2px #0004}
#scanUI .shoot:active{background:#fff8}
#scanUI .conf{position:absolute;inset:0;background:#0b0b0a;display:flex;flex-direction:column;z-index:4}
#scanUI .conf .cw{position:relative;flex:1;overflow:hidden}
#scanUI #scanEdit{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#scanUI .cbar{display:flex;gap:10px;padding:14px;padding-bottom:max(14px,env(safe-area-inset-bottom));background:#141412}
#scanUI .cbar button{flex:1;height:46px;border-radius:12px;border:0;font:700 14px system-ui,sans-serif}
#scanUI #scanUse{background:#8a8a63;color:#fff}
#scanUI #scanRetake{background:#2a2a26;color:#ddd}
`;

  function build() {
    if (document.getElementById('scanUI')) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const d = document.createElement('div');
    d.id = 'scanUI';
    d.innerHTML =
      '<div class="stage"><video id="scanVid" playsinline muted autoplay></video>' +
      '<canvas id="scanOv"></canvas>' +
      '<div class="top"><button id="scanClose">✕</button><b id="scanHint">وجّه الكاميرا على المحضر</b><span style="width:38px"></span></div>' +
      '<div class="bot"><button class="shoot" id="scanShoot"></button></div></div>' +
      '<div class="conf" id="scanConf" style="display:none"><div class="cw"><canvas id="scanEdit"></canvas></div>' +
      '<div class="cbar"><button id="scanRetake">إعادة التصوير</button><button id="scanUse">استخدم الصورة</button></div></div>';
    document.body.appendChild(d);
    ui = d; vid = d.querySelector('#scanVid'); ov = d.querySelector('#scanOv');
    d.querySelector('#scanClose').onclick = close;
    d.querySelector('#scanShoot').onclick = shoot;
    d.querySelector('#scanRetake').onclick = retake;
    d.querySelector('#scanUse').onclick = use;
    edit = d.querySelector('#scanEdit');
    bindDrag();
  }

  function vidRect() {
    const r = vid.getBoundingClientRect();
    const vw = vid.videoWidth || 1, vh = vid.videoHeight || 1;
    const sc = Math.min(r.width / vw, r.height / vh);
    return { x: r.left + (r.width - vw * sc) / 2, y: r.top + (r.height - vh * sc) / 2, w: vw * sc, h: vh * sc, sc };
  }

  function drawLive() {
    const r = vidRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ov.width = Math.round(window.innerWidth * dpr); ov.height = Math.round(window.innerHeight * dpr);
    const c = ov.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (!liveQuad) return;
    const P = liveQuad.map(p => ({ x: r.x + p.x * r.sc, y: r.y + p.y * r.sc }));
    c.beginPath(); c.moveTo(P[0].x, P[0].y); for (let i = 1; i < 4; i++) c.lineTo(P[i].x, P[i].y); c.closePath();
    c.strokeStyle = '#9ee06a'; c.lineWidth = 3; c.stroke();
    c.fillStyle = 'rgba(158,224,106,.12)'; c.fill();
  }

  const small = document.createElement('canvas');
  function detect(src, target) {
    const vw = src.videoWidth || src.width, vh = src.videoHeight || src.height;
    if (!vw || !vh) return null;
    const s = target / Math.max(vw, vh);
    small.width = Math.max(2, Math.round(vw * s)); small.height = Math.max(2, Math.round(vh * s));
    const tc = small.getContext('2d');
    tc.drawImage(src, 0, 0, small.width, small.height);
    const id = tc.getImageData(0, 0, small.width, small.height).data;
    const n = small.width * small.height, g = new Uint8ClampedArray(n);
    for (let i = 0, j = 0; j < n; i += 4, j++) g[j] = (id[i] * 0.3 + id[i + 1] * 0.59 + id[i + 2] * 0.11);
    const found = pageQuad(g, small.width, small.height);
    if (!found) return null;
    return { q: found.q.map(p => ({ x: p.x / s, y: p.y / s })), w: found.w / s, h: found.h / s };
  }

  function tick() {
    if (!running || !vid.videoWidth) return;
    const f = detect(vid, 380);
    liveQuad = f ? f.q : null;
    drawLive();
  }

  function shoot() {
    if (!vid.videoWidth) return;
    const vw = vid.videoWidth, vh = vid.videoHeight;
    const cap0 = Math.min(1, 1600 / Math.max(vw, vh));
    const cw = Math.round(vw * cap0), ch = Math.round(vh * cap0);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    cv.getContext('2d').drawImage(vid, 0, 0, cw, ch);
    cap = cv;
    const f = detect(cv, 400);
    capQuad = f ? refineQuad(cv, f.q, 900) : [
      { x: cw * 0.06, y: ch * 0.06 }, { x: cw * 0.94, y: ch * 0.06 },
      { x: cw * 0.94, y: ch * 0.94 }, { x: cw * 0.06, y: ch * 0.94 }
    ];
    ui.querySelector('#scanConf').style.display = 'flex';
    ui.querySelector('.bot').style.display = 'none';
    ui.querySelector('#scanHint').textContent = f ? 'اسحب الزوايا لو محتاج، وبعدين استخدم الصورة' : 'مش شايف حواف الورقة — ظبط الزوايا بإيدك';
    drawEdit();
  }

  function editRect() {
    const cv = edit, r = cv.getBoundingClientRect();
    const sc = Math.min(r.width / cap.width, r.height / cap.height);
    return { x: (r.width - cap.width * sc) / 2, y: (r.height - cap.height * sc) / 2, sc };
  }

  function drawEdit() {
    const r = edit.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    edit.width = Math.round(r.width * dpr); edit.height = Math.round(r.height * dpr);
    const c = edit.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, r.width, r.height);
    const e = editRect();
    c.drawImage(cap, e.x, e.y, cap.width * e.sc, cap.height * e.sc);
    const P = capQuad.map(p => ({ x: e.x + p.x * e.sc, y: e.y + p.y * e.sc }));
    c.beginPath(); c.moveTo(P[0].x, P[0].y); for (let i = 1; i < 4; i++) c.lineTo(P[i].x, P[i].y); c.closePath();
    c.strokeStyle = '#9ee06a'; c.lineWidth = 2.5; c.stroke();
    P.forEach(p => {
      c.beginPath(); c.arc(p.x, p.y, 15, 0, 7);
      c.fillStyle = 'rgba(158,224,106,.28)'; c.fill();
      c.beginPath(); c.arc(p.x, p.y, 8, 0, 7);
      c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#6aa03a'; c.stroke();
    });
  }

  function bindDrag() {
    const pos = ev => {
      const r = edit.getBoundingClientRect();
      const t = ev.touches ? ev.touches[0] : ev;
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    };
    const down = ev => {
      if (!cap) return;
      const p = pos(ev), e = editRect();
      let best = -1, bd = 1e9;
      capQuad.forEach((q, i) => {
        const d = Math.hypot(e.x + q.x * e.sc - p.x, e.y + q.y * e.sc - p.y);
        if (d < bd) { bd = d; best = i; }
      });
      if (bd < 44) { drag = best; ev.preventDefault(); }
    };
    const move = ev => {
      if (drag < 0) return;
      ev.preventDefault();
      const p = pos(ev), e = editRect();
      capQuad[drag] = {
        x: Math.max(0, Math.min(cap.width, (p.x - e.x) / e.sc)),
        y: Math.max(0, Math.min(cap.height, (p.y - e.y) / e.sc))
      };
      drawEdit();
    };
    const up = () => { drag = -1; };
    edit.addEventListener('pointerdown', down); edit.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    window.addEventListener('resize', () => { if (cap) drawEdit(); });
  }

  function retake() {
    cap = null; capQuad = null;
    ui.querySelector('#scanConf').style.display = 'none';
    ui.querySelector('.bot').style.display = 'flex';
    ui.querySelector('#scanHint').textContent = 'وجّه الكاميرا على المحضر';
  }

  async function use() {
    if (!cap || !capQuad) return;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const wd = (dist(capQuad[0], capQuad[1]) + dist(capQuad[3], capQuad[2])) / 2;
    const ht = (dist(capQuad[0], capQuad[3]) + dist(capQuad[1], capQuad[2])) / 2;
    const sc = Math.min(1, 1600 / Math.max(wd, ht));
    const out = warpQuad(cap, capQuad, Math.max(80, Math.round(wd * sc)), Math.max(80, Math.round(ht * sc)));
    const cb = onDoneCb;
    close();
    if (out && cb) cb(out);
  }

  function close() {
    running = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (ui) { ui.remove(); ui = null; }
    vid = null; ov = null; edit = null; cap = null; capQuad = null; liveQuad = null; onDoneCb = null;
  }

  window.openScanner = async function (cb) {
    onDoneCb = cb;
    build();
    ui.style.display = 'flex';
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false
      });
    } catch (e) {
      close();
      return false;
    }
    vid.srcObject = stream;
    try { await vid.play(); } catch (e) { }
    running = true;
    timer = setInterval(tick, 320);
    setTimeout(tick, 250);
    return true;
  };
  window.closeScanner = close;
})();
