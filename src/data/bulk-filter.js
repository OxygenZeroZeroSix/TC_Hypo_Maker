// Bộ lọc import hàng loạt dùng chung cho mọi trình import (IBTrACS, NaTyphoon, JMA, JTWC).
//  - Năm chẵn / lẻ.
//  - Giới hạn năm đầu – năm cuối: LUÔN gồm cả 2 năm biên; năm biên chỉ bị bỏ nếu vi phạm chẵn/lẻ.
//  - Gió đỉnh (kt, 1 phút) / áp suất thấp nhất (hPa) / phân loại đỉnh theo từng basin (STY/TY/..., C1..C5, ...).
// Phần logic thuần (không DOM) nằm ở window.TcmBulkFilter.{create, yearOk, statsOk, matches, ...} để test được.
// Phần giao diện: TcmBulkFilter.mount(host, opts) -> controller.
(function (root) {
    'use strict';

    // Phân loại theo gió đỉnh 1 phút (kt). Khớp với nodeEditorStormTypeLabel() trong editor.js.
    const SCHEMES = {
        WP: [['TD', 0, 'TD'], ['TS', 34, 'TS'], ['TY', 64, 'TY'], ['STY', 130, 'STY']], // TS + STS gộp làm TS (34–63 kt); TY/STY chỉ có ở WP
        NA: [['TD', 0, 'TD'], ['TS', 34, 'TS'], ['C1', 64, 'C1'], ['C2', 83, 'C2'], ['C3', 96, 'C3'], ['C4', 113, 'C4'], ['C5', 137, 'C5']],
        NI: [['D', 0, 'D/DD'], ['CS', 34, 'CS'], ['SCS', 48, 'SCS'], ['VSCS', 64, 'VSCS'], ['ESCS', 90, 'ESCS'], ['SuCS', 120, 'SuCS']],
        SI: [['TD', 0, 'TD'], ['MTS', 34, 'MTS'], ['STS', 48, 'STS'], ['TC', 64, 'TC'], ['ITC', 90, 'ITC'], ['VITC', 116, 'VITC']],
        SP: [['TD', 0, 'TD'], ['TCg', 34, 'TC (gale)'], ['TCs', 48, 'TC (storm)'], ['STC', 64, 'Severe TC']]
    };
    SCHEMES.EP = SCHEMES.NA; SCHEMES.CP = SCHEMES.NA;

    const SCHEME_NAMES = {
        WP: ['Western Pacific', 'Tây Bắc Thái Bình Dương'], NA: ['North Atlantic', 'Bắc Đại Tây Dương'],
        EP: ['Eastern Pacific', 'Đông Thái Bình Dương'], CP: ['Central Pacific', 'Trung Thái Bình Dương'],
        NI: ['North Indian', 'Bắc Ấn Độ Dương'], SI: ['South Indian', 'Nam Ấn Độ Dương'], SP: ['South Pacific', 'Nam Thái Bình Dương']
    };

    // Mã basin bất kỳ (IBTrACS / ATCF) -> khóa hệ phân loại. SH (ATCF) cần kinh độ để tách SI/SP.
    function schemeKey(basin, lonE) {
        const b = String(basin || '').toUpperCase();
        if (b === 'AL') return 'NA';
        if (b === 'IO') return 'NI';
        if (b === 'SH') { const l = Number(lonE); return Number.isFinite(l) && (l >= 20 && l < 135) ? 'SI' : (Number.isFinite(l) ? 'SP' : 'SI'); }
        return SCHEMES[b] ? b : null;
    }
    function classes(scheme) { return (SCHEMES[scheme] || []).map(([id, min, label]) => ({ id, min, label })); }
    function classOf(scheme, windKt) {
        const list = SCHEMES[scheme]; const w = Number(windKt);
        if (!list || !Number.isFinite(w) || w <= 0) return null;
        let id = list[0][0];
        for (const [cid, min] of list) if (w >= min) id = cid;
        return id;
    }

    // Khoảng gió [min, max] (kt) của 1 phân loại; max = Infinity cho bậc cao nhất.
    function classRange(scheme, id) {
        const list = SCHEMES[scheme] || [];
        const i = list.findIndex(c => c[0] === id);
        if (i < 0) return null;
        return [list[i][1], i + 1 < list.length ? list[i + 1][1] - 1 : Infinity];
    }
    // Điền gió min/max theo các phân loại đang tick (rỗng thì nếu gió là do tự điền sẽ xoá). Chỉnh gió bằng tay -> windAuto=false.
    function syncWindFromCats(f) {
        // Bỏ tick hết: trả lại gió người dùng đã nhập tay trước khi tự điền (nếu có).
        if (!f.cats.size) { if (f.windAuto) { const m = f.manualWind || [null, null]; f.wMin = m[0]; f.wMax = m[1]; f.windAuto = false; f.manualWind = null; } return; }
        if (!f.windAuto) f.manualWind = [f.wMin, f.wMax];
        let lo = Infinity, hi = -Infinity;
        for (const id of f.cats) { const r = classRange(f.scheme, id); if (r) { lo = Math.min(lo, r[0]); hi = Math.max(hi, r[1]); } }
        if (!Number.isFinite(lo)) return;
        f.wMin = lo > 0 ? lo : null; f.wMax = Number.isFinite(hi) ? hi : null; f.windAuto = true;
    }
    // Đổi basin: đổi các phân loại đã tick sang phân loại tương ứng (trùm khoảng gió) của basin mới, rồi điền lại gió.
    function remapCats(f, from, to) {
        const old = [...f.cats]; f.cats.clear();
        if (!old.length || !from || !to || !SCHEMES[to]) return;
        let lo = Infinity, hi = -Infinity;
        for (const id of old) { const r = classRange(from, id); if (r) { lo = Math.min(lo, r[0]); hi = Math.max(hi, r[1]); } }
        if (!Number.isFinite(lo)) return;
        for (const [id] of SCHEMES[to]) { const r = classRange(to, id); if (r && r[1] >= lo && r[0] <= hi) f.cats.add(id); }
        f.scheme = to; // syncWindFromCats đọc khoảng gió theo basin mới
        syncWindFromCats(f);
    }

    function create() {
        return { on: false, parity: 'all', yFrom: null, yTo: null, wMin: null, wMax: null, pMin: null, pMax: null, cats: new Set(), scheme: '', skipBad: false, windAuto: false };
    }
    const numOrNull = v => { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

    function yearOk(y, f) {
        if (!Number.isFinite(y)) return false;
        if (f.yFrom != null && y < f.yFrom) return false;
        if (f.yTo != null && y > f.yTo) return false;
        if (f.parity === 'even' && y % 2 !== 0) return false;
        if (f.parity === 'odd' && y % 2 === 0) return false;
        return true;
    }
    // Các năm cần tải (IBTrACS / NaTyphoon): từ yFrom tới yTo, bỏ năm vi phạm chẵn/lẻ (kể cả năm biên).
    function yearList(f, minY, maxY, cap) {
        const lo = Math.max(f.yFrom != null ? f.yFrom : NaN, minY), hi = Math.min(f.yTo != null ? f.yTo : NaN, maxY);
        const out = [];
        if (!Number.isFinite(lo) || !Number.isFinite(hi)) return out;
        for (let y = lo; y <= hi && out.length < (cap || 400); y++) if (yearOk(y, f)) out.push(y);
        return out;
    }
    function hasStatFilter(f) { return f.wMin != null || f.wMax != null || f.pMin != null || f.pMax != null || f.cats.size > 0; }
    // st = { maxWind (kt), minPres (hPa), scheme }
    function statsOk(st, f) {
        if (f.wMin != null || f.wMax != null) {
            const w = Number(st.maxWind);
            if (!Number.isFinite(w) || w <= 0) return false;
            if (f.wMin != null && w < f.wMin) return false;
            if (f.wMax != null && w > f.wMax) return false;
        }
        if (f.pMin != null || f.pMax != null) {
            const p = Number(st.minPres);
            if (!Number.isFinite(p) || p <= 0) return false;
            if (f.pMin != null && p < f.pMin) return false;
            if (f.pMax != null && p > f.pMax) return false;
        }
        if (f.cats.size) {
            const c = classOf(st.scheme, st.maxWind);
            if (!c || !f.cats.has(c)) return false;
        }
        return true;
    }
    // st = { year, maxWind, minPres, scheme }
    function matches(st, f) {
        if (!f || !f.on) return true;
        if (f.scheme && st.scheme && st.scheme !== f.scheme) return false;
        return yearOk(st.year, f) && statsOk(st, f);
    }

    // ---------------- giao diện ----------------
    const TEXT = {
        vi: {
            toggle: 'Import hàng loạt (nhiều năm + bộ lọc)',
            note: 'Bật: bỏ chọn năm đơn, áp bộ lọc lên TOÀN BỘ danh sách và tự tick mọi bão khớp lọc.',
            noteLoad: 'Nhập năm đầu/cuối rồi bấm nút tìm: app tải lần lượt từng năm. Lọc gió/áp suất/phân loại được kiểm lúc import (phải tải từng bão).',
            from: 'Từ năm', to: 'Đến năm', parity: 'Năm', all: 'Tất cả', even: 'Chẵn', odd: 'Lẻ',
            wind: 'Gió đỉnh (kt)', pres: 'Áp suất thấp nhất (hPa)', min: 'từ', max: 'đến', cls: 'Phân loại đỉnh', custom: 'Tùy chỉnh', basin: 'Basin',
            allBasins: 'Tất cả basin', skipBad: 'Không import bão lỗi (vẫn báo cáo)', skipBadTip: 'Bão có dữ liệu bất thường (bắt đầu/kết thúc là TS+, hoặc thiếu gió cả đoạn dài) sẽ bị bỏ qua nhưng vẫn được liệt kê trong báo cáo sau khi import.', clsNeedBasin: 'Chọn 1 basin để lọc theo phân loại.', hint: 'năm đầu/cuối tính cả 2 năm đó, trừ khi vi phạm chẵn/lẻ'
        },
        en: {
            toggle: 'Bulk import (many years + filters)',
            note: 'On: ignores the single-year picker, applies filters to the WHOLE list and auto-ticks every storm that matches.',
            noteLoad: 'Enter first/last year, then press the search button: years are loaded one by one. Wind/pressure/class filters are checked at import time (each storm must be fetched).',
            from: 'From year', to: 'To year', parity: 'Years', all: 'All', even: 'Even', odd: 'Odd',
            wind: 'Peak wind (kt)', pres: 'Min pressure (hPa)', min: 'from', max: 'to', cls: 'Peak classification', custom: 'Custom', basin: 'Basin',
            allBasins: 'All basins', skipBad: 'Do not import bad storms (still reported)', skipBadTip: 'Storms with abnormal data (start/end at TS+, or a long stretch of missing wind) are skipped but still listed in the report after import.', clsNeedBasin: 'Pick one basin to filter by classification.', hint: 'first/last years are included, unless they break even/odd'
        }
    };
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function injectStyle() {
        if (typeof document === 'undefined' || !document.head || document.getElementById('bulk-filter-style')) return;
        const s = document.createElement('style'); s.id = 'bulk-filter-style';
        s.textContent = '.bf-wrap{border:1px solid var(--input-border);border-radius:6px;padding:6px 8px;margin:0 0 7px}.bf-toggle{display:flex;align-items:center;gap:6px;font-size:11px;cursor:pointer;user-select:none}.bf-toggle input{width:auto;margin:0}.bf-tag{font-size:9px;border:1px solid var(--input-border);border-radius:4px;padding:0 5px;opacity:.75}.bf-skipbad{margin-top:6px}.bf-note{font-size:9px;opacity:.6;margin:3px 0 0}.bf-body{display:flex;flex-direction:column;gap:5px;margin-top:6px}.bf-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:10px}.bf-row label{opacity:.8}.bf-row input[type=number]{width:70px}.bf-row select{width:auto;min-width:80px}.bf-cls{display:flex;flex-wrap:wrap;gap:4px 10px}.bf-cls label{display:flex;align-items:center;gap:3px;cursor:pointer}.bf-cls input{width:auto;margin:0}';
        document.head.appendChild(s);
    }

    // opts: { lang: () => 'vi'|'en', onChange: f => void, onToggle: on => void, minYear, maxYear, loadHint: bool }
    function mount(host, opts) {
        injectStyle();
        const f = create();
        let schemes = [];
        const lang = () => (opts.lang ? opts.lang() : 'en') === 'vi' ? 'vi' : 'en';
        const tx = () => TEXT[lang()];
        const uid = 'bf' + Math.random().toString(36).slice(2, 8);

        function render() {
            const x = tx();
            const single = schemes.length === 1 ? schemes[0] : '';
            const eff = f.scheme || single;
            const opt = (v, l, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
            const nm = k => (SCHEME_NAMES[k] || [k, k])[lang() === 'vi' ? 1 : 0];
            const cls = eff ? classes(eff).map(c => `<label><input type="checkbox" data-cls="${esc(c.id)}"${f.cats.has(c.id) ? ' checked' : ''}>${esc(c.label)} <span style="opacity:.55">${c.min ? '≥' + c.min : '&lt;34'}</span></label>`).join('') : `<span style="opacity:.6">${esc(x.clsNeedBasin)}</span>`;
            host.innerHTML = `<div class="bf-wrap"><label class="bf-toggle"><input type="checkbox" data-bf="on"${f.on ? ' checked' : ''}><b>${esc(x.toggle)}</b></label>` +
                (f.on ? `<div class="bf-note">${esc(opts.loadHint ? x.noteLoad : x.note)}</div><div class="bf-body">
<div class="bf-row"><label>${esc(x.from)}</label><input type="number" data-bf="yFrom" min="${opts.minYear || 1842}" max="${opts.maxYear || 2100}" value="${f.yFrom ?? ''}"><label>${esc(x.to)}</label><input type="number" data-bf="yTo" min="${opts.minYear || 1842}" max="${opts.maxYear || 2100}" value="${f.yTo ?? ''}"><label>${esc(x.parity)}</label><select data-bf="parity">${opt('all', x.all, f.parity)}${opt('even', x.even, f.parity)}${opt('odd', x.odd, f.parity)}</select><span style="opacity:.55">${esc(x.hint)}</span></div>
<div class="bf-row"><label>${esc(x.wind)}</label><span class="bf-custom bf-tag" style="${(f.wMin != null || f.wMax != null) && !f.windAuto ? '' : 'display:none'}">${esc(x.custom)}</span><label>${esc(x.min)}</label><input type="number" data-bf="wMin" min="0" max="250" value="${f.wMin ?? ''}"><label>${esc(x.max)}</label><input type="number" data-bf="wMax" min="0" max="250" value="${f.wMax ?? ''}"></div>
<div class="bf-row"><label>${esc(x.pres)}</label><label>${esc(x.min)}</label><input type="number" data-bf="pMin" min="800" max="1100" value="${f.pMin ?? ''}"><label>${esc(x.max)}</label><input type="number" data-bf="pMax" min="800" max="1100" value="${f.pMax ?? ''}"></div>
${schemes.length > 1 ? `<div class="bf-row"><label>${esc(x.basin)}</label><select data-bf="scheme">${opt('', x.allBasins, f.scheme)}${schemes.map(k => opt(k, k + ' — ' + nm(k), f.scheme)).join('')}</select></div>` : ''}
<div class="bf-row"><label>${esc(x.cls)}</label><div class="bf-cls">${cls}</div></div></div>` : '') +
                `<label class="bf-toggle bf-skipbad" title="${esc(x.skipBadTip)}"><input type="checkbox" data-bf="skipBad"${f.skipBad ? ' checked' : ''}>${esc(x.skipBad)}</label></div>`;
            bind();
        }
        function read(el) {
            const k = el.dataset.bf;
            if (k === 'on') { f.on = el.checked; render(); opts.onToggle && opts.onToggle(f.on); opts.onChange && opts.onChange(f); return; }
            if (k === 'skipBad') { f.skipBad = el.checked; return; } // chỉ là cờ lúc import: không cần vẽ lại / lọc lại danh sách
            if (k === 'parity') f.parity = el.value;
            else if (k === 'scheme') { const prev = f.scheme; f.scheme = el.value; remapCats(f, prev, f.scheme); render(); }
            else {
                f[k] = numOrNull(el.value);
                if ((k === 'wMin' || k === 'wMax') && (f.cats.size || f.windAuto)) { // chỉnh gió bằng tay -> về Tùy chỉnh (bỏ tick phân loại)
                    f.cats.clear(); f.windAuto = false;
                    host.querySelectorAll('[data-cls]').forEach(c => { c.checked = false; });
                }
                const tag = host.querySelector('.bf-custom'); if (tag) tag.style.display = (f.wMin != null || f.wMax != null) && !f.windAuto ? '' : 'none';
            }
            opts.onChange && opts.onChange(f);
        }
        function bind() {
            host.querySelectorAll('[data-bf]').forEach(el => {
                const ev = (el.tagName === 'SELECT' || el.type === 'checkbox') ? 'change' : 'input';
                el.addEventListener(ev, () => read(el));
            });
            host.querySelectorAll('[data-cls]').forEach(el => el.addEventListener('change', () => {
                if (el.checked) f.cats.add(el.dataset.cls); else f.cats.delete(el.dataset.cls);
                syncWindFromCats(f); render(); // tick phân loại -> tự điền gió min/max
                opts.onChange && opts.onChange(f);
            }));
        }
        function setSchemes(list) {
            const next = [...new Set((list || []).filter(Boolean))].sort();
            const same = next.length === schemes.length && next.every((v, i) => v === schemes[i]);
            schemes = next;
            if (schemes.length === 1) { if (f.scheme !== schemes[0]) remapCats(f, f.scheme, schemes[0]); f.scheme = schemes[0]; }
            else if (f.scheme && (!same || !schemes.includes(f.scheme))) { remapCats(f, f.scheme, ''); f.scheme = ''; } // đổi tập basin (vd nạp file khác) -> về "Tất cả basin"
            if (!same || schemes.length === 1) render();
        }
        render();
        return { filter: f, setSchemes, refreshText: render, uid };
    }

    root.TcmBulkFilter = { classRange, syncWindFromCats, remapCats, SCHEMES, SCHEME_NAMES, schemeKey, classes, classOf, create, yearOk, yearList, hasStatFilter, statsOk, matches, mount, TEXT };
})(typeof window !== 'undefined' ? window : globalThis);
