// Nhận diện "bão lỗi" lúc import (IBTrACS, NaTyphoon, JMA, JTWC) + báo cáo sau khi import xong.
//
// QUAN TRỌNG: scan() phải chạy trên DỮ LIỆU THÔ vừa đọc được, TRƯỚC hậu xử lý của importer
// (resolvePendingTsIntensity, ép 2 node đầu = L, fillTrackEdges, fillMissingScalarNearest, finalizeTrackPoints).
// Sau các bước đó đầu track luôn là L và gió thiếu đã được điền, nên lỗi không còn thấy được nữa.
//
// Lỗi nhận diện:
//  1) start_ts / end_ts : node ĐẦU / node CUỐI đã là TS trở lên (TS, SS, CAT1..5) -> thường do dữ liệu chưa đủ.
//  2) wind_gap          : một đoạn DÀI node liên tiếp không có gió nhưng vẫn mang nhãn TS/SS/CAT.
//                         Nhãn L/TD/SD/REM/EX không tính (và làm đứt đoạn).
//
// Logic thuần (không DOM) nằm ở window.TcmBadStorm.{scan, session-less helpers}; phần báo cáo dùng DOM.
(function (root) {
    'use strict';

    // Chỉnh ngưỡng "đoạn dài" ở đây: cần ĐỒNG THỜI >= MIN_GAP_NODES node liên tiếp và >= MIN_GAP_HOURS giờ (đầu -> cuối đoạn).
    const CFG = { MIN_GAP_NODES: 4, MIN_GAP_HOURS: 18 };

    const PENDING_TS = '__PENDING_TS__'; // nhãn tạm của ibtracs.js: TS nhưng chưa có gió
    const TS_PLUS = new Set(['TS', 'SS', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5', PENDING_TS]);
    // NATURE/TYPE thô cho biết "cấp bão" dù importer có thể hạ nhãn xuống TD khi không có gió (ATCF: TS -> TD).
    const TS_NATURES = new Set(['TS', 'TY', 'ST', 'HU', 'TC', 'SS']);
    const RANK = { TS: 1, SS: 1, CAT1: 2, CAT2: 3, CAT3: 4, CAT4: 5, CAT5: 6 };

    const hasWind = p => Number.isFinite(p && p.windKt) && p.windKt > 0;
    const natureOf = p => String((p && p.nature) || '').trim().toUpperCase();
    // Nhãn TS+ của 1 node thô ('' nếu không phải). PENDING -> 'TS'.
    function tsLabel(p) {
        if (!p) return '';
        const it = p.intensity;
        if (TS_PLUS.has(it)) return it === PENDING_TS ? 'TS' : it;
        // Importer hạ TS không có gió xuống TD/L: nhưng NATURE thô vẫn nói đó là bão -> vẫn tính là mang nhãn TS.
        if (!hasWind(p) && TS_NATURES.has(natureOf(p)) && it !== 'EX' && it !== 'REM') return 'TS';
        return '';
    }
    const higher = (a, b) => ((RANK[b] || 0) > (RANK[a] || 0) ? b : a);

    // points: mảng node THÔ { intensity, windKt, nature, timeMs }, theo thứ tự thời gian.
    // Trả về { bad, issues[], n }.
    function scan(points, opts) {
        const cfg = Object.assign({}, CFG, opts || {});
        const issues = [];
        const n = Array.isArray(points) ? points.length : 0;
        if (n < 2) return { bad: false, issues, n };

        const first = tsLabel(points[0]), last = tsLabel(points[n - 1]);
        if (first) issues.push({ type: 'start_ts', label: first, timeMs: points[0].timeMs });
        if (last) issues.push({ type: 'end_ts', label: last, timeMs: points[n - 1].timeMs });

        let i = 0;
        while (i < n) {
            const lab = tsLabel(points[i]);
            if (!lab || hasWind(points[i])) { i++; continue; }
            let j = i, top = lab;
            while (j < n && !hasWind(points[j]) && tsLabel(points[j])) { top = higher(top, tsLabel(points[j])); j++; }
            const nodes = j - i;
            const t0 = points[i].timeMs, t1 = points[j - 1].timeMs;
            const hours = Number.isFinite(t0) && Number.isFinite(t1) ? (t1 - t0) / 3.6e6 : nodes * 6;
            if (nodes >= cfg.MIN_GAP_NODES && hours >= cfg.MIN_GAP_HOURS) {
                issues.push({ type: 'wind_gap', label: top, nodes, hours: Math.round(hours * 10) / 10, fromMs: t0, toMs: t1 });
            }
            i = j;
        }
        return { bad: issues.length > 0, issues, n };
    }

    // ---------------- báo cáo ----------------
    const TEXT = {
        vi: {
            title: 'Báo cáo bão lỗi',
            sum: (bad, imp, skip) => `Phát hiện ${bad} bão có dữ liệu bất thường (blacklist): ${imp} đã import như thường, ${skip} đã bỏ qua.`,
            imported: 'Đã import', skipped: 'Đã bỏ qua', copy: 'Copy danh sách', copied: 'Đã copy', close: 'Đóng',
            start_ts: l => `Bắt đầu đã là ${l} (dữ liệu đầu track không đủ)`,
            end_ts: l => `Kết thúc vẫn là ${l} (dữ liệu cuối track không đủ)`,
            wind_gap: (l, n, h) => `Thiếu gió ${n} node liên tiếp (~${h} giờ) nhưng vẫn mang nhãn ${l}`
        },
        en: {
            title: 'Bad storm report',
            sum: (bad, imp, skip) => `${bad} storm(s) with abnormal data (blacklist): ${imp} imported as usual, ${skip} skipped.`,
            imported: 'Imported', skipped: 'Skipped', copy: 'Copy list', copied: 'Copied', close: 'Close',
            start_ts: l => `Starts already at ${l} (not enough data at the start)`,
            end_ts: l => `Still ${l} at the end (not enough data at the end)`,
            wind_gap: (l, n, h) => `Wind missing for ${n} consecutive nodes (~${h} h) while labelled ${l}`
        }
    };
    const langKey = () => (typeof appState !== 'undefined' && appState && appState.currentLang === 'vi') ? 'vi' : 'en';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtT = ms => Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + 'Z' : '?';

    function describe(issue, lang) {
        const x = TEXT[lang === 'vi' ? 'vi' : 'en'];
        if (issue.type === 'wind_gap') return x.wind_gap(issue.label, issue.nodes, issue.hours) + ` [${fmtT(issue.fromMs)} → ${fmtT(issue.toMs)}]`;
        if (issue.type === 'start_ts') return x.start_ts(issue.label) + ` [${fmtT(issue.timeMs)}]`;
        if (issue.type === 'end_ts') return x.end_ts(issue.label) + ` [${fmtT(issue.timeMs)}]`;
        return String(issue.type);
    }

    // 1 lượt import = 1 session: importer gọi add() cho từng bão đã qua bộ lọc, xong thì gọi report().
    function session() {
        const items = [];
        return {
            items,
            // info: { name, id }; scan: kết quả scan(); skipped: true nếu KHÔNG import vì bật "không import bão lỗi".
            add(info, sc, skipped) {
                if (!sc || !sc.bad) return false;
                items.push({ name: String((info && info.name) || ''), id: String((info && info.id) || ''), issues: sc.issues, skipped: !!skipped });
                return true;
            },
            count() { return items.length; },
            skippedCount() { return items.filter(x => x.skipped).length; },
            report() { if (items.length) showReport(items); }
        };
    }

    function toText(items, lang) {
        const x = TEXT[lang];
        return items.map(it => `${it.name}${it.id ? ' (' + it.id + ')' : ''} — ${it.skipped ? x.skipped : x.imported}\n` +
            it.issues.map(is => '  - ' + describe(is, lang)).join('\n')).join('\n');
    }

    function injectStyle() {
        if (typeof document === 'undefined' || !document.head || document.getElementById('bad-storm-style')) return;
        const s = document.createElement('style'); s.id = 'bad-storm-style';
        s.textContent = '.bs-content{width:min(560px,calc(100vw - 24px));max-width:560px}.bs-sum{font-size:11px;margin:0 0 8px}.bs-list{max-height:55vh;overflow:auto;display:flex;flex-direction:column;gap:6px}.bs-item{border:1px solid var(--input-border);border-radius:6px;padding:6px 8px;font-size:11px}.bs-item b{color:var(--modal-title)}.bs-tag{font-size:9px;border-radius:4px;padding:0 5px;margin-left:6px;border:1px solid var(--input-border);opacity:.85}.bs-item ul{margin:4px 0 0 16px;padding:0;font-size:10px;opacity:.85}.bs-foot{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}';
        document.head.appendChild(s);
    }

    function showReport(items) {
        if (typeof document === 'undefined' || !document.body) return;
        injectStyle();
        const lang = langKey(), x = TEXT[lang];
        let modal = document.getElementById('badStormModal');
        if (!modal) {
            modal = document.createElement('div'); modal.id = 'badStormModal'; modal.className = 'modal';
            document.body.appendChild(modal);
            let down = false;
            modal.addEventListener('mousedown', e => { down = (e.target === modal); });
            modal.onclick = e => { if (e.target === modal && down) modal.style.display = 'none'; down = false; };
        }
        const skipped = items.filter(i => i.skipped).length;
        modal.innerHTML = `<div class="modal-content bs-content"><button class="close-btn" id="badStormClose">&times;</button><h3>${esc(x.title)}</h3>` +
            `<p class="bs-sum">${esc(x.sum(items.length, items.length - skipped, skipped))}</p><div class="bs-list">` +
            items.map(it => `<div class="bs-item"><b>${esc(it.name)}</b>${it.id ? ' <span style="opacity:.6">' + esc(it.id) + '</span>' : ''}<span class="bs-tag">${esc(it.skipped ? x.skipped : x.imported)}</span><ul>${it.issues.map(is => `<li>${esc(describe(is, lang))}</li>`).join('')}</ul></div>`).join('') +
            `</div><div class="bs-foot"><button type="button" class="btn-info" id="badStormCopy">${esc(x.copy)}</button><button type="button" class="btn-primary" id="badStormOk">${esc(x.close)}</button></div></div>`;
        const close = () => { modal.style.display = 'none'; };
        modal.querySelector('#badStormClose').onclick = close;
        modal.querySelector('#badStormOk').onclick = close;
        modal.querySelector('#badStormCopy').onclick = e => {
            const btn = e.currentTarget, txt = toText(items, lang);
            const done = () => { btn.textContent = x.copied; };
            try { navigator.clipboard.writeText(txt).then(done, () => {}); } catch (_) { /* không có clipboard: bỏ qua */ }
        };
        modal.style.display = 'flex';
    }

    root.TcmBadStorm = { CFG, scan, tsLabel, session, describe, showReport, toText, TEXT };
})(typeof window !== 'undefined' ? window : globalThis);
