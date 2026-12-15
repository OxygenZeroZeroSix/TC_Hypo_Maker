// Bảng tiến trình + báo cáo kết quả cho import hàng loạt (IBTrACS, NaTyphoon). Nằm hoàn toàn trong app.
//   const run = TcmBulkRun.start({ total, lang: () => 'vi'|'en' });
//   run.step(i, tên)      // đang xử lý bão thứ i (1..total)
//   run.record({ name, id, year, status, maxWind, minPres, cls, reason })
//        status: 'imported' | 'filtered' (không khớp bộ lọc) | 'bad_skipped' (bão lỗi, bị bỏ) | 'failed'
//        bad: true nếu bão lỗi nhưng vẫn import (chỉ để thống kê)
//   run.cancelled         // người dùng bấm Dừng -> importer thoát vòng lặp rồi gọi finish()
//   run.finish()          // chuyển sang màn BÁO CÁO (lọc theo trạng thái, xem lý do từng bão, Copy)
// Phần thuần (không DOM): summarize / explain / toText -> test/bulk-run.test.js.
(function (root) {
    'use strict';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ST = ['imported', 'filtered', 'bad_skipped', 'failed'];

    const TEXT = {
        vi: {
            titleRun: 'Đang import hàng loạt…', titleDone: 'Kết quả import hàng loạt', titleStop: 'Đã dừng import',
            of: (i, n) => `${i} / ${n}`, now: 'Đang xử lý', eta: s => `còn khoảng ${s}`, stopping: 'Đang dừng…', stop: 'Dừng', close: 'Đóng', copy: 'Copy báo cáo', copied: 'Đã copy',
            imported: 'Đã nhập', filtered: 'Bị lọc', bad_skipped: 'Bão lỗi (bỏ)', failed: 'Lỗi tải', all: 'Tất cả', badImp: 'trong đó bão lỗi vẫn nhập',
            sum: (ok, n, f, b, e) => `Đã nhập ${ok}/${n} cơn` + (f ? `, ${f} bị bộ lọc loại` : '') + (b ? `, ${b} bão lỗi bị bỏ` : '') + (e ? `, ${e} lỗi tải` : '') + '.',
            hint: 'Danh sách bên ngoài chưa lọc vì cường độ chỉ biết sau khi tải từng bão; mục "Bị lọc" cho biết vì sao từng cơn bị loại.',
            empty: 'Không có bão nào ở mục này.', peak: 'gió đỉnh', pres: 'áp suất', cls: 'cấp',
            rWindLo: (w, m) => `gió đỉnh ${w} kt < ${m} kt`, rWindHi: (w, m) => `gió đỉnh ${w} kt > ${m} kt`, rWindNone: 'không có số liệu gió',
            rPresLo: (p, m) => `áp suất ${p} hPa < ${m} hPa`, rPresHi: (p, m) => `áp suất ${p} hPa > ${m} hPa`, rPresNone: 'không có số liệu áp suất',
            rCls: (c, ok) => `cấp ${c || '?'} không nằm trong ${ok}`, rBasin: 'khác basin đã chọn', rYear: 'năm không khớp'
        },
        en: {
            titleRun: 'Bulk import running…', titleDone: 'Bulk import result', titleStop: 'Import stopped',
            of: (i, n) => `${i} / ${n}`, now: 'Working on', eta: s => `about ${s} left`, stopping: 'Stopping…', stop: 'Stop', close: 'Close', copy: 'Copy report', copied: 'Copied',
            imported: 'Imported', filtered: 'Filtered out', bad_skipped: 'Bad (skipped)', failed: 'Failed', all: 'All', badImp: 'of which bad storms still imported',
            sum: (ok, n, f, b, e) => `Imported ${ok}/${n}` + (f ? `, ${f} removed by the filter` : '') + (b ? `, ${b} bad storm(s) skipped` : '') + (e ? `, ${e} failed to load` : '') + '.',
            hint: 'The list outside is not pre-filtered because peak intensity is only known after each storm is fetched; "Filtered out" shows why each storm was removed.',
            empty: 'No storms in this tab.', peak: 'peak wind', pres: 'pressure', cls: 'class',
            rWindLo: (w, m) => `peak wind ${w} kt < ${m} kt`, rWindHi: (w, m) => `peak wind ${w} kt > ${m} kt`, rWindNone: 'no wind data',
            rPresLo: (p, m) => `pressure ${p} hPa < ${m} hPa`, rPresHi: (p, m) => `pressure ${p} hPa > ${m} hPa`, rPresNone: 'no pressure data',
            rCls: (c, ok) => `class ${c || '?'} not in ${ok}`, rBasin: 'different basin than selected', rYear: 'year does not match'
        }
    };
    const L = lang => TEXT[lang === 'en' ? 'en' : 'vi'];

    // ---------- phần thuần ----------
    function summarize(records) {
        const s = { total: 0, imported: 0, filtered: 0, bad_skipped: 0, failed: 0, badImported: 0 };
        for (const r of records || []) {
            s.total++;
            if (ST.includes(r.status)) s[r.status]++;
            if (r.status === 'imported' && r.bad) s.badImported++;
        }
        return s;
    }
    // Vì sao bão st = { year, maxWind, minPres, scheme } bị bộ lọc f loại? -> mảng chữ (rỗng nếu khớp).
    // BF = TcmBulkFilter (truyền vào để test độc lập).
    function explain(st, f, BF, lang) {
        const x = L(lang), out = [];
        if (!f || !BF) return out;
        if (f.scheme && st.scheme && st.scheme !== f.scheme) out.push(x.rBasin);
        if (!BF.yearOk(st.year, f)) out.push(x.rYear);
        const w = Number(st.maxWind), p = Number(st.minPres);
        if (f.wMin != null || f.wMax != null) {
            if (!Number.isFinite(w) || w <= 0) out.push(x.rWindNone);
            else { if (f.wMin != null && w < f.wMin) out.push(x.rWindLo(Math.round(w), f.wMin)); if (f.wMax != null && w > f.wMax) out.push(x.rWindHi(Math.round(w), f.wMax)); }
        }
        if (f.pMin != null || f.pMax != null) {
            if (!Number.isFinite(p) || p <= 0) out.push(x.rPresNone);
            else { if (f.pMin != null && p < f.pMin) out.push(x.rPresLo(Math.round(p), f.pMin)); if (f.pMax != null && p > f.pMax) out.push(x.rPresHi(Math.round(p), f.pMax)); }
        }
        if (f.cats && f.cats.size) {
            const c = BF.classOf(st.scheme || f.scheme, st.maxWind);
            if (!c || !f.cats.has(c)) out.push(x.rCls(c, [...f.cats].join('/')));
        }
        return out;
    }
    const fmtRow = (r, x) => [r.name + (r.year ? ' (' + r.year + ')' : '') + (r.id ? ' [' + r.id + ']' : ''), x[r.status] || r.status,
        Number.isFinite(r.maxWind) ? Math.round(r.maxWind) + ' kt' : '', Number.isFinite(r.minPres) ? Math.round(r.minPres) + ' hPa' : '', r.cls || '', r.reason || ''].filter(Boolean).join(' — ');
    function toText(records, lang) {
        const x = L(lang), s = summarize(records);
        return x.sum(s.imported, s.total, s.filtered, s.bad_skipped, s.failed) + '\n' + (records || []).map(r => fmtRow(r, x)).join('\n');
    }
    const fmtDur = sec => { sec = Math.max(0, Math.round(sec)); return sec >= 60 ? Math.floor(sec / 60) + ' phút ' + (sec % 60) + ' giây' : sec + ' giây'; };

    // ---------- giao diện ----------
    function injectStyle() {
        if (typeof document === 'undefined' || !document.head || document.getElementById('bulk-run-style')) return;
        const s = document.createElement('style'); s.id = 'bulk-run-style';
        s.textContent = '.brun{z-index:350}.brun-box{width:min(620px,calc(100vw - 24px));max-width:620px}.brun-bar{height:10px;border-radius:5px;background:var(--input-bg);border:1px solid var(--input-border);overflow:hidden;margin:8px 0}' +
            '.brun-bar i{display:block;height:100%;width:0;background:var(--accent-color);transition:width .15s}.brun-meta{display:flex;justify-content:space-between;gap:8px;font-size:11px;opacity:.85}' +
            '.brun-now{font-size:12px;margin:6px 0;min-height:18px;color:var(--modal-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.brun-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}' +
            '.brun-chip{font-size:10px;padding:2px 8px;border-radius:10px;border:1px solid var(--input-border);cursor:default}.brun-chip b{margin-left:4px}.brun-chip.tab{cursor:pointer}.brun-chip.on{border-color:var(--modal-title);background:rgba(56,189,248,.12)}' +
            '.brun-imported b{color:#4ade80}.brun-filtered b{color:#fbbf24}.brun-bad_skipped b{color:#fb923c}.brun-failed b{color:#f87171}' +
            '.brun-list{max-height:46vh;overflow:auto;display:flex;flex-direction:column;gap:3px;border:1px solid var(--input-border);border-radius:6px;padding:4px;margin-top:6px}' +
            '.brun-row{display:flex;align-items:baseline;gap:8px;padding:3px 6px;border-radius:4px;font-size:11px;background:var(--input-bg)}.brun-row .n{font-weight:700;color:var(--modal-title);flex:0 0 auto}' +
            '.brun-row .m{opacity:.7;font-size:10px;flex:1 1 auto;min-width:0}.brun-row .t{font-size:9px;border-radius:3px;padding:0 5px;flex:0 0 auto;border:1px solid var(--input-border)}' +
            '.brun-row.imported .t{color:#4ade80}.brun-row.filtered .t{color:#fbbf24}.brun-row.bad_skipped .t{color:#fb923c}.brun-row.failed .t{color:#f87171}' +
            '.brun-hint{font-size:9px;opacity:.6;margin:8px 0 0}.brun-sum{font-size:12px;margin:4px 0}.brun-foot{display:flex;gap:6px;justify-content:flex-end;margin-top:10px}.brun-empty{padding:14px;text-align:center;opacity:.6;font-size:11px}';
        document.head.appendChild(s);
    }

    function start(opts) {
        opts = opts || {};
        const total = Math.max(0, opts.total | 0);
        const lang = () => (opts.lang ? opts.lang() : 'vi') === 'en' ? 'en' : 'vi';
        const records = [];
        const t0 = Date.now();
        let cancelled = false, finished = false, tab = 'all', stepNo = 0, stepName = '', modal = null, raf = 0;
        const api = {
            records, get cancelled() { return cancelled; }, get finished() { return finished; },
            step(i, name) { stepNo = i; stepName = name || ''; paint(); },
            record(r) { records.push(r); paint(); },
            finish() { finished = true; paint(); },
            close() { if (modal) { modal.remove(); modal = null; } },
            summary: () => summarize(records)
        };
        if (typeof document === 'undefined' || !document.body) return api;
        injectStyle();
        modal = document.createElement('div');
        modal.className = 'modal brun'; modal.style.display = 'flex';
        document.body.appendChild(modal);
        function paint() { if (!modal || raf) return; raf = setTimeout(() => { raf = 0; draw(); }, 60); } // gộp nhiều lần cập nhật liên tiếp thành 1 lần vẽ
        const chip = (k, label, n, isTab) => `<span class="brun-chip brun-${k}${isTab ? ' tab' : ''}${isTab && tab === k ? ' on' : ''}" data-tab="${isTab ? k : ''}">${esc(label)}<b>${n}</b></span>`;
        function draw() {
            if (!modal) return;
            const x = L(lang()), s = summarize(records), done = records.length;
            if (!finished) {
                const pct = total ? Math.min(100, Math.round(done / total * 100)) : 0;
                const el = (Date.now() - t0) / 1000, eta = done >= 3 && done < total ? (el / done) * (total - done) : null;
                modal.innerHTML = `<div class="modal-content brun-box"><h3>${esc(x.titleRun)}</h3><div class="brun-bar"><i style="width:${pct}%"></i></div>` +
                    `<div class="brun-meta"><span>${esc(x.of(done, total))} (${pct}%)</span><span>${eta != null ? esc(x.eta(fmtDur(eta))) : ''}</span></div>` +
                    `<div class="brun-now">${stepName ? esc(x.now) + ': ' + esc(stepName) + (stepNo ? ' (' + stepNo + '/' + total + ')' : '') : ''}</div>` +
                    `<div class="brun-chips">${ST.map(k => chip(k, x[k], s[k], false)).join('')}</div>` +
                    `<div class="brun-foot"><button type="button" class="btn-secondary" data-act="stop"${cancelled ? ' disabled' : ''}>${esc(cancelled ? x.stopping : x.stop)}</button></div></div>`;
                const b = modal.querySelector('[data-act="stop"]');
                if (b) b.onclick = () => { cancelled = true; if (opts.onCancel) opts.onCancel(); draw(); };
                return;
            }
            const shown = tab === 'all' ? records : records.filter(r => r.status === tab);
            const title = cancelled ? x.titleStop : x.titleDone;
            modal.innerHTML = `<div class="modal-content brun-box"><button class="close-btn" data-act="close">&times;</button><h3>${esc(title)}</h3>` +
                `<div class="brun-sum">${esc(x.sum(s.imported, total || s.total, s.filtered, s.bad_skipped, s.failed))}${s.badImported ? ' ' + esc('(' + s.badImported + ' ' + x.badImp + ')') : ''}</div>` +
                `<div class="brun-chips">${chip('all', x.all, s.total, true)}${ST.map(k => chip(k, x[k], s[k], true)).join('')}</div>` +
                `<div class="brun-list">${shown.length ? shown.map(r => `<div class="brun-row ${esc(r.status)}"><span class="n">${esc(r.name)}${r.year ? ' <span style="opacity:.6;font-weight:400">' + esc(r.year) + '</span>' : ''}</span>` +
                    `<span class="m">${esc([Number.isFinite(r.maxWind) ? x.peak + ' ' + Math.round(r.maxWind) + ' kt' : '', Number.isFinite(r.minPres) ? x.pres + ' ' + Math.round(r.minPres) + ' hPa' : '', r.cls ? x.cls + ' ' + r.cls : '', r.reason || ''].filter(Boolean).join(' · '))}</span>` +
                    `<span class="t">${esc(x[r.status] || r.status)}</span></div>`).join('') : `<div class="brun-empty">${esc(x.empty)}</div>`}</div>` +
                (s.filtered ? `<p class="brun-hint">${esc(x.hint)}</p>` : '') +
                `<div class="brun-foot"><button type="button" class="btn-info" data-act="copy">${esc(x.copy)}</button><button type="button" class="btn-primary" data-act="close">${esc(x.close)}</button></div></div>`;
            modal.querySelectorAll('[data-act="close"]').forEach(b => b.onclick = () => { api.close(); if (opts.onClose) opts.onClose(); });
            modal.querySelectorAll('.brun-chip.tab').forEach(c => c.onclick = () => { tab = c.dataset.tab; draw(); });
            const cp = modal.querySelector('[data-act="copy"]');
            if (cp) cp.onclick = () => { try { navigator.clipboard.writeText(toText(records, lang())).then(() => { cp.textContent = x.copied; }, () => { }); } catch (_) { /* không có clipboard */ } };
        }
        draw();
        return api;
    }

    root.TcmBulkRun = { start, summarize, explain, toText, TEXT, STATUSES: ST };
})(typeof window !== 'undefined' ? window : globalThis);
