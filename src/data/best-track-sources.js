// Best-track importers cho JMA (RSMC Tokyo) và JTWC, gắn vào nút Import chung (import-hub.js).
//  - JMA : tải bst_all.zip (1951 → nay) rồi chọn năm → bão. Gió 10 phút, quy đổi sang 1 phút như IBTrACS.
//  - JTWC: chọn file .zip/.dat (best track ATCF, vd bwp132000.dat hoặc cả zip của năm) hoặc dán URL; chọn bão → import.
// Dùng lại hậu xử lý và parser ATCF của natyphoon.js qua window.TcmTrackTools. Giao diện dùng lại style .ibtracs-*.
(function () {
    'use strict';
    const T = window.TcmTrackTools;
    const BF = window.TcmBulkFilter; // bộ lọc import hàng loạt (bulk-filter.js); thiếu thì chỉ mất tính năng lọc
    if (!T || !window.ImportHub) { console.warn('[best-track-sources] thiếu TcmTrackTools/ImportHub, bỏ qua JMA/JTWC'); return; }

    const JMA_ZIP_URL = 'https://www.jma.go.jp/jma/jma-eng/jma-center/rsmc-hp-pub-eg/Besttracks/bst_all.zip';
    const WIND_10_TO_1MIN = 1.1359; // cùng hệ số với IBTrACS importer
    const ORDER = ['LOW', 'TD', 'SD', 'TS', 'SS', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5'];

    const TEXT = {
        vi: {
            close: 'Đóng', year: 'Năm', all: 'Tất cả', search: 'Tìm theo tên / mã...', selectAll: 'Chọn tất cả (chưa nhập)',
            import: n => n ? `Import (${n})` : 'Import', imported: 'Đã nhập', empty: 'Không có bão nào.',
            points: n => `${n} điểm`, maxWind: v => `gió tối đa ${v} kt`,
            loading: 'Đang tải dữ liệu...', loaded: n => `Đã đọc ${n} cơn bão.`, error: m => `Lỗi: ${m}`,
            waitMap: 'Hãy đợi bản đồ nền tải xong.', importing: (n, i, k) => `Đang nhập ${n} (${i}/${k})...`,
            done: (ok, k, bad) => `Đã nhập ${ok}/${k} cơn bão${bad ? `, lỗi ${bad}` : ''}.`,
            jma: {
                title: 'JMA — RSMC Tokyo Best Track', reload: 'Tải lại', file: 'Chọn file...',
                note: 'Nguồn: jma.go.jp (bst_all.zip, 1951 → nay). Gió gốc là 10 phút; app quy đổi ×1.1359 sang 1 phút như IBTrACS. Không có bán kính gió 4 góc.',
                fileTitle: 'Chọn bst_all.zip hoặc bst_all.txt đã tải về'
            },
            jtwc: {
                title: 'JTWC — Best Track (ATCF)', file: 'Chọn file .zip / .dat...', url: 'Dán URL .zip / .dat', load: 'Tải URL',
                note: 'Chọn file best track JTWC (vd bwp132000.dat) hoặc cả file .zip của năm, hoặc dán URL trực tiếp tới file đó. Gió 1 phút, có bán kính gió 34/50/64 kt nếu dữ liệu có.',
                noStorms: 'Không tìm thấy dòng BEST hợp lệ trong file.', pick: 'Hãy chọn file hoặc dán URL để bắt đầu.'
            },
            hurdat2: {
                title: 'NHC — HURDAT2 (Đại Tây Dương / Đông Thái Bình Dương)', file: 'Chọn file HURDAT2 .txt / .zip...', url: 'Dán URL file HURDAT2', load: 'Tải URL',
                note: 'Chọn file HURDAT2 của NHC (vd hurdat2-1851-2025-02272026.txt hoặc hurdat2-nepac-*.txt). Gió 1 phút, có bán kính gió 34/50/64 kt nếu dữ liệu có. Chỉ lấy các mốc tròn giờ; mốc lẻ phút (vd 17:25Z lúc đổ bộ) bị bỏ vì ATCF chỉ có giờ tròn và app tự dò landfall. Mốc DB (nhiễu động trước khi thành bão) vào là LOW.',
                noStorms: 'Không tìm thấy bão HURDAT2 hợp lệ trong file.', pick: 'Hãy chọn file HURDAT2 để bắt đầu.'
            },
            wiki: {
                title: 'Wikipedia — Track dạng HURDAT mở rộng', file: 'Chọn file .txt...', paste: 'Dán track vào đây (dòng tiêu đề "AL092026, ISAIAS, 60," rồi các dòng số liệu)...', read: 'Đọc text đã dán',
                note: 'Định dạng track của Wikipedia / HURDAT2 mở rộng: dòng tiêu đề "AL092026, TÊN, số dòng," rồi mỗi dòng "ngày, giờ, , trạng thái, vĩ độ, kinh độ, gió kt, áp suất, 12 bán kính 34/50/64 kt, nguồn". Có thể chọn file .txt hoặc dán thẳng text (nhiều bão trong một lần dán cũng được). Trạng thái DB/LO/WV vào là LOW, EX vào là EX. Giữ cả mốc lẻ phút (vd 0630, 2330). Cột cuối (NHC, OPC, GFS...) bị bỏ qua.',
                noStorms: 'Không tìm thấy bão hợp lệ trong text (cần dòng tiêu đề kiểu "AL092026, TÊN, 60," và dòng số liệu).', pick: 'Hãy chọn file hoặc dán track để bắt đầu.'
            }
        },
        en: {
            close: 'Close', year: 'Year', all: 'All', search: 'Search by name / ID...', selectAll: 'Select all (not imported)',
            import: n => n ? `Import (${n})` : 'Import', imported: 'Imported', empty: 'No storms.',
            points: n => `${n} points`, maxWind: v => `max wind ${v} kt`,
            loading: 'Loading data...', loaded: n => `Read ${n} storms.`, error: m => `Error: ${m}`,
            waitMap: 'Please wait until the background map has loaded.', importing: (n, i, k) => `Importing ${n} (${i}/${k})...`,
            done: (ok, k, bad) => `Imported ${ok}/${k} storms${bad ? `, ${bad} failed` : ''}.`,
            jma: {
                title: 'JMA — RSMC Tokyo Best Track', reload: 'Reload', file: 'Choose file...',
                note: 'Source: jma.go.jp (bst_all.zip, 1951 to present). Original winds are 10-min; converted ×1.1359 to 1-min like IBTrACS. No 4-quadrant wind radii.',
                fileTitle: 'Choose a downloaded bst_all.zip or bst_all.txt'
            },
            jtwc: {
                title: 'JTWC — Best Track (ATCF)', file: 'Choose .zip / .dat file...', url: 'Paste .zip / .dat URL', load: 'Load URL',
                note: 'Choose a JTWC best-track file (e.g. bwp132000.dat) or a whole-year .zip, or paste a direct URL to one. 1-min winds, with 34/50/64 kt wind radii when present.',
                noStorms: 'No valid BEST rows found in the file.', pick: 'Choose a file or paste a URL to begin.'
            },
            hurdat2: {
                title: 'NHC — HURDAT2 (Atlantic / East Pacific)', file: 'Choose HURDAT2 .txt / .zip file...', url: 'Paste HURDAT2 file URL', load: 'Load URL',
                note: 'Choose an NHC HURDAT2 file (e.g. hurdat2-1851-2025-02272026.txt or hurdat2-nepac-*.txt). 1-min winds, with 34/50/64 kt wind radii when present. Only on-the-hour points are kept; off-minute points (e.g. 17:25Z at landfall) are dropped because ATCF has whole hours only and the app detects landfalls itself. DB (disturbance before it became a storm) points import as LOW.',
                noStorms: 'No valid HURDAT2 storms found in the file.', pick: 'Choose a HURDAT2 file to begin.'
            },
            wiki: {
                title: 'Wikipedia — extended HURDAT-style track', file: 'Choose .txt file...', paste: 'Paste a track here (header line "AL092026, ISAIAS, 60," then the data rows)...', read: 'Read pasted text',
                note: 'Wikipedia / extended HURDAT2 track format: a header line "AL092026, NAME, rows," then rows of "date, time, , status, lat, lon, wind kt, pressure, 12 radii for 34/50/64 kt, source". Choose a .txt file or paste the text directly (several storms in one paste are fine). DB/LO/WV status imports as LOW, EX as EX. Off-minute points (e.g. 0630, 2330) are kept too. The last column (NHC, OPC, GFS...) is ignored.',
                noStorms: 'No valid storm found in the text (needs a header like "AL092026, NAME, 60," plus data rows).', pick: 'Choose a file or paste a track to begin.'
            }
        }
    };
    const lang = () => (typeof appState !== 'undefined' && appState.currentLang === 'vi') ? 'vi' : 'en';
    const t = () => TEXT[lang()];
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ---------- tải byte + giải nén zip ----------
    const bytesCache = new Map();
    async function fetchBytes(url) {
        if (bytesCache.has(url)) return bytesCache.get(url);
        let bytes = null, lastErr = null;
        if (!bytes) {
            const cands = [];
            const shared = (window.AppConfig && AppConfig.NCICS_PROXY_URL || '').trim();
            if (shared) cands.push(`${shared.replace(/\/+$/, '')}/?url=${encodeURIComponent(url)}`);
            cands.push(`https://corsproxy.io/?url=${encodeURIComponent(url)}`, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, url);
            for (const c of cands) {
                const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 30000);
                try {
                    const resp = await fetch(c, { cache: 'no-store', signal: ctl.signal });
                    if (!resp.ok) throw new Error('HTTP ' + resp.status);
                    const b = new Uint8Array(await resp.arrayBuffer());
                    if (b.length < 20) throw new Error('Empty response');
                    bytes = b; break;
                } catch (e) { lastErr = e; } finally { clearTimeout(timer); }
            }
        }
        if (!bytes) throw lastErr || new Error('No fetch route');
        bytesCache.set(url, bytes);
        return bytes;
    }
    const dec = new TextDecoder('utf-8');
    function unzipEntries(bytes) {
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        let e = -1;
        for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
        if (e < 0) throw new Error('Not a zip file');
        const n = dv.getUint16(e + 10, true); let off = dv.getUint32(e + 16, true);
        const out = [];
        for (let i = 0; i < n; i++) {
            if (dv.getUint32(off, true) !== 0x02014b50) break;
            const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
            const nlen = dv.getUint16(off + 28, true), xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
            const lho = dv.getUint32(off + 42, true);
            const name = dec.decode(bytes.subarray(off + 46, off + 46 + nlen));
            off += 46 + nlen + xlen + clen;
            if (name.endsWith('/')) continue;
            const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
            out.push({ name, method, data: bytes.subarray(start, start + csize) });
        }
        return out;
    }
    async function entryText(en) {
        if (en.method === 0) return dec.decode(en.data);
        if (en.method !== 8) throw new Error('Unsupported zip method ' + en.method);
        const stream = new Blob([en.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return dec.decode(new Uint8Array(await new Response(stream).arrayBuffer()));
    }
    // bytes (zip hoặc text thuần) -> [{name, text}] chỉ gồm file có đuôi hợp lệ
    async function textsFromBytes(bytes, nameHint, extRe) {
        const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
        if (!isZip) return [{ name: nameHint || 'file', text: dec.decode(bytes) }];
        const out = [];
        for (const en of unzipEntries(bytes)) {
            if (!extRe.test(en.name)) continue;
            out.push({ name: en.name, text: await entryText(en) });
        }
        return out;
    }

    // Nguồn bst_all cho việc kiểm tra chéo số JMA khi import IBTrACS (jma-number.js); dùng chung fetchBytes/bytesCache với modal JMA.
    if (window.TcmJmaNumber) window.TcmJmaNumber.setSource(async () => {
        const files = await textsFromBytes(await fetchBytes(JMA_ZIP_URL), 'bst_all.txt', /\.txt$/i);
        if (!files.length) throw new Error('No .txt in bst_all.zip');
        return files.map(f => f.text).join('\n');
    });

    // ---------- JMA ----------
    function parseJma(text) {
        const storms = []; let cur = null;
        for (const raw of String(text).split(/\r?\n/)) {
            if (!raw.trim()) continue;
            if (raw.startsWith('66666')) {
                cur = { key: raw.slice(6, 10).trim(), code: raw.slice(6, 10).trim(), name: raw.slice(30, 50).trim(), rows: [] };
                storms.push(cur); continue;
            }
            if (!cur) continue;
            const L = raw.padEnd(72, ' ');
            const yy = parseInt(L.slice(0, 2), 10), mo = parseInt(L.slice(2, 4), 10), d = parseInt(L.slice(4, 6), 10), h = parseInt(L.slice(6, 8), 10);
            const grade = parseInt(L.slice(13, 14), 10);
            let lat = parseInt(L.slice(15, 18), 10) / 10, lon = parseInt(L.slice(19, 23), 10) / 10;
            if (![yy, mo, d, h, lat, lon].every(Number.isFinite)) continue;
            if (lon > 180) lon -= 360;
            const pr = parseInt(L.slice(24, 28), 10), w = parseInt(L.slice(33, 36), 10);
            cur.rows.push({
                timeMs: Date.UTC(yy >= 50 ? 1900 + yy : 2000 + yy, mo - 1, d, h),
                grade, lat, lon, pressureMb: pr > 0 ? pr : null, wind10: w > 0 ? w : null, landfall: L[71] === '#' || (L[71] || '').trim() !== ''
            });
        }
        const out = [];
        for (const s of storms) {
            const seen = new Set();
            s.rows = s.rows.filter(r => !seen.has(r.timeMs) && seen.add(r.timeMs)).sort((a, b) => a.timeMs - b.timeMs);
            if (s.rows.length < 2) continue;
            s.startMs = s.rows[0].timeMs; s.endMs = s.rows.at(-1).timeMs;
            s.year = new Date(s.startMs).getUTCFullYear();
            s.key = `${s.code}@${s.startMs}`; // mã quốc tế có thể trùng (vd 0000) -> thêm thời điểm bắt đầu để mỗi bão một key riêng
            s.maxWind = Math.round(Math.max(0, ...s.rows.map(r => r.wind10 || 0)) * WIND_10_TO_1MIN);
            { const pv = s.rows.map(r => r.pressureMb).filter(x => x > 0); s.minPres = pv.length ? Math.min(...pv) : null; }
            s.scheme = 'WP';
            s.nPts = s.rows.length;
            out.push(s);
        }
        return out;
    }
    function buildJma(s) {
        const points = [];
        for (const r of s.rows) {
            const world = T.geoToPoint(r.lat, r.lon);
            if (!world) continue;
            let wind = r.wind10 != null ? Math.round(r.wind10 * WIND_10_TO_1MIN) : undefined;
            // JMA phân loại TD ≤ 33 kt (10 phút): giữ gió quy đổi không vượt ngưỡng TD của app để cấp và gió khớp nhau.
            if (r.grade === 2 && Number.isFinite(wind)) wind = Math.min(wind, 33);
            const nature = r.grade === 6 ? 'EX' : (r.grade === 2 ? 'TD' : 'TS');
            let intensity = T.intensityFromWind(wind, nature);
            if (r.grade === 2 && intensity !== 'LOW' && intensity !== 'EX') intensity = 'TD';
            points.push({
                x: world.x, y: world.y, lat: r.lat, lon: r.lon, timeMs: r.timeMs, intensity,
                windKt: wind, windSource: 'JMA', jmaWindKt10: r.wind10 ?? undefined,
                pressureMb: r.pressureMb ?? undefined, pressureSource: r.pressureMb != null ? 'JMA' : undefined,
                nature, categorySource: 'JMA_DERIVED', jmaGrade: r.grade, atcfTime: new Date(r.timeMs).toISOString()
            });
        }
        if (points.length < 2) return null;
        // Nhận diện bão lỗi trên dữ liệu THÔ, trước finalizeTrackPoints (ép 2 node đầu = L, điền gió thiếu).
        const badScan = window.TcmBadStorm ? window.TcmBadStorm.scan(points) : null;
        T.finalizeTrackPoints(points, 'jma:' + s.code);
        return {
            points, badScan, maxWind: s.maxWind, basin: 'WP', source: 'JMA RSMC Tokyo Best Track',
            name: s.name && !/^(NAMELESS|NONAME)$/i.test(s.name) ? s.name : `JMA ${s.code}`,
            extra: { jmaId: s.code }
        };
    }

    // ---------- JTWC (ATCF b-deck) ----------
    function scanAtcf(text, fileName) {
        // Gom theo basin+số bão; tách thành bão riêng khi hai dòng liên tiếp cách nhau > 30 ngày (file nhiều năm).
        const byId = new Map();
        for (const raw of String(text).split(/\r?\n/)) {
            const line = raw.trim();
            if (!line || line.startsWith('#')) continue;
            const f = line.split(',').map(v => v.trim());
            if (f.length < 10) continue;
            // Cột 5 là nguồn (BEST, JMA, OPC, IMD...): nhận tất cả, chỉ bỏ dòng dự báo (tau != 0).
            // Ghi lại thành BEST để parseAtcfCore phía sau cũng nhận.
            if (Number.isFinite(Number(f[5])) && Number(f[5]) !== 0) continue;
            f[4] = 'BEST';
            const ms = /^\d{10}(\d{2})?$/.test(f[2]) ? Date.UTC(+f[2].slice(0, 4), +f[2].slice(4, 6) - 1, +f[2].slice(6, 8), +f[2].slice(8, 10), f[2].length === 12 ? +f[2].slice(10, 12) : 0) : NaN;
            if (!Number.isFinite(ms)) continue;
            const basin = f[0].toUpperCase(), num = T.normalizeStormNumber(f[1]), k = basin + '|' + num;
            if (!byId.has(k)) byId.set(k, { basin, num, rows: [] });
            const w = Number(f[8]), nm = (f.length > 27 ? f[27] : '').toUpperCase();
            const pr = Number(f[9]), lm = /^(\d+)([EW])$/.exec(f[7] || '');
            const lonE = lm ? (lm[2] === 'E' ? +lm[1] / 10 : 360 - +lm[1] / 10) : NaN;
            byId.get(k).rows.push({ ms, line: f.join(', '), w: Number.isFinite(w) ? w : 0, nm, pr: pr >= 800 && pr <= 1100 ? pr : 0, lonE });
        }
        const out = [];
        for (const { basin, num, rows } of byId.values()) {
            rows.sort((a, b) => a.ms - b.ms);
            let seg = [];
            const flush = () => {
                if (!seg.length) return;
                const times = [...new Set(seg.map(r => r.ms))];
                if (times.length >= 2) {
                    // key (so trùng) kèm thời điểm bắt đầu: mã invest 90-99 được dùng lại cho nhiều hệ thống khác nhau trong năm; code (hiển thị) giữ nguyên.
                    const year = new Date(times[0]).getUTCFullYear(), key = `${basin}${num}${year}`;
                    let name = '';
                    for (const r of seg) if (r.nm && r.nm !== 'INVEST' && r.nm !== 'NONAME') name = r.nm;
                    out.push({ key: `${key}@${times[0]}`, code: key, basin, num, year, lines: seg.map(r => r.line), startMs: times[0], endMs: times.at(-1),
                        nPts: times.length, maxWind: Math.max(0, ...seg.map(r => r.w)), name, file: fileName,
                        minPres: (() => { const v = seg.map(r => r.pr).filter(x => x > 0); return v.length ? Math.min(...v) : null; })(),
                        scheme: BF ? BF.schemeKey(basin, (seg.find(r => Number.isFinite(r.lonE)) || {}).lonE) : null });
                }
                seg = [];
            };
            for (const r of rows) {
                if (seg.length && r.ms - seg.at(-1).ms > 30 * 86400000) flush();
                seg.push(r);
            }
            flush();
        }
        return out;
    }
    function buildJtwc(g) {
        const built = T.parseAtcfCore(g.lines.join('\n'), (b, n) => b === g.basin && T.normalizeStormNumber(n) === g.num);
        if (!built) return null;
        const fix = v => v === 'NATYPHOON' ? 'JTWC' : (v === 'NATYPHOON_DERIVED' ? 'JTWC_DERIVED' : v);
        const points = built.points.map(p => {
            const q = { ...p, windSource: fix(p.windSource), pressureSource: fix(p.pressureSource), categorySource: fix(p.categorySource) };
            if (q.rqSrc) { const o = {}; for (const k of Object.keys(q.rqSrc)) o[k] = q.rqSrc[k].map(fix); q.rqSrc = o; }
            return q;
        });
        return {
            points, badScan: built.badScan, maxWind: built.maxWind, basin: g.basin, source: 'JTWC Best Track (ATCF)',
            name: built.fileStormName || g.name || `${g.basin}${g.num}`,
            extra: { atcfId: `${g.basin}${g.num}${g.year}`, atcfBasin: g.basin, atcfNumber: g.num }
        };
    }

    // ----- HURDAT2 (NHC) -> các dòng ATCF BEST, rồi dùng lại scanAtcf / parseAtcfCore của JTWC -----
    // Header: "AL132025,  MELISSA,  49," ; dòng số liệu: "20251021, 0600,  , TS, 14.0N,  70.0W,  40, 1003, <12 bán kính 34/50/64 NE,SE,SW,NW>, [RMW]".
    // Thiếu: gió -99, áp/bán kính -999 => 0 (quy ước ATCF). Mốc ngoài 00/06/12/18Z bị bỏ vì ATCF chỉ có giờ tròn.
    function hurdat2ToAtcf(text, keepOffHour) {
        const out = [];
        let basin = '', cy = '', name = '';
        const seenId = new Map();
        for (const raw of String(text).split(/\r?\n/)) {
            const line = raw.trim(); if (!line) continue;
            const f = line.split(',').map(v => v.trim());
            // Số hiệu có thể là chữ+số (WPA0, WPB1: invest) và có thể TRÙNG giữa nhiều hệ thống (WP99 = LPA01a, LPA05a...):
            // mỗi header là MỘT bão riêng, nên lần lặp lại được thêm hậu tố để scanAtcf không gộp chúng thành một track.
            const h = /^([A-Z]{2})([A-Z0-9]{2})(\d{4})$/.exec(f[0]);
            if (h && f.length >= 3 && !/^\d{8}$/.test(f[0])) {
                basin = h[1]; cy = h[2];
                const idk = f[0], n = (seenId.get(idk) || 0) + 1; seenId.set(idk, n);
                if (n > 1) cy = cy + '_' + n;
                name = /^UNNAMED$/i.test(f[1]) ? '' : f[1].toUpperCase(); continue;
            }
            if (!basin || !/^\d{8}$/.test(f[0]) || f.length < 8 || !/^\d{4}$/.test(f[1]) || (!keepOffHour && f[1].slice(2) !== '00')) continue;
            const la = /^(\d+(?:\.\d+)?)([NS])$/.exec(f[4]), lo = /^(\d+(?:\.\d+)?)([EW])$/.exec(f[5]); if (!la || !lo) continue;
            const lat3 = String(Math.round(+la[1] * 10)) + la[2], lon3 = String(Math.round(+lo[1] * 10)) + lo[2];
            const w = Number(f[6]), pr = Number(f[7]), rad = f.slice(8, 20).map(v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; });
            const date = f[0] + (f[1].slice(2) === '00' ? f[1].slice(0, 2) : f[1]), ty = f[3] || 'XX';
            const mk = (thr, q) => [basin, cy, date, '', 'BEST', '0', lat3, lon3, w > 0 ? w : 0, pr >= 800 && pr <= 1100 ? pr : 0, ty, thr, 'NEQ', q[0], q[1], q[2], q[3], 0, 0, 0, 0, 0, '', 0, '', 0, 0, name].join(', ');
            let any = false;
            [34, 50, 64].forEach((thr, i) => { const q = rad.slice(i * 4, i * 4 + 4); if (q.some(v => v > 0)) { out.push(mk(thr, q)); any = true; } });
            if (!any) out.push(mk(0, [0, 0, 0, 0]));
        }
        return out.join('\n');
    }
    function buildHurdat2(g) {
        const b = buildJtwc(g); if (!b) return null;
        const fix = v => (v === 'JTWC' ? 'NHC' : (v === 'JTWC_DERIVED' ? 'NHC_DERIVED' : v));
        b.points = b.points.map(p => { const q = { ...p, windSource: fix(p.windSource), pressureSource: fix(p.pressureSource), categorySource: fix(p.categorySource) }; if (q.rqSrc) { const o = {}; for (const k of Object.keys(q.rqSrc)) o[k] = q.rqSrc[k].map(fix); q.rqSrc = o; } return q; });
        b.source = 'NHC Best Track (HURDAT2)'; b.extra = Object.assign({}, b.extra, { hurdatId: `${g.basin}${g.num}${g.year}` });
        return b;
    }

    // ----- Wikipedia (HURDAT2 mở rộng) -> dùng lại hurdat2ToAtcf, thêm bước làm sạch text dán từ trang web -----
    function cleanWikiText(text) {
        return String(text).replace(/^\uFEFF/, '').replace(/\u00a0/g, ' ').replace(/<\/?pre[^>]*>/gi, '')
            .split(/\r?\n/).map(l => l.replace(/^[\s|*]+/, '')).join('\n');
    }
    function buildWiki(g) {
        const b = buildHurdat2(g); if (!b) return null;
        b.source = 'Wikipedia track (HURDAT2 format)';
        b.extra = Object.assign({}, b.extra, { wikiId: `${g.basin}${g.num}${g.year}` });
        return b;
    }

    // ---------- phát hiện track trùng (trùng tọa độ node) ----------
    const _coordKey = p => Math.round(p.lat * 10) + '|' + Math.round((((p.lon % 360) + 360) % 360) * 10);
    // Trả về index track đang có trong Log mà phần lớn node trùng tọa độ (làm tròn 0.1°) với track sắp nhập; -1 nếu không có.
    function findDuplicateTrackIdx(b) {
        const np = (b.points || []).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
        if (np.length < 3) return -1;
        const keys = np.map(_coordKey);
        const list = appState.tracksList || [];
        for (let i = 0; i < list.length; i++) {
            const ex = (list[i] && list[i].pastPoints || []).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
            if (ex.length < 3) continue;
            const set = new Set(ex.map(_coordKey));
            let hit = 0; for (const k of keys) if (set.has(k)) hit++;
            if (hit >= Math.max(3, 0.8 * Math.min(keys.length, ex.length))) return i;
        }
        return -1;
    }
    const DUP_TX = {
        vi: { title: 'Track trùng', msg: (n, ex) => `Track "${n}" trùng tọa độ các node với "${ex}" đang có trong Log. Bạn muốn làm gì?`,
              replace: 'Thay thế', both: 'Giữ cả hai', skip: 'Bỏ qua', replaceAll: 'Thay thế tất cả', skipAll: 'Bỏ qua tất cả' },
        en: { title: 'Duplicate track', msg: (n, ex) => `Track "${n}" has the same node coordinates as "${ex}" already in the Log. What should happen?`,
              replace: 'Replace', both: 'Keep both', skip: 'Skip', replaceAll: 'Replace all', skipAll: 'Skip all' }
    };
    // Hỏi người dùng; trả 'replace' | 'both' | 'skip'. many = còn nhiều track phía sau (hiện thêm nút "tất cả").
    async function askDuplicate(b, exName, many) {
        if (!window.AppDialog || !window.AppDialog.choose) return 'both';
        const x = DUP_TX[appState.currentLang === 'en' ? 'en' : 'vi'];
        const choices = [{ value: 'replace', label: x.replace, danger: true }, { value: 'both', label: x.both, primary: true }, { value: 'skip', label: x.skip }];
        if (many) choices.push({ value: 'replaceAll', label: x.replaceAll, danger: true }, { value: 'skipAll', label: x.skipAll });
        const v = await window.AppDialog.choose({ title: x.title, message: x.msg(b.name, exName), choices });
        return v || 'skip';   // đóng hộp thoại = bỏ qua
    }
    function removeTrackAt(idx) {
        appState.tracksList.splice(idx, 1);
        if (appState.activeTrackIndex === idx) appState.activeTrackIndex = appState.tracksList.length ? Math.min(idx, appState.tracksList.length - 1) : -1;
        else if (appState.activeTrackIndex > idx) appState.activeTrackIndex--;
    }

    // ---------- tạo track trong app ----------
    function addTrack(b) {
        const pts = b.points.map(p => (typeof AppConfig !== 'undefined' && AppConfig.normalizeLegacyWikiPoint)
            ? AppConfig.normalizeLegacyWikiPoint({ ...p }) : { ...p });
        const nm = typeof normalizeStormName === 'function' ? normalizeStormName(b.name) : String(b.name).toUpperCase();
        saveState();
        appState.tracksList.push(Object.assign({
            name: nm, pastPoints: pts, futurePoints: [], startTime: new Date(pts[0].timeMs).toISOString(), isFinished: true, source: b.source,
            stormMeta: {
                vmaxKt: Number.isFinite(b.maxWind) && b.maxWind > 0 ? b.maxWind : null,
                pminMb: (() => { const v = pts.map(p => p.pressureMb).filter(x => Number.isFinite(x) && x > 0); return v.length ? Math.min(...v) : null; })(),
                category: (() => { const v = pts.map(p => p.intensity).filter(Boolean); return v.length ? v.reduce((a, c) => ORDER.indexOf(c) > ORDER.indexOf(a) ? c : a, v[0]) : null; })(),
                nature: pts.map(p => p.nature).find(Boolean) || null, basin: b.basin || null, source: b.source
            }
        }, b.extra || {}));
        appState.activeTrackIndex = appState.tracksList.length - 1;
        appState.activeNodeRef = null; appState.hoverNodeRef = null; appState.draggedPoint = null;
        saveState();
    }

    // ---------- giao diện dùng chung ----------
    function makeSource(cfg) {
        const id = 'btsrc_' + cfg.id;
        let storms = [], checked = new Set(), busy = false, lastStatus = null, bulk = null;
        const bulkOn = () => !!(bulk && bulk.filter.on);
        const stOf = s => ({ year: s.year, maxWind: s.maxWind, minPres: s.minPres, scheme: s.scheme });
        const btKey = s => id + ':' + s.key;
        // "Đã nhập" tính theo track hiện đang có trong app: xoá track khỏi Log thì bão đó import lại được.
        const isImp = s => !(window.TcmImportMode && window.TcmImportMode.pendingReplace && window.TcmImportMode.pendingReplace()) && (appState.tracksList || []).some(tr => tr && tr.btKey === btKey(s));
        const $ = suffix => document.getElementById(id + suffix);

        function status(fn, err) { lastStatus = { fn, err }; const e = $('Status'); if (e) { e.textContent = fn(t()); e.classList.toggle('error', !!err); } }
        function years() { return [...new Set(storms.map(s => s.year))].sort((a, b) => b - a); }
        function visible() {
            const bo = bulkOn(); // chế độ hàng loạt: bỏ ô chọn năm đơn, áp bộ lọc lên cả danh sách
            const y = bo ? 'all' : $('Year').value, q = $('Search').value.trim().toLowerCase();
            return storms.filter(s => (y === 'all' || String(s.year) === y) &&
                (!q || `${s.name} ${s.code}`.toLowerCase().includes(q)) &&
                (!bo || BF.matches(stOf(s), bulk.filter)));
        }
        // Chế độ hàng loạt: tick sẵn mọi bão khớp lọc (chưa nhập) — đổi bộ lọc thì tick lại theo bộ lọc.
        function autoCheck() { checked.clear(); for (const s of visible()) if (!isImp(s)) checked.add(s.key); }
        function setStorms(list) {
            storms = [...new Map(list.map(s => [s.key, s])).values()].sort((a, b) => a.startMs - b.startMs); checked.clear();
            if (bulk) bulk.setSchemes(storms.map(s => s.scheme));
            const sel = $('Year'), prev = sel.value, ys = years();
            sel.innerHTML = `<option value="all">${esc(t().all)}</option>` + ys.map(y => `<option value="${y}">${y}</option>`).join('');
            sel.value = ys.map(String).includes(prev) ? prev : (ys.length ? String(ys[0]) : 'all');
            if (bulkOn()) autoCheck();
            render();
        }
        function render() {
            const tx = t(), list = $('List'), vis = visible();
            $('Year').disabled = bulkOn();
            { const lb = $('SelectAllLabel'); if (lb) lb.textContent = tx.selectAll + (bulkOn() ? ` • ${vis.length}/${storms.length}` : ''); }
            list.innerHTML = vis.length ? vis.map(s => {
                const c = checked.has(s.key), imp = isImp(s);
                const a = new Date(s.startMs).toISOString().slice(0, 10), b = new Date(s.endMs).toISOString().slice(0, 10);
                return `<div class="ibtracs-storm-item ${c ? 'checked' : ''}"><input type="checkbox" class="ibtracs-storm-check" data-k="${esc(s.key)}" ${c ? 'checked' : ''} ${imp ? 'disabled' : ''}>
<div class="ibtracs-storm-name-btn" style="cursor:default"><span class="ibtracs-storm-name">${esc(s.name || '—')}${imp ? ` <span class="ibtracs-imported-tag">${esc(tx.imported)}</span>` : ''}</span>
<span class="ibtracs-storm-meta">${esc(s.code)} • ${a} → ${b} • ${esc(tx.points(s.nPts))} • ${esc(tx.maxWind(s.maxWind))}</span></div></div>`;
            }).join('') : `<div class="ibtracs-empty">${esc(tx.empty)}</div>`;
            list.querySelectorAll('.ibtracs-storm-check').forEach(cb => cb.onchange = () => { cb.checked ? checked.add(cb.dataset.k) : checked.delete(cb.dataset.k); render(); });
            const sa = $('SelectAll'), cand = vis.filter(s => !isImp(s)), n = cand.filter(s => checked.has(s.key)).length;
            const pending = storms.filter(s => checked.has(s.key) && !isImp(s)).length; // chỉ đếm bão thật sự import được
            sa.checked = cand.length > 0 && n === cand.length; sa.indeterminate = n > 0 && n < cand.length; sa.disabled = busy || !cand.length;
            const ib = $('Import'); ib.textContent = tx.import(pending); ib.disabled = busy || !pending;
        }
        async function runLoad(fn) {
            status(x => x.loading);
            try { const list = await fn(); setStorms(list); status(x => x.loaded(list.length)); }
            catch (e) { console.error(e); storms = []; render(); status(x => x.error(e.message || e), true); }
        }
        async function importChecked() {
            if (busy) return;
            if (typeof isBgLoaded !== 'undefined' && !isBgLoaded) { if (typeof showNotification === 'function') showNotification(t().waitMap); return; }
            const queue = storms.filter(s => checked.has(s.key));
            if (!queue.length) { checked.clear(); render(); return; }
            busy = true; render();
            const plan = window.TcmImportMode ? await window.TcmImportMode.begin() : { apply() { } };
            if (!plan) { busy = false; render(); return { cancelled: true }; }
            let ok = 0, bad = 0, skippedDup = 0, dupAll = null;
            const badSession = window.TcmBadStorm ? window.TcmBadStorm.session() : null; // blacklist bão lỗi của lượt import này
            const skipBad = !!(bulk && bulk.filter.skipBad);
            try {
                for (let i = 0; i < queue.length; i++) {
                    const s = queue[i];
                    try {
                        status(x => x.importing(s.name || s.code, i + 1, queue.length));
                        await new Promise(r => setTimeout(r, 0)); // nhường UI vẽ trạng thái
                        const b = cfg.build(s);
                        if (!b) throw new Error('No data');
                        if (badSession && b.badScan && b.badScan.bad) {
                            badSession.add({ name: s.name || s.code, id: s.code + (s.year ? ' ' + s.year : '') }, b.badScan, skipBad);
                            if (skipBad) { checked.delete(s.key); continue; } // bão lỗi + bật "không import bão lỗi": chỉ ghi blacklist
                        }
                        b.extra = Object.assign({}, b.extra, { btKey: btKey(s) });
                        // Trùng tọa độ node với track đang có: hỏi thay thế / giữ cả hai / bỏ qua (không hỏi nếu sắp \"xóa rồi nhập\").
                        const willClear = !!(plan.pending && plan.pending());
                        const di = willClear ? -1 : findDuplicateTrackIdx(b);
                        if (di < 0 && isImp(s)) { skippedDup++; checked.delete(s.key); continue; }   // đã nhập trước đó (cùng btKey), tọa độ khác => như cũ: bỏ qua
                        if (di >= 0) {
                            let act = dupAll || await askDuplicate(b, appState.tracksList[di].name || '—', i < queue.length - 1);
                            if (act === 'replaceAll') { dupAll = act = 'replace'; } else if (act === 'skipAll') { dupAll = act = 'skip'; }
                            if (act === 'skip') { skippedDup++; checked.delete(s.key); continue; }
                            if (act === 'replace') { saveState(); removeTrackAt(di); }
                        }
                        plan.apply(); addTrack(b); ok++;
                    } catch (e) { console.error(e); bad++; }
                    checked.delete(s.key);
                }
            } finally {
                busy = false; // luôn nhả cờ busy, dù có lỗi bất ngờ -> nút Import không bao giờ bị kẹt
            }
            try {
                if (typeof updateStormNamesAndNumbers === 'function') updateStormNamesAndNumbers();
                if (typeof renderLogList === 'function' && typeof logModal !== 'undefined' && logModal.style.display === 'flex') renderLogList();
                if (typeof requestRedraw === 'function') requestRedraw();
            } catch (e) { console.error(e); }
            render(); status(x => x.done(ok, queue.length, bad), ok === 0);
            if (badSession) badSession.report(); // báo lại bão lỗi sau khi import xong
            return { ok, bad, total: queue.length, skippedDup };
        }
        function ensureUI() {
            if (document.getElementById(id + 'Modal')) return;
            const tx = t(), c = tx[cfg.id];
            const modal = document.createElement('div'); modal.id = id + 'Modal'; modal.className = 'modal';
            modal.innerHTML = `<div class="modal-content ibtracs-modal-content">
<button class="close-btn" id="${id}Close">&times;</button>
<h3 id="${id}Title"></h3><div class="ibtracs-note" id="${id}Note"></div>
<div class="ibtracs-search-row" id="${id}Src"></div>
<div id="${id}Bulk"></div>
<div class="ibtracs-controls" style="grid-template-columns:auto 1fr;align-items:center"><div class="setting-group"><label id="${id}YearLabel"></label><select id="${id}Year"></select></div><input id="${id}Search"></div>
<div id="${id}Status" class="ibtracs-status"></div>
<label class="ibtracs-select-all"><input type="checkbox" id="${id}SelectAll"><span id="${id}SelectAllLabel"></span></label>
<div id="${id}List" class="ibtracs-storm-list"></div>
<div class="ibtracs-footer"><button id="${id}Import" class="btn-primary" disabled></button></div></div>`;
            document.body.appendChild(modal);
            let down = false;
            modal.addEventListener('mousedown', e => { down = (e.target === modal); });
            modal.onclick = e => { if (e.target === modal && down) closeModal(); down = false; };
            $('Close').onclick = closeModal;
            $('Year').onchange = render; $('Search').oninput = render;
            $('SelectAll').onchange = e => {
                for (const s of visible()) { if (isImp(s)) continue; e.target.checked ? checked.add(s.key) : checked.delete(s.key); }
                render();
            };
            $('Import').onclick = importChecked;
            if (BF && $('Bulk')) bulk = BF.mount($('Bulk'), { lang, minYear: 1900, maxYear: new Date().getUTCFullYear(),
                onToggle: on => { if (on) autoCheck(); else checked.clear(); },
                onChange: () => { if (bulkOn()) autoCheck(); render(); } });
            cfg.initControls({ $, runLoad, status, id });
            applyText();
        }
        function applyText() {
            if (!document.getElementById(id + 'Modal')) return;
            const tx = t(), c = tx[cfg.id];
            $('Close').title = tx.close; $('Title').textContent = c.title; $('Note').textContent = c.note;
            $('YearLabel').textContent = tx.year; $('Search').placeholder = tx.search; $('SelectAllLabel').textContent = tx.selectAll;
            if (cfg.applyText) cfg.applyText({ $, tx, c });
            if (bulk) bulk.refreshText();
            if (lastStatus) status(lastStatus.fn, lastStatus.err); else if (cfg.idleStatus) status(cfg.idleStatus);
            render();
        }
        function openModal() { ensureUI(); applyText(); document.getElementById(id + 'Modal').style.display = 'flex'; if (cfg.onOpen) cfg.onOpen({ $, runLoad, getCount: () => storms.length }); }
        function closeModal() { const m = document.getElementById(id + 'Modal'); if (m) m.style.display = 'none'; }
        // Nút Load chung đưa danh sách bão đã đọc từ file vào đây: direct + đúng 1 bão -> nhập luôn (không mở bảng);
        // còn lại mở bảng chọn như khi bấm nguồn trong menu Import.
        async function loadList(list, opts) {
            ensureUI(); applyText();
            setStorms(list.slice()); status(x => x.loaded(list.length));
            if (!(opts && opts.direct)) { document.getElementById(id + 'Modal').style.display = 'flex'; return { opened: true }; }
            const todo = storms.slice(), name = (todo[0] || storms[0]).name || (todo[0] || storms[0]).code;
            for (const s of todo) checked.add(s.key);
            const r = await importChecked();
            if (r && !r.ok && !r.bad && r.skippedDup) return { dup: true, name };   // tất cả đều đã có / bị bỏ qua
            return Object.assign({ name }, r || { skipped: true });
        }
        return { open: openModal, applyText, loadList };
    }

    async function textsFromFiles(files, re) {
        const out = [];
        for (const f of files) out.push(...await textsFromBytes(new Uint8Array(await f.arrayBuffer()), f.name, re));
        return out;
    }

    // ----- JMA -----
    const jmaSrc = makeSource({
        id: 'jma', build: buildJma,
        initControls({ $, runLoad }) {
            const row = $('Src');
            row.innerHTML = `<button class="btn-secondary" id="btsrc_jma_Reload" type="button"></button><button class="btn-secondary" id="btsrc_jma_File" type="button"></button><input type="file" multiple id="btsrc_jma_FileInput" accept=".zip,.txt" style="display:none">`;
            const loadAuto = () => runLoad(async () => {
                const bytes = await fetchBytes(JMA_ZIP_URL);
                const files = await textsFromBytes(bytes, 'bst_all.txt', /\.txt$/i);
                if (!files.length) throw new Error('No .txt in zip');
                return parseJma(files[0].text);
            });
            row.querySelector('#btsrc_jma_Reload').onclick = () => { bytesCache.delete(JMA_ZIP_URL); loadAuto(); };
            const fi = row.querySelector('#btsrc_jma_FileInput');
            row.querySelector('#btsrc_jma_File').onclick = () => fi.click();
            fi.onchange = () => {
                const picked = Array.from(fi.files || []); fi.value = ''; if (!picked.length) return;
                runLoad(async () => {
                    const files = await textsFromFiles(picked, /\.txt$/i);
                    if (!files.length) throw new Error('No .txt in zip');
                    return files.flatMap(x => parseJma(x.text));
                });
            };
            jmaSrc.loadAuto = loadAuto;
        },
        applyText({ tx, c }) {
            const r = document.getElementById('btsrc_jma_Reload'), f = document.getElementById('btsrc_jma_File');
            if (r) r.textContent = c.reload; if (f) { f.textContent = c.file; f.title = c.fileTitle; }
        },
        onOpen({ getCount }) { if (!getCount()) jmaSrc.loadAuto(); }
    });

    // ----- JTWC -----
    const jtwcSrc = makeSource({
        id: 'jtwc', build: buildJtwc, idleStatus: x => x.jtwc.pick,
        initControls({ $, runLoad }) {
            const row = $('Src');
            row.innerHTML = `<button class="btn-secondary" id="btsrc_jtwc_File" type="button"></button><input type="file" multiple id="btsrc_jtwc_FileInput" accept=".zip,.dat,.txt" style="display:none"><input id="btsrc_jtwc_Url"><button class="btn-primary" id="btsrc_jtwc_UrlBtn" type="button"></button>`;
            const parseTexts = files => {
                const all = [];
                for (const f of files) all.push(...scanAtcf(f.text, f.name));
                if (!all.length) throw new Error(t().jtwc.noStorms);
                return all;
            };
            const fi = row.querySelector('#btsrc_jtwc_FileInput');
            row.querySelector('#btsrc_jtwc_File').onclick = () => fi.click();
            fi.onchange = () => {
                const picked = Array.from(fi.files || []); fi.value = ''; if (!picked.length) return;
                runLoad(async () => parseTexts(await textsFromFiles(picked, /\.(dat|txt)$/i)));
            };
            const loadUrl = () => {
                const u = row.querySelector('#btsrc_jtwc_Url').value.trim();
                if (!/^https?:\/\//i.test(u)) return;
                runLoad(async () => parseTexts(await textsFromBytes(await fetchBytes(u), u.split('/').pop(), /\.(dat|txt)$/i)));
            };
            row.querySelector('#btsrc_jtwc_UrlBtn').onclick = loadUrl;
            row.querySelector('#btsrc_jtwc_Url').addEventListener('keydown', e => { if (e.key === 'Enter') loadUrl(); });
        },
        applyText({ c }) {
            const f = document.getElementById('btsrc_jtwc_File'), u = document.getElementById('btsrc_jtwc_Url'), b = document.getElementById('btsrc_jtwc_UrlBtn');
            if (f) f.textContent = c.file; if (u) u.placeholder = c.url; if (b) b.textContent = c.load;
        }
    });

    // ----- HURDAT2 (NHC) -----
    const hurdatSrc = makeSource({
        id: 'hurdat2', build: buildHurdat2, idleStatus: x => x.hurdat2.pick,
        initControls({ $, runLoad }) {
            const row = $('Src');
            row.innerHTML = `<button class="btn-secondary" id="btsrc_hurdat2_File" type="button"></button><input type="file" multiple id="btsrc_hurdat2_FileInput" accept=".zip,.txt" style="display:none"><input id="btsrc_hurdat2_Url"><button class="btn-primary" id="btsrc_hurdat2_UrlBtn" type="button"></button>`;
            const parseTexts = files => {
                const all = [];
                for (const f of files) all.push(...scanAtcf(hurdat2ToAtcf(f.text), f.name));
                if (!all.length) throw new Error(t().hurdat2.noStorms);
                return all;
            };
            const fi = row.querySelector('#btsrc_hurdat2_FileInput');
            row.querySelector('#btsrc_hurdat2_File').onclick = () => fi.click();
            fi.onchange = () => {
                const picked = Array.from(fi.files || []); fi.value = ''; if (!picked.length) return;
                runLoad(async () => parseTexts(await textsFromFiles(picked, /\.txt$/i)));
            };
            const loadUrl = () => {
                const u = row.querySelector('#btsrc_hurdat2_Url').value.trim();
                if (!/^https?:\/\//i.test(u)) return;
                runLoad(async () => parseTexts(await textsFromBytes(await fetchBytes(u), u.split('/').pop(), /\.txt$/i)));
            };
            row.querySelector('#btsrc_hurdat2_UrlBtn').onclick = loadUrl;
            row.querySelector('#btsrc_hurdat2_Url').addEventListener('keydown', e => { if (e.key === 'Enter') loadUrl(); });
        },
        applyText({ c }) {
            const f = document.getElementById('btsrc_hurdat2_File'), u = document.getElementById('btsrc_hurdat2_Url'), b = document.getElementById('btsrc_hurdat2_UrlBtn');
            if (f) f.textContent = c.file; if (u) u.placeholder = c.url; if (b) b.textContent = c.load;
        }
    });

    // ----- Wikipedia (dán text hoặc chọn file .txt) -----
    const wikiSrc = makeSource({
        id: 'wiki', build: buildWiki, idleStatus: x => x.wiki.pick,
        initControls({ $, runLoad }) {
            const row = $('Src');
            row.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:stretch';
            row.innerHTML = `<div style="display:flex;gap:6px"><button class="btn-secondary" id="btsrc_wiki_File" type="button"></button><input type="file" multiple id="btsrc_wiki_FileInput" accept=".zip,.txt" style="display:none"><button class="btn-primary" id="btsrc_wiki_ReadBtn" type="button"></button></div><textarea id="btsrc_wiki_Text" spellcheck="false" style="width:100%;min-height:110px;resize:vertical;font-family:monospace;font-size:11px;white-space:pre;box-sizing:border-box"></textarea>`;
            const parseTexts = files => {
                const all = [];
                for (const f of files) all.push(...scanAtcf(hurdat2ToAtcf(cleanWikiText(f.text), true), f.name));
                if (!all.length) throw new Error(t().wiki.noStorms);
                return all;
            };
            const fi = row.querySelector('#btsrc_wiki_FileInput');
            row.querySelector('#btsrc_wiki_File').onclick = () => fi.click();
            fi.onchange = () => {
                const picked = Array.from(fi.files || []); fi.value = ''; if (!picked.length) return;
                runLoad(async () => parseTexts(await textsFromFiles(picked, /\.txt$/i)));
            };
            const readPaste = () => {
                const txt = row.querySelector('#btsrc_wiki_Text').value;
                if (!txt.trim()) return;
                runLoad(async () => parseTexts([{ name: 'paste.txt', text: txt }]));
            };
            row.querySelector('#btsrc_wiki_ReadBtn').onclick = readPaste;
            // Dán xong là đọc luôn (không cần bấm thêm nút).
            row.querySelector('#btsrc_wiki_Text').addEventListener('paste', () => setTimeout(readPaste, 0));
        },
        applyText({ c }) {
            const f = document.getElementById('btsrc_wiki_File'), r = document.getElementById('btsrc_wiki_ReadBtn'), x = document.getElementById('btsrc_wiki_Text');
            if (f) f.textContent = c.file; if (r) r.textContent = c.read; if (x) x.placeholder = c.paste;
        }
    });

    const DESC = {
        jma: { vi: 'RSMC Tokyo (WMO) • Tây Bắc TBD, 1951 → nay • gió 10 phút, tải tự động', en: 'RSMC Tokyo (WMO) • Western North Pacific, 1951 to present • 10-min winds, auto download' },
        hurdat2: { vi: 'NHC HURDAT2 (Đại Tây Dương, Đông TBD) • chọn file .txt/.zip hoặc dán URL • gió 1 phút, có bán kính gió', en: 'NHC HURDAT2 (Atlantic, East Pacific) • choose a .txt/.zip file or paste a URL • 1-min winds, wind radii' },
        wiki: { vi: 'Track kiểu Wikipedia (HURDAT2 mở rộng) • dán text hoặc chọn file .txt • gió 1 phút, có bán kính gió', en: 'Wikipedia-style track (extended HURDAT2) • paste text or choose a .txt file • 1-min winds, wind radii' },
        jtwc: { vi: 'Best track ATCF của JTWC • chọn file .dat/.zip hoặc dán URL • gió 1 phút, có bán kính gió', en: 'JTWC ATCF best track • choose a .dat/.zip file or paste a URL • 1-min winds, wind radii' }
    };
    ImportHub.register({ id: 'jma', label: 'JMA (RSMC Tokyo)', desc: DESC.jma, open: jmaSrc.open });
    ImportHub.register({ id: 'jtwc', label: 'JTWC', desc: DESC.jtwc, open: jtwcSrc.open });
    ImportHub.register({ id: 'hurdat2', label: 'NHC HURDAT2', desc: DESC.hurdat2, open: hurdatSrc.open });
    ImportHub.register({ id: 'wiki', label: 'Wikipedia', desc: DESC.wiki, open: wikiSrc.open });

    // ---------- Load hub: MỘT nút Load, chọn file là tự nhận diện định dạng ----------
    // Nhận: .mtsave (JSON), JMA bst_all, JTWC/ATCF best track (.dat), HURDAT2, Wikipedia (HURDAT2 mở rộng), hoặc .zip chứa các file đó.
    // 1 bão -> nhập luôn; nhiều bão -> mở bảng chọn của nguồn tương ứng (tick rồi Import).
    const LOAD_TEXT = {
        vi: {
            recog: (label, name) => `Nhận diện: ${label} → đã nhập "${name}".`,
            dup: (label, name) => `Nhận diện: ${label} → "${name}" đã có trong Log rồi.`,
            fail: (label, name) => `Nhận diện: ${label} → nhập "${name}" thất bại.`,
            unknown: n => `Không nhận diện được định dạng của "${n}".\nHỗ trợ: .mtsave, JMA (bst_all), JTWC/ATCF best track (.dat), NHC HURDAT2, Wikipedia (HURDAT2 mở rộng) hoặc .zip chứa các file đó.`,
            forecast: n => `"${n}" là dữ liệu dự báo ATCF (a-deck), không phải best track — hãy dùng nút Forecast.`,
            badMtsave: n => `File .mtsave "${n}" bị lỗi, đã bỏ qua.`,
            nStorms: n => `${n} cơn`,
            skipped: (label, n) => `Còn ${n} bão ${label} chưa mở (mỗi lần chỉ mở một bảng chọn) — hãy tải lại file đó sau.`
        },
        en: {
            recog: (label, name) => `Detected: ${label} → imported "${name}".`,
            dup: (label, name) => `Detected: ${label} → "${name}" is already in the Log.`,
            fail: (label, name) => `Detected: ${label} → importing "${name}" failed.`,
            unknown: n => `Could not recognise the format of "${n}".\nSupported: .mtsave, JMA (bst_all), JTWC/ATCF best track (.dat), NHC HURDAT2, Wikipedia (extended HURDAT2), or a .zip of those.`,
            forecast: n => `"${n}" is ATCF forecast data (a-deck), not a best track — use the Forecast button.`,
            badMtsave: n => `The .mtsave file "${n}" is invalid and was skipped.`,
            nStorms: n => `${n} storms`,
            skipped: (label, n) => `${n} ${label} storm(s) not opened (only one picker at a time) — load that file again afterwards.`
        }
    };
    const LABELS = { jma: 'JMA (RSMC Tokyo)', jtwc: 'JTWC / ATCF', hurdat2: 'NHC HURDAT2', wiki: 'Wikipedia (HURDAT2)' };
    const LT = () => LOAD_TEXT[lang()];
    const RE_HURDAT_HDR = /^[A-Z]{2}\d{6}\s*,[^,]*,\s*\d+\s*,?\s*$/, RE_HURDAT_ROW = /^\d{8}\s*,\s*\d{4}\s*,/;
    // text -> 'mtsave' | 'jma' | 'jtwc' (ATCF BEST) | 'hurdat' | 'atcf-forecast' | null
    function detectFormat(text) {
        const s = String(text).replace(/^\uFEFF/, '');
        const c = s.trimStart()[0];
        if (c === '[') return 'mtsave';
        if (c === '{') return null;
        let best = 0, other = 0, hdr = false, hur = false, n = 0;
        for (const raw of cleanWikiText(s.slice(0, 300000)).split(/\r?\n/)) {
            const l = raw.trim(); if (!l) continue;
            if (++n > 400) break;
            if (/^66666\s/.test(l)) return 'jma';
            if (RE_HURDAT_HDR.test(l)) { hdr = true; continue; }
            if (hdr && RE_HURDAT_ROW.test(l)) { hur = true; continue; }
            const f = l.split(',').map(v => v.trim());
            if (f.length >= 10 && /^[A-Za-z]{2}$/.test(f[0]) && /^\d{10}(\d{2})?$/.test(f[2])) { if (f[4].toUpperCase() === 'BEST') best++; else other++; }
        }
        return best ? 'jtwc' : (hur ? 'hurdat' : (other ? 'atcf-forecast' : null));
    }
    // text -> { kind, src, storms }. HURDAT: file nhiều bão / tên có "hurdat" = bản chính thức (bỏ mốc lẻ phút);
    // 1 bão = track dán/trích từ Wikipedia (giữ cả mốc lẻ phút như lúc đổ bộ).
    function parseText(text, name) {
        const kind = detectFormat(text);
        if (kind === 'jma') return { kind, src: 'jma', storms: parseJma(text) };
        if (kind === 'jtwc') return { kind, src: 'jtwc', storms: scanAtcf(text, name) };
        if (kind === 'hurdat') {
            const nh = (String(text).match(/^[\s|*]*[A-Z]{2}\d{6}\s*,/gm) || []).length;
            // text dán tay ('paste.txt'): coi như Wikipedia, giữ cả mốc lẻ phút dù có nhiều bão
            const official = name !== 'paste.txt' && (nh >= 2 || /hurdat/i.test(name || ''));
            return { kind, src: official ? 'hurdat2' : 'wiki', storms: scanAtcf(hurdat2ToAtcf(cleanWikiText(text), !official), name) };
        }
        return { kind, src: null, storms: [] };
    }
    const loadSources = { jma: jmaSrc, jtwc: jtwcSrc, hurdat2: hurdatSrc, wiki: wikiSrc };
    async function loadFiles(files) {
        const tx = LT(), notes = [], groups = new Map(), unknown = [];
        const mtsaves = [], multiSrc = new Set();
        for (const f of Array.from(files || [])) {
            let entries;
            try { entries = await textsFromBytes(new Uint8Array(await f.arrayBuffer()), f.name, /\.(txt|dat|atcf|csv|mtsave|json)$/i); }
            catch (e) { console.error(e); unknown.push(f.name); continue; }
            let hit = false;
            for (const en of entries) {
                let r; try { r = parseText(en.text, en.name); } catch (e) { console.error(e); r = { kind: null, storms: [] }; }
                if (r.kind === 'mtsave') { mtsaves.push(en); hit = true; continue; }
                if (r.kind === 'atcf-forecast') { notes.push(tx.forecast(en.name)); hit = true; continue; }
                if (!r.src || !r.storms.length) continue;
                hit = true;
                const m = groups.get(r.src) || new Map();
                for (const s of r.storms) if (!m.has(s.key)) m.set(s.key, s);
                groups.set(r.src, m);
                if (r.storms.length > 1) multiSrc.add(r.src); // file chứa nhiều bão -> cho tick chọn
            }
            if (!hit) unknown.push(f.name);
        }
        // Nhiều file .mtsave: gộp thành một danh sách; file hỏng thì báo riêng, các file còn lại vẫn nhập.
        let mtsaveText = mtsaves.length === 1 ? mtsaves[0].text : null;
        if (mtsaves.length > 1) {
            const all = [];
            for (const en of mtsaves) {
                try {
                    const data = JSON.parse(String(en.text).replace(/^\uFEFF/, ''));
                    if (typeof validateMtsaveData === 'function' && !validateMtsaveData(data).valid) throw new Error('invalid');
                    all.push(...data);
                } catch (e) { notes.push(tx.badMtsave(en.name)); }
            }
            if (all.length) mtsaveText = JSON.stringify(all);
        }
        for (const n of unknown) notes.push(tx.unknown(n));
        // Mỗi file 1 bão -> nhập thẳng hết; có file nhiều bão -> mở bảng chọn của nguồn đó.
        const multis = [], direct = [], done = [];
        for (const id of ['jma', 'jtwc', 'hurdat2', 'wiki']) {
            const m = groups.get(id); if (!m || !m.size) continue;
            (multiSrc.has(id) ? multis : direct).push([id, [...m.values()]]);
        }
        const IM = window.TcmImportMode;
        if (IM && IM.hold && (mtsaveText !== null || direct.length)) {
            const plan = await IM.begin();
            if (!plan) return { cancelled: true };
            IM.hold(plan);
        }
        try {
            if (mtsaveText !== null && typeof importMtsaveText === 'function') { await importMtsaveText(mtsaveText); done.push({ id: 'mtsave' }); }
            for (const [id, list] of direct) {
                const r = await loadSources[id].loadList(list, { direct: true });
                done.push({ id, name: r.name, ...r });
                const label = list.length > 1 ? tx.nStorms(list.length) : r.name;
                if (r.dup) notes.push(tx.dup(LABELS[id], label));
                else if (r.ok) notes.push(tx.recog(LABELS[id], r.ok > 1 ? tx.nStorms(r.ok) : r.name));
                if (r.bad) notes.push(tx.fail(LABELS[id], label));
            }
        } finally { if (IM && IM.release) IM.release(); }
        if (multis.length > 1) for (const [id, list] of multis.slice(1)) notes.push(tx.skipped(LABELS[id], list.length));
        if (notes.length && typeof showNotification === 'function') showNotification(notes.join('\n'));
        if (multis.length) { await loadSources[multis[0][0]].loadList(multis[0][1], { direct: false }); done.push({ id: multis[0][0], opened: true }); }
        return { done, notes };
    }
    window.TcmLoadFiles = loadFiles;
    window.TcmLoadHub = { detectFormat, parseText, loadFiles, sources: loadSources };

    // Đổi ngôn ngữ: ImportHub.refresh() được gọi từ refreshIBTracsLanguage; cập nhật luôn modal JMA/JTWC.
    const prevRefresh = ImportHub.refresh;
    ImportHub.refresh = function () { prevRefresh(); jmaSrc.applyText(); jtwcSrc.applyText(); hurdatSrc.applyText(); wikiSrc.applyText(); };
})();
